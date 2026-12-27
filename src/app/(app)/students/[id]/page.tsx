import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { CopyButton } from "@/components/copy-button";
import { Icon } from "@/components/icons";
import { Avatar, Badge, Card, CardHeader, EmptyState, Field, PageHeader, StatCard } from "@/components/ui";
import {
  inviteParent,
  revokeParentLink,
  updateStudent,
} from "@/app/actions/students";
import { getActiveSession, getBatches } from "@/lib/academics";
import { teacherStudents } from "@/lib/access";
import { getDb } from "@/lib/db";
import {
  attendanceRecords,
  attendanceRegisters,
  batches,
  enrolments,
  feeAccounts,
  invitations,
  memberships,
  parentStudentLinks,
  payments,
  students,
  user,
} from "@/lib/db/schema";
import { formatDate, formatINR, percent, toDateInput } from "@/lib/format";
import { canManageLinks, canManageStudents } from "@/lib/permissions";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function StudentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const context = await requireRole(["owner", "teacher"]);
  const { id } = await params;
  const query = await searchParams;
  const db = getDb();

  const rows = await db
    .select()
    .from(students)
    .where(and(eq(students.id, id), eq(students.organisationId, context.organisation.id)))
    .limit(1);
  const student = rows[0];
  if (!student) notFound();

  if (context.role === "teacher") {
    const allowed = await teacherStudents(db, context.organisation.id, context.membership.id);
    if (!allowed.includes(student.id)) {
      redirect("/students?error=That%20student%20is%20not%20in%20your%20batches.");
    }
  }

  const session = await getActiveSession(context.organisation.id);
  const batchOptions = await getBatches(context.organisation.id, session?.id);
  const enrolmentRows = await db
    .select({ batchId: batches.id, batchName: batches.name })
    .from(enrolments)
    .innerJoin(batches, eq(batches.id, enrolments.batchId))
    .where(and(eq(enrolments.studentId, student.id), eq(enrolments.active, true)))
    .limit(1);
  const activeBatch = enrolmentRows[0];

  const [links, pendingInvites, attendanceSummary, recentAttendance, feeTotals, paidTotals] =
    await Promise.all([
      db
        .select({
          link: parentStudentLinks,
          parentName: user.name,
          parentEmail: user.email,
        })
        .from(parentStudentLinks)
        .innerJoin(memberships, eq(memberships.id, parentStudentLinks.parentMembershipId))
        .innerJoin(user, eq(user.id, memberships.userId))
        .where(
          and(
            eq(parentStudentLinks.studentId, student.id),
            eq(parentStudentLinks.organisationId, context.organisation.id),
          ),
        ),
      db
        .select()
        .from(invitations)
        .where(
          and(
            eq(invitations.studentId, student.id),
            eq(invitations.organisationId, context.organisation.id),
            eq(invitations.status, "pending"),
          ),
        )
        .orderBy(desc(invitations.createdAt)),
      db
        .select({ status: attendanceRecords.status, value: count() })
        .from(attendanceRecords)
        .innerJoin(attendanceRegisters, eq(attendanceRegisters.id, attendanceRecords.registerId))
        .where(
          and(
            eq(attendanceRecords.studentId, student.id),
            eq(attendanceRecords.organisationId, context.organisation.id),
          ),
        )
        .groupBy(attendanceRecords.status),
      db
        .select({
          status: attendanceRecords.status,
          date: attendanceRegisters.date,
          note: attendanceRecords.note,
        })
        .from(attendanceRecords)
        .innerJoin(attendanceRegisters, eq(attendanceRegisters.id, attendanceRecords.registerId))
        .where(
          and(
            eq(attendanceRecords.studentId, student.id),
            eq(attendanceRecords.organisationId, context.organisation.id),
            // The 30-day window is intentionally computed per request in this server component.
            // eslint-disable-next-line react-hooks/purity
            gte(attendanceRegisters.date, toDateInput(new Date(Date.now() - 30 * 864e5))),
          ),
        )
        .orderBy(desc(attendanceRegisters.date))
        .limit(10),
      db
        .select({
          total: sql<number>`coalesce(sum(${feeAccounts.totalPaise} - ${feeAccounts.discountPaise} + ${feeAccounts.finePaise}), 0)`,
        })
        .from(feeAccounts)
        .where(and(eq(feeAccounts.organisationId, context.organisation.id), eq(feeAccounts.studentId, student.id))),
      db
        .select({ total: sql<number>`coalesce(sum(${payments.amountPaise}), 0)` })
        .from(payments)
        .where(
          and(
            eq(payments.organisationId, context.organisation.id),
            eq(payments.studentId, student.id),
            eq(payments.status, "paid"),
          ),
        ),
    ]);

  const present = attendanceSummary
    .filter((row) => row.status === "present" || row.status === "late")
    .reduce((total, row) => total + Number(row.value), 0);
  const marked = attendanceSummary
    .filter((row) => row.status !== "unmarked")
    .reduce((total, row) => total + Number(row.value), 0);
  const billed = Number(feeTotals[0]?.total ?? 0);
  const paid = Number(paidTotals[0]?.total ?? 0);
  const due = Math.max(0, billed - paid);
  const canEdit = canManageStudents(context.membership);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

  return (
    <>
      <PageAlerts error={query.error} ok={query.ok} />
      <PageHeader
        title={`${student.firstName} ${student.lastName}`}
        description={`${student.uid} · ${activeBatch?.batchName ?? "Not enrolled"} · ${student.status}`}
        eyebrow="Student profile"
        actions={<Link href="/students" className="btn-secondary">Back to students</Link>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Attendance" value={marked ? `${percent(present, marked)}%` : "—"} hint={`${marked} records`} icon="clipboard" tone="success" />
        <StatCard label="Fees billed" value={formatINR(billed)} icon="wallet" />
        <StatCard label="Balance due" value={formatINR(due)} icon="alert" tone={due > 0 ? "danger" : "neutral"} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Profile" icon="user" />
            <div className="flex items-center gap-4 px-4 py-4">
              <Avatar first={student.firstName} last={student.lastName} size="lg" />
              <div>
                <p className="text-lg font-semibold text-ink">
                  {student.firstName} {student.lastName}
                </p>
                <p className="font-mono text-xs text-muted">{student.uid}</p>
                <div className="mt-1.5 flex gap-2">
                  <Badge tone={student.status === "active" ? "success" : "neutral"}>{student.status}</Badge>
                  {activeBatch ? <Badge tone="primary">{activeBatch.batchName}</Badge> : null}
                </div>
              </div>
            </div>
            <dl className="grid gap-x-6 gap-y-3 border-t border-line px-4 py-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">Admission / GR no.</dt>
                <dd className="font-mono">{student.admissionNo ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Roll no.</dt>
                <dd>{student.rollNo ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Date of birth</dt>
                <dd>{formatDate(student.dateOfBirth)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Gender</dt>
                <dd className="capitalize">{student.gender ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Guardian phone</dt>
                <dd>{student.guardianPhone ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Guardian email</dt>
                <dd className="truncate">{student.guardianEmail}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted">Address</dt>
                <dd>{student.address ?? "—"}</dd>
              </div>
              {student.apaarId || student.penId ? (
                <>
                  <div>
                    <dt className="text-xs text-muted">APAAR ID</dt>
                    <dd className="font-mono text-xs">{student.apaarId ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">PEN</dt>
                    <dd className="font-mono text-xs">{student.penId ?? "—"}</dd>
                  </div>
                </>
              ) : null}
            </dl>
          </Card>

          {canEdit ? (
            <Card>
              <CardHeader title="Edit profile" description="Changes are recorded in the audit log." icon="edit" />
              <form action={updateStudent} className="space-y-4 p-4">
                <input type="hidden" name="studentId" value={student.id} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="First name" htmlFor="edit-first" required>
                    <input id="edit-first" name="firstName" defaultValue={student.firstName} required className="input" />
                  </Field>
                  <Field label="Last name" htmlFor="edit-last" required>
                    <input id="edit-last" name="lastName" defaultValue={student.lastName} required className="input" />
                  </Field>
                  <Field label="Admission / GR no." htmlFor="edit-admission">
                    <input id="edit-admission" name="admissionNo" defaultValue={student.admissionNo ?? ""} className="input" />
                  </Field>
                  <Field label="Roll no." htmlFor="edit-roll">
                    <input id="edit-roll" name="rollNo" defaultValue={student.rollNo ?? ""} className="input" />
                  </Field>
                  <Field label="Date of birth" htmlFor="edit-dob">
                    <input id="edit-dob" name="dateOfBirth" type="date" defaultValue={student.dateOfBirth ?? ""} className="input" />
                  </Field>
                  <Field label="Gender" htmlFor="edit-gender">
                    <select id="edit-gender" name="gender" defaultValue={student.gender ?? ""} className="input">
                      <option value="">Not specified</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </Field>
                  <Field label="Status" htmlFor="edit-status">
                    <select id="edit-status" name="status" defaultValue={student.status} className="input">
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                      <option value="alumni">Alumni</option>
                    </select>
                  </Field>
                  <Field label="Batch" htmlFor="edit-batch">
                    <select id="edit-batch" name="batchId" defaultValue={activeBatch?.batchId ?? ""} className="input">
                      <option value="">Not enrolled</option>
                      {batchOptions.map((batch) => (
                        <option key={batch.id} value={batch.id}>
                          {batch.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Guardian phone" htmlFor="edit-phone">
                    <input id="edit-phone" name="guardianPhone" defaultValue={student.guardianPhone ?? ""} className="input" />
                  </Field>
                  <Field label="Guardian email" htmlFor="edit-email" required>
                    <input id="edit-email" name="guardianEmail" type="email" defaultValue={student.guardianEmail ?? ""} required className="input" />
                  </Field>
                  <Field label="APAAR ID" htmlFor="edit-apaar">
                    <input id="edit-apaar" name="apaarId" defaultValue={student.apaarId ?? ""} className="input font-mono" />
                  </Field>
                  <Field label="PEN" htmlFor="edit-pen">
                    <input id="edit-pen" name="penId" defaultValue={student.penId ?? ""} className="input font-mono" />
                  </Field>
                </div>
                <Field label="Address" htmlFor="edit-address">
                  <textarea id="edit-address" name="address" rows={2} defaultValue={student.address ?? ""} className="input" />
                </Field>
                <button type="submit" className="btn-primary">Save changes</button>
              </form>
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Parent access"
              description="Parents see only children linked here."
              icon="users"
              action={canManageLinks(context.membership) ? <Badge tone="primary">Owner only</Badge> : null}
            />
            {links.length === 0 ? (
              <EmptyState icon="link" title="No parent linked" description="Invite a verified guardian to view this child." />
            ) : (
              <ul className="divide-y divide-line">
                {links.map(({ link, parentName, parentEmail }) => (
                  <li key={link.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{parentName}</p>
                      <p className="truncate text-xs text-muted">{parentEmail}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={link.status === "active" ? "success" : "danger"}>{link.status}</Badge>
                      {link.status === "active" && canManageLinks(context.membership) ? (
                        <form action={revokeParentLink}>
                          <input type="hidden" name="linkId" value={link.id} />
                          <input type="hidden" name="studentId" value={student.id} />
                          <button type="submit" className="btn-ghost btn-sm text-danger">Revoke</button>
                        </form>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {canManageLinks(context.membership) ? (
              <form action={inviteParent} className="space-y-3 border-t border-line p-4">
                <input type="hidden" name="studentId" value={student.id} />
                <Field label="Invite guardian by email" htmlFor="invite-parent-email">
                  <input
                    id="invite-parent-email"
                    name="email"
                    type="email"
                    className="input"
                    defaultValue={student.guardianEmail ?? ""}
                    required
                  />
                </Field>
                <button type="submit" className="btn-secondary w-full">Send parent invitation</button>
              </form>
            ) : null}

            {pendingInvites.length > 0 ? (
              <div className="border-t border-line p-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Pending invitations</p>
                <ul className="space-y-2">
                  {pendingInvites.map((invite) => (
                    <li key={invite.id} className="rounded border border-line bg-surface-2 p-2.5">
                      <p className="truncate text-xs font-medium text-ink">{invite.email}</p>
                      <p className="text-[0.6875rem] text-muted">Expires {formatDate(invite.expiresAt)}</p>
                      <div className="mt-2">
                        <CopyButton value={`${appUrl}/invite/${invite.token}`} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>

          <Card>
            <CardHeader title="Recent attendance" icon="clipboard" />
            {recentAttendance.length === 0 ? (
              <EmptyState icon="clipboard" title="No attendance yet" />
            ) : (
              <ul className="divide-y divide-line">
                {recentAttendance.map((record) => (
                  <li key={`${record.date}-${record.status}`} className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-sm text-ink">{formatDate(record.date)}</span>
                    <span
                      className={`badge ${
                        record.status === "present"
                          ? "badge-success"
                          : record.status === "absent"
                            ? "badge-danger"
                            : record.status === "late"
                              ? "badge-warning"
                              : "badge-neutral"
                      }`}
                    >
                      {record.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Fees" icon="wallet" />
            <div className="space-y-2 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted">Billed</span>
                <span className="font-semibold">{formatINR(billed)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Paid</span>
                <span className="font-semibold text-accent">{formatINR(paid)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Due</span>
                <span className={`font-semibold ${due > 0 ? "text-danger" : ""}`}>{formatINR(due)}</span>
              </div>
              {context.role === "owner" ? (
                <Link href={`/fees/student/${student.id}`} className="btn-secondary btn-sm mt-2 w-full">
                  <Icon name="wallet" size={14} /> Open fee ledger
                </Link>
              ) : null}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
