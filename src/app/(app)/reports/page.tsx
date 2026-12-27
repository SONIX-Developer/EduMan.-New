import Link from "next/link";
import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Badge, Card, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { getDb } from "@/lib/db";
import {
  attendanceRecords,
  attendanceRegisters,
  batches,
  feeAccounts,
  payments,
  students,
} from "@/lib/db/schema";
import { currentMonthRange, formatDate, formatINR, percent } from "@/lib/format";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";

function safeDate(value: string | undefined, fallback: string): string {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback;
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; error?: string; ok?: string }>;
}) {
  const context = await requireOwner();
  const params = await searchParams;
  const month = currentMonthRange();
  const from = safeDate(params.from, month.start);
  const to = safeDate(params.to, month.end);
  const db = getDb();
  const orgId = context.organisation.id;

  const [collectionRow, accountRow, paidRow, attendanceRow, defaulters, batchAttendance, studentCount] =
    await Promise.all([
      db
        .select({
          total: sql<number>`coalesce(sum(${payments.amountPaise}), 0)::int`,
          receipts: sql<number>`count(*)::int`,
        })
        .from(payments)
        .where(
          and(
            eq(payments.organisationId, orgId),
            eq(payments.status, "paid"),
            gte(payments.paidAt, from),
            lte(payments.paidAt, to),
          ),
        ),
      db
        .select({
          total: sql<number>`coalesce(sum(${feeAccounts.totalPaise} - ${feeAccounts.discountPaise} + ${feeAccounts.finePaise}), 0)::int`,
        })
        .from(feeAccounts)
        .where(eq(feeAccounts.organisationId, orgId)),
      db
        .select({ total: sql<number>`coalesce(sum(${payments.amountPaise}), 0)::int` })
        .from(payments)
        .where(and(eq(payments.organisationId, orgId), eq(payments.status, "paid"))),
      db
        .select({
          total: sql<number>`sum(case when ${attendanceRecords.status} <> 'unmarked' then 1 else 0 end)::int`,
          present: sql<number>`sum(case when ${attendanceRecords.status} in ('present','late') then 1 else 0 end)::int`,
        })
        .from(attendanceRecords)
        .innerJoin(attendanceRegisters, eq(attendanceRegisters.id, attendanceRecords.registerId))
        .where(
          and(
            eq(attendanceRecords.organisationId, orgId),
            eq(attendanceRegisters.status, "finalised"),
            gte(attendanceRegisters.date, from),
            lte(attendanceRegisters.date, to),
          ),
        ),
      db
        .select({
          studentId: feeAccounts.studentId,
          firstName: students.firstName,
          lastName: students.lastName,
          uid: students.uid,
          billed: sql<number>`coalesce(sum(${feeAccounts.totalPaise} - ${feeAccounts.discountPaise} + ${feeAccounts.finePaise}), 0)::int`,
        })
        .from(feeAccounts)
        .innerJoin(students, eq(students.id, feeAccounts.studentId))
        .where(eq(feeAccounts.organisationId, orgId))
        .groupBy(feeAccounts.studentId, students.firstName, students.lastName, students.uid)
        .orderBy(sql`sum(${feeAccounts.totalPaise} - ${feeAccounts.discountPaise} + ${feeAccounts.finePaise}) desc`)
        .limit(20),
      db
        .select({
          batchName: batches.name,
          total: sql<number>`sum(case when ${attendanceRecords.status} <> 'unmarked' then 1 else 0 end)::int`,
          present: sql<number>`sum(case when ${attendanceRecords.status} in ('present','late') then 1 else 0 end)::int`,
          absent: sql<number>`sum(case when ${attendanceRecords.status} = 'absent' then 1 else 0 end)::int`,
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
        .orderBy(asc(batches.name)),
      db
        .select({ total: sql<number>`count(*)::int` })
        .from(students)
        .where(and(eq(students.organisationId, orgId), eq(students.status, "active"))),
    ]);

  const paidByStudent = await db
    .select({
      studentId: payments.studentId,
      paid: sql<number>`coalesce(sum(${payments.amountPaise}), 0)::int`,
    })
    .from(payments)
    .where(and(eq(payments.organisationId, orgId), eq(payments.status, "paid")))
    .groupBy(payments.studentId);
  const paidMap = new Map(paidByStudent.map((row) => [row.studentId, row.paid]));

  const collection = collectionRow[0]?.total ?? 0;
  const billed = accountRow[0]?.total ?? 0;
  const paidAll = paidRow[0]?.total ?? 0;
  const outstanding = Math.max(0, billed - paidAll);
  const attendanceTotal = attendanceRow[0]?.total ?? 0;
  const attendancePresent = attendanceRow[0]?.present ?? 0;
  const attendanceRate = percent(attendancePresent, attendanceTotal);

  const defaulterRows = defaulters
    .map((row) => ({ ...row, due: Math.max(0, row.billed - (paidMap.get(row.studentId) ?? 0)) }))
    .filter((row) => row.due > 0)
    .sort((a, b) => b.due - a.due)
    .slice(0, 8);

  const reportLink = (kind: string) => `/api/reports/${kind}?from=${from}&to=${to}`;

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        title="Reports"
        description="Financial, attendance and roster reports. Exports are scoped to this institute."
      />

      <Card className="mb-6">
        <form className="flex flex-wrap items-end gap-2 p-4">
          <div>
            <label htmlFor="report-from" className="label">From</label>
            <input id="report-from" name="from" type="date" defaultValue={from} className="input min-h-9 py-1" />
          </div>
          <div>
            <label htmlFor="report-to" className="label">To</label>
            <input id="report-to" name="to" type="date" defaultValue={to} className="input min-h-9 py-1" />
          </div>
          <button type="submit" className="btn-primary">Apply range</button>
          <span className="ml-auto text-xs text-muted">{formatRange(from, to)}</span>
        </form>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active students" value={String(studentCount[0]?.total ?? 0)} icon="users" />
        <StatCard label="Collected in range" value={formatINR(collection)} hint={`${collectionRow[0]?.receipts ?? 0} receipts`} icon="wallet" tone="success" />
        <StatCard label="Outstanding (all time)" value={formatINR(outstanding)} icon="alert" tone={outstanding > 0 ? "danger" : "neutral"} />
        <StatCard label="Attendance in range" value={attendanceTotal ? `${attendanceRate}%` : "—"} hint={`${attendanceTotal} records`} icon="clipboard" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Download CSV" description="Open in Excel, Google Sheets or any spreadsheet." icon="download" />
            <div className="grid gap-2 p-4 sm:grid-cols-2">
              {[
                { kind: "students", label: "Student roster", hint: "Batch, guardian contacts, status" },
                { kind: "fees", label: "Fee collections", hint: "Receipts paid in the range" },
                { kind: "attendance", label: "Attendance summary", hint: "Per batch, in the range" },
                { kind: "exams", label: "Exam results", hint: "Subject marks and pass/fail" },
                { kind: "staff", label: "Staff list", hint: "Roles and accounts" },
              ].map((report) => (
                <a key={report.kind} href={reportLink(report.kind)} className="flex items-center justify-between gap-3 rounded border border-line px-3 py-2.5 hover:bg-surface-2">
                  <span>
                    <span className="block text-sm font-medium text-ink">{report.label}</span>
                    <span className="block text-[0.6875rem] text-muted">{report.hint}</span>
                  </span>
                  <span className="text-xs font-semibold text-primary">CSV</span>
                </a>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Attendance by batch" description={formatRange(from, to)} icon="clipboard" />
            {batchAttendance.length === 0 ? (
              <EmptyState icon="clipboard" title="No attendance in this range" description="Pick a different date range or finalise a register." />
            ) : (
              <div className="table-wrap rounded-none border-0">
                <table className="table">
                  <thead>
                    <tr><th>Batch</th><th className="text-right">Marked</th><th className="text-right">Present</th><th className="text-right">Absent</th><th className="text-right">Rate</th></tr>
                  </thead>
                  <tbody>
                    {batchAttendance.map((row) => (
                      <tr key={row.batchName}>
                        <td className="font-medium">{row.batchName}</td>
                        <td className="text-right">{row.total}</td>
                        <td className="text-right">{row.present}</td>
                        <td className="text-right">{row.absent}</td>
                        <td className="text-right">
                          <Badge tone={percent(row.present, row.total) >= 75 ? "success" : "warning"}>
                            {percent(row.present, row.total)}%
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Fee defaulters" description="Highest outstanding balance" icon="alert" />
            {defaulterRows.length === 0 ? (
              <EmptyState icon="check-circle" title="No outstanding balances" />
            ) : (
              <ul className="divide-y divide-line">
                {defaulterRows.map((row) => (
                  <li key={row.studentId} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <Link href={`/fees/students/${row.studentId}`} className="truncate text-sm font-medium text-ink hover:text-primary">
                        {row.firstName} {row.lastName}
                      </Link>
                      <p className="font-mono text-[0.6875rem] text-muted">{row.uid}</p>
                    </div>
                    <span className="text-sm font-semibold text-danger">{formatINR(row.due)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Good to know" icon="info" />
            <div className="space-y-2 p-4 text-sm text-muted">
              <p>Collections use the payment date. Voided receipts are excluded.</p>
              <p>Outstanding is the all-time billed amount minus valid payments.</p>
              <p>CSV files contain personal data. Store them securely and delete when done.</p>
              <p>Older records stay available under Audit.</p>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function formatRange(from: string, to: string): string {
  return `${formatDate(from)} — ${formatDate(to)}`;
}
