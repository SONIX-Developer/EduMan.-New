import { getAppContext } from "@/lib/session";
import { csvResponse, textResponse } from "@/lib/api-response";
import { getDb } from "@/lib/db";
import { logInfo, requestId } from "@/lib/log";
import { rateLimit } from "@/lib/rate-limit";
import {
  attendanceRecords,
  attendanceRegisters,
  batches,
  enrolments,
  examSubjects,
  exams,
  marks,
  memberships,
  payments,
  students,
  subjects,
  user,
} from "@/lib/db/schema";
import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import { currentMonthRange, formatDate, toCsv } from "@/lib/format";

export const dynamic = "force-dynamic";

const KINDS = ["students", "fees", "attendance", "exams", "staff"] as const;
type Kind = (typeof KINDS)[number];

function safeDate(value: string | null, fallback: string): string {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback;
}

export async function GET(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const reqId = requestId(request);
  const context = await getAppContext();
  if (!context) return textResponse("Sign in required.", 401, reqId);
  if (context.role !== "owner") return textResponse("Not allowed.", 403, reqId);

  // A large export is expensive: cap how often one account can ask for it.
  const limit = await rateLimit(`reports:${context.user.id}`, 30, 10 * 60);
  if (!limit.allowed) {
    return textResponse("Too many exports. Try again in a few minutes.", 429, reqId, {
      "Retry-After": String(limit.retryAfterSeconds),
    });
  }

  const { kind } = await params;
  if (!KINDS.includes(kind as Kind)) return textResponse("Unknown report.", 404, reqId);
  logInfo("report.export", { requestId: reqId, kind });

  const url = new URL(request.url);
  const month = currentMonthRange();
  const from = safeDate(url.searchParams.get("from"), month.start);
  const to = safeDate(url.searchParams.get("to"), month.end);
  const db = getDb();
  const orgId = context.organisation.id;
  // Fees and attendance use the requested range; the other reports cover
  // everything, so their file name carries the export date only.
  const stamp = `${from}_to_${to}`;
  const today = new Date().toISOString().slice(0, 10);
  const csv = (filename: string, body: string) => csvResponse(filename, body, reqId);

  if (kind === "students") {
    const rows = await db
      .select({
        uid: students.uid,
        firstName: students.firstName,
        lastName: students.lastName,
        admissionNo: students.admissionNo,
        status: students.status,
        guardianPhone: students.guardianPhone,
        guardianEmail: students.guardianEmail,
        batchNames: sql<string | null>`string_agg(distinct ${batches.name}, ', ')`,
        createdAt: students.createdAt,
      })
      .from(students)
      .leftJoin(
        enrolments,
        and(eq(enrolments.studentId, students.id), eq(enrolments.active, true)),
      )
      .leftJoin(batches, eq(batches.id, enrolments.batchId))
      .where(eq(students.organisationId, orgId))
      .groupBy(students.id)
      .orderBy(asc(students.firstName), asc(students.lastName), asc(students.uid));

    return csv(
      `students_${today}.csv`,
      toCsv(
        ["UID", "First name", "Last name", "Admission no", "Batch", "Status", "Guardian phone", "Guardian email", "Joined"],
        rows.map((row) => [
          row.uid,
          row.firstName,
          row.lastName,
          row.admissionNo,
          row.batchNames,
          row.status,
          row.guardianPhone,
          row.guardianEmail,
          formatDate(row.createdAt),
        ]),
      ),
    );
  }

  if (kind === "fees") {
    const rows = await db
      .select({
        receiptNo: payments.receiptNo,
        paidAt: payments.paidAt,
        studentUid: students.uid,
        firstName: students.firstName,
        lastName: students.lastName,
        amountPaise: payments.amountPaise,
        method: payments.method,
        reference: payments.reference,
        status: payments.status,
      })
      .from(payments)
      .innerJoin(students, eq(students.id, payments.studentId))
      .where(
        and(
          eq(payments.organisationId, orgId),
          gte(payments.paidAt, from),
          lte(payments.paidAt, to),
        ),
      )
      .orderBy(asc(payments.paidAt), asc(payments.receiptNo));

    return csv(
      `fees_${stamp}.csv`,
      toCsv(
        ["Receipt", "Paid on", "Student UID", "Student", "Amount (INR)", "Method", "Reference", "Status"],
        rows.map((row) => [
          row.receiptNo,
          formatDate(row.paidAt),
          row.studentUid,
          `${row.firstName} ${row.lastName}`,
          (row.amountPaise / 100).toFixed(2),
          row.method,
          row.reference,
          row.status,
        ]),
      ),
    );
  }

  if (kind === "attendance") {
    const rows = await db
      .select({
        batchName: batches.name,
        total: sql<number>`sum(case when ${attendanceRecords.status} <> 'unmarked' then 1 else 0 end)::int`,
        present: sql<number>`sum(case when ${attendanceRecords.status} = 'present' then 1 else 0 end)::int`,
        late: sql<number>`sum(case when ${attendanceRecords.status} = 'late' then 1 else 0 end)::int`,
        absent: sql<number>`sum(case when ${attendanceRecords.status} = 'absent' then 1 else 0 end)::int`,
        holiday: sql<number>`sum(case when ${attendanceRecords.status} = 'holiday' then 1 else 0 end)::int`,
      })
      .from(attendanceRecords)
      .innerJoin(attendanceRegisters, eq(attendanceRegisters.id, attendanceRecords.registerId))
      .innerJoin(batches, eq(batches.id, attendanceRegisters.batchId))
      .where(
        and(
          eq(attendanceRecords.organisationId, orgId),
          eq(attendanceRegisters.status, "finalised"),
          gte(attendanceRegisters.date, from),
          lte(attendanceRegisters.date, to),
        ),
      )
      .groupBy(batches.name)
      .orderBy(asc(batches.name));

    return csv(
      `attendance_${stamp}.csv`,
      toCsv(
        ["Batch", "Marked", "Present", "Late", "Absent", "Holiday"],
        rows.map((row) => [
          row.batchName,
          row.total,
          row.present,
          row.late,
          row.absent,
          row.holiday,
        ]),
      ),
    );
  }

  if (kind === "exams") {
    const rows = await db
      .select({
        examName: exams.name,
        batchName: batches.name,
        studentUid: students.uid,
        firstName: students.firstName,
        lastName: students.lastName,
        subjectName: subjects.name,
        marks: marks.marks,
        maxMarks: examSubjects.maxMarks,
        passMarks: examSubjects.passMarks,
      })
      .from(marks)
      .innerJoin(examSubjects, eq(examSubjects.id, marks.examSubjectId))
      .innerJoin(exams, eq(exams.id, examSubjects.examId))
      .innerJoin(batches, eq(batches.id, exams.batchId))
      .innerJoin(subjects, eq(subjects.id, examSubjects.subjectId))
      .innerJoin(students, eq(students.id, marks.studentId))
      .where(eq(marks.organisationId, orgId))
      .orderBy(asc(exams.name), asc(students.firstName), asc(subjects.name));

    return csv(
      `exam_results_${today}.csv`,
      toCsv(
        ["Exam", "Batch", "Student UID", "Student", "Subject", "Marks", "Max", "Pass marks", "Result"],
        rows.map((row) => [
          row.examName,
          row.batchName,
          row.studentUid,
          `${row.firstName} ${row.lastName}`,
          row.subjectName,
          row.marks,
          row.maxMarks,
          row.passMarks,
          row.marks >= row.passMarks ? "Pass" : "Fail",
        ]),
      ),
    );
  }

  const rows = await db
    .select({
      name: user.name,
      email: user.email,
      role: memberships.role,
      active: memberships.active,
      createdAt: memberships.createdAt,
    })
    .from(memberships)
    .innerJoin(user, eq(user.id, memberships.userId))
    .where(eq(memberships.organisationId, orgId))
    .orderBy(asc(user.name));

  return csv(
    `staff_${today}.csv`,
    toCsv(
      ["Name", "Email", "Role", "Active", "Joined"],
      rows.map((row) => [row.name, row.email, row.role, row.active ? "Yes" : "No", formatDate(row.createdAt)]),
    ),
  );
}
