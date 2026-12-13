import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "./db";
import {
  batches,
  parentStudentLinks,
  teacherAssignments,
} from "./db/schema";

export async function teacherBatchIds(
  db: Db,
  organisationId: string,
  membershipId: string,
): Promise<string[]> {
  const rows = await db
    .selectDistinct({ batchId: teacherAssignments.batchId })
    .from(teacherAssignments)
    .where(
      and(
        eq(teacherAssignments.organisationId, organisationId),
        eq(teacherAssignments.membershipId, membershipId),
      ),
    );
  return rows.map((row) => row.batchId);
}

export async function teacherSubjectIds(
  db: Db,
  organisationId: string,
  membershipId: string,
): Promise<string[]> {
  const rows = await db
    .selectDistinct({ subjectId: teacherAssignments.subjectId })
    .from(teacherAssignments)
    .where(
      and(
        eq(teacherAssignments.organisationId, organisationId),
        eq(teacherAssignments.membershipId, membershipId),
      ),
    );
  return rows.map((row) => row.subjectId);
}

export async function hasTeacherBatch(
  db: Db,
  organisationId: string,
  membershipId: string,
  batchId: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: teacherAssignments.id })
    .from(teacherAssignments)
    .where(
      and(
        eq(teacherAssignments.organisationId, organisationId),
        eq(teacherAssignments.membershipId, membershipId),
        eq(teacherAssignments.batchId, batchId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function hasTeacherSubject(
  db: Db,
  organisationId: string,
  membershipId: string,
  batchId: string,
  subjectId: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: teacherAssignments.id })
    .from(teacherAssignments)
    .where(
      and(
        eq(teacherAssignments.organisationId, organisationId),
        eq(teacherAssignments.membershipId, membershipId),
        eq(teacherAssignments.batchId, batchId),
        eq(teacherAssignments.subjectId, subjectId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function teacherStudents(
  db: Db,
  organisationId: string,
  membershipId: string,
): Promise<string[]> {
  const batchIds = await teacherBatchIds(db, organisationId, membershipId);
  if (batchIds.length === 0) return [];
  const { enrolments } = await import("./db/schema");
  const rows = await db
    .selectDistinct({ studentId: enrolments.studentId })
    .from(enrolments)
    .where(
      and(
        eq(enrolments.organisationId, organisationId),
        eq(enrolments.active, true),
        inArray(enrolments.batchId, batchIds),
      ),
    );
  return rows.map((row) => row.studentId);
}

export async function parentHasChild(
  db: Db,
  organisationId: string,
  parentMembershipId: string,
  studentId: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: parentStudentLinks.id })
    .from(parentStudentLinks)
    .where(
      and(
        eq(parentStudentLinks.organisationId, organisationId),
        eq(parentStudentLinks.parentMembershipId, parentMembershipId),
        eq(parentStudentLinks.studentId, studentId),
        eq(parentStudentLinks.status, "active"),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function assertBatchInOrg(
  db: Db,
  organisationId: string,
  batchId: string,
): Promise<void> {
  const rows = await db
    .select({ id: batches.id })
    .from(batches)
    .where(and(eq(batches.id, batchId), eq(batches.organisationId, organisationId)))
    .limit(1);
  if (rows.length === 0) throw new Error("Batch not found in this institute.");
}

export async function studentBatchIds(
  db: Db,
  organisationId: string,
  studentId: string,
): Promise<string[]> {
  const { enrolments } = await import("./db/schema");
  const rows = await db
    .select({ batchId: enrolments.batchId })
    .from(enrolments)
    .where(
      and(
        eq(enrolments.organisationId, organisationId),
        eq(enrolments.studentId, studentId),
        eq(enrolments.active, true),
      ),
    );
  return rows.map((row) => row.batchId);
}
