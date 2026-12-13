"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hasTeacherSubject } from "@/lib/access";
import { recordAudit } from "@/lib/audit";
import { getActiveSession } from "@/lib/academics";
import { getDb } from "@/lib/db";
import {
  academicSessions,
  batches,
  enrolments,
  examSubjects,
  exams,
  marks,
  subjects,
} from "@/lib/db/schema";
import { newId } from "@/lib/ids";
import { requireContext } from "@/lib/session";

function back(path: string, key: "error" | "ok", message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(message)}`);
}

export async function createExam(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/exams", "error", "Only an Owner / Principal can create an exam.");

  const batchId = String(formData.get("batchId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const sessionId = String(formData.get("sessionId") ?? "");
  if (name.length < 1 || name.length > 80) back("/exams", "error", "Enter an exam name.");

  const db = getDb();
  const [batch] = await db
    .select({ id: batches.id, sessionId: batches.academicSessionId })
    .from(batches)
    .where(and(eq(batches.id, batchId), eq(batches.organisationId, context.organisation.id)))
    .limit(1);
  if (!batch) back("/exams", "error", "Choose a valid batch.");

  const active = await getActiveSession(context.organisation.id);
  const finalSession = sessionId || active?.id || batch.sessionId;
  const [session] = await db
    .select({ id: academicSessions.id })
    .from(academicSessions)
    .where(
      and(
        eq(academicSessions.id, finalSession),
        eq(academicSessions.organisationId, context.organisation.id),
      ),
    )
    .limit(1);
  if (!session) back("/exams", "error", "Choose a valid academic session.");

  const existing = await db
    .select({ id: exams.id })
    .from(exams)
    .where(
      and(
        eq(exams.organisationId, context.organisation.id),
        eq(exams.batchId, batchId),
        eq(exams.name, name),
      ),
    )
    .limit(1);
  if (existing.length > 0) back("/exams", "error", "This exam already exists for that batch.");

  const examId = newId();
  await db.insert(exams).values({
    id: examId,
    organisationId: context.organisation.id,
    batchId,
    academicSessionId: finalSession,
    name,
  });

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "exam.created",
    entity: "exam",
    entityId: examId,
    summary: `Exam ${name} created.`,
  });
  redirect(`/exams/${examId}?ok=Exam%20created.`);
}

export async function addExamSubject(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/exams", "error", "Only an Owner / Principal can add exam subjects.");

  const examId = String(formData.get("examId") ?? "");
  const subjectId = String(formData.get("subjectId") ?? "");
  const maxMarks = Number(formData.get("maxMarks") ?? 100);
  const passMarks = Number(formData.get("passMarks") ?? 35);
  if (!Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 1000) {
    back(`/exams/${examId}`, "error", "Max marks must be between 1 and 1000.");
  }
  if (!Number.isInteger(passMarks) || passMarks < 0 || passMarks > maxMarks) {
    back(`/exams/${examId}`, "error", "Pass marks must be between 0 and max marks.");
  }

  const db = getDb();
  const [exam] = await db
    .select({ id: exams.id })
    .from(exams)
    .where(and(eq(exams.id, examId), eq(exams.organisationId, context.organisation.id)))
    .limit(1);
  const [subject] = await db
    .select({ id: subjects.id })
    .from(subjects)
    .where(and(eq(subjects.id, subjectId), eq(subjects.organisationId, context.organisation.id)))
    .limit(1);
  if (!exam || !subject) back(`/exams/${examId}`, "error", "Choose a valid subject.");

  try {
    await db.insert(examSubjects).values({
      id: newId(),
      organisationId: context.organisation.id,
      examId,
      subjectId,
      maxMarks,
      passMarks,
    });
  } catch {
    back(`/exams/${examId}`, "error", "That subject is already in this exam.");
  }

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "exam.subject_added",
    entity: "exam",
    entityId: examId,
    summary: "Subject added to exam.",
  });
  redirect(`/exams/${examId}?ok=Subject%20added.`);
}

export async function enterMarks(formData: FormData) {
  const context = await requireContext();
  if (context.role === "parent") back("/exams", "error", "Parents cannot enter marks.");

  const examSubjectId = String(formData.get("examSubjectId") ?? "");
  const db = getDb();

  const [row] = await db
    .select({
      examSubject: examSubjects,
      exam: exams,
    })
    .from(examSubjects)
    .innerJoin(exams, eq(exams.id, examSubjects.examId))
    .where(
      and(
        eq(examSubjects.id, examSubjectId),
        eq(examSubjects.organisationId, context.organisation.id),
      ),
    )
    .limit(1);
  if (!row) back("/exams", "error", "Exam subject not found.");
  if (row.exam.published) back(`/exams/${row.exam.id}`, "error", "Unpublish the exam before changing marks.");

  if (context.role === "teacher") {
    const allowed = await hasTeacherSubject(
      db,
      context.organisation.id,
      context.membership.id,
      row.exam.batchId,
      row.examSubject.subjectId,
    );
    if (!allowed) back("/exams", "error", "You are not assigned to this exam subject.");
  }

  const roster = await db
    .select({ studentId: enrolments.studentId })
    .from(enrolments)
    .where(
      and(
        eq(enrolments.organisationId, context.organisation.id),
        eq(enrolments.batchId, row.exam.batchId),
        eq(enrolments.active, true),
      ),
    );
  const rosterIds = new Set(roster.map((item) => item.studentId));

  const entries: Array<{ studentId: string; value: number }> = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("mark_")) continue;
    const studentId = key.slice(5);
    if (!rosterIds.has(studentId)) continue;
    const raw = String(value).trim();
    if (!raw) continue;
    const numeric = Number(raw);
    if (!Number.isFinite(numeric) || numeric < 0 || numeric > row.examSubject.maxMarks) {
      back(`/exams/${row.exam.id}`, "error", `Marks must be between 0 and ${row.examSubject.maxMarks}.`);
    }
    entries.push({ studentId, value: Math.round(numeric) });
  }
  if (entries.length === 0) back(`/exams/${row.exam.id}`, "error", "Enter at least one mark.");

  try {
    await db.transaction(async (tx) => {
      for (const entry of entries) {
        await tx
          .insert(marks)
          .values({
            id: newId(),
            organisationId: context.organisation.id,
            examSubjectId,
            studentId: entry.studentId,
            marks: entry.value,
            enteredBy: context.membership.id,
          })
          .onConflictDoUpdate({
            target: [marks.examSubjectId, marks.studentId],
            set: { marks: entry.value, enteredBy: context.membership.id, updatedAt: new Date() },
          });
      }
    });
  } catch (error) {
    console.error("Enter marks failed", error instanceof Error ? error.message : "unknown");
    back(`/exams/${row.exam.id}`, "error", "Could not save the marks.");
  }

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "marks.entered",
    entity: "exam",
    entityId: row.exam.id,
    summary: `Marks entered for ${entries.length} students.`,
  });

  revalidatePath(`/exams/${row.exam.id}`);
  redirect(`/exams/${row.exam.id}?ok=Marks%20saved.`);
}

export async function toggleExamPublished(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/exams", "error", "Only an Owner / Principal can publish results.");
  const examId = String(formData.get("examId") ?? "");
  const publish = formData.get("publish") === "true";

  const db = getDb();
  const [exam] = await db
    .select()
    .from(exams)
    .where(and(eq(exams.id, examId), eq(exams.organisationId, context.organisation.id)))
    .limit(1);
  if (!exam) back("/exams", "error", "Exam not found.");

  await db.update(exams).set({ published: publish }).where(eq(exams.id, examId));
  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: publish ? "exam.published" : "exam.unpublished",
    entity: "exam",
    entityId: examId,
    summary: `${exam.name} ${publish ? "published to parents" : "hidden from parents"}.`,
  });
  redirect(`/exams/${examId}?ok=${encodeURIComponent(publish ? "Results published." : "Results hidden.")}`);
}

export async function deleteExamSubject(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/exams", "error", "Only an Owner / Principal can remove exam subjects.");
  const examSubjectId = String(formData.get("examSubjectId") ?? "");
  const examId = String(formData.get("examId") ?? "");
  const db = getDb();
  await db
    .delete(examSubjects)
    .where(
      and(
        eq(examSubjects.id, examSubjectId),
        eq(examSubjects.organisationId, context.organisation.id),
      ),
    );
  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "exam.subject_removed",
    entity: "exam",
    entityId: examId,
    summary: "Exam subject removed with its marks.",
  });
  redirect(`/exams/${examId}?ok=Subject%20removed.`);
}


