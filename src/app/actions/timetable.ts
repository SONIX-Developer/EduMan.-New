"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { batches, events, memberships, subjects, timetableSlots } from "@/lib/db/schema";
import { newId } from "@/lib/ids";
import { requireContext } from "@/lib/session";

function back(path: string, key: "error" | "ok", message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(message)}`);
}

const slotSchema = z.object({
  batchId: z.string().min(1),
  subjectId: z.string().min(1),
  teacherMembershipId: z.string().trim().optional().default(""),
  dayOfWeek: z.coerce.number().int().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a start time like 09:00."),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter an end time like 10:00."),
  room: z.string().trim().max(40).optional().default(""),
});

export async function createTimetableSlot(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/timetable", "error", "Only an Owner / Principal can edit the timetable.");

  const parsed = slotSchema.safeParse({
    batchId: formData.get("batchId"),
    subjectId: formData.get("subjectId"),
    teacherMembershipId: formData.get("teacherMembershipId") ?? "",
    dayOfWeek: formData.get("dayOfWeek"),
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
    room: formData.get("room") ?? "",
  });
  if (!parsed.success) back("/timetable", "error", parsed.error.issues[0]?.message ?? "Check the form.");
  if (parsed.data.endTime <= parsed.data.startTime) back("/timetable", "error", "End time must be after the start time.");

  const db = getDb();
  const [batch] = await db
    .select({ id: batches.id })
    .from(batches)
    .where(and(eq(batches.id, parsed.data.batchId), eq(batches.organisationId, context.organisation.id)))
    .limit(1);
  const [subject] = await db
    .select({ id: subjects.id })
    .from(subjects)
    .where(and(eq(subjects.id, parsed.data.subjectId), eq(subjects.organisationId, context.organisation.id)))
    .limit(1);
  if (!batch || !subject) back("/timetable", "error", "Choose a valid batch and subject.");

  if (parsed.data.teacherMembershipId) {
    const [teacher] = await db
      .select({ id: memberships.id, role: memberships.role })
      .from(memberships)
      .where(
        and(
          eq(memberships.id, parsed.data.teacherMembershipId),
          eq(memberships.organisationId, context.organisation.id),
          eq(memberships.active, true),
        ),
      )
      .limit(1);
    if (!teacher || teacher.role === "parent") back("/timetable", "error", "Choose a valid teacher.");
  }

  try {
    await db.insert(timetableSlots).values({
      id: newId(),
      organisationId: context.organisation.id,
      batchId: parsed.data.batchId,
      subjectId: parsed.data.subjectId,
      teacherMembershipId: parsed.data.teacherMembershipId || null,
      dayOfWeek: parsed.data.dayOfWeek,
      startTime: parsed.data.startTime,
      endTime: parsed.data.endTime,
      room: parsed.data.room || null,
    });
  } catch (error) {
    console.error("Create timetable slot failed", error instanceof Error ? error.message : "unknown");
    back("/timetable", "error", "Could not add the slot.");
  }

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "timetable.slot_created",
    entity: "timetable_slot",
    summary: `Timetable slot added on day ${parsed.data.dayOfWeek} at ${parsed.data.startTime}.`,
  });
  redirect("/timetable?ok=Slot%20added.");
}

export async function deleteTimetableSlot(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/timetable", "error", "Only an Owner / Principal can edit the timetable.");
  const slotId = String(formData.get("slotId") ?? "");
  const db = getDb();
  await db
    .delete(timetableSlots)
    .where(
      and(
        eq(timetableSlots.id, slotId),
        eq(timetableSlots.organisationId, context.organisation.id),
      ),
    );
  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "timetable.slot_deleted",
    entity: "timetable_slot",
    entityId: slotId,
    summary: "Timetable slot removed.",
  });
  redirect("/timetable?ok=Slot%20removed.");
}

const eventSchema = z.object({
  title: z.string().trim().min(1, "Enter an event title.").max(100),
  description: z.string().trim().max(500).optional().default(""),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date."),
  type: z.enum(["holiday", "event"]),
});

export async function createEvent(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/timetable", "error", "Only an Owner / Principal can add events.");

  const parsed = eventSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    date: formData.get("date"),
    type: formData.get("type") ?? "event",
  });
  if (!parsed.success) back("/timetable", "error", parsed.error.issues[0]?.message ?? "Check the event.");

  const db = getDb();
  await db.insert(events).values({
    id: newId(),
    organisationId: context.organisation.id,
    title: parsed.data.title,
    description: parsed.data.description || null,
    date: parsed.data.date,
    type: parsed.data.type,
    createdBy: context.membership.id,
  });

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "event.created",
    entity: "event",
    summary: `${parsed.data.type === "holiday" ? "Holiday" : "Event"} ${parsed.data.title} added.`,
  });
  redirect("/timetable?ok=Event%20added.");
}

export async function deleteEvent(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/timetable", "error", "Only an Owner / Principal can remove events.");
  const eventId = String(formData.get("eventId") ?? "");
  const db = getDb();
  await db
    .delete(events)
    .where(and(eq(events.id, eventId), eq(events.organisationId, context.organisation.id)));
  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "event.deleted",
    entity: "event",
    entityId: eventId,
    summary: "Calendar event removed.",
  });
  redirect("/timetable?ok=Event%20removed.");
}
