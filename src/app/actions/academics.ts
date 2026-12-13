"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { recordAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";
import {
  academicSessions,
  batches,
  courses,
  memberships,
  subjects,
  teacherAssignments,
} from "@/lib/db/schema";
import { newId } from "@/lib/ids";
import { requireContext } from "@/lib/session";

function back(path: string, key: "error" | "ok", message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(message)}`);
}

function requireOwner(context: Awaited<ReturnType<typeof requireContext>>, path: string) {
  if (context.role !== "owner") back(path, "error", "Only an Owner / Principal can do this.");
}

export async function createBatch(formData: FormData) {
  const context = await requireContext();
  requireOwner(context, "/batches");
  const name = String(formData.get("name") ?? "").trim();
  const section = String(formData.get("section") ?? "").trim();
  const room = String(formData.get("room") ?? "").trim();
  const sessionId = String(formData.get("sessionId") ?? "");
  const courseName = String(formData.get("courseName") ?? "").trim();

  if (name.length < 1 || name.length > 60) back("/batches", "error", "Enter a batch name.");
  if (!sessionId) back("/batches", "error", "Choose an academic session.");

  const db = getDb();
  const sessionRows = await db
    .select()
    .from(academicSessions)
    .where(
      and(
        eq(academicSessions.id, sessionId),
        eq(academicSessions.organisationId, context.organisation.id),
      ),
    )
    .limit(1);
  if (sessionRows.length === 0) back("/batches", "error", "Academic session not found.");

  const batchId = newId();
  try {
    await db.transaction(async (tx) => {
      let courseId: string | null = null;
      if (courseName) {
        const existing = await tx
          .select({ id: courses.id })
          .from(courses)
          .where(
            and(
              eq(courses.organisationId, context.organisation.id),
              eq(courses.name, courseName),
            ),
          )
          .limit(1);
        if (existing[0]) {
          courseId = existing[0].id;
        } else {
          courseId = newId();
          await tx.insert(courses).values({
            id: courseId,
            organisationId: context.organisation.id,
            name: courseName,
          });
        }
      }

      await tx.insert(batches).values({
        id: batchId,
        organisationId: context.organisation.id,
        courseId,
        academicSessionId: sessionId,
        name,
        section: section || null,
        room: room || null,
      });
    });
  } catch (error) {
    console.error("Create batch failed", error instanceof Error ? error.message : "unknown");
    back("/batches", "error", "Could not create the batch. A batch with this name may already exist.");
  }

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "batch.created",
    entity: "batch",
    entityId: batchId,
    summary: `Batch ${name} created.`,
  });
  redirect(`/batches/${batchId}?ok=Batch%20created.`);
}

export async function createSubject(formData: FormData) {
  const context = await requireContext();
  requireOwner(context, "/batches");
  const name = String(formData.get("name") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  if (name.length < 1 || name.length > 60) back("/batches", "error", "Enter a subject name.");

  const db = getDb();
  try {
    await db.insert(subjects).values({
      id: newId(),
      organisationId: context.organisation.id,
      name,
      code: code || null,
    });
  } catch (error) {
    console.error("Create subject failed", error instanceof Error ? error.message : "unknown");
    back("/batches", "error", "Could not add the subject. It may already exist.");
  }

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "subject.created",
    entity: "subject",
    summary: `Subject ${name} created.`,
  });
  redirect("/batches?ok=Subject%20added.");
}

export async function assignTeacher(formData: FormData) {
  const context = await requireContext();
  requireOwner(context, "/batches");
  const batchId = String(formData.get("batchId") ?? "");
  const subjectId = String(formData.get("subjectId") ?? "");
  const membershipId = String(formData.get("membershipId") ?? "");
  if (!batchId || !subjectId || !membershipId) back(`/batches/${batchId}`, "error", "Choose a teacher and subject.");

  const db = getDb();
  const [batchRow] = await db
    .select({ id: batches.id })
    .from(batches)
    .where(and(eq(batches.id, batchId), eq(batches.organisationId, context.organisation.id)))
    .limit(1);
  const [subjectRow] = await db
    .select({ id: subjects.id })
    .from(subjects)
    .where(and(eq(subjects.id, subjectId), eq(subjects.organisationId, context.organisation.id)))
    .limit(1);
  const [staffRow] = await db
    .select({ id: memberships.id, role: memberships.role })
    .from(memberships)
    .where(
      and(
        eq(memberships.id, membershipId),
        eq(memberships.organisationId, context.organisation.id),
        eq(memberships.active, true),
      ),
    )
    .limit(1);
  if (!batchRow || !subjectRow || !staffRow || staffRow.role === "parent") {
    back(`/batches/${batchId}`, "error", "Choose a valid teacher and subject.");
  }

  try {
    await db.insert(teacherAssignments).values({
      id: newId(),
      organisationId: context.organisation.id,
      membershipId,
      batchId,
      subjectId,
    });
  } catch (error) {
    console.error("Assign teacher failed", error instanceof Error ? error.message : "unknown");
    back(`/batches/${batchId}`, "error", "That teacher is already assigned to this subject.");
  }

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "teacher.assigned",
    entity: "batch",
    entityId: batchId,
    summary: "Teacher assigned to a batch subject.",
  });
  redirect(`/batches/${batchId}?ok=Teacher%20assigned.`);
}

export async function removeAssignment(formData: FormData) {
  const context = await requireContext();
  requireOwner(context, "/batches");
  const assignmentId = String(formData.get("assignmentId") ?? "");
  const batchId = String(formData.get("batchId") ?? "");
  const db = getDb();
  await db
    .delete(teacherAssignments)
    .where(
      and(
        eq(teacherAssignments.id, assignmentId),
        eq(teacherAssignments.organisationId, context.organisation.id),
      ),
    );
  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "teacher.unassigned",
    entity: "batch",
    entityId: batchId,
    summary: "Teacher assignment removed.",
  });
  redirect(`/batches/${batchId}?ok=Assignment%20removed.`);
}

export async function createAcademicSession(formData: FormData) {
  const context = await requireContext();
  requireOwner(context, "/settings");
  const name = String(formData.get("name") ?? "").trim();
  const startDate = String(formData.get("startDate") ?? "");
  const endDate = String(formData.get("endDate") ?? "");
  if (name.length < 4 || name.length > 40) back("/settings", "error", "Enter a session name.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    back("/settings", "error", "Choose valid session dates.");
  }
  if (endDate <= startDate) back("/settings", "error", "End date must be after the start date.");

  const db = getDb();
  try {
    await db.insert(academicSessions).values({
      id: newId(),
      organisationId: context.organisation.id,
      name,
      startDate,
      endDate,
      isActive: false,
    });
  } catch {
    back("/settings", "error", "Could not add the session. The name may already exist.");
  }
  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "session.created",
    entity: "academic_session",
    summary: `Academic session ${name} created.`,
  });
  redirect("/settings?ok=Session%20created.");
}

export async function activateAcademicSession(formData: FormData) {
  const context = await requireContext();
  requireOwner(context, "/settings");
  const sessionId = String(formData.get("sessionId") ?? "");
  const db = getDb();
  const rows = await db
    .select({ id: academicSessions.id })
    .from(academicSessions)
    .where(
      and(
        eq(academicSessions.id, sessionId),
        eq(academicSessions.organisationId, context.organisation.id),
      ),
    )
    .limit(1);
  if (rows.length === 0) back("/settings", "error", "Session not found.");

  await db.transaction(async (tx) => {
    await tx
      .update(academicSessions)
      .set({ isActive: false })
      .where(eq(academicSessions.organisationId, context.organisation.id));
    await tx.update(academicSessions).set({ isActive: true }).where(eq(academicSessions.id, sessionId));
  });

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "session.activated",
    entity: "academic_session",
    entityId: sessionId,
    summary: "Active academic session changed.",
  });
  redirect("/settings?ok=Active%20session%20updated.");
}
