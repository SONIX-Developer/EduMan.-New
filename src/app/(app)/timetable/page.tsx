import Link from "next/link";
import { and, asc, eq, gte, inArray, or } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui";
import {
  createEvent,
  createTimetableSlot,
  deleteEvent,
  deleteTimetableSlot,
} from "@/app/actions/timetable";
import { getActiveSession, getBatches, getSubjects } from "@/lib/academics";
import { teacherBatchIds } from "@/lib/access";
import { getDb } from "@/lib/db";
import {
  batches,
  events,
  memberships,
  subjects,
  timetableSlots,
  user,
} from "@/lib/db/schema";
import { formatDate, todayISO, WEEKDAYS } from "@/lib/format";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export default async function TimetablePage({
  searchParams,
}: {
  searchParams: Promise<{ batch?: string; error?: string; ok?: string }>;
}) {
  const context = await requireRole(["owner", "teacher", "parent"]);
  const params = await searchParams;
  const db = getDb();
  const session = await getActiveSession(context.organisation.id);
  const allBatches = await getBatches(context.organisation.id, session?.id);
  const subjectList = await getSubjects(context.organisation.id);

  let visibleBatches = allBatches;
  if (context.role === "teacher") {
    const allowed = await teacherBatchIds(db, context.organisation.id, context.membership.id);
    visibleBatches = allBatches.filter((batch) => allowed.includes(batch.id));
  }

  let selectedBatch = "";
  if (context.role === "owner") {
    selectedBatch = params.batch && allBatches.some((batch) => batch.id === params.batch)
      ? params.batch
      : allBatches[0]?.id ?? "";
  }
  if (context.role === "parent") {
    selectedBatch = context.children.find((child) => child.id === context.activeChildId)?.batchId ?? "";
  }

  const batchIds =
    context.role === "owner"
      ? selectedBatch
        ? [selectedBatch]
        : []
      : context.role === "teacher"
        ? visibleBatches.map((batch) => batch.id)
        : selectedBatch
          ? [selectedBatch]
          : [];

  const slots = batchIds.length
    ? await db
        .select({
          slot: timetableSlots,
          subjectName: subjects.name,
          batchName: batches.name,
          teacherName: user.name,
        })
        .from(timetableSlots)
        .innerJoin(subjects, eq(subjects.id, timetableSlots.subjectId))
        .innerJoin(batches, eq(batches.id, timetableSlots.batchId))
        .leftJoin(memberships, eq(memberships.id, timetableSlots.teacherMembershipId))
        .leftJoin(user, eq(user.id, memberships.userId))
        .where(
          and(
            eq(timetableSlots.organisationId, context.organisation.id),
            inArray(timetableSlots.batchId, batchIds),
          ),
        )
        .orderBy(asc(timetableSlots.startTime))
    : [];

  const [eventRows, teacherOptions] = await Promise.all([
    db
      .select()
      .from(events)
      .where(
        and(
          eq(events.organisationId, context.organisation.id),
          gte(events.date, todayISO()),
        ),
      )
      .orderBy(asc(events.date))
      .limit(20),
    context.role === "owner"
      ? db
          .select({ membershipId: memberships.id, name: user.name })
          .from(memberships)
          .innerJoin(user, eq(user.id, memberships.userId))
          .where(
            and(
              eq(memberships.organisationId, context.organisation.id),
              eq(memberships.active, true),
              or(eq(memberships.role, "teacher"), eq(memberships.role, "owner")),
            ),
          )
          .orderBy(user.name)
      : Promise.resolve([]),
  ]);

  const canCreate = context.role === "owner";
  const selectedBatchRow = allBatches.find((batch) => batch.id === selectedBatch);

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        eyebrow={context.role === "parent" ? context.organisation.name : selectedBatchRow?.name}
        title="Timetable"
        description={
          context.role === "parent"
            ? "Weekly schedule and upcoming holidays for the active child."
            : context.role === "teacher"
              ? "Weekly schedule for your assigned batches."
              : "Weekly class timetable and institute calendar."
        }
      />

      {context.role === "owner" ? (
        <div className="mb-4">
          <form className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="timetable-batch" className="label">Batch</label>
              <select id="timetable-batch" name="batch" defaultValue={selectedBatch} className="input min-h-9 w-56 py-1">
                {allBatches.map((batch) => (
                  <option key={batch.id} value={batch.id}>{batch.name}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn-secondary">View</button>
          </form>
        </div>
      ) : null}

      {batchIds.length === 0 ? (
        <Card>
          <EmptyState
            icon="calendar"
            title={context.role === "parent" ? "No batch assigned" : "No batches available"}
            description={context.role === "parent" ? "Ask the institute to enrol your child in a batch." : "Create a batch first."}
            action={context.role === "owner" ? <Link href="/batches" className="btn-primary btn-sm">Create batch</Link> : undefined}
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {DAY_ORDER.map((day) => {
            const daySlots = slots.filter(({ slot }) => slot.dayOfWeek === day);
            return (
              <div key={day} className="card overflow-hidden">
                <div className="flex items-center justify-between border-b border-line bg-surface-2 px-3 py-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted">{WEEKDAYS[day]}</span>
                  <span className="text-[0.6875rem] text-muted">{daySlots.length} period{daySlots.length === 1 ? "" : "s"}</span>
                </div>
                {daySlots.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-muted">No classes</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {daySlots.map(({ slot, subjectName, batchName, teacherName }) => (
                      <li key={slot.id} className="px-3 py-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">{subjectName}</p>
                            <p className="font-mono text-[0.6875rem] text-muted">
                              {slot.startTime}–{slot.endTime}
                            </p>
                            <p className="truncate text-[0.6875rem] text-muted">
                              {batchName}
                              {teacherName ? ` · ${teacherName}` : ""}
                              {slot.room ? ` · ${slot.room}` : ""}
                            </p>
                          </div>
                          {canCreate ? (
                            <form action={deleteTimetableSlot}>
                              <input type="hidden" name="slotId" value={slot.id} />
                              <button type="submit" className="btn-ghost min-h-7 px-1.5 text-[0.6875rem] text-danger" aria-label="Remove slot">
                                ×
                              </button>
                            </form>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader title="Calendar & events" description="Upcoming holidays and institute events." icon="calendar" />
          {eventRows.length === 0 ? (
            <EmptyState icon="calendar" title="No upcoming events" />
          ) : (
            <ul className="divide-y divide-line">
              {eventRows.map((event) => (
                <li key={event.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className={`badge ${event.type === "holiday" ? "badge-primary" : "badge-neutral"}`}>
                      {event.type === "holiday" ? "Holiday" : "Event"}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-ink">{event.title}</p>
                      <p className="text-xs text-muted">{formatDate(event.date)}{event.description ? ` · ${event.description}` : ""}</p>
                    </div>
                  </div>
                  {canCreate ? (
                    <form action={deleteEvent}>
                      <input type="hidden" name="eventId" value={event.id} />
                      <button type="submit" className="btn-ghost btn-sm text-danger">Remove</button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>

        {canCreate ? (
          <div className="space-y-6">
            <Card>
              <CardHeader title="Add a period" icon="plus" />
              <form action={createTimetableSlot} className="space-y-3 p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Batch" htmlFor="slot-batch" required>
                    <select id="slot-batch" name="batchId" required className="input" defaultValue={selectedBatch}>
                      {allBatches.map((batch) => (
                        <option key={batch.id} value={batch.id}>{batch.name}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Subject" htmlFor="slot-subject" required>
                    <select id="slot-subject" name="subjectId" required className="input" defaultValue="">
                      <option value="" disabled>Choose subject</option>
                      {subjectList.map((subject) => (
                        <option key={subject.id} value={subject.id}>{subject.name}</option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Day" htmlFor="slot-day" required>
                    <select id="slot-day" name="dayOfWeek" required className="input" defaultValue="1">
                      {DAY_ORDER.map((day) => (
                        <option key={day} value={day}>{WEEKDAYS[day]}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Teacher (optional)" htmlFor="slot-teacher">
                    <select id="slot-teacher" name="teacherMembershipId" className="input" defaultValue="">
                      <option value="">Not set</option>
                      {teacherOptions.map((teacher) => (
                        <option key={teacher.membershipId} value={teacher.membershipId}>{teacher.name}</option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Start" htmlFor="slot-start" required>
                    <input id="slot-start" name="startTime" type="time" required className="input" defaultValue="09:00" />
                  </Field>
                  <Field label="End" htmlFor="slot-end" required>
                    <input id="slot-end" name="endTime" type="time" required className="input" defaultValue="10:00" />
                  </Field>
                </div>
                <Field label="Room" htmlFor="slot-room">
                  <input id="slot-room" name="room" className="input" />
                </Field>
                <button type="submit" className="btn-primary w-full" disabled={subjectList.length === 0}>
                  Add period
                </button>
              </form>
            </Card>

            <Card>
              <CardHeader title="Add a holiday or event" icon="calendar" />
              <form action={createEvent} className="space-y-3 p-4">
                <Field label="Title" htmlFor="event-title" required>
                  <input id="event-title" name="title" required className="input" placeholder="Independence Day" />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Date" htmlFor="event-date" required>
                    <input id="event-date" name="date" type="date" required className="input" />
                  </Field>
                  <Field label="Type" htmlFor="event-type">
                    <select id="event-type" name="type" className="input" defaultValue="holiday">
                      <option value="holiday">Holiday</option>
                      <option value="event">Event</option>
                    </select>
                  </Field>
                </div>
                <Field label="Description" htmlFor="event-description">
                  <input id="event-description" name="description" className="input" />
                </Field>
                <button type="submit" className="btn-secondary w-full">Add to calendar</button>
              </form>
            </Card>
          </div>
        ) : (
          <Card>
            <CardHeader title="Timetable notes" icon="info" />
            <div className="p-4 text-sm text-muted">
              <p>Periods come from the institute timetable. If something looks wrong, contact the institute office.</p>
              <p className="mt-2">Holidays and events appear on the left.</p>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
