import Link from "next/link";
import { sql } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Icon, type IconName } from "@/components/icons";
import { Badge, Card, CardHeader, EmptyState, LinkButton, PageHeader, StatCard } from "@/components/ui";
import { getDb } from "@/lib/db";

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
      className="tile flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold text-ink sm:text-sm"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary-soft text-primary-deep">
        <Icon name={icon} size={16} />
      </span>
      {label}
    </Link>
  );
}

type OwnerRow = {
  activeStudents: number;
  billed: string;
  paid: string;
  monthPaid: string;
  attendance: Array<{ status: string; value: number }>;
  drafts: Array<{ id: string; batchId: string; batchName: string }>;
  corrections: number;
  leaves: number;
  audit: Array<{ id: string; action: string; summary: string; createdAt: string }>;
};

async function OwnerDashboard({ context }: { context: Context }) {
  const db = getDb();
  const org = context.organisation.id;
  const today = todayISO();
  const month = currentMonthRange();

  // One round trip: every number and list the overview needs.
  const result = await db.execute(sql`
    WITH params AS (
      SELECT ${org}::text AS org, ${today}::date AS today,
             ${month.start}::date AS mstart, ${month.end}::date AS mend
    )
    SELECT
      (SELECT count(*) FROM students s, params p
        WHERE s.organisation_id = p.org AND s.status = 'active')::int AS "activeStudents",
      (SELECT coalesce(sum(f.total_paise - f.discount_paise + f.fine_paise), 0)
        FROM fee_accounts f, params p WHERE f.organisation_id = p.org)::bigint AS billed,
      (SELECT coalesce(sum(pay.amount_paise), 0)
        FROM payments pay, params p
        WHERE pay.organisation_id = p.org AND pay.status = 'paid')::bigint AS paid,
      (SELECT coalesce(sum(pay.amount_paise), 0)
        FROM payments pay, params p
        WHERE pay.organisation_id = p.org AND pay.status = 'paid'
          AND pay.paid_at BETWEEN p.mstart AND p.mend)::bigint AS "monthPaid",
      (SELECT coalesce(json_agg(json_build_object('status', x.status, 'value', x.value)), '[]'::json)
        FROM (
          SELECT ar.status::text AS status, count(*)::int AS value
          FROM attendance_records ar
          JOIN attendance_registers reg ON reg.id = ar.register_id, params p
          WHERE ar.organisation_id = p.org AND reg.date = p.today
          GROUP BY ar.status
        ) x) AS attendance,
      (SELECT coalesce(json_agg(json_build_object('id', reg.id, 'batchId', b.id, 'batchName', b.name)), '[]'::json)
        FROM attendance_registers reg
        JOIN batches b ON b.id = reg.batch_id, params p
        WHERE reg.organisation_id = p.org AND reg.date = p.today AND reg.status = 'draft') AS drafts,
      (SELECT count(*) FROM correction_requests c, params p
        WHERE c.organisation_id = p.org AND c.status = 'pending')::int AS corrections,
      (SELECT count(*) FROM leave_requests l, params p
        WHERE l.organisation_id = p.org AND l.status = 'pending')::int AS leaves,
      (SELECT coalesce(json_agg(y), '[]'::json)
        FROM (
          SELECT a.id, a.action, a.summary, a.created_at AS "createdAt"
          FROM audit_events a, params p
          WHERE a.organisation_id = p.org
          ORDER BY a.created_at DESC LIMIT 6
        ) y) AS audit
  `);
  const data = (result as unknown as { rows: OwnerRow[] }).rows[0];
  const activeStudents = Number(data?.activeStudents ?? 0);
  const billed = Number(data?.billed ?? 0);
  const paid = Number(data?.paid ?? 0);
  const attendanceRows = data?.attendance ?? [];
  const draftRegisters = data?.drafts ?? [];
  const correctionCount = Number(data?.corrections ?? 0);
  const leaveCount = Number(data?.leaves ?? 0);
  const recentAudit = data?.audit ?? [];
  const due = Math.max(0, billed - paid);
  const present = attendanceRows
    .filter((row) => row.status === "present" || row.status === "late")
    .reduce((total, row) => total + Number(row.value), 0);
  const totalMarked = attendanceRows
    .filter((row) => row.status !== "unmarked")
    .reduce((total, row) => total + Number(row.value), 0);
  const attendancePct = totalMarked ? percent(present, totalMarked) : null;
  const pendingActions = draftRegisters.length + correctionCount + leaveCount;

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
          value={formatINR(Number(data?.monthPaid ?? 0))}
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

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-5">
          <Card>
            {pendingActions === 0 ? (
              <div className="flex items-center gap-3.5 px-4 py-4 sm:px-5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                  <Icon name="check-circle" size={20} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">All caught up</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    Registers are finalised and no requests are waiting.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <CardHeader
                  title="Action required"
                  description={`${pendingActions} item${pendingActions === 1 ? "" : "s"} need attention`}
                  icon="alert"
                />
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
                {correctionCount > 0 ? (
                  <li className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink">
                        {correctionCount} profile correction request
                        {correctionCount === 1 ? "" : "s"}
                      </p>
                      <p className="text-xs text-muted">Parents asked to update a child record.</p>
                    </div>
                    <Link href="/students?tab=corrections" className="btn-secondary btn-sm">
                      Review
                    </Link>
                  </li>
                ) : null}
                {leaveCount > 0 ? (
                  <li className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink">
                        {leaveCount} staff leave request
                        {leaveCount === 1 ? "" : "s"}
                      </p>
                      <p className="text-xs text-muted">Approve or reject from the staff page.</p>
                    </div>
                    <Link href="/staff?tab=leave" className="btn-secondary btn-sm">
                      Review
                    </Link>
                  </li>
                ) : null}
                </ul>
              </>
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

        <div className="space-y-5">
          <Card>
            <CardHeader title="Quick actions" icon="plus" />
            <div className="grid grid-cols-2 gap-2 p-4 pt-2">
              <QuickAction href="/batches" icon="layers" label="Create a batch" />
              <QuickAction href="/circulars" icon="megaphone" label="Post a circular" />
              <QuickAction href="/staff" icon="user" label="Invite staff" />
              <QuickAction href="/reports" icon="download" label="Open reports" />
            </div>
          </Card>

          <Card>
            <CardHeader title="Fee health" icon="wallet" />
            <div className="space-y-3 p-4 pt-2 text-sm">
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

type TeacherRow = {
  assignments: Array<{ batchId: string; batchName: string; subjectName: string }>;
  schedule: Array<{
    id: string;
    startTime: string;
    endTime: string;
    room: string | null;
    batchName: string;
    subjectName: string;
  }>;
  registers: Array<{ batchId: string; status: "draft" | "finalised" }>;
  openQueries: number;
  recentHomework: Array<{
    id: string;
    title: string;
    kind: "classwork" | "homework";
    createdAt: string;
    batchName: string;
  }>;
};

async function TeacherDashboard({ context }: { context: Context }) {
  const db = getDb();
  const org = context.organisation.id;
  const membershipId = context.membership.id;
  const today = todayISO();
  const dayOfWeek = istDayOfWeek();

  // One round trip: assignments, today's schedule, registers, queries, work.
  const result = await db.execute(sql`
    WITH mine AS (
      SELECT ta.batch_id, b.name AS batch_name, su.name AS subject_name
      FROM teacher_assignments ta
      JOIN batches b ON b.id = ta.batch_id
      JOIN subjects su ON su.id = ta.subject_id
      WHERE ta.organisation_id = ${org} AND ta.membership_id = ${membershipId}
    ),
    my_batches AS (SELECT DISTINCT batch_id FROM mine)
    SELECT
      (SELECT coalesce(json_agg(json_build_object(
          'batchId', m.batch_id, 'batchName', m.batch_name, 'subjectName', m.subject_name)), '[]'::json)
        FROM mine m) AS assignments,
      (SELECT coalesce(json_agg(json_build_object(
          'id', t.id, 'startTime', t.start_time, 'endTime', t.end_time, 'room', t.room,
          'batchName', b.name, 'subjectName', s.name) ORDER BY t.start_time), '[]'::json)
        FROM timetable_slots t
        JOIN batches b ON b.id = t.batch_id
        JOIN subjects s ON s.id = t.subject_id
        WHERE t.organisation_id = ${org} AND t.teacher_membership_id = ${membershipId}
          AND t.day_of_week = ${dayOfWeek}) AS schedule,
      (SELECT coalesce(json_agg(json_build_object('batchId', r.batch_id, 'status', r.status)), '[]'::json)
        FROM attendance_registers r
        WHERE r.organisation_id = ${org} AND r.date = ${today}::date
          AND r.batch_id IN (SELECT batch_id FROM my_batches)) AS registers,
      (SELECT count(*) FROM queries q
        WHERE q.organisation_id = ${org} AND q.status = 'open'
          AND q.batch_id IN (SELECT batch_id FROM my_batches))::int AS "openQueries",
      (SELECT coalesce(json_agg(x), '[]'::json)
        FROM (
          SELECT c.id, c.title, c.kind::text AS kind, c.created_at AS "createdAt", b.name AS "batchName"
          FROM classwork c
          JOIN batches b ON b.id = c.batch_id
          WHERE c.organisation_id = ${org} AND c.batch_id IN (SELECT batch_id FROM my_batches)
          ORDER BY c.created_at DESC LIMIT 4
        ) x) AS "recentHomework"
  `);
  const data = (result as unknown as { rows: TeacherRow[] }).rows[0];
  const assignments = data?.assignments ?? [];
  const batchMap = new Map<string, { id: string; name: string; subjects: string[] }>();
  for (const assignment of assignments) {
    const entry = batchMap.get(assignment.batchId) ?? { id: assignment.batchId, name: assignment.batchName, subjects: [] };
    entry.subjects.push(assignment.subjectName);
    batchMap.set(assignment.batchId, entry);
  }
  const assignedBatches = Array.from(batchMap.values());
  const schedule = data?.schedule ?? [];
  const registers = data?.registers ?? [];
  const recentHomework = data?.recentHomework ?? [];
  const registerStatus = new Map(registers.map((register) => [register.batchId, register.status]));
  const openQueries = Number(data?.openQueries ?? 0);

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

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-5">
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
                      <p className="font-mono text-[0.625rem] text-muted">{slot.endTime}</p>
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

        <div className="space-y-5">
          <Card>
            <CardHeader title="Quick actions" icon="plus" />
            <div className="grid grid-cols-2 gap-2 p-4 pt-2">
              <QuickAction href="/homework" icon="book" label="Post work" />
              <QuickAction href="/exams" icon="chart" label="Enter marks" />
              <QuickAction href="/queries" icon="message" label="Reply to queries" />
              <QuickAction href="/timetable" icon="calendar" label="My timetable" />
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

  type ParentRow = {
    child: {
      id: string;
      first_name: string;
      last_name: string;
      uid: string;
      roll_no: string | null;
      batch_id: string | null;
      batch_name: string | null;
    } | null;
    attendance: Array<{ status: string; value: number }>;
    billed: string;
    paid: string;
    schedule: Array<{ id: string; startTime: string; endTime: string; subjectName: string; room: string | null }>;
    homework: Array<{ id: string; title: string; kind: "classwork" | "homework"; dueDate: string | null; subjectName: string }>;
    publishedExams: number;
    notices: Array<{ id: string; title: string; publishedAt: string; batchId: string | null }>;
  };

  // One round trip: child, batch, fees, attendance, timetable, work, notices.
  const result = await db.execute(sql`
    WITH child AS (
      SELECT s.*, e.batch_id, b.name AS batch_name
      FROM students s
      LEFT JOIN enrolments e ON e.student_id = s.id AND e.active = true
      LEFT JOIN batches b ON b.id = e.batch_id
      WHERE s.id = ${childId} AND s.organisation_id = ${org}
      LIMIT 1
    ),
    info AS (
      SELECT id, batch_id, batch_name FROM child
    )
    SELECT
      (SELECT row_to_json(child) FROM child) AS child,
      (SELECT coalesce(json_agg(json_build_object('status', x.status, 'value', x.value)), '[]'::json)
        FROM (
          SELECT ar.status::text AS status, count(*)::int AS value
          FROM attendance_records ar
          JOIN attendance_registers reg ON reg.id = ar.register_id
          WHERE ar.organisation_id = ${org}
            AND ar.student_id = (SELECT id FROM info)
            AND reg.status = 'finalised'
            AND reg.date BETWEEN ${month.start}::date AND ${month.end}::date
          GROUP BY ar.status
        ) x) AS attendance,
      (SELECT coalesce(sum(f.total_paise - f.discount_paise + f.fine_paise), 0)
        FROM fee_accounts f
        WHERE f.organisation_id = ${org} AND f.student_id = (SELECT id FROM info))::bigint AS billed,
      (SELECT coalesce(sum(pay.amount_paise), 0)
        FROM payments pay
        WHERE pay.organisation_id = ${org} AND pay.student_id = (SELECT id FROM info)
          AND pay.status = 'paid')::bigint AS paid,
      (SELECT coalesce(json_agg(json_build_object(
          'id', t.id, 'startTime', t.start_time, 'endTime', t.end_time,
          'subjectName', s.name, 'room', t.room) ORDER BY t.start_time), '[]'::json)
        FROM timetable_slots t
        JOIN subjects s ON s.id = t.subject_id
        WHERE t.organisation_id = ${org}
          AND t.batch_id = (SELECT batch_id FROM info)
          AND t.day_of_week = ${dayOfWeek}) AS schedule,
      (SELECT coalesce(json_agg(x), '[]'::json)
        FROM (
          SELECT c.id, c.title, c.kind::text AS kind, c.due_date AS "dueDate", s.name AS "subjectName"
          FROM classwork c
          JOIN subjects s ON s.id = c.subject_id
          WHERE c.organisation_id = ${org} AND c.batch_id = (SELECT batch_id FROM info)
          ORDER BY c.created_at DESC LIMIT 3
        ) x) AS homework,
      (SELECT count(*) FROM exams e
        WHERE e.organisation_id = ${org} AND e.batch_id = (SELECT batch_id FROM info)
          AND e.published = true)::int AS "publishedExams",
      (SELECT coalesce(json_agg(y), '[]'::json)
        FROM (
          SELECT c.id, c.title, c.published_at AS "publishedAt", c.batch_id AS "batchId"
          FROM circulars c
          WHERE c.organisation_id = ${org}
            AND (c.audience = 'all' OR c.batch_id = (SELECT batch_id FROM info))
          ORDER BY c.published_at DESC LIMIT 3
        ) y) AS notices
  `);
  const data = (result as unknown as { rows: ParentRow[] }).rows[0];
  const child = data?.child
    ? {
        id: data.child.id,
        firstName: data.child.first_name,
        lastName: data.child.last_name,
        uid: data.child.uid,
        rollNo: data.child.roll_no,
      }
    : null;
  if (!child) {
    return (
      <Card>
        <EmptyState icon="alert" title="Child record unavailable" description="The link may have been revoked." />
      </Card>
    );
  }

  const childRow = data!.child!;
  const batch = childRow.batch_id && childRow.batch_name
    ? { batchId: childRow.batch_id, batchName: childRow.batch_name }
    : undefined;
  const attendanceRows = data?.attendance ?? [];
  const schedule = data?.schedule ?? [];
  const homework = data?.homework ?? [];
  const notices = data?.notices ?? [];

  const present = attendanceRows
    .filter((row) => row.status === "present" || row.status === "late")
    .reduce((total, row) => total + Number(row.value), 0);
  const marked = attendanceRows
    .filter((row) => row.status !== "unmarked")
    .reduce((total, row) => total + Number(row.value), 0);
  const attendancePct = marked ? percent(present, marked) : null;
  const billed = Number(data?.billed ?? 0);
  const paid = Number(data?.paid ?? 0);
  const due = Math.max(0, billed - paid);
  const published = Number(data?.publishedExams ?? 0);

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
        <div className="brand-panel flex flex-col gap-4 p-5 text-white sm:flex-row sm:items-center sm:justify-between">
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
              className="tile px-3 py-3"
            >
              <Icon name={tile.icon} size={19} className="text-primary" />
              <p className="mt-2 text-xs font-semibold text-ink">{tile.label}</p>
              {tile.meta ? <p className="mt-0.5 text-[0.6875rem] text-muted">{tile.meta}</p> : null}
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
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
