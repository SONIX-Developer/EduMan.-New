"use server";

import { and, eq, gte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";
import {
  academicSessions,
  batches,
  feeAccounts,
  feeStructures,
  payments,
  students,
} from "@/lib/db/schema";
import { newId, nextReceiptNo } from "@/lib/ids";
import { parseRupeesToPaise } from "@/lib/money";
import { canRecordFees } from "@/lib/permissions";
import { requireContext } from "@/lib/session";

function back(path: string, key: "error" | "ok", message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(message)}`);
}

const structureSchema = z.object({
  name: z.string().trim().min(1, "Enter a fee name.").max(80),
  sessionId: z.string().min(1, "Choose an academic session."),
  batchId: z.string().trim().optional().default(""),
  amount: z.string().min(1, "Enter an amount."),
  frequency: z.enum(["one_time", "monthly", "term", "custom"]),
  dueDay: z.string().trim().optional().default(""),
  dueDate: z.string().trim().optional().default(""),
  description: z.string().trim().max(300).optional().default(""),
});

export async function createFeeStructure(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/fees/structures", "error", "Only an Owner / Principal can create fee structures.");

  const parsed = structureSchema.safeParse({
    name: formData.get("name"),
    sessionId: formData.get("sessionId"),
    batchId: formData.get("batchId") ?? "",
    amount: formData.get("amount"),
    frequency: formData.get("frequency") ?? "one_time",
    dueDay: formData.get("dueDay") ?? "",
    dueDate: formData.get("dueDate") ?? "",
    description: formData.get("description") ?? "",
  });
  if (!parsed.success) back("/fees/structures", "error", parsed.error.issues[0]?.message ?? "Check the form.");

  const amountPaise = parseRupeesToPaise(parsed.data.amount);
  if (amountPaise === null || amountPaise <= 0) back("/fees/structures", "error", "Enter a valid fee amount.");

  const dueDay = parsed.data.dueDay ? Number(parsed.data.dueDay) : null;
  if (dueDay !== null && (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31)) {
    back("/fees/structures", "error", "Due day must be between 1 and 31.");
  }

  const db = getDb();
  const sessionRows = await db
    .select({ id: academicSessions.id })
    .from(academicSessions)
    .where(
      and(
        eq(academicSessions.id, parsed.data.sessionId),
        eq(academicSessions.organisationId, context.organisation.id),
      ),
    )
    .limit(1);
  if (sessionRows.length === 0) back("/fees/structures", "error", "Academic session not found.");

  if (parsed.data.batchId) {
    const batchRows = await db
      .select({ id: batches.id })
      .from(batches)
      .where(
        and(
          eq(batches.id, parsed.data.batchId),
          eq(batches.organisationId, context.organisation.id),
        ),
      )
      .limit(1);
    if (batchRows.length === 0) back("/fees/structures", "error", "Batch not found.");
  }

  const structureId = newId();
  try {
    await db.transaction(async (tx) => {
      await tx.insert(feeStructures).values({
        id: structureId,
        organisationId: context.organisation.id,
        academicSessionId: parsed.data.sessionId,
        name: parsed.data.name,
        batchId: parsed.data.batchId || null,
        amountPaise,
        frequency: parsed.data.frequency,
        dueDay,
        description: parsed.data.description || null,
      });

      if (parsed.data.batchId) {
        const { enrolments } = await import("@/lib/db/schema");
        const enrolled = await tx
          .select({ studentId: enrolments.studentId })
          .from(enrolments)
          .where(
            and(
              eq(enrolments.organisationId, context.organisation.id),
              eq(enrolments.batchId, parsed.data.batchId),
              eq(enrolments.active, true),
            ),
          );
        const dueDate = parsed.data.dueDate || null;
        for (const enrol of enrolled) {
          await tx
            .insert(feeAccounts)
            .values({
              id: newId(),
              organisationId: context.organisation.id,
              studentId: enrol.studentId,
              structureId,
              totalPaise: amountPaise,
              dueDate,
            })
            .onConflictDoNothing();
        }
      }
    });
  } catch (error) {
    console.error("Create fee structure failed", error instanceof Error ? error.message : "unknown");
    back("/fees/structures", "error", "Could not create the fee structure. Check the session and batch.");
  }

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "fee_structure.created",
    entity: "fee_structure",
    entityId: structureId,
    summary: `Fee structure ${parsed.data.name} created.`,
  });

  redirect("/fees/structures?ok=Fee%20structure%20created.");
}

export async function assignFeeToStudent(formData: FormData) {
  const context = await requireContext();
  if (!canRecordFees(context.membership)) back("/fees/structures", "error", "You cannot assign fees.");

  const structureId = String(formData.get("structureId") ?? "");
  const studentId = String(formData.get("studentId") ?? "");
  const db = getDb();
  const [structure] = await db
    .select()
    .from(feeStructures)
    .where(
      and(
        eq(feeStructures.id, structureId),
        eq(feeStructures.organisationId, context.organisation.id),
      ),
    )
    .limit(1);
  const [student] = await db
    .select()
    .from(students)
    .where(and(eq(students.id, studentId), eq(students.organisationId, context.organisation.id)))
    .limit(1);
  if (!structure || !student) back("/fees/structures", "error", "Choose a valid fee structure and student.");

  try {
    await db
      .insert(feeAccounts)
      .values({
        id: newId(),
        organisationId: context.organisation.id,
        studentId,
        structureId,
        totalPaise: structure.amountPaise,
        dueDate: structure.dueDay
          ? `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(structure.dueDay).padStart(2, "0")}`
          : null,
      })
      .onConflictDoNothing();
  } catch (error) {
    console.error("Assign fee failed", error instanceof Error ? error.message : "unknown");
    back("/fees/structures", "error", "Could not assign the fee.");
  }

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "fee_account.assigned",
    entity: "student",
    entityId: studentId,
    summary: `Fee ${structure.name} assigned to ${student.uid}.`,
  });
  redirect(`/fees/student/${studentId}?ok=Fee%20assigned.`);
}

export async function recordPayment(formData: FormData) {
  const context = await requireContext();
  if (!canRecordFees(context.membership)) back("/fees", "error", "You are not allowed to record fees.");

  const studentId = String(formData.get("studentId") ?? "");
  const feeAccountId = String(formData.get("feeAccountId") ?? "");
  const amount = String(formData.get("amount") ?? "");
  const method = String(formData.get("method") ?? "");
  const reference = String(formData.get("reference") ?? "").trim();
  const paidAt = String(formData.get("paidAt") ?? "");
  const note = String(formData.get("note") ?? "").trim();

  const amountPaise = parseRupeesToPaise(amount);
  if (amountPaise === null || amountPaise <= 0) back(`/fees/student/${studentId}`, "error", "Enter a valid payment amount.");
  if (!["cash", "upi", "bank_transfer", "cheque"].includes(method)) {
    back(`/fees/student/${studentId}`, "error", "Choose a payment method.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidAt)) back(`/fees/student/${studentId}`, "error", "Choose the payment date.");

  const db = getDb();
  const [student] = await db
    .select()
    .from(students)
    .where(and(eq(students.id, studentId), eq(students.organisationId, context.organisation.id)))
    .limit(1);
  if (!student) back("/fees", "error", "Student not found.");

  let accountId: string | null = null;
  if (feeAccountId) {
    const [account] = await db
      .select()
      .from(feeAccounts)
      .where(
        and(
          eq(feeAccounts.id, feeAccountId),
          eq(feeAccounts.organisationId, context.organisation.id),
          eq(feeAccounts.studentId, studentId),
        ),
      )
      .limit(1);
    if (!account) back(`/fees/student/${studentId}`, "error", "Fee account not found for this student.");
    accountId = account.id;
  }

  const paymentId = newId();
  let receiptNo = "";
  let duplicateId: string | null = null;
  try {
    await db.transaction(async (tx) => {
      // Idempotency: a double tap or a retried submit must not create a second
      // receipt. The same staff member, amount, date and method within two
      // minutes is treated as the same payment.
      const [recent] = await tx
        .select({ id: payments.id })
        .from(payments)
        .where(
          and(
            eq(payments.organisationId, context.organisation.id),
            eq(payments.studentId, studentId),
            eq(payments.amountPaise, amountPaise),
            eq(payments.method, method as "cash" | "upi" | "bank_transfer" | "cheque"),
            eq(payments.paidAt, paidAt),
            eq(payments.createdBy, context.membership.id),
            gte(payments.createdAt, new Date(Date.now() - 2 * 60 * 1000)),
          ),
        )
        .limit(1);
      if (recent) {
        duplicateId = recent.id;
        return;
      }

      const year = new Date(paidAt).getFullYear();
      receiptNo = await nextReceiptNo(context.organisation.id, year, tx);
      await tx.insert(payments).values({
        id: paymentId,
        organisationId: context.organisation.id,
        studentId,
        feeAccountId: accountId,
        amountPaise,
        method: method as "cash" | "upi" | "bank_transfer" | "cheque",
        reference: reference || null,
        paidAt,
        note: note || null,
        receiptNo,
        createdBy: context.membership.id,
      });
    });
  } catch (error) {
    console.error("Record payment failed", error instanceof Error ? error.message : "unknown");
    back(`/fees/student/${studentId}`, "error", "Could not record the payment. Try again.");
  }

  if (duplicateId) {
    redirect(`/fees/receipt/${duplicateId}?ok=${encodeURIComponent("This payment was already recorded.")}`);
  }

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "payment.recorded",
    entity: "payment",
    entityId: paymentId,
    summary: `Payment ${receiptNo} recorded for ${student.uid}.`,
  });

  revalidatePath("/fees");
  revalidatePath("/dashboard");
  redirect(`/fees/receipt/${paymentId}?ok=${encodeURIComponent("Payment recorded.")}`);
}

export async function adjustFeeAccount(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/fees", "error", "Only an Owner / Principal can adjust fees.");

  const accountId = String(formData.get("accountId") ?? "");
  const studentId = String(formData.get("studentId") ?? "");
  const discount = parseRupeesToPaise(String(formData.get("discount") ?? "0")) ?? -1;
  const fine = parseRupeesToPaise(String(formData.get("fine") ?? "0")) ?? -1;
  const reason = String(formData.get("reason") ?? "").trim();
  if (discount < 0 || fine < 0) back(`/fees/student/${studentId}`, "error", "Enter valid discount and fine amounts.");
  if (reason.length < 3) back(`/fees/student/${studentId}`, "error", "A reason is required for adjustments.");

  const db = getDb();
  const [account] = await db
    .select()
    .from(feeAccounts)
    .where(
      and(
        eq(feeAccounts.id, accountId),
        eq(feeAccounts.organisationId, context.organisation.id),
        eq(feeAccounts.studentId, studentId),
      ),
    )
    .limit(1);
  if (!account) back(`/fees/student/${studentId}`, "error", "Fee account not found.");
  if (discount > account.totalPaise) back(`/fees/student/${studentId}`, "error", "Discount cannot exceed the fee total.");

  await db
    .update(feeAccounts)
    .set({ discountPaise: discount, finePaise: fine })
    .where(eq(feeAccounts.id, accountId));

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "fee_account.adjusted",
    entity: "fee_account",
    entityId: accountId,
    summary: `Fee account adjusted. Discount ${discount} paise, fine ${fine} paise. Reason: ${reason}`,
  });
  redirect(`/fees/student/${studentId}?ok=Fee%20account%20adjusted.`);
}

export async function voidPayment(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/fees", "error", "Only an Owner / Principal can void a payment.");

  const paymentId = String(formData.get("paymentId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) back("/fees", "error", "A reason is required to void a payment.");

  const db = getDb();
  const [payment] = await db
    .select()
    .from(payments)
    .where(
      and(eq(payments.id, paymentId), eq(payments.organisationId, context.organisation.id)),
    )
    .limit(1);
  if (!payment) back("/fees", "error", "Payment not found.");
  if (payment.status === "void") back(`/fees/student/${payment.studentId}`, "error", "This payment is already void.");

  await db
    .update(payments)
    .set({ status: "void", voidReason: reason })
    .where(eq(payments.id, paymentId));

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "payment.voided",
    entity: "payment",
    entityId: paymentId,
    summary: `Payment ${payment.receiptNo} voided. Reason: ${reason}`,
  });

  revalidatePath("/fees");
  redirect(`/fees/student/${payment.studentId}?ok=${encodeURIComponent("Payment voided.")}`);
}
