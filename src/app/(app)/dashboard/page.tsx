import Link from "next/link";
import { and, count, desc, eq, gte, inArray, lte, or, sql } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Icon, type IconName } from "@/components/icons";
import { Badge, Card, CardHeader, EmptyState, LinkButton, PageHeader, StatCard } from "@/components/ui";
import { getDb } from "@/lib/db";
import {
  attendanceRecords,
  attendanceRegisters,
  auditEvents,
  batches,
  circulars,
  classwork,
  correctionRequests,
  enrolments,
  exams,
  feeAccounts,
  leaveRequests,
  payments,
  queries,
  students,
  subjects,
  teacherAssignments,
  timetableSlots,
} from "@/lib/db/schema";
import {
  currentMonthRange,
  formatDate,
  formatDateTime,
  formatINR,
  istDayOfWeek,
  monthLabel,
  percent,
  todayISO,
  weekdayName,
} from "@/lib/format";
import { ROLE_LABELS } from "@/lib/permissions";
import { requireContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const context = await requireContext();
  const params = await searchParams;

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      {context.role === "owner" ? <OwnerDashboard context={context} /> : null}
      {context.role === "teacher" ? <TeacherDashboard context={context} /> : null}
      {context.role === "parent" ? <ParentDashboard context={context} /> : null}
    </>
  );
}

type Context = Awaited<ReturnType<typeof requireContext>>;

function QuickAction({ href, icon, label }: { href: string; icon: IconName; label: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-xl border border-[color:var(--glass-line)] bg-surface-2/50 px-3 py-2.5 text-sm font-medium text-ink transition-colors hover:border-primary/40 hover:bg-surface-2"
    >
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary-soft text-primary-deep">
        <Icon name={icon} size={17} />
      </span>
      {label}
    </Link>
  );
}

