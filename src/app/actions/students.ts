"use server";

import { and, eq, gte } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { getActiveSession } from "@/lib/academics";
import { assertBatchInOrg, parentHasChild, teacherStudents } from "@/lib/access";
import { getDb } from "@/lib/db";
import {
  correctionRequests,
  enrolments,
  invitations,
  parentStudentLinks,
  students,
} from "@/lib/db/schema";
import { sendInvitationEmail } from "@/lib/email";
import { nextStudentUid, newId, newToken } from "@/lib/ids";
import { canManageLinks, canManageStudents, canMarkAttendance } from "@/lib/permissions";
import { requireContext } from "@/lib/session";

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .default("");

const studentSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required.").max(60),
  lastName: z.string().trim().min(1, "Last name is required.").max(60),
  admissionNo: optional(40),
  rollNo: optional(24),
  dateOfBirth: z.string().trim().regex(/^$|^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.").optional().default(""),
  gender: z.enum(["", "male", "female", "other"]).optional().default(""),
  address: optional(300),
  guardianPhone: z.string().trim().regex(/^$|^[0-9+\-\s()]{6,20}$/, "Enter a valid phone.").optional().default(""),
  guardianEmail: z.string().trim().min(1, "Guardian email is required for parent links.").email("Enter a valid guardian email.").max(160),
  status: z.enum(["active", "inactive", "alumni"]).default("active"),
  apaarId: optional(30),
  penId: optional(30),
  batchId: z.string().trim().optional().default(""),
});

