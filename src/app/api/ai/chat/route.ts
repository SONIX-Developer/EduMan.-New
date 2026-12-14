import { and, count, desc, eq, gte, inArray, lte, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAIResponse } from "@/lib/ai/assistant";
import { teacherBatchIds } from "@/lib/access";
import { getDb } from "@/lib/db";
import {
  attendanceRecords,
  attendanceRegisters,
  batches,
  circulars,
  classwork,
  exams,
  feeAccounts,
  payments,
  queries,
  students,
} from "@/lib/db/schema";
import { currentMonthRange, formatINR, percent, todayISO } from "@/lib/format";
import { ROLE_LABELS, type Role } from "@/lib/permissions";
import { rateLimit } from "@/lib/rate-limit";
import { getAppContext } from "@/lib/session";

export const dynamic = "force-dynamic";

function isRole(value: unknown): value is Role {
  return value === "owner" || value === "teacher" || value === "parent";
}

async function scopedFacts(context: NonNullable<Awaited<ReturnType<typeof getAppContext>>>): Promise<string[]> {
  const db = getDb();
  const org = context.organisation.id;
  const facts: string[] = [
    `Institute: ${context.organisation.name}. Type: ${context.organisation.kind}.`,
    `You are signed in as ${ROLE_LABELS[context.role]}.`,
  ];
  const month = currentMonthRange();
  const today = todayISO();

  if (context.role === "owner") {
    const [studentCount, billedRows, paidRows, attendanceRows, draftRows, openQueries, recentWork, notices] =
      await Promise.all([
        db.select({ value: count() }).from(students).where(and(eq(students.organisationId, org), eq(students.status, "active"))),
        db.select({ total: sql<number>`coalesce(sum(${feeAccounts.totalPaise} - ${feeAccounts.discountPaise} + ${feeAccounts.finePaise}), 0)` }).from(feeAccounts).where(eq(feeAccounts.organisationId, org)),
        db.select({ total: sql<number>`coalesce(sum(${payments.amountPaise}), 0)` }).from(payments).where(and(eq(payments.organisationId, org), eq(payments.status, "paid"))),
        db.select({ status: attendanceRecords.status, value: count() }).from(attendanceRecords).innerJoin(attendanceRegisters, eq(attendanceRegisters.id, attendanceRecords.registerId)).where(and(eq(attendanceRecords.organisationId, org), eq(attendanceRegisters.date, today))).groupBy(attendanceRecords.status),
        db.select({ value: count() }).from(attendanceRegisters).where(and(eq(attendanceRegisters.organisationId, org), eq(attendanceRegisters.date, today), eq(attendanceRegisters.status, "draft"))),
        db.select({ value: count() }).from(queries).where(and(eq(queries.organisationId, org), eq(queries.status, "open"))),
        db.select({ title: classwork.title, batchName: batches.name }).from(classwork).innerJoin(batches, eq(batches.id, classwork.batchId)).where(eq(classwork.organisationId, org)).orderBy(desc(classwork.createdAt)).limit(3),
        db.select({ title: circulars.title }).from(circulars).where(eq(circulars.organisationId, org)).orderBy(desc(circulars.publishedAt)).limit(3),
      ]);
    const billed = Number(billedRows[0]?.total ?? 0);
    const paid = Number(paidRows[0]?.total ?? 0);
    const present = attendanceRows.filter((r) => r.status === "present" || r.status === "late").reduce((s, r) => s + Number(r.value), 0);
    const marked = attendanceRows.filter((r) => r.status !== "unmarked").reduce((s, r) => s + Number(r.value), 0);
    facts.push(`Active students: ${Number(studentCount[0]?.value ?? 0)}.`);
    facts.push(`Fees collected: ${formatINR(paid)}. Outstanding dues: ${formatINR(Math.max(0, billed - paid))}. Fees are recorded manually. No payment gateway is active.`);
    facts.push(marked ? `Attendance today: ${percent(present, marked)}% present or late.` : "Attendance today: no register marked yet.");
    facts.push(`Draft attendance registers today: ${Number(draftRows[0]?.value ?? 0)}. Open parent queries: ${Number(openQueries[0]?.value ?? 0)}.`);
    for (const item of recentWork) facts.push(`Recent work: ${item.title} for ${item.batchName}.`);
    for (const item of notices) facts.push(`Recent circular: ${item.title}.`);
    return facts;
  }

  if (context.role === "teacher") {
    const batchIds = await teacherBatchIds(db, org, context.membership.id);
    if (batchIds.length === 0) {
      facts.push("No batches are assigned to you yet. Ask the Owner / Principal to assign a batch and subject.");
      return facts;
    }
    const [openQueries, recentWork, registers] = await Promise.all([
      db.select({ value: count() }).from(queries).where(and(eq(queries.organisationId, org), eq(queries.status, "open"), inArray(queries.batchId, batchIds))),
      db.select({ title: classwork.title, batchName: batches.name, dueDate: classwork.dueDate }).from(classwork).innerJoin(batches, eq(batches.id, classwork.batchId)).where(and(eq(classwork.organisationId, org), inArray(classwork.batchId, batchIds))).orderBy(desc(classwork.createdAt)).limit(3),
      db.select({ batchId: attendanceRegisters.batchId, status: attendanceRegisters.status }).from(attendanceRegisters).where(and(eq(attendanceRegisters.organisationId, org), eq(attendanceRegisters.date, today), inArray(attendanceRegisters.batchId, batchIds))),
    ]);
    facts.push(`Assigned batches: ${batchIds.length}. Open parent queries: ${Number(openQueries[0]?.value ?? 0)}.`);
    facts.push(registers.length ? `Attendance registers today: ${registers.map((r) => r.status).join(", ")}.` : "Attendance today: no register started for your batches yet.");
    for (const item of recentWork) facts.push(`Recent work: ${item.title} for ${item.batchName}${item.dueDate ? `, due ${item.dueDate}` : ""}.`);
    return facts;
  }

  const childId = context.activeChildId;
  if (!childId) {
    facts.push("No child is linked to your account yet. Ask the institute to link your child.");
    return facts;
  }
  const [childRows, attendanceRows, accountRows, paidRows, recentWork, publishedExams, notices] = await Promise.all([
    db.select({ firstName: students.firstName, uid: students.uid }).from(students).where(and(eq(students.id, childId), eq(students.organisationId, org))).limit(1),
    db.select({ status: attendanceRecords.status, value: count() }).from(attendanceRecords).innerJoin(attendanceRegisters, eq(attendanceRegisters.id, attendanceRecords.registerId)).where(and(eq(attendanceRecords.organisationId, org), eq(attendanceRecords.studentId, childId), eq(attendanceRegisters.status, "finalised"), gte(attendanceRegisters.date, month.start), lte(attendanceRegisters.date, month.end))).groupBy(attendanceRecords.status),
    db.select({ total: sql<number>`coalesce(sum(${feeAccounts.totalPaise} - ${feeAccounts.discountPaise} + ${feeAccounts.finePaise}), 0)` }).from(feeAccounts).where(and(eq(feeAccounts.organisationId, org), eq(feeAccounts.studentId, childId))),
    db.select({ total: sql<number>`coalesce(sum(${payments.amountPaise}), 0)` }).from(payments).where(and(eq(payments.organisationId, org), eq(payments.studentId, childId), eq(payments.status, "paid"))),
    db.select({ title: classwork.title, dueDate: classwork.dueDate }).from(classwork).where(eq(classwork.organisationId, org)).orderBy(desc(classwork.createdAt)).limit(3),
    db.select({ value: count() }).from(exams).where(and(eq(exams.organisationId, org), eq(exams.published, true))),
    db.select({ title: circulars.title }).from(circulars).where(eq(circulars.organisationId, org)).orderBy(desc(circulars.publishedAt)).limit(3),
  ]);
  const child = childRows[0];
  const present = attendanceRows.filter((r) => r.status === "present" || r.status === "late").reduce((s, r) => s + Number(r.value), 0);
  const marked = attendanceRows.filter((r) => r.status !== "unmarked").reduce((s, r) => s + Number(r.value), 0);
  const billed = Number(accountRows[0]?.total ?? 0);
  const paid = Number(paidRows[0]?.total ?? 0);
  if (child) facts.push(`Your child: ${child.firstName} (${child.uid}).`);
  facts.push(marked ? `Attendance this month: ${percent(present, marked)}%.` : "Attendance this month: no finalised register yet.");
  facts.push(`Fees paid: ${formatINR(paid)}. Balance due: ${formatINR(Math.max(0, billed - paid))}. Payments are recorded manually. No payment gateway is active.`);
  facts.push(`Published exams: ${Number(publishedExams[0]?.value ?? 0)}.`);
  for (const item of recentWork) facts.push(`Recent homework: ${item.title}${item.dueDate ? `, due ${item.dueDate}` : ""}.`);
  for (const item of notices) facts.push(`Recent circular: ${item.title}.`);
  return facts;
}

export async function POST(request: Request) {
  const context = await getAppContext();
  if (!context) {
    return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  }

  const limit = await rateLimit(`ai-chat:${context.user.id}`, 30, 60);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many questions. Please wait a minute and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const payload = body as { message?: unknown; role?: unknown };
  const message = typeof payload.message === "string" ? payload.message.trim() : "";
  if (!message || message.length > 500) {
    return NextResponse.json({ error: "Ask a short question." }, { status: 400 });
  }
  if (!isRole(payload.role) || payload.role !== context.role) {
    return NextResponse.json({ error: "Role does not match your account." }, { status: 403 });
  }

  const facts = await scopedFacts(context);
  const response = await getAIResponse(message, context.role, {
    instituteName: context.organisation.name,
    instituteKind: context.organisation.kind,
    roleName: ROLE_LABELS[context.role],
    facts,
  });
  return NextResponse.json({ response });
}
