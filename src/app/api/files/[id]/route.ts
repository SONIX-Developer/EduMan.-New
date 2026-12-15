import { getAppContext } from "@/lib/session";
import { getDb } from "@/lib/db";
import { attachments, circulars, classwork, user } from "@/lib/db/schema";
import { readAttachment } from "@/lib/storage";
import { and, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

function escapeFilename(name: string): string {
  return name.replace(/[^\w.\-() ]+/g, "_").slice(0, 120);
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getAppContext();
  if (!context) return new Response("Sign in required.", { status: 401 });

  const { id } = await params;
  const db = getDb();
  const [attachment] = await db
    .select()
    .from(attachments)
    .where(and(eq(attachments.id, id), eq(attachments.organisationId, context.organisation.id)))
    .limit(1);
  if (!attachment) return new Response("File not found.", { status: 404 });

  let allowed = context.role === "owner";

  if (!allowed && context.role === "teacher") {
    allowed = attachment.createdBy === context.membership.id;
    if (!allowed && attachment.classworkId) {
      const [row] = await db
        .select({ batchId: classwork.batchId })
        .from(classwork)
        .where(eq(classwork.id, attachment.classworkId))
        .limit(1);
      if (row) {
        const { hasTeacherBatch } = await import("@/lib/access");
        allowed = await hasTeacherBatch(db, context.organisation.id, context.membership.id, row.batchId);
      }
    }
    if (!allowed && attachment.circularId) {
      const [row] = await db
        .select({ audience: circulars.audience, batchId: circulars.batchId })
        .from(circulars)
        .where(eq(circulars.id, attachment.circularId))
        .limit(1);
      if (row?.audience === "all") allowed = true;
      if (row?.batchId) {
        const { hasTeacherBatch } = await import("@/lib/access");
        allowed = await hasTeacherBatch(db, context.organisation.id, context.membership.id, row.batchId);
      }
    }
  }

  if (!allowed && context.role === "parent") {
    const childBatchIds = context.children
      .map((child) => child.batchId)
      .filter((batchId): batchId is string => Boolean(batchId));
    if (attachment.classworkId) {
      const [row] = await db
        .select({ batchId: classwork.batchId })
        .from(classwork)
        .where(
          and(
            eq(classwork.id, attachment.classworkId),
            eq(classwork.organisationId, context.organisation.id),
          ),
        )
        .limit(1);
      allowed = Boolean(row && childBatchIds.includes(row.batchId));
    }
    if (!allowed && attachment.circularId) {
      const [row] = await db
        .select({ audience: circulars.audience, batchId: circulars.batchId })
        .from(circulars)
        .where(eq(circulars.id, attachment.circularId))
        .limit(1);
      allowed = Boolean(row && (row.audience === "all" || (row.batchId && childBatchIds.includes(row.batchId))));
    }
  }

  if (!allowed && context.organisation.logoKey === attachment.id) allowed = true;

  if (!allowed) {
    const [avatarOwner] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.image, attachment.id))
      .limit(1);
    if (avatarOwner) allowed = true;
  }

  if (!allowed) return new Response("Not allowed.", { status: 403 });

  const file = await readAttachment(attachment.id, context.organisation.id);
  if (!file) return new Response("File unavailable.", { status: 404 });

  const disposition = file.contentType === "text/plain" ? "attachment" : "inline";
  const filename = escapeFilename(file.name);

  const body = file.bytes.slice().buffer as ArrayBuffer;

  return new Response(body, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(file.bytes.byteLength),
      "Content-Disposition": `${disposition}; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
