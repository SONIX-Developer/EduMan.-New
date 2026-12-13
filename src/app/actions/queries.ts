"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hasTeacherBatch, parentHasChild } from "@/lib/access";
import { recordAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { enrolments, queries, queryReplies } from "@/lib/db/schema";
import { newId } from "@/lib/ids";
import { requireContext } from "@/lib/session";

function back(path: string, key: "error" | "ok", message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(message)}`);
}

export async function createQuery(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "parent") back("/queries", "error", "Only a parent can start a query.");

  const studentId = String(formData.get("studentId") ?? "");
  const subject = String(formData.get("subject") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  if (subject.length < 2 || subject.length > 120) back("/queries", "error", "Enter a short subject.");
  if (message.length < 5 || message.length > 2000) back("/queries", "error", "Write your query (5–2000 characters).");

  const db = getDb();
  const linked = await parentHasChild(db, context.organisation.id, context.membership.id, studentId);
  if (!linked) back("/queries", "error", "You are not linked to that child.");

  const enrolmentRows = await db
    .select({ batchId: enrolments.batchId })
    .from(enrolments)
    .where(
      and(
        eq(enrolments.organisationId, context.organisation.id),
        eq(enrolments.studentId, studentId),
        eq(enrolments.active, true),
      ),
    )
    .limit(1);

  const queryId = newId();
  await db.insert(queries).values({
    id: queryId,
    organisationId: context.organisation.id,
    studentId,
    batchId: enrolmentRows[0]?.batchId ?? null,
    parentMembershipId: context.membership.id,
    subject,
    message,
    status: "open",
  });

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "query.created",
    entity: "query",
    entityId: queryId,
    summary: "Parent raised a query.",
  });

  revalidatePath("/queries");
  redirect(`/queries/${queryId}?ok=${encodeURIComponent("Query sent.")}`);
}

export async function replyToQuery(formData: FormData) {
  const context = await requireContext();
  const queryId = String(formData.get("queryId") ?? "");
  const message = String(formData.get("message") ?? "").trim();
  if (message.length < 1 || message.length > 2000) back(`/queries/${queryId}`, "error", "Write a reply.");

  const db = getDb();
  const [query] = await db
    .select()
    .from(queries)
    .where(and(eq(queries.id, queryId), eq(queries.organisationId, context.organisation.id)))
    .limit(1);
  if (!query) back("/queries", "error", "Query not found.");
  if (query.status === "closed") back(`/queries/${queryId}`, "error", "This query is closed.");

  if (context.role === "parent") {
    if (query.parentMembershipId !== context.membership.id) {
      back("/queries", "error", "You can only reply to your own query.");
    }
  } else if (context.role === "teacher") {
    if (!query.batchId) back("/queries", "error", "This query is not assigned to a batch.");
    const assigned = await hasTeacherBatch(db, context.organisation.id, context.membership.id, query.batchId);
    if (!assigned) back("/queries", "error", "This query is not in one of your batches.");
  }

  await db.insert(queryReplies).values({
    id: newId(),
    organisationId: context.organisation.id,
    queryId,
    message,
    authorMembershipId: context.membership.id,
  });

  if (context.role !== "parent") {
    await db.update(queries).set({ status: "answered" }).where(eq(queries.id, queryId));
  }

  revalidatePath(`/queries/${queryId}`);
  redirect(`/queries/${queryId}?ok=Reply%20sent.`);
}

export async function closeQuery(formData: FormData) {
  const context = await requireContext();
  const queryId = String(formData.get("queryId") ?? "");
  const db = getDb();
  const [query] = await db
    .select()
    .from(queries)
    .where(and(eq(queries.id, queryId), eq(queries.organisationId, context.organisation.id)))
    .limit(1);
  if (!query) back("/queries", "error", "Query not found.");

  if (context.role === "parent" && query.parentMembershipId !== context.membership.id) {
    back("/queries", "error", "You can only close your own query.");
  }
  if (context.role === "teacher") {
    if (!query.batchId) back("/queries", "error", "This query is not assigned to you.");
    const assigned = await hasTeacherBatch(db, context.organisation.id, context.membership.id, query.batchId);
    if (!assigned) back("/queries", "error", "This query is not in one of your batches.");
  }

  await db.update(queries).set({ status: "closed" }).where(eq(queries.id, queryId));
  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "query.closed",
    entity: "query",
    entityId: queryId,
    summary: "Query closed.",
  });
  redirect(`/queries/${queryId}?ok=Query%20closed.`);
}
