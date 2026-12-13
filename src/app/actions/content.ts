"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hasTeacherBatch, hasTeacherSubject } from "@/lib/access";
import { recordAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";
import {
  batches,
  circulars,
  classwork,
  subjects,
} from "@/lib/db/schema";
import { newId } from "@/lib/ids";
import { saveAttachment } from "@/lib/storage";
import { requireContext } from "@/lib/session";

function back(path: string, key: "error" | "ok", message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(message)}`);
}

const classworkSchema = z.object({
  batchId: z.string().min(1),
  subjectId: z.string().min(1),
  kind: z.enum(["classwork", "homework"]),
  title: z.string().trim().min(1, "Enter a title.").max(120),
  description: z.string().trim().max(2000).optional().default(""),
  dueDate: z.string().trim().regex(/^$|^\d{4}-\d{2}-\d{2}$/).optional().default(""),
});

export async function createClasswork(formData: FormData) {
  const context = await requireContext();
  if (context.role === "parent") back("/homework", "error", "Parents cannot post classwork.");

  const parsed = classworkSchema.safeParse({
    batchId: formData.get("batchId"),
    subjectId: formData.get("subjectId"),
    kind: formData.get("kind") ?? "homework",
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    dueDate: formData.get("dueDate") ?? "",
  });
  if (!parsed.success) back("/homework", "error", parsed.error.issues[0]?.message ?? "Check the form.");

  const db = getDb();
  const [batch] = await db
    .select({ id: batches.id })
    .from(batches)
    .where(and(eq(batches.id, parsed.data.batchId), eq(batches.organisationId, context.organisation.id)))
    .limit(1);
  const [subject] = await db
    .select({ id: subjects.id })
    .from(subjects)
    .where(and(eq(subjects.id, parsed.data.subjectId), eq(subjects.organisationId, context.organisation.id)))
    .limit(1);
  if (!batch || !subject) back("/homework", "error", "Choose a valid batch and subject.");

  if (context.role === "teacher") {
    const allowed = await hasTeacherSubject(
      db,
      context.organisation.id,
      context.membership.id,
      parsed.data.batchId,
      parsed.data.subjectId,
    );
    if (!allowed) back("/homework", "error", "You are not assigned to this batch and subject.");
  }

  const classworkId = newId();
  try {
    await db.insert(classwork).values({
      id: classworkId,
      organisationId: context.organisation.id,
      batchId: parsed.data.batchId,
      subjectId: parsed.data.subjectId,
      kind: parsed.data.kind,
      title: parsed.data.title,
      description: parsed.data.description || null,
      dueDate: parsed.data.dueDate || null,
      postedBy: context.membership.id,
    });
  } catch (error) {
    console.error("Create classwork failed", error instanceof Error ? error.message : "unknown");
    back("/homework", "error", "Could not post the work.");
  }

  const file = formData.get("file");
  if (file instanceof File && file.size > 0) {
    const result = await saveAttachment({
      organisationId: context.organisation.id,
      file,
      membershipId: context.membership.id,
      classworkId,
    });
    if (!result.ok) {
      await db.delete(classwork).where(eq(classwork.id, classworkId));
      back("/homework", "error", result.error);
    }
  }

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: parsed.data.kind === "homework" ? "homework.posted" : "classwork.posted",
    entity: "classwork",
    entityId: classworkId,
    summary: `${parsed.data.kind === "homework" ? "Homework" : "Classwork"} posted: ${parsed.data.title}.`,
  });

  revalidatePath("/homework");
  redirect("/homework?ok=Posted.");
}

const circularSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(120),
  body: z.string().trim().min(1, "Write the circular message.").max(5000),
  audience: z.enum(["all", "batch"]),
  batchId: z.string().trim().optional().default(""),
});

export async function createCircular(formData: FormData) {
  const context = await requireContext();
  if (context.role === "parent") back("/circulars", "error", "Parents cannot post circulars.");

  const parsed = circularSchema.safeParse({
    title: formData.get("title"),
    body: formData.get("body"),
    audience: formData.get("audience") ?? "all",
    batchId: formData.get("batchId") ?? "",
  });
  if (!parsed.success) back("/circulars", "error", parsed.error.issues[0]?.message ?? "Check the circular.");

  const db = getDb();
  if (parsed.data.audience === "batch") {
    if (!parsed.data.batchId) back("/circulars", "error", "Choose a batch for a batch circular.");
    const [batch] = await db
      .select({ id: batches.id })
      .from(batches)
      .where(
        and(
          eq(batches.id, parsed.data.batchId),
          eq(batches.organisationId, context.organisation.id),
        ),
      )
      .limit(1);
    if (!batch) back("/circulars", "error", "Batch not found.");
    if (context.role === "teacher") {
      const assigned = await hasTeacherBatch(
        db,
        context.organisation.id,
        context.membership.id,
        parsed.data.batchId,
      );
      if (!assigned) back("/circulars", "error", "You are not assigned to that batch.");
    }
  } else if (context.role === "teacher") {
    back("/circulars", "error", "Teachers can post batch notices only.");
  }

  const circularId = newId();
  try {
    await db.insert(circulars).values({
      id: circularId,
      organisationId: context.organisation.id,
      title: parsed.data.title,
      body: parsed.data.body,
      audience: parsed.data.audience,
      batchId: parsed.data.audience === "batch" ? parsed.data.batchId : null,
      createdBy: context.membership.id,
    });
  } catch (error) {
    console.error("Create circular failed", error instanceof Error ? error.message : "unknown");
    back("/circulars", "error", "Could not publish the circular.");
  }

  const file = formData.get("file");
  if (file instanceof File && file.size > 0) {
    const result = await saveAttachment({
      organisationId: context.organisation.id,
      file,
      membershipId: context.membership.id,
      circularId,
    });
    if (!result.ok) {
      await db.delete(circulars).where(eq(circulars.id, circularId));
      back("/circulars", "error", result.error);
    }
  }

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "circular.published",
    entity: "circular",
    entityId: circularId,
    summary: `Circular published: ${parsed.data.title}.`,
  });

  revalidatePath("/circulars");
  redirect("/circulars?ok=Circular%20published.");
}

export async function deleteCircular(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/circulars", "error", "Only an Owner / Principal can remove circulars.");
  const circularId = String(formData.get("circularId") ?? "");
  const db = getDb();
  await db
    .delete(circulars)
    .where(
      and(eq(circulars.id, circularId), eq(circulars.organisationId, context.organisation.id)),
    );
  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "circular.deleted",
    entity: "circular",
    entityId: circularId,
    summary: "Circular removed.",
  });
  redirect("/circulars?ok=Circular%20removed.");
}
