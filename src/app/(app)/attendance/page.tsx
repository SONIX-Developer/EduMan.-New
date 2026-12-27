import Link from "next/link";
import { and, count, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Icon } from "@/components/icons";
import { Badge, Card, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { getActiveSession, getBatches } from "@/lib/academics";
import { teacherBatchIds } from "@/lib/access";
import { getDb } from "@/lib/db";
import {
  attendanceRecords,
  attendanceRegisters,
  events,
  students,
} from "@/lib/db/schema";
import {
  formatDate,
  formatDateTime,
  istDayOfWeek,
  percent,
  todayISO,
  weekdayName,
} from "@/lib/format";
import { requireRole } from "@/lib/session";
import { toDateInput } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; error?: string; ok?: string }>;
}) {
  const context = await requireRole(["owner", "teacher", "parent"]);
  const params = await searchParams;

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      {context.role === "parent" ? (
        <ParentAttendance context={context} month={params.month} />
      ) : (
        <StaffAttendance context={context} />
      )}
    </>
  );
}

type Context = Awaited<ReturnType<typeof requireRole>>;

async function StaffAttendance({ context }: { context: Context }) {
  const db = getDb();
  const today = todayISO();
  const session = await getActiveSession(context.organisation.id);
  const allBatches = await getBatches(context.organisation.id, session?.id);

  let visibleBatches = allBatches;
  if (context.role === "teacher") {
    const allowed = await teacherBatchIds(db, context.organisation.id, context.membership.id);
    visibleBatches = allBatches.filter((batch) => allowed.includes(batch.id));
  }

  const batchIds = visibleBatches.map((batch) => batch.id);
  const registerRows = batchIds.length
    ? await db
        .select()
        .from(attendanceRegisters)
        .where(
          and(
            eq(attendanceRegisters.organisationId, context.organisation.id),
            eq(attendanceRegisters.date, today),
            inArray(attendanceRegisters.batchId, batchIds),
          ),
        )
    : [];
  const registerMap = new Map(registerRows.map((register) => [register.batchId, register]));

  const registerIds = registerRows.map((register) => register.id);
  const recordCounts = registerIds.length
    ? await db
        .select({ registerId: attendanceRecords.registerId, status: attendanceRecords.status, value: count() })
        .from(attendanceRecords)
        .where(inArray(attendanceRecords.registerId, registerIds))
        .groupBy(attendanceRecords.registerId, attendanceRecords.status)
    : [];
  const summaryMap = new Map<string, { present: number; absent: number; late: number }>();
  for (const row of recordCounts) {
    const entry = summaryMap.get(row.registerId) ?? { present: 0, absent: 0, late: 0 };
    if (row.status === "present") entry.present += Number(row.value);
    if (row.status === "absent") entry.absent += Number(row.value);
    if (row.status === "late") entry.late += Number(row.value);
    summaryMap.set(row.registerId, entry);
  }

  const finalised = registerRows.filter((register) => register.status === "finalised").length;
  const drafts = registerRows.filter((register) => register.status === "draft").length;

  return (
    <>
      <PageHeader
        eyebrow={`${weekdayName(istDayOfWeek())}, ${formatDate(today)}`}
        title="Attendance"
        description="Open a batch to mark, review and finalise today's register."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Batches" value={String(visibleBatches.length)} icon="layers" />
        <StatCard label="Finalised today" value={String(finalised)} icon="check-circle" tone="success" />
        <StatCard label="Drafts waiting" value={String(drafts)} icon="clock" tone={drafts > 0 ? "danger" : "neutral"} />
      </div>

      <Card className="mt-6">
        <CardHeader title="Today's registers" description={formatDate(today)} icon="clipboard" />
        {visibleBatches.length === 0 ? (
          <EmptyState
            icon="clipboard"
            title="No batches available"
            description={context.role === "teacher" ? "Ask the Owner / Principal to assign you to a batch." : "Create a batch first."}
            action={context.role === "owner" ? <Link href="/batches" className="btn-primary btn-sm">Create a batch</Link> : undefined}
          />
        ) : (
          <ul className="divide-y divide-line">
            {visibleBatches.map((batch) => {
              const register = registerMap.get(batch.id);
              const summary = register ? summaryMap.get(register.id) : undefined;
              const total = summary ? summary.present + summary.absent + summary.late : 0;
              return (
                <li key={batch.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {batch.name}
                      {batch.section ? ` · ${batch.section}` : ""}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {register
                        ? `${total} marked · ${summary?.present ?? 0} present · ${summary?.absent ?? 0} absent · ${summary?.late ?? 0} late`
                        : "Not started"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      tone={
                        register?.status === "finalised"
                          ? "success"
                          : register?.status === "draft"
                            ? "warning"
                            : "neutral"
                      }
                    >
                      {register?.status === "finalised" ? "Finalised" : register?.status === "draft" ? "Draft" : "Not started"}
                    </Badge>
                    <Link href={`/attendance/${batch.id}?date=${today}`} className="btn-secondary btn-sm">
                      {register?.status === "draft" ? "Resume" : register?.status === "finalised" ? "View" : "Mark"}
                      <Icon name="chevron-right" size={14} />
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}

async function ParentAttendance({ context, month }: { context: Context; month?: string }) {
  const db = getDb();
  const childId = context.activeChildId;

  if (!childId) {
    return (
      <Card>
        <EmptyState icon="baby" title="No linked children" description="Ask the institute to link your child." />
      </Card>
    );
  }

  const childRows = await db
    .select()
    .from(students)
    .where(and(eq(students.id, childId), eq(students.organisationId, context.organisation.id)))
    .limit(1);
  const child = childRows[0];
  if (!child) {
    return <Card><EmptyState icon="alert" title="Child record unavailable" /></Card>;
  }

  const today = todayISO();
  let selected = today.slice(0, 7);
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const candidate = `${month}-01`;
    if (candidate <= today) selected = month;
  }
  const [year, monthNumber] = selected.split("-").map(Number);
  const start = `${selected}-01`;
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const end = `${selected}-${String(lastDay).padStart(2, "0")}`;

  const [records, holidays] = await Promise.all([
    db
      .select({ date: attendanceRegisters.date, status: attendanceRecords.status, note: attendanceRecords.note })
      .from(attendanceRecords)
      .innerJoin(attendanceRegisters, eq(attendanceRegisters.id, attendanceRecords.registerId))
      .where(
        and(
          eq(attendanceRecords.organisationId, context.organisation.id),
          eq(attendanceRecords.studentId, child.id),
          eq(attendanceRegisters.status, "finalised"),
          gte(attendanceRegisters.date, start),
          lte(attendanceRegisters.date, end),
        ),
      ),
    db
      .select()
      .from(events)
      .where(
        and(
          eq(events.organisationId, context.organisation.id),
          eq(events.type, "holiday"),
          gte(events.date, start),
          lte(events.date, end),
        ),
      )
      .orderBy(events.date),
  ]);

  const recordMap = new Map(records.map((record) => [record.date, record]));
  const holidaySet = new Set(holidays.map((holiday) => holiday.date));
  const present = records.filter((record) => record.status === "present" || record.status === "late").length;
  const marked = records.length;
  const absent = records.filter((record) => record.status === "absent").length;
  const late = records.filter((record) => record.status === "late").length;

  const firstWeekday = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const cells: Array<{ day: number; date: string } | null> = [];
  for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
  for (let day = 1; day <= lastDay; day += 1) {
    cells.push({ day, date: `${selected}-${String(day).padStart(2, "0")}` });
  }

  const prevMonth = new Date(Date.UTC(year, monthNumber - 2, 1));
  const nextMonth = new Date(Date.UTC(year, monthNumber, 1));
  const prev = toDateInput(prevMonth).slice(0, 7);
  const next = toDateInput(nextMonth).slice(0, 7);
  const selectedLabel = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${selected}-01T00:00:00Z`));

  const lastFinalisedRows = await db
    .select({ finalisedAt: attendanceRegisters.finalisedAt })
    .from(attendanceRegisters)
    .innerJoin(attendanceRecords, eq(attendanceRecords.registerId, attendanceRegisters.id))
    .where(
      and(
        eq(attendanceRecords.studentId, child.id),
        eq(attendanceRegisters.organisationId, context.organisation.id),
        eq(attendanceRegisters.status, "finalised"),
      ),
    )
    .orderBy(desc(attendanceRegisters.date))
    .limit(1);

  return (
    <>
      <PageHeader
        eyebrow={child.uid}
        title={`${child.firstName}'s attendance`}
        description={`${selectedLabel} · ${marked} marked day${marked === 1 ? "" : "s"}`}
      />

      <div className="grid gap-3 sm:grid-cols-4">
        <StatCard label="Attendance" value={marked ? `${percent(present, marked)}%` : "—"} icon="clipboard" tone="success" />
        <StatCard label="Present" value={String(present)} icon="check-circle" tone="success" />
        <StatCard label="Absent" value={String(absent)} icon="x-circle" tone="danger" />
        <StatCard label="Late" value={String(late)} icon="clock" tone="neutral" />
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <Link href={`/attendance?month=${prev}`} className="btn-ghost btn-sm" aria-label="Previous month">
            <Icon name="chevron-right" size={16} className="rotate-180" />
            {prev}
          </Link>
          <h2 className="text-sm font-semibold text-ink">{selectedLabel}</h2>
          {next <= today.slice(0, 7) ? (
            <Link href={`/attendance?month=${next}`} className="btn-ghost btn-sm" aria-label="Next month">
              {next}
              <Icon name="chevron-right" size={16} />
            </Link>
          ) : (
            <span className="w-20" />
          )}
        </div>
        <div className="p-3 sm:p-4">
          <div className="grid grid-cols-7 gap-1 text-center">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div key={day} className="py-1 text-[0.625rem] font-semibold uppercase tracking-wide text-muted">
                {day}
              </div>
            ))}
            {cells.map((cell, index) => {
              if (!cell) return <div key={`empty-${index}`} />;
              const record = recordMap.get(cell.date);
              const isHoliday = holidaySet.has(cell.date);
              const isFuture = cell.date > today;
              const tone = isHoliday
                ? "bg-purple-100 text-purple-800 dark:bg-purple-950/50 dark:text-purple-300"
                : record?.status === "present"
                  ? "bg-accent-soft text-accent"
                  : record?.status === "absent"
                    ? "bg-red-100 text-danger dark:bg-red-950/60"
                    : record?.status === "late"
                      ? "bg-amber-100 text-warning dark:bg-amber-950/60"
                      : isFuture
                        ? "text-muted/40"
                        : "bg-surface-2 text-muted";
              return (
                <div
                  key={cell.date}
                  title={
                    isHoliday
                      ? "Holiday"
                      : record
                        ? `${record.status}${record.note ? ` · ${record.note}` : ""}`
                        : "No record"
                  }
                  className={`flex aspect-square flex-col items-center justify-center rounded text-xs font-medium ${tone}`}
                >
                  <span>{cell.day}</span>
                  {record ? <span className="text-[0.5625rem] capitalize">{record.status.slice(0, 1).toUpperCase()}</span> : null}
                  {isHoliday ? <span className="text-[0.5625rem]">H</span> : null}
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-3 border-t border-line pt-3 text-[0.6875rem] text-muted">
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-accent-soft" /> Present</span>
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-red-200" /> Absent</span>
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-amber-200" /> Late</span>
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-purple-200" /> Holiday</span>
          </div>
        </div>
      </Card>

      {holidays.length > 0 ? (
        <Card className="mt-4">
          <CardHeader title="Holidays this month" icon="calendar" />
          <ul className="divide-y divide-line">
            {holidays.map((holiday) => (
              <li key={holiday.id} className="flex items-center justify-between px-4 py-2.5">
                <span className="text-sm text-ink">{holiday.title}</span>
                <span className="text-xs text-muted">{formatDate(holiday.date)}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {records.some((record) => record.note) ? (
        <p className="mt-3 text-xs text-muted">
          Notes: {records.filter((record) => record.note).map((record) => `${formatDate(record.date)}: ${record.note}`).join(" · ")}
        </p>
      ) : null}
      <p className="mt-3 text-[0.6875rem] text-muted">
        Last finalised register: {formatDateTime(lastFinalisedRows[0]?.finalisedAt ?? null)}
      </p>
    </>
  );
}
