import Link from "next/link";
import { and, count, eq, gte, lte, sql } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Avatar, Badge, Card, CardHeader, EmptyState, Field, PageHeader, StatCard } from "@/components/ui";
import { requestCorrection } from "@/app/actions/students";
import { switchChild } from "@/app/actions/auth";
import { getDb } from "@/lib/db";
import {
  attendanceRecords,
  attendanceRegisters,
  batches,
  correctionRequests,
  enrolments,
  feeAccounts,
  parentStudentLinks,
  payments,
  students,
} from "@/lib/db/schema";
import { currentMonthRange, formatDate, formatINR, percent } from "@/lib/format";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ChildrenPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const context = await requireRole(["parent"]);
  const params = await searchParams;
  const childId = context.activeChildId;

  if (!childId) {
    return (
      <Card>
        <EmptyState icon="baby" title="No linked children" description="Ask the institute to verify and link your child." />
      </Card>
    );
  }

  const db = getDb();
  const month = currentMonthRange();

  const [child] = await db
    .select()
    .from(students)
    .where(and(eq(students.id, childId), eq(students.organisationId, context.organisation.id)))
    .limit(1);
  if (!child) return <Card><EmptyState icon="alert" title="Child record unavailable" /></Card>;

  const [batchRow] = await db
    .select({ batchName: batches.name })
    .from(enrolments)
    .innerJoin(batches, eq(batches.id, enrolments.batchId))
    .where(and(eq(enrolments.studentId, childId), eq(enrolments.active, true)))
    .limit(1);

  const [linkRow] = await db
    .select()
    .from(parentStudentLinks)
    .where(
      and(
        eq(parentStudentLinks.parentMembershipId, context.membership.id),
        eq(parentStudentLinks.studentId, childId),
        eq(parentStudentLinks.status, "active"),
      ),
    )
    .limit(1);

  const [attendanceRows, accountRow, paidRow, corrections] = await Promise.all([
    db
      .select({ status: attendanceRecords.status, value: count() })
      .from(attendanceRecords)
      .innerJoin(attendanceRegisters, eq(attendanceRegisters.id, attendanceRecords.registerId))
      .where(
        and(
          eq(attendanceRecords.organisationId, context.organisation.id),
          eq(attendanceRecords.studentId, childId),
          eq(attendanceRegisters.status, "finalised"),
          gte(attendanceRegisters.date, month.start),
          lte(attendanceRegisters.date, month.end),
        ),
      )
      .groupBy(attendanceRecords.status),
    db
      .select({
        total: sql<number>`coalesce(sum(${feeAccounts.totalPaise} - ${feeAccounts.discountPaise} + ${feeAccounts.finePaise}), 0)`,
      })
      .from(feeAccounts)
      .where(and(eq(feeAccounts.organisationId, context.organisation.id), eq(feeAccounts.studentId, childId))),
    db
      .select({ total: sql<number>`coalesce(sum(${payments.amountPaise}), 0)` })
      .from(payments)
      .where(
        and(
          eq(payments.organisationId, context.organisation.id),
          eq(payments.studentId, childId),
          eq(payments.status, "paid"),
        ),
      ),
    db
      .select()
      .from(correctionRequests)
      .where(
        and(
          eq(correctionRequests.organisationId, context.organisation.id),
          eq(correctionRequests.studentId, childId),
        ),
      )
      .orderBy(correctionRequests.createdAt),
  ]);

  const present = attendanceRows
    .filter((row) => row.status === "present" || row.status === "late")
    .reduce((total, row) => total + Number(row.value), 0);
  const marked = attendanceRows
    .filter((row) => row.status !== "unmarked")
    .reduce((total, row) => total + Number(row.value), 0);
  const billed = Number(accountRow[0]?.total ?? 0);
  const paid = Number(paidRow[0]?.total ?? 0);
  const due = Math.max(0, billed - paid);

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        eyebrow={context.organisation.name}
        title={`${child.firstName} ${child.lastName}`}
        description={`${batchRow?.batchName ?? "No batch"} · ${child.uid}`}
        actions={
          context.children.length > 1 ? (
            <form action={switchChild} className="flex items-center gap-2">
              <input type="hidden" name="next" value="/children" />
              <label htmlFor="switch-child-profile" className="sr-only">Switch child</label>
              <select id="switch-child-profile" name="childId" defaultValue={childId} className="input min-h-9 py-1">
                {context.children.map((item) => (
                  <option key={item.id} value={item.id}>{item.firstName} {item.lastName}</option>
                ))}
              </select>
              <button type="submit" className="btn-secondary">Switch</button>
            </form>
          ) : null
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Attendance this month" value={marked ? `${percent(present, marked)}%` : "—"} icon="clipboard" tone="success" />
        <StatCard label="Fees paid" value={formatINR(paid)} icon="wallet" hint={billed ? `of ${formatINR(billed)}` : undefined} />
        <StatCard label="Balance due" value={formatINR(due)} icon="alert" tone={due > 0 ? "danger" : "neutral"} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Student profile" icon="user" />
            <div className="flex items-center gap-4 px-4 py-4">
              <Avatar first={child.firstName} last={child.lastName} size="lg" />
              <div>
                <p className="text-lg font-semibold text-ink">{child.firstName} {child.lastName}</p>
                <p className="font-mono text-xs text-muted">{child.uid}</p>
                <div className="mt-1.5 flex gap-2">
                  <Badge tone="primary">{batchRow?.batchName ?? "No batch"}</Badge>
                  <Badge tone="success">Verified link</Badge>
                </div>
              </div>
            </div>
            <dl className="grid gap-x-6 gap-y-3 border-t border-line px-4 py-4 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-muted">Admission no.</dt><dd>{child.admissionNo ?? "—"}</dd></div>
              <div><dt className="text-xs text-muted">Roll no.</dt><dd>{child.rollNo ?? "—"}</dd></div>
              <div><dt className="text-xs text-muted">Date of birth</dt><dd>{formatDate(child.dateOfBirth)}</dd></div>
              <div><dt className="text-xs text-muted">Gender</dt><dd className="capitalize">{child.gender ?? "—"}</dd></div>
              <div><dt className="text-xs text-muted">Guardian phone</dt><dd>{child.guardianPhone ?? "—"}</dd></div>
              <div><dt className="text-xs text-muted">Guardian email</dt><dd className="truncate">{child.guardianEmail}</dd></div>
              <div className="sm:col-span-2"><dt className="text-xs text-muted">Address</dt><dd>{child.address ?? "—"}</dd></div>
            </dl>
            <div className="flex flex-wrap gap-2 border-t border-line p-4">
              <Link href="/attendance" className="btn-secondary btn-sm">Attendance</Link>
              <Link href="/fees" className="btn-secondary btn-sm">Fees</Link>
              <Link href="/timetable" className="btn-secondary btn-sm">Timetable</Link>
              <Link href="/homework" className="btn-secondary btn-sm">Homework</Link>
            </div>
          </Card>

          <Card>
            <CardHeader title="Correction requests" description="Ask the institute to correct contact details." icon="edit" />
            <div className="space-y-3 p-4">
              {corrections.length === 0 ? (
                <p className="text-sm text-muted">No requests yet.</p>
              ) : (
                <ul className="space-y-2">
                  {corrections.map((request) => (
                    <li key={request.id} className="flex items-center justify-between gap-2 rounded border border-line bg-surface-2 px-3 py-2">
                      <div>
                        <p className="text-xs font-medium text-ink">{request.field}</p>
                        <p className="text-[0.6875rem] text-muted">{request.newValue}</p>
                      </div>
                      <Badge tone={request.status === "pending" ? "warning" : request.status === "approved" ? "success" : "danger"}>
                        {request.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
              <form action={requestCorrection} className="space-y-3 border-t border-line pt-3">
                <input type="hidden" name="studentId" value={child.id} />
                <Field label="Field to correct" htmlFor="correction-field" required>
                  <select id="correction-field" name="field" required className="input" defaultValue="guardianPhone">
                    <option value="guardianPhone">Guardian phone</option>
                    <option value="guardianEmail">Guardian email</option>
                    <option value="address">Address</option>
                  </select>
                </Field>
                <Field label="Corrected value" htmlFor="correction-value" required>
                  <input id="correction-value" name="newValue" required maxLength={300} className="input" />
                </Field>
                <button type="submit" className="btn-secondary w-full">Send for review</button>
              </form>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Linked parent" icon="shield" />
            <div className="p-4 text-sm">
              <p className="font-medium text-ink">{context.user.name}</p>
              <p className="text-xs text-muted">{context.user.email}</p>
              <p className="mt-2 text-xs text-muted">
                Link verified {linkRow?.verifiedAt ? formatDate(linkRow.verifiedAt) : "by the institute"}.
                Access is checked on every request.
              </p>
            </div>
          </Card>

          {context.children.length > 1 ? (
            <Card>
              <CardHeader title="Your children" icon="baby" />
              <ul className="divide-y divide-line">
                {context.children.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink">{item.firstName} {item.lastName}</p>
                      <p className="text-xs text-muted">{item.batchName ?? "No batch"} · {item.uid}</p>
                    </div>
                    {item.id !== childId ? (
                      <form action={switchChild}>
                        <input type="hidden" name="childId" value={item.id} />
                        <input type="hidden" name="next" value="/children" />
                        <button type="submit" className="btn-secondary btn-sm">View</button>
                      </form>
                    ) : (
                      <Badge tone="primary">Active</Badge>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <Card>
            <CardHeader title="Privacy" icon="lock" />
            <p className="p-4 text-xs text-muted">
              You see only linked children. Institute staff cannot see your account activity. Read the{" "}
              <Link href="/privacy" className="link">privacy notice</Link>.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
