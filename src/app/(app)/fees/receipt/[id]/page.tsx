import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { PrintButton } from "@/components/print-button";
import { Badge } from "@/components/ui";
import { parentHasChild } from "@/lib/access";
import { getDb } from "@/lib/db";
import { feeStructures, organisations, payments, students } from "@/lib/db/schema";
import { formatDate, formatDateTime } from "@/lib/format";
import { amountInWords, formatINRExact } from "@/lib/money";
import { canRecordFees } from "@/lib/permissions";
import { requireRole } from "@/lib/session";
import { feeAccounts } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const context = await requireRole(["owner", "teacher", "parent"]);
  const { id } = await params;
  const query = await searchParams;
  const db = getDb();

  const rows = await db
    .select({
      payment: payments,
      student: students,
      organisation: organisations,
      structureName: feeStructures.name,
    })
    .from(payments)
    .innerJoin(students, eq(students.id, payments.studentId))
    .innerJoin(organisations, eq(organisations.id, payments.organisationId))
    .leftJoin(feeAccounts, eq(feeAccounts.id, payments.feeAccountId))
    .leftJoin(feeStructures, eq(feeStructures.id, feeAccounts.structureId))
    .where(and(eq(payments.id, id), eq(payments.organisationId, context.organisation.id)))
    .limit(1);

  const row = rows[0];
  if (!row) notFound();

  if (context.role === "parent") {
    const linked = await parentHasChild(
      db,
      context.organisation.id,
      context.membership.id,
      row.student.id,
    );
    if (!linked) redirect("/fees?error=That%20receipt%20is%20not%20linked%20to%20your%20child.");
  } else if (context.role === "teacher" && !canRecordFees(context.membership)) {
    redirect("/fees?error=Fee%20access%20is%20not%20enabled.");
  }

  const payment = row.payment;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print">
        <PageAlerts error={query.error} ok={query.ok} />
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Link href={context.role === "parent" ? "/fees" : `/fees/student/${row.student.id}`} className="btn-secondary">
            Back to fees
          </Link>
          <PrintButton />
        </div>
      </div>

      <article className="card print-card overflow-hidden bg-white text-slate-900">
        <header className="flex flex-col gap-3 border-b border-slate-200 bg-[#204E72] px-4 py-4 text-white sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:py-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded bg-white/10">
              <Image src="/images/eduman-logo-symbol.png" alt="" width={36} height={36} className="h-9 w-9 object-contain" />
            </span>
            <div>
              <p className="text-xl font-bold">{row.organisation.name}</p>
              <p className="text-xs text-white/75">
                {row.organisation.address ?? ""}
                {row.organisation.phone ? ` · ${row.organisation.phone}` : ""}
              </p>
              <p className="font-mono text-[0.6875rem] text-white/70">Institute code {row.organisation.code}</p>
            </div>
          </div>
          <div className="sm:text-right">
            <p className="text-xs uppercase tracking-wider text-white/70">Fee receipt</p>
            <p className="font-mono text-lg font-bold">{payment.receiptNo}</p>
            <p className="text-xs text-white/75">{formatDate(payment.paidAt)}</p>
          </div>
        </header>

        <div className="space-y-6 px-4 py-5 sm:px-6 sm:py-6">
          {payment.status === "void" ? (
            <div className="rounded border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700">
              This receipt is void. {payment.voidReason ? `Reason: ${payment.voidReason}` : ""}
            </div>
          ) : null}

          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Student</p>
              <p className="mt-1 text-base font-semibold">
                {row.student.firstName} {row.student.lastName}
              </p>
              <p className="font-mono text-xs text-slate-500">{row.student.uid}</p>
              {row.student.admissionNo ? (
                <p className="text-xs text-slate-500">Admission {row.student.admissionNo}</p>
              ) : null}
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Payment method</p>
              <p className="mt-1 text-base capitalize">{payment.method.replace("_", " ")}</p>
              {payment.reference ? <p className="text-xs text-slate-500">Ref {payment.reference}</p> : null}
              <p className="mt-1"><Badge tone={payment.status === "paid" ? "success" : "danger"}>{payment.status}</Badge></p>
            </div>
          </div>

          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
                <th className="px-2 py-2">Description</th>
                <th className="px-2 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-100">
                <td className="px-2 py-3">{row.structureName ?? "Fee payment"}{payment.note ? ` · ${payment.note}` : ""}</td>
                <td className="px-2 py-3 text-right font-semibold">{formatINRExact(payment.amountPaise)}</td>
              </tr>
              <tr>
                <td className="px-2 py-3 text-right font-semibold">Total received</td>
                <td className="px-2 py-3 text-right text-lg font-bold">{formatINRExact(payment.amountPaise)}</td>
              </tr>
            </tbody>
          </table>

          <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <span className="text-slate-500">Amount in words: </span>
            {amountInWords(payment.amountPaise)}
          </p>

          <div className="flex flex-col gap-4 pt-4 sm:flex-row sm:items-end sm:justify-between sm:pt-6">
            <p className="text-[0.6875rem] text-slate-500">
              Generated by EduMan on {formatDateTime(payment.createdAt)}. This is a computer-generated receipt
              for money received outside the platform. Keep it for your records.
            </p>
            <div className="shrink-0 text-center">
              <div className="h-10" />
              <p className="border-t border-slate-300 pt-1 text-xs text-slate-500">Authorised signatory</p>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
