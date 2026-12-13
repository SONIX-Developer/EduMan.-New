import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { AttendanceSheet } from "@/components/attendance/attendance-sheet";
import { Icon } from "@/components/icons";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { hasTeacherBatch } from "@/lib/access";
import { getDb } from "@/lib/db";
import {
  academicSessions,
  attendanceRecords,
  attendanceRegisters,
  batches,
  enrolments,
  students,
} from "@/lib/db/schema";
import { formatDate, formatDateTime, todayISO, toDateInput } from "@/lib/format";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AttendanceBatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ batchId: string }>;
  searchParams: Promise<{ date?: string; error?: string; ok?: string }>;
}) {
  const context = await requireRole(["owner", "teacher"]);
  const { batchId } = await params;
  const query = await searchParams;
  const today = todayISO();
  const date = query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date) && query.date <= today ? query.date : today;
  const db = getDb();

  const batchRows = await db
    .select({ batch: batches, sessionName: academicSessions.name })
    .from(batches)
    .innerJoin(academicSessions, eq(academicSessions.id, batches.academicSessionId))
    .where(and(eq(batches.id, batchId), eq(batches.organisationId, context.organisation.id)))
    .limit(1);
  const row = batchRows[0];
  if (!row) notFound();

  if (context.role === "teacher") {
    const assigned = await hasTeacherBatch(db, context.organisation.id, context.membership.id, batchId);
    if (!assigned) redirect("/attendance?error=That%20batch%20is%20not%20assigned%20to%20you.");
  }

  const roster = await db
    .select({
      id: students.id,
      uid: students.uid,
      firstName: students.firstName,
      lastName: students.lastName,
      rollNo: enrolments.rollNo,
    })
    .from(enrolments)
    .innerJoin(students, eq(students.id, enrolments.studentId))
    .where(
      and(
        eq(enrolments.organisationId, context.organisation.id),
        eq(enrolments.batchId, batchId),
        eq(enrolments.active, true),
      ),
    )
    .orderBy(students.firstName, students.lastName);

  const registerRows = await db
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
  const register = registerRows[0];

  const records = register
    ? await db
        .select()
        .from(attendanceRecords)
        .where(eq(attendanceRecords.registerId, register.id))
    : [];
  const initialStatuses: Record<string, "present" | "absent" | "late" | "unmarked"> = {};
  for (const record of records) {
    if (
      record.status === "present" ||
      record.status === "absent" ||
      record.status === "late" ||
      record.status === "unmarked"
    ) {
      initialStatuses[record.studentId] = record.status;
    }
  }

  const prevDate = toDateInput(new Date(new Date(`${date}T00:00:00Z`).getTime() - 864e5));
  const nextDate = toDateInput(new Date(new Date(`${date}T00:00:00Z`).getTime() + 864e5));
  const canNext = nextDate <= today;

  return (
    <>
      <PageAlerts error={query.error} ok={query.ok} />
      <PageHeader
        eyebrow={`${row.sessionName} · ${formatDate(date)}`}
        title={`${row.batch.name}${row.batch.section ? ` · ${row.batch.section}` : ""}`}
        description="Mark each student, review the tally, then finalise."
        actions={<Link href="/attendance" className="btn-secondary">All batches</Link>}
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Link href={`/attendance/${batchId}?date=${prevDate}`} className="btn-secondary btn-sm" aria-label="Previous day">
            <Icon name="chevron-right" size={15} className="rotate-180" /> Prev
          </Link>
          {canNext ? (
            <Link href={`/attendance/${batchId}?date=${nextDate}`} className="btn-secondary btn-sm" aria-label="Next day">
              Next <Icon name="chevron-right" size={15} />
            </Link>
          ) : null}
        </div>
        <form className="flex items-center gap-2">
          <label htmlFor="attendance-date" className="text-xs font-medium text-muted">Date</label>
          <input
            id="attendance-date"
            type="date"
            name="date"
            defaultValue={date}
            max={today}
            className="input min-h-9 w-40 py-1 text-sm"
          />
          <button type="submit" className="btn-secondary btn-sm">Open</button>
        </form>
      </div>

      {roster.length === 0 ? (
        <Card>
          <EmptyState
            icon="users"
            title="No students in this batch"
            description="Enrol students from a student profile before marking attendance."
          />
        </Card>
      ) : (
        <AttendanceSheet
          batchId={batchId}
          batchName={row.batch.name}
          date={date}
          students={roster.map((student) => ({
            id: student.id,
            uid: student.uid,
            name: `${student.firstName} ${student.lastName}`,
            rollNo: student.rollNo,
          }))}
          initialStatuses={initialStatuses}
          defaultStatus={context.organisation.attendanceDefault === "unmarked" ? "unmarked" : "present"}
          finalised={register?.status === "finalised"}
          finalisedLabel={register?.finalisedAt ? formatDateTime(register.finalisedAt) : null}
          canEditFinalised={context.role === "owner" || context.role === "teacher"}
        />
      )}
    </>
  );
}
