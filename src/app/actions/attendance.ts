"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hasTeacherBatch } from "@/lib/access";
import { getDb } from "@/lib/db";
import {
  attendanceRecords,
  attendanceRegisters,
  auditEvents,
  students,
} from "@/lib/db/schema";
import { todayISO } from "@/lib/format";
import { newId } from "@/lib/ids";
import { requireContext } from "@/lib/session";

const statusSchema = z.enum(["present", "absent", "late", "unmarked"]);

const sheetSchema = z.object({
  batchId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  intent: z.enum(["draft", "finalise", "edit"]),
  reason: z.string().trim().max(300).optional().default(""),
  statuses: z.string().min(2),
});

function back(path: string, key: "error" | "ok", message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(message)}`);
}

export async function saveAttendance(formData: FormData) {
  const context = await requireContext();
  if (context.role === "parent") back("/attendance", "error", "Parents cannot change attendance.");

  const parsed = sheetSchema.safeParse({
    batchId: formData.get("batchId"),
    date: formData.get("date"),
    intent: formData.get("intent"),
    reason: formData.get("reason") ?? "",
    statuses: formData.get("statuses"),
  });
  if (!parsed.success) back("/attendance", "error", "Could not read the attendance sheet.");

  const { batchId, date, intent, reason } = parsed.data;
  if (date > todayISO()) back(`/attendance/${batchId}?date=${date}`, "error", "You cannot mark future attendance.");
  if (intent === "edit" && reason.length < 3) {
    back(
      `/attendance/${batchId}?date=${date}`,
      "error",
      "A reason is required to change a finalised register.",
    );
  }

  let raw: unknown;
  try {
    raw = JSON.parse(parsed.data.statuses);
  } catch {
    back(`/attendance/${batchId}?date=${date}`, "error", "Could not read the attendance data.");
  }
  const statuses = z
    .array(z.object({ studentId: z.string().min(1), status: statusSchema }))
    .safeParse(raw);
  if (!statuses.success) back(`/attendance/${batchId}?date=${date}`, "error", "Invalid attendance values.");

  const db = getDb();
  if (context.role === "teacher") {
    const assigned = await hasTeacherBatch(db, context.organisation.id, context.membership.id, batchId);
    if (!assigned) back("/attendance", "error", "That batch is not assigned to you.");
  }

  const { enrolments } = await import("@/lib/db/schema");
  const rosterRows = await db
    .select({ id: students.id, uid: students.uid })
    .from(enrolments)
    .innerJoin(students, eq(students.id, enrolments.studentId))
    .where(
      and(
        eq(enrolments.organisationId, context.organisation.id),
        eq(enrolments.batchId, batchId),
        eq(enrolments.active, true),
      ),
    );
  if (rosterRows.length === 0) back(`/attendance/${batchId}`, "error", "This batch has no active students.");
  const rosterMap = new Map(rosterRows.map((row) => [row.id, row.uid]));

  const statusMap = new Map<string, "present" | "absent" | "late" | "unmarked">();
  for (const item of statuses.data) {
    if (!rosterMap.has(item.studentId)) {
      back(`/attendance/${batchId}`, "error", "Attendance included a student outside this batch.");
    }
    statusMap.set(item.studentId, item.status);
  }
  const fallbackStatus =
    context.organisation.attendanceDefault === "unmarked" ? "unmarked" : "present";
  for (const student of rosterRows) {
    if (!statusMap.has(student.id)) statusMap.set(student.id, fallbackStatus);
  }
  if (intent !== "draft" && [...statusMap.values()].includes("unmarked")) {
    back(
      `/attendance/${batchId}?date=${date}`,
      "error",
      "Mark every student before finalising the register.",
    );
  }

  const existingRows = await db
    .select()
    .from(attendanceRegisters)
    .where(
      and(
        eq(attendanceRegisters.organisationId, context.organisation.id),
        eq(attendanceRegisters.batchId, batchId),
        eq(attendanceRegisters.date, date),
      ),
    )
    .limit(1);
  const existing = existingRows[0];

  if (existing?.status === "finalised" && intent !== "edit") {
    back(`/attendance/${batchId}?date=${date}`, "error", "This register is finalised. Use the edit flow with a reason.");
  }
  if (intent === "edit" && existing?.status !== "finalised") {
    back(`/attendance/${batchId}?date=${date}`, "error", "Only a finalised register needs an edit reason.");
  }

  const registerId = existing?.id ?? newId();
  const existingRecords = existing
    ? await db
        .select()
        .from(attendanceRecords)
        .where(eq(attendanceRecords.registerId, registerId))
    : [];
  const oldMap = new Map(existingRecords.map((record) => [record.studentId, record.status]));

  try {
    await db.transaction(async (tx) => {
      if (!existing) {
        await tx.insert(attendanceRegisters).values({
          id: registerId,
          organisationId: context.organisation.id,
          batchId,
          date,
          status: "draft",
          createdBy: context.membership.id,
        });
      }

      for (const [studentId, status] of statusMap) {
        await tx
          .insert(attendanceRecords)
          .values({
            id: newId(),
            organisationId: context.organisation.id,
            registerId,
            studentId,
            status,
          })
          .onConflictDoUpdate({
            target: [attendanceRecords.registerId, attendanceRecords.studentId],
            set: { status, updatedAt: new Date() },
          });
      }

      if (intent === "draft") {
        await tx
          .update(attendanceRegisters)
          .set({ status: "draft" })
          .where(eq(attendanceRegisters.id, registerId));
      }

      if (intent === "finalise") {
        await tx
          .update(attendanceRegisters)
          .set({
            status: "finalised",
            finalisedBy: context.membership.id,
            finalisedAt: new Date(),
          })
          .where(eq(attendanceRegisters.id, registerId));

        const counts = { present: 0, absent: 0, late: 0, unmarked: 0 };
        for (const status of statusMap.values()) counts[status] += 1;
        await tx.insert(auditEvents).values({
          id: newId(),
          organisationId: context.organisation.id,
          actorUserId: context.user.id,
          action: "attendance.finalised",
          entity: "attendance_register",
          entityId: registerId,
          summary: `Attendance finalised for ${date}: ${counts.present} present, ${counts.absent} absent, ${counts.late} late.`,
        });
      }

      if (intent === "edit") {
        const changes: Array<{ studentId: string; from: string; to: string }> = [];
        for (const [studentId, status] of statusMap) {
          const old = oldMap.get(studentId);
          if (old && old !== status) changes.push({ studentId, from: old, to: status });
        }
        if (changes.length > 0) {
          await tx.insert(auditEvents).values(
            changes.map((change) => ({
              id: newId(),
              organisationId: context.organisation.id,
              actorUserId: context.user.id,
              action: "attendance.edited",
              entity: "attendance_record",
              entityId: registerId,
              summary: `${rosterMap.get(change.studentId) ?? "Student"}: ${change.from} → ${change.to}. Reason: ${reason}`,
            })),
          );
        }
      }
    });
  } catch (error) {
    console.error("Save attendance failed", error instanceof Error ? error.message : "unknown");
    back(`/attendance/${batchId}?date=${date}`, "error", "Could not save attendance. Try again.");
  }

  revalidatePath("/dashboard");
  revalidatePath("/attendance");
  revalidatePath(`/attendance/${batchId}`);

  const message =
    intent === "finalise"
      ? "Attendance finalised."
      : intent === "edit"
        ? "Finalised attendance updated and audited."
        : "Draft saved.";
  redirect(`/attendance/${batchId}?date=${date}&ok=${encodeURIComponent(message)}`);
}