function back(path: string, key: "error" | "ok", message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(message)}`);
}

function parseStudent(formData: FormData) {
  return studentSchema.safeParse({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    admissionNo: formData.get("admissionNo") ?? "",
    rollNo: formData.get("rollNo") ?? "",
    dateOfBirth: formData.get("dateOfBirth") ?? "",
    gender: formData.get("gender") ?? "",
    address: formData.get("address") ?? "",
    guardianPhone: formData.get("guardianPhone") ?? "",
    guardianEmail: formData.get("guardianEmail") ?? "",
    status: formData.get("status") ?? "active",
    apaarId: formData.get("apaarId") ?? "",
    penId: formData.get("penId") ?? "",
    batchId: formData.get("batchId") ?? "",
  });
}

export async function createStudent(formData: FormData) {
  const context = await requireContext();
  if (!canManageStudents(context.membership)) {
    back("/students", "error", "You are not allowed to add students.");
  }

  const parsed = parseStudent(formData);
  if (!parsed.success) back("/students/new", "error", parsed.error.issues[0]?.message ?? "Check the form.");

  const db = getDb();
  const session = await getActiveSession(context.organisation.id);
  if (!session) back("/students/new", "error", "Create an academic session first.");

  // Idempotency: a double submit must not add the same child twice.
  const [duplicate] = await db
    .select({ id: students.id, uid: students.uid })
    .from(students)
    .where(
      and(
        eq(students.organisationId, context.organisation.id),
        eq(students.firstName, parsed.data.firstName),
        eq(students.lastName, parsed.data.lastName),
        eq(students.guardianEmail, parsed.data.guardianEmail),
        gte(students.createdAt, new Date(Date.now() - 5 * 60 * 1000)),
      ),
    )
    .limit(1);
  if (duplicate) {
    redirect(`/students/${duplicate.id}?ok=${encodeURIComponent(`Student ${duplicate.uid} was already added.`)}`);
  }

  const studentId = newId();
  let uid = "";

  try {
    if (parsed.data.batchId) {
      await assertBatchInOrg(db, context.organisation.id, parsed.data.batchId);
    }

    await db.transaction(async (tx) => {
      uid = await nextStudentUid(context.organisation.id, tx);
      await tx.insert(students).values({
        id: studentId,
        organisationId: context.organisation.id,
        uid,
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        admissionNo: parsed.data.admissionNo || null,
        rollNo: parsed.data.rollNo || null,
        dateOfBirth: parsed.data.dateOfBirth || null,
        gender: parsed.data.gender || null,
        address: parsed.data.address || null,
        guardianPhone: parsed.data.guardianPhone || null,
        guardianEmail: parsed.data.guardianEmail,
        status: parsed.data.status,
        apaarId: parsed.data.apaarId || null,
        penId: parsed.data.penId || null,
      });

      if (parsed.data.batchId) {
        await tx.insert(enrolments).values({
          id: newId(),
          organisationId: context.organisation.id,
          studentId,
          batchId: parsed.data.batchId,
          academicSessionId: session.id,
          rollNo: parsed.data.rollNo || null,
          active: true,
        });
      }
    });
  } catch (error) {
    console.error("Create student failed", error instanceof Error ? error.message : "unknown");
    back("/students/new", "error", "Could not save the student. Try again.");
  }

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "student.created",
    entity: "student",
    entityId: studentId,
    summary: `Student ${uid} added.`,
  });

  redirect(`/students/${studentId}?ok=${encodeURIComponent(`Student ${uid} added.`)}`);
}

export async function updateStudent(formData: FormData) {
  const context = await requireContext();
  const studentId = String(formData.get("studentId") ?? "");
  if (!canManageStudents(context.membership)) {
    back(`/students/${studentId}`, "error", "You are not allowed to edit students.");
  }

  const parsed = parseStudent(formData);
  if (!parsed.success) back(`/students/${studentId}`, "error", parsed.error.issues[0]?.message ?? "Check the form.");

  const db = getDb();
  const existing = await db
    .select()
    .from(students)
    .where(and(eq(students.id, studentId), eq(students.organisationId, context.organisation.id)))
    .limit(1);
  if (existing.length === 0) back("/students", "error", "Student not found.");

  if (context.role === "teacher") {
    const allowed = await teacherStudents(db, context.organisation.id, context.membership.id);
    if (!allowed.includes(studentId)) {
      back("/students", "error", "That student is not in one of your assigned batches.");
    }
  }

  if (parsed.data.batchId) {
    await assertBatchInOrg(db, context.organisation.id, parsed.data.batchId);
  }

  const session = await getActiveSession(context.organisation.id);

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(students)
        .set({
          firstName: parsed.data.firstName,
          lastName: parsed.data.lastName,
          admissionNo: parsed.data.admissionNo || null,
          rollNo: parsed.data.rollNo || null,
          dateOfBirth: parsed.data.dateOfBirth || null,
          gender: parsed.data.gender || null,
          address: parsed.data.address || null,
          guardianPhone: parsed.data.guardianPhone || null,
          guardianEmail: parsed.data.guardianEmail,
          status: parsed.data.status,
          apaarId: parsed.data.apaarId || null,
          penId: parsed.data.penId || null,
          updatedAt: new Date(),
        })
        .where(and(eq(students.id, studentId), eq(students.organisationId, context.organisation.id)));

      if (session) {
        await tx
          .update(enrolments)
          .set({ active: false })
          .where(
            and(
              eq(enrolments.studentId, studentId),
              eq(enrolments.organisationId, context.organisation.id),
              eq(enrolments.academicSessionId, session.id),
            ),
          );

        if (parsed.data.batchId) {
          const existingEnrolment = await tx
            .select({ id: enrolments.id })
            .from(enrolments)
            .where(
              and(
                eq(enrolments.studentId, studentId),
                eq(enrolments.batchId, parsed.data.batchId),
                eq(enrolments.academicSessionId, session.id),
              ),
            )
            .limit(1);

          if (existingEnrolment[0]) {
            await tx
              .update(enrolments)
              .set({ active: true, rollNo: parsed.data.rollNo || null })
              .where(eq(enrolments.id, existingEnrolment[0].id));
          } else {
            await tx.insert(enrolments).values({
              id: newId(),
              organisationId: context.organisation.id,
              studentId,
              batchId: parsed.data.batchId,
              academicSessionId: session.id,
              rollNo: parsed.data.rollNo || null,
              active: true,
            });
          }
        }
      }
    });
  } catch (error) {
    console.error("Update student failed", error instanceof Error ? error.message : "unknown");
    back(`/students/${studentId}`, "error", "Could not save the changes. Try again.");
  }

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "student.updated",
    entity: "student",
    entityId: studentId,
    summary: `Student ${existing[0].uid} profile updated.`,
  });

  redirect(`/students/${studentId}?ok=${encodeURIComponent("Student updated.")}`);
}

const importRowSchema = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  admissionNo: optional(40),
  rollNo: optional(24),
  dateOfBirth: z.string().trim().regex(/^$|^\d{4}-\d{2}-\d{2}$/).optional().default(""),
  gender: z.enum(["", "male", "female", "other"]).optional().default(""),
  guardianPhone: optional(20),
  guardianEmail: z.string().trim().email().max(160),
  batchId: z.string().trim().optional().default(""),
});

export async function importStudents(formData: FormData) {
  const context = await requireContext();
  if (!canManageStudents(context.membership)) {
    back("/students/import", "error", "You are not allowed to import students.");
  }

  let rows: unknown;
  try {
    rows = JSON.parse(String(formData.get("rows") ?? "[]"));
  } catch {
    back("/students/import", "error", "Could not read the import data.");
  }

  if (!Array.isArray(rows) || rows.length === 0) back("/students/import", "error", "Add at least one row.");
  if (rows.length > 300) back("/students/import", "error", "Import at most 300 students at a time.");

  const db = getDb();
  const session = await getActiveSession(context.organisation.id);
  if (!session) back("/students/import", "error", "Create an academic session first.");

  const valid: Array<z.infer<typeof importRowSchema>> = [];
  const errors: string[] = [];
  rows.forEach((row, index) => {
    const parsed = importRowSchema.safeParse(row);
    if (!parsed.success) {
      errors.push(`Row ${index + 2}: ${parsed.error.issues[0]?.message ?? "invalid data"}`);
    } else {
      valid.push(parsed.data);
    }
  });

  if (errors.length > 0) {
    back("/students/import", "error", `${errors.length} row(s) need fixes. ${errors[0]}`);
  }
  if (valid.length === 0) back("/students/import", "error", "No valid rows to import.");

  const batchIds = Array.from(new Set(valid.map((row) => row.batchId).filter(Boolean))) as string[];
  for (const batchId of batchIds) {
    await assertBatchInOrg(db, context.organisation.id, batchId);
  }

  let imported = 0;
  try {
    await db.transaction(async (tx) => {
      for (const row of valid) {
        const uid = await nextStudentUid(context.organisation.id, tx);
        const studentId = newId();
        await tx.insert(students).values({
          id: studentId,
          organisationId: context.organisation.id,
          uid,
          firstName: row.firstName,
          lastName: row.lastName,
          admissionNo: row.admissionNo || null,
          rollNo: row.rollNo || null,
          dateOfBirth: row.dateOfBirth || null,
          gender: row.gender || null,
          guardianPhone: row.guardianPhone || null,
          guardianEmail: row.guardianEmail,
          status: "active",
        });
        if (row.batchId) {
          await tx.insert(enrolments).values({
            id: newId(),
            organisationId: context.organisation.id,
            studentId,
            batchId: row.batchId,
            academicSessionId: session.id,
            rollNo: row.rollNo || null,
            active: true,
          });
        }
        imported += 1;
      }
    });
  } catch (error) {
    console.error("Import students failed", error instanceof Error ? error.message : "unknown");
    back("/students/import", "error", "Import failed and no rows were saved. Try again.");
  }

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "student.imported",
    entity: "student",
    summary: `${imported} students imported from CSV.`,
  });

  redirect(`/students?ok=${encodeURIComponent(`${imported} students imported.`)}`);
}

export async function inviteParent(formData: FormData) {
  const context = await requireContext();
  if (!canManageLinks(context.membership)) {
    back("/students", "error", "Only an Owner / Principal can link parents.");
  }

  const studentId = String(formData.get("studentId") ?? "");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!z.string().email().safeParse(email).success) {
    back(`/students/${studentId}`, "error", "Enter a valid parent email.");
  }

  const db = getDb();
  const studentRows = await db
    .select()
    .from(students)
    .where(and(eq(students.id, studentId), eq(students.organisationId, context.organisation.id)))
    .limit(1);
  if (studentRows.length === 0) back("/students", "error", "Student not found.");

  const existingLink = await db
    .select({ linkId: parentStudentLinks.id })
    .from(parentStudentLinks)
    .innerJoin(students, eq(students.id, parentStudentLinks.studentId))
    .where(
      and(
        eq(parentStudentLinks.organisationId, context.organisation.id),
        eq(parentStudentLinks.studentId, studentId),
        eq(parentStudentLinks.status, "active"),
      ),
    )
    .limit(1);

  const token = newToken();
  const invitationId = newId();
  try {
    await db.insert(invitations).values({
      id: invitationId,
      organisationId: context.organisation.id,
      email,
      role: "parent",
      studentId,
      token,
      status: "pending",
      invitedByMembershipId: context.membership.id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
  } catch (error) {
    console.error("Parent invite failed", error instanceof Error ? error.message : "unknown");
    back(`/students/${studentId}`, "error", "Could not create the invitation.");
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  await sendInvitationEmail({
    email,
    organisationName: context.organisation.name,
    inviterName: context.user.name,
    role: "Parent",
    url: `${appUrl}/invite/${token}`,
  });

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "parent.invited",
    entity: "student",
    entityId: studentId,
    summary: `Parent invitation created for student ${studentRows[0].uid}.${existingLink.length ? " A link already existed." : ""}`,
  });

  redirect(`/students/${studentId}?ok=${encodeURIComponent("Parent invitation created. Share the invite link if email delivery is not configured.")}`);
}

export async function revokeParentLink(formData: FormData) {
  const context = await requireContext();
  if (!canManageLinks(context.membership)) {
    back("/students", "error", "Only an Owner / Principal can revoke parent links.");
  }
  const linkId = String(formData.get("linkId") ?? "");
  const studentId = String(formData.get("studentId") ?? "");
  const db = getDb();

  const rows = await db
    .select()
    .from(parentStudentLinks)
    .where(
      and(
        eq(parentStudentLinks.id, linkId),
        eq(parentStudentLinks.organisationId, context.organisation.id),
      ),
    )
    .limit(1);
  if (rows.length === 0) back(`/students/${studentId}`, "error", "Link not found.");

  await db
    .update(parentStudentLinks)
    .set({ status: "revoked" })
    .where(eq(parentStudentLinks.id, linkId));

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "parent.link_revoked",
    entity: "parent_student_link",
    entityId: linkId,
    summary: "Parent-child link revoked.",
  });

  redirect(`/students/${studentId}?ok=${encodeURIComponent("Parent link revoked.")}`);
}

const correctionFields = ["guardianPhone", "guardianEmail", "address"] as const;

export async function requestCorrection(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "parent") back("/children", "error", "Only a parent can request corrections.");

  const childId = String(formData.get("studentId") ?? "");
  const field = String(formData.get("field") ?? "");
  const newValue = String(formData.get("newValue") ?? "").trim();

  if (!correctionFields.includes(field as (typeof correctionFields)[number])) {
    back("/children", "error", "That field cannot be changed.");
  }
  if (!newValue || newValue.length > 300) back("/children", "error", "Enter the corrected value.");

  const db = getDb();
  const hasLink = await parentHasChild(db, context.organisation.id, context.membership.id, childId);
  if (!hasLink) back("/children", "error", "You are not linked to that child.");

  const pending = await db
    .select({ id: correctionRequests.id })
    .from(correctionRequests)
    .where(
      and(
        eq(correctionRequests.organisationId, context.organisation.id),
        eq(correctionRequests.parentMembershipId, context.membership.id),
        eq(correctionRequests.status, "pending"),
      ),
    );
  if (pending.length >= 5) back("/children", "error", "You already have several requests waiting.");

  await db.insert(correctionRequests).values({
    id: newId(),
    organisationId: context.organisation.id,
    studentId: childId,
    parentMembershipId: context.membership.id,
    field,
    newValue,
    status: "pending",
  });

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "correction.requested",
    entity: "student",
    entityId: childId,
    summary: `Profile correction requested for ${field}.`,
  });

  redirect("/children?ok=Correction%20request%20sent%20for%20review.");
}

export async function reviewCorrection(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/students", "error", "Only an Owner / Principal can review corrections.");

  const requestId = String(formData.get("requestId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!["approve", "reject"].includes(decision)) back("/students?tab=corrections", "error", "Invalid decision.");

  const db = getDb();
  const rows = await db
    .select({ request: correctionRequests, student: students })
    .from(correctionRequests)
    .innerJoin(students, eq(students.id, correctionRequests.studentId))
    .where(
      and(
        eq(correctionRequests.id, requestId),
        eq(correctionRequests.organisationId, context.organisation.id),
        eq(correctionRequests.status, "pending"),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row) back("/students?tab=corrections", "error", "Request not found or already reviewed.");

  if (decision === "approve") {
    if (!correctionFields.includes(row.request.field as (typeof correctionFields)[number])) {
      back("/students?tab=corrections", "error", "That field is not editable.");
    }
    const updates: Record<string, string | null> = {};
    if (row.request.field === "guardianPhone") updates.guardianPhone = row.request.newValue;
    if (row.request.field === "guardianEmail") updates.guardianEmail = row.request.newValue;
    if (row.request.field === "address") updates.address = row.request.newValue;
    await db
      .update(students)
      .set({ ...updates, updatedAt: new Date() })
      .where(and(eq(students.id, row.student.id), eq(students.organisationId, context.organisation.id)));
  }

  await db
    .update(correctionRequests)
    .set({
      status: decision === "approve" ? "approved" : "rejected",
      reviewedByMembershipId: context.membership.id,
      reviewedAt: new Date(),
    })
    .where(eq(correctionRequests.id, requestId));

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: decision === "approve" ? "correction.approved" : "correction.rejected",
    entity: "student",
    entityId: row.student.id,
    summary: `Profile correction ${decision}d for ${row.request.field}.`,
  });

  redirect(`/students?tab=corrections&ok=${encodeURIComponent(`Request ${decision}d.`)}`);
}

export async function claimStudentAccess(formData: FormData) {
  const context = await requireContext();
  if (!canMarkAttendance(context.membership) || context.role !== "teacher") {
    back("/students", "error", "Only a teacher can use this action.");
  }
  const studentId = String(formData.get("studentId") ?? "");
  const db = getDb();
  const allowed = await teacherStudents(db, context.organisation.id, context.membership.id);
  if (!allowed.includes(studentId)) back("/students", "error", "Student not in your batches.");
  redirect(`/students/${studentId}`);
}