async function OwnerDashboard({ context }: { context: Context }) {
  const db = getDb();
  const org = context.organisation.id;
  const today = todayISO();
  const month = currentMonthRange();

  const [
    studentRows,
    billedRows,
    paidRows,
    monthPaidRows,
    attendanceRows,
    draftRegisters,
    correctionRows,
    leaveRows,
    recentAudit,
  ] = await Promise.all([
    db
      .select({ value: count() })
      .from(students)
      .where(and(eq(students.organisationId, org), eq(students.status, "active"))),
    db
      .select({
        total: sql<number>`coalesce(sum(${feeAccounts.totalPaise} - ${feeAccounts.discountPaise} + ${feeAccounts.finePaise}), 0)`,
      })
      .from(feeAccounts)
      .where(eq(feeAccounts.organisationId, org)),
    db
      .select({ total: sql<number>`coalesce(sum(${payments.amountPaise}), 0)` })
      .from(payments)
      .where(and(eq(payments.organisationId, org), eq(payments.status, "paid"))),
    db
      .select({ total: sql<number>`coalesce(sum(${payments.amountPaise}), 0)` })
      .from(payments)
      .where(
        and(
          eq(payments.organisationId, org),
          eq(payments.status, "paid"),
          gte(payments.paidAt, month.start),
          lte(payments.paidAt, month.end),
        ),
      ),
    db
      .select({ status: attendanceRecords.status, value: count() })
      .from(attendanceRecords)
      .innerJoin(attendanceRegisters, eq(attendanceRegisters.id, attendanceRecords.registerId))
      .where(and(eq(attendanceRecords.organisationId, org), eq(attendanceRegisters.date, today)))
      .groupBy(attendanceRecords.status),
    db
      .select({ id: attendanceRegisters.id, batchId: batches.id, batchName: batches.name })
      .from(attendanceRegisters)
      .innerJoin(batches, eq(batches.id, attendanceRegisters.batchId))
      .where(
        and(
          eq(attendanceRegisters.organisationId, org),
          eq(attendanceRegisters.date, today),
          eq(attendanceRegisters.status, "draft"),
        ),
      ),
    db
      .select({ value: count() })
      .from(correctionRequests)
      .where(
        and(
          eq(correctionRequests.organisationId, org),
          eq(correctionRequests.status, "pending"),
        ),
      ),
    db
      .select({ value: count() })
      .from(leaveRequests)
      .where(and(eq(leaveRequests.organisationId, org), eq(leaveRequests.status, "pending"))),
    db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.organisationId, org))
      .orderBy(desc(auditEvents.createdAt))
      .limit(6),
  ]);

  const activeStudents = Number(studentRows[0]?.value ?? 0);
  const billed = Number(billedRows[0]?.total ?? 0);
  const paid = Number(paidRows[0]?.total ?? 0);
  const due = Math.max(0, billed - paid);
  const present = attendanceRows
    .filter((row) => row.status === "present" || row.status === "late")
    .reduce((total, row) => total + Number(row.value), 0);
  const totalMarked = attendanceRows
    .filter((row) => row.status !== "unmarked")
    .reduce((total, row) => total + Number(row.value), 0);
  const attendancePct = totalMarked ? percent(present, totalMarked) : null;
  const pendingActions =
    draftRegisters.length + Number(correctionRows[0]?.value ?? 0) + Number(leaveRows[0]?.value ?? 0);

  return (
    <>
      <PageHeader
        eyebrow={context.organisation.name}
        title={`Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 17 ? "afternoon" : "evening"}, ${context.user.name.split(" ")[0]}`}
        description={`${ROLE_LABELS[context.role]} overview · ${monthLabel()}`}
        actions={
          <>
            <LinkButton href="/students/new" variant="secondary">
              <Icon name="plus" size={17} /> Add student
            </LinkButton>
            <LinkButton href="/fees/record">
              <Icon name="wallet" size={17} /> Record payment
            </LinkButton>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active students" value={String(activeStudents)} icon="users" hint="Enrolled and active" />
        <StatCard
          label="Attendance today"
          value={attendancePct === null ? "—" : `${attendancePct}%`}
          icon="clipboard"
          tone="success"
          hint={totalMarked ? `${present} of ${totalMarked} marked present or late` : "No register marked yet"}
        />
        <StatCard
          label="Fees collected"
          value={formatINR(Number(monthPaidRows[0]?.total ?? 0))}
          icon="wallet"
          tone="success"
          hint={monthLabel()}
        />
        <StatCard
          label="Pending dues"
          value={formatINR(due)}
          icon="alert"
          tone={due > 0 ? "danger" : "neutral"}
          hint={due > 0 ? "Open balances across students" : "All fee accounts are clear"}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Action required"
              description={`${pendingActions} item${pendingActions === 1 ? "" : "s"} need attention`}
              icon="alert"
            />
            {pendingActions === 0 ? (
              <EmptyState
                icon="check-circle"
                title="Nothing pending"
                description="Today's registers are finalised and no requests are waiting."
              />
            ) : (
              <ul className="divide-y divide-line">
                {draftRegisters.map((register) => (
                  <li key={register.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink">Attendance not finalised · {register.batchName}</p>
                      <p className="text-xs text-muted">Today&apos;s register is still a draft.</p>
                    </div>
                    <Link href={`/attendance/${register.batchId}?date=${today}`} className="btn-secondary btn-sm">
                      Review
                    </Link>
                  </li>
                ))}
                {Number(correctionRows[0]?.value ?? 0) > 0 ? (
                  <li className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink">
                        {Number(correctionRows[0]?.value)} profile correction request
                        {Number(correctionRows[0]?.value) === 1 ? "" : "s"}
                      </p>
                      <p className="text-xs text-muted">Parents asked to update a child record.</p>
                    </div>
                    <Link href="/students?tab=corrections" className="btn-secondary btn-sm">
                      Review
                    </Link>
                  </li>
                ) : null}
                {Number(leaveRows[0]?.value ?? 0) > 0 ? (
                  <li className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink">
                        {Number(leaveRows[0]?.value)} staff leave request
                        {Number(leaveRows[0]?.value) === 1 ? "" : "s"}
                      </p>
                      <p className="text-xs text-muted">Approve or reject from the staff page.</p>
                    </div>
                    <Link href="/staff?tab=leave" className="btn-secondary btn-sm">
                      Review
                    </Link>
                  </li>
                ) : null}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Recent activity" description="Sensitive actions are recorded in the audit log." icon="shield" action={<Link href="/audit" className="link text-xs">Open audit</Link>} />
            {recentAudit.length === 0 ? (
              <EmptyState icon="shield" title="No activity yet" description="Audit events appear here after the first change." />
            ) : (
              <ul className="divide-y divide-line">
                {recentAudit.map((event) => (
                  <li key={event.id} className="flex items-start gap-3 px-4 py-3">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    <div className="min-w-0">
                      <p className="text-sm text-ink">{event.summary}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {event.action} · {formatDateTime(event.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Quick actions" icon="plus" />
            <div className="space-y-2 p-4">
              <QuickAction href="/students/new" icon="users" label="Add a student" />
              <QuickAction href="/batches" icon="layers" label="Create a batch" />
              <QuickAction href="/fees/record" icon="wallet" label="Record a fee payment" />
              <QuickAction href="/circulars" icon="megaphone" label="Post a circular" />
              <QuickAction href="/staff" icon="user" label="Invite staff" />
            </div>
          </Card>

          <Card>
            <CardHeader title="Fee health" icon="wallet" />
            <div className="space-y-3 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted">Total billed</span>
                <span className="font-semibold text-ink">{formatINR(billed)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Collected</span>
                <span className="font-semibold text-accent">{formatINR(paid)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Outstanding</span>
                <span className={`font-semibold ${due > 0 ? "text-danger" : "text-ink"}`}>{formatINR(due)}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2">
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${billed ? Math.min(100, percent(paid, billed)) : 0}%` }}
                />
              </div>
              <LinkButton href="/reports" variant="secondary" className="w-full">
                Open reports
              </LinkButton>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

async function TeacherDashboard({ context }: { context: Context }) {
  const db = getDb();
  const org = context.organisation.id;
  const membershipId = context.membership.id;
  const today = todayISO();
  const dayOfWeek = istDayOfWeek();

  const assignments = await db
    .select({
      batchId: batches.id,
      batchName: batches.name,
      subjectName: subjects.name,
    })
    .from(teacherAssignments)
    .innerJoin(batches, eq(batches.id, teacherAssignments.batchId))
    .innerJoin(subjects, eq(subjects.id, teacherAssignments.subjectId))
    .where(
      and(
        eq(teacherAssignments.organisationId, org),
        eq(teacherAssignments.membershipId, membershipId),
      ),
    );

  const batchMap = new Map<string, { id: string; name: string; subjects: string[] }>();
  for (const assignment of assignments) {
    const entry = batchMap.get(assignment.batchId) ?? { id: assignment.batchId, name: assignment.batchName, subjects: [] };
    entry.subjects.push(assignment.subjectName);
    batchMap.set(assignment.batchId, entry);
  }
  const assignedBatches = Array.from(batchMap.values());
  const batchIds = assignedBatches.map((batch) => batch.id);

  const [schedule, registers, openQueryRows, recentHomework] = await Promise.all([
    db
      .select({
        id: timetableSlots.id,
        startTime: timetableSlots.startTime,
        endTime: timetableSlots.endTime,
        room: timetableSlots.room,
        batchName: batches.name,
        subjectName: subjects.name,
      })
      .from(timetableSlots)
      .innerJoin(batches, eq(batches.id, timetableSlots.batchId))
      .innerJoin(subjects, eq(subjects.id, timetableSlots.subjectId))
      .where(
        and(
          eq(timetableSlots.organisationId, org),
          eq(timetableSlots.teacherMembershipId, membershipId),
          eq(timetableSlots.dayOfWeek, dayOfWeek),
        ),
      )
      .orderBy(timetableSlots.startTime),
    batchIds.length
      ? db
          .select({ batchId: attendanceRegisters.batchId, status: attendanceRegisters.status })
          .from(attendanceRegisters)
          .where(
            and(
              eq(attendanceRegisters.organisationId, org),
              eq(attendanceRegisters.date, today),
              inArray(attendanceRegisters.batchId, batchIds),
            ),
          )
      : Promise.resolve([]),
    batchIds.length
      ? db
          .select({ value: count() })
          .from(queries)
          .where(
            and(
              eq(queries.organisationId, org),
              eq(queries.status, "open"),
              inArray(queries.batchId, batchIds),
            ),
          )
      : Promise.resolve([{ value: 0 }]),
    batchIds.length
      ? db
          .select({
            id: classwork.id,
            title: classwork.title,
            kind: classwork.kind,
            createdAt: classwork.createdAt,
            batchName: batches.name,
          })
          .from(classwork)
          .innerJoin(batches, eq(batches.id, classwork.batchId))
          .where(and(eq(classwork.organisationId, org), inArray(classwork.batchId, batchIds)))
          .orderBy(desc(classwork.createdAt))
          .limit(4)
      : Promise.resolve([]),
  ]);

  const registerStatus = new Map(registers.map((register) => [register.batchId, register.status]));
  const openQueries = Number(openQueryRows[0]?.value ?? 0);

  return (
    <>
      <PageHeader
        eyebrow={context.organisation.name}
        title={`Today, ${context.user.name.split(" ")[0]}`}
        description={`${weekdayName(dayOfWeek)}, ${formatDate(today)} · ${ROLE_LABELS[context.role]}`}
        actions={
          <LinkButton href="/attendance">
            <Icon name="clipboard" size={17} /> Take attendance
          </LinkButton>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Assigned batches" value={String(assignedBatches.length)} icon="layers" />
        <StatCard label="Classes today" value={String(schedule.length)} icon="calendar" tone="success" />
        <StatCard
          label="Open parent queries"
          value={String(openQueries)}
          icon="message"
          tone={openQueries > 0 ? "danger" : "neutral"}
          hint={openQueries > 0 ? "Waiting for a reply" : "All caught up"}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Today's schedule" description={weekdayName(dayOfWeek)} icon="calendar" />
            {schedule.length === 0 ? (
              <EmptyState
                icon="calendar"
                title="No classes scheduled today"
                description="Timetable slots assigned to you will appear here."
              />
            ) : (
              <ul className="divide-y divide-line">
                {schedule.map((slot) => (
                  <li key={slot.id} className="flex items-center gap-4 px-4 py-3">
                    <div className="w-20 shrink-0 rounded bg-surface-2 px-2 py-1.5 text-center">
                      <p className="font-mono text-xs font-semibold text-ink">{slot.startTime}</p>
                      <p className="font-mono text-[10px] text-muted">{slot.endTime}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">
                        {slot.subjectName} · {slot.batchName}
                      </p>
                      <p className="text-xs text-muted">{slot.room ? `Room ${slot.room}` : "No room set"}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Attendance" description="One tap to start or resume a register." icon="clipboard" />
            {assignedBatches.length === 0 ? (
              <EmptyState
                icon="clipboard"
                title="No batches assigned"
                description="Ask the Owner / Principal to assign you to a batch and subject."
              />
            ) : (
              <ul className="divide-y divide-line">
                {assignedBatches.map((batch) => {
                  const status = registerStatus.get(batch.id);
                  return (
                    <li key={batch.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-medium text-ink">{batch.name}</p>
                        <p className="text-xs text-muted">{batch.subjects.join(", ")}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={status === "finalised" ? "success" : status === "draft" ? "warning" : "neutral"}>
                          {status === "finalised" ? "Finalised" : status === "draft" ? "Draft" : "Not started"}
                        </Badge>
                        <Link href={`/attendance/${batch.id}?date=${today}`} className="btn-secondary btn-sm">
                          {status === "draft" ? "Resume" : status === "finalised" ? "View" : "Mark"}
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Quick actions" icon="plus" />
            <div className="space-y-2 p-4">
              <QuickAction href="/homework" icon="book" label="Post classwork or homework" />
              <QuickAction href="/exams" icon="chart" label="Enter exam marks" />
              <QuickAction href="/queries" icon="message" label="Reply to parent queries" />
              <QuickAction href="/timetable" icon="calendar" label="View my timetable" />
            </div>
          </Card>

          <Card>
            <CardHeader title="Recent homework" icon="book" />
            {recentHomework.length === 0 ? (
              <EmptyState icon="book" title="Nothing posted yet" description="Homework for your batches appears here." />
            ) : (
              <ul className="divide-y divide-line">
                {recentHomework.map((item) => (
                  <li key={item.id} className="px-4 py-3">
                    <p className="text-sm font-medium text-ink">{item.title}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {item.kind === "homework" ? "Homework" : "Classwork"} · {item.batchName} ·{" "}
                      {formatDate(item.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

async function ParentDashboard({ context }: { context: Context }) {
  const db = getDb();
  const org = context.organisation.id;
  const childId = context.activeChildId;

  if (!childId) {
    return (
      <Card>
        <EmptyState
          icon="baby"
          title="No linked children yet"
          description="Ask the institute to link your child to your account. Links are verified by staff."
        />
      </Card>
    );
  }

  const month = currentMonthRange();
  const dayOfWeek = istDayOfWeek();

  const childRows = await db
    .select()
    .from(students)
    .where(and(eq(students.id, childId), eq(students.organisationId, org)))
    .limit(1);
  const child = childRows[0];
  if (!child) {
    return (
      <Card>
        <EmptyState icon="alert" title="Child record unavailable" description="The link may have been revoked." />
      </Card>
    );
  }

  const enrolmentRows = await db
    .select({ batchId: batches.id, batchName: batches.name })
    .from(enrolments)
    .innerJoin(batches, eq(batches.id, enrolments.batchId))
    .where(and(eq(enrolments.studentId, child.id), eq(enrolments.active, true)))
    .limit(1);
  const batch = enrolmentRows[0];

  const [attendanceRows, accountRows, paidRows, schedule, homework, publishedExams, notices] =
    await Promise.all([
      db
        .select({ status: attendanceRecords.status, value: count() })
        .from(attendanceRecords)
        .innerJoin(attendanceRegisters, eq(attendanceRegisters.id, attendanceRecords.registerId))
        .where(
          and(
            eq(attendanceRecords.organisationId, org),
            eq(attendanceRecords.studentId, child.id),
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
        .where(and(eq(feeAccounts.organisationId, org), eq(feeAccounts.studentId, child.id))),
      db
        .select({ total: sql<number>`coalesce(sum(${payments.amountPaise}), 0)` })
        .from(payments)
        .where(
          and(
            eq(payments.organisationId, org),
            eq(payments.studentId, child.id),
            eq(payments.status, "paid"),
          ),
        ),
      batch
        ? db
            .select({
              id: timetableSlots.id,
              startTime: timetableSlots.startTime,
              endTime: timetableSlots.endTime,
              subjectName: subjects.name,
              room: timetableSlots.room,
            })
            .from(timetableSlots)
            .innerJoin(subjects, eq(subjects.id, timetableSlots.subjectId))
            .where(
              and(
                eq(timetableSlots.organisationId, org),
                eq(timetableSlots.batchId, batch.batchId),
                eq(timetableSlots.dayOfWeek, dayOfWeek),
              ),
            )
            .orderBy(timetableSlots.startTime)
        : Promise.resolve([]),
      batch
        ? db
            .select({
              id: classwork.id,
              title: classwork.title,
              kind: classwork.kind,
              dueDate: classwork.dueDate,
              subjectName: subjects.name,
            })
            .from(classwork)
            .innerJoin(subjects, eq(subjects.id, classwork.subjectId))
            .where(and(eq(classwork.organisationId, org), eq(classwork.batchId, batch.batchId)))
            .orderBy(desc(classwork.createdAt))
            .limit(3)
        : Promise.resolve([]),
      batch
        ? db
            .select({ value: count() })
            .from(exams)
            .where(
              and(
                eq(exams.organisationId, org),
                eq(exams.batchId, batch.batchId),
                eq(exams.published, true),
              ),
            )
        : Promise.resolve([{ value: 0 }]),
      db
        .select({ id: circulars.id, title: circulars.title, publishedAt: circulars.publishedAt, batchId: circulars.batchId })
        .from(circulars)
        .where(
          and(
            eq(circulars.organisationId, org),
            batch
              ? or(eq(circulars.audience, "all"), eq(circulars.batchId, batch.batchId))
              : eq(circulars.audience, "all"),
          ),
        )
        .orderBy(desc(circulars.publishedAt))
        .limit(3),
    ]);

  const present = attendanceRows
    .filter((row) => row.status === "present" || row.status === "late")
    .reduce((total, row) => total + Number(row.value), 0);
  const marked = attendanceRows
    .filter((row) => row.status !== "unmarked")
    .reduce((total, row) => total + Number(row.value), 0);
  const attendancePct = marked ? percent(present, marked) : null;
  const billed = Number(accountRows[0]?.total ?? 0);
  const paid = Number(paidRows[0]?.total ?? 0);
  const due = Math.max(0, billed - paid);
  const published = Number(publishedExams[0]?.value ?? 0);

  const tiles: Array<{ href: string; icon: IconName; label: string; meta?: string }> = [
    { href: "/children", icon: "user", label: "Student profile" },
    { href: "/attendance", icon: "clipboard", label: "Attendance", meta: attendancePct === null ? undefined : `${attendancePct}%` },
    { href: "/timetable", icon: "calendar", label: "Timetable" },
    { href: "/homework", icon: "book", label: "Classwork & homework" },
    { href: "/circulars", icon: "megaphone", label: "Circulars & messages" },
    { href: "/fees", icon: "wallet", label: "Fees & receipts", meta: due > 0 ? formatINR(due) : "Clear" },
    { href: "/exams", icon: "chart", label: "Results", meta: published ? `${published} published` : undefined },
    { href: "/queries", icon: "message", label: "Ask a teacher" },
  ];

  return (
    <>
      <PageHeader
        eyebrow={context.organisation.name}
        title={`${child.firstName}'s overview`}
        description={`${batch?.batchName ?? "No batch assigned"} · ${child.uid} · ${monthLabel()}`}
        actions={
          context.children.length > 1 ? (
            <LinkButton href="/children" variant="secondary">
              <Icon name="baby" size={17} /> Switch child
            </LinkButton>
          ) : null
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-4 bg-primary p-5 text-white sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-white/15 text-lg font-bold">
              {child.firstName.charAt(0)}
              {child.lastName.charAt(0)}
            </span>
            <div>
              <p className="text-lg font-semibold">
                {child.firstName} {child.lastName}
              </p>
              <p className="text-sm text-white/75">
                {batch?.batchName ?? "No batch"} · {child.rollNo ? `Roll ${child.rollNo}` : child.uid}
              </p>
            </div>
          </div>
          <div className="flex gap-6">
            <div>
              <p className="text-xs text-white/65">Attendance</p>
              <p className="text-lg font-semibold">{attendancePct === null ? "—" : `${attendancePct}%`}</p>
            </div>
            <div>
              <p className="text-xs text-white/65">Fee due</p>
              <p className="text-lg font-semibold">{formatINR(due)}</p>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-4">
          {tiles.map((tile) => (
            <Link
              key={tile.href + tile.label}
              href={tile.href}
              className="rounded border border-line bg-surface px-3 py-3 transition-colors hover:border-primary/40 hover:bg-surface-2"
            >
              <Icon name={tile.icon} size={19} className="text-primary" />
              <p className="mt-2 text-xs font-semibold text-ink">{tile.label}</p>
              {tile.meta ? <p className="mt-0.5 text-[11px] text-muted">{tile.meta}</p> : null}
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Today's timetable" icon="calendar" action={<Link href="/timetable" className="link text-xs">View all</Link>} />
          {schedule.length === 0 ? (
            <EmptyState icon="calendar" title="No classes today" />
          ) : (
            <ul className="divide-y divide-line">
              {schedule.map((slot) => (
                <li key={slot.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-16 font-mono text-xs text-muted">{slot.startTime}</span>
                  <div>
                    <p className="text-sm font-medium text-ink">{slot.subjectName}</p>
                    <p className="text-xs text-muted">{slot.room ? `Room ${slot.room}` : ""}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Recent homework" icon="book" action={<Link href="/homework" className="link text-xs">View all</Link>} />
          {homework.length === 0 ? (
            <EmptyState icon="book" title="No homework yet" />
          ) : (
            <ul className="divide-y divide-line">
              {homework.map((item) => (
                <li key={item.id} className="px-4 py-3">
                  <p className="text-sm font-medium text-ink">{item.title}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {item.subjectName} · {item.kind === "homework" ? "Homework" : "Classwork"}
                    {item.dueDate ? ` · due ${formatDate(item.dueDate)}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Circulars" icon="megaphone" action={<Link href="/circulars" className="link text-xs">View all</Link>} />
          {notices.length === 0 ? (
            <EmptyState icon="megaphone" title="No circulars yet" />
          ) : (
            <ul className="divide-y divide-line">
              {notices.map((notice) => (
                <li key={notice.id} className="px-4 py-3">
                  <p className="text-sm font-medium text-ink">{notice.title}</p>
                  <p className="mt-0.5 text-xs text-muted">{formatDate(notice.publishedAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <StatCard label="Attendance this month" value={attendancePct === null ? "—" : `${attendancePct}%`} icon="clipboard" tone="success" />
        <StatCard label="Fees paid" value={formatINR(paid)} icon="wallet" hint={billed ? `of ${formatINR(billed)} billed` : undefined} />
        <StatCard label="Balance due" value={formatINR(due)} icon="alert" tone={due > 0 ? "danger" : "neutral"} />
      </div>
    </>
  );
}
