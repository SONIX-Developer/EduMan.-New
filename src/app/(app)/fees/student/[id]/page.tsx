import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, sql } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Badge, Card, CardHeader, EmptyState, Field, PageHeader, StatCard } from "@/components/ui";
import { adjustFeeAccount, recordPayment, voidPayment } from "@/app/actions/fees";
import { getDb } from "@/lib/db";
import { feeAccounts, feeStructures, payments, students } from "@/lib/db/schema";
import { formatDate, formatINR, todayISO } from "@/lib/format";
import { canRecordFees } from "@/lib/permissions";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function StudentLedgerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const context = await requireRole(["owner", "teacher"]);
  if (!canRecordFees(context.membership)) {
    return <Card><EmptyState icon="lock" title="Fee access is not enabled" /></Card>;
  }
  const { id } = await params;
  const query = await searchParams;
  const db = getDb();

  const [student] = await db
    .select()
    .from(students)
    .where(and(eq(students.id, id), eq(students.organisationId, context.organisation.id)))
    .limit(1);
  if (!student) notFound();

  const [accounts, paymentRows, paidRows] = await Promise.all([
    db
      .select({ account: feeAccounts, name: feeStructures.name, frequency: feeStructures.frequency })
      .from(feeAccounts)
      .innerJoin(feeStructures, eq(feeStructures.id, feeAccounts.structureId))
      .where(
        and(
          eq(feeAccounts.organisationId, context.organisation.id),
          eq(feeAccounts.studentId, id),
        ),
      )
      .orderBy(desc(feeAccounts.createdAt)),
    db
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.organisationId, context.organisation.id),
          eq(payments.studentId, id),
        ),
      )
      .orderBy(desc(payments.paidAt))
      .limit(100),
    db
      .select({
        accountId: payments.feeAccountId,
        total: sql<number>`coalesce(sum(${payments.amountPaise}), 0)`,
      })
      .from(payments)
      .where(
        and(
          eq(payments.organisationId, context.organisation.id),
          eq(payments.studentId, id),
          eq(payments.status, "paid"),
        ),
      )
      .groupBy(payments.feeAccountId),
  ]);

  const paidMap = new Map(paidRows.map((row) => [row.accountId, Number(row.total)]));
  const billed = accounts.reduce(
    (total, row) => total + row.account.totalPaise - row.account.discountPaise + row.account.finePaise,
    0,
  );
  const paid = paymentRows
    .filter((payment) => payment.status === "paid")
    .reduce((total, payment) => total + payment.amountPaise, 0);
  const due = Math.max(0, billed - paid);
  const firstAccountBalance = accounts[0]
    ? Math.max(
        0,
        accounts[0].account.totalPaise -
          accounts[0].account.discountPaise +
          accounts[0].account.finePaise -
          (paidMap.get(accounts[0].account.id) ?? 0),
      )
    : 0;

  return (
    <>
      <PageAlerts error={query.error} ok={query.ok} />
      <PageHeader
        eyebrow={`${student.uid} · ${student.guardianEmail}`}
        title={`${student.firstName} ${student.lastName} · Fees`}
        description="Payments are recorded manually. Receipts are generated on save."
        actions={
          <>
            <Link href={`/students/${student.id}`} className="btn-secondary w-full sm:w-auto">Student profile</Link>
            <Link href="/fees" className="btn-secondary w-full sm:w-auto">All fees</Link>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Billed" value={formatINR(billed)} icon="wallet" />
        <StatCard label="Paid" value={formatINR(paid)} icon="check-circle" tone="success" />
        <StatCard label="Balance due" value={formatINR(due)} icon="alert" tone={due > 0 ? "danger" : "neutral"} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Fee accounts" icon="layers" />
            {accounts.length === 0 ? (
              <EmptyState
                icon="wallet"
                title="No fee accounts"
                description="Assign a fee structure to bill this student."
                action={<Link href="/fees/structures" className="btn-primary btn-sm">Assign fee</Link>}
              />
            ) : (
              <ul className="divide-y divide-line">
                {accounts.map(({ account, name, frequency }) => {
                  const accountPaid = paidMap.get(account.id) ?? 0;
                  const balance = Math.max(
                    0,
                    account.totalPaise - account.discountPaise + account.finePaise - accountPaid,
                  );
                  return (
                    <li key={account.id} className="px-4 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-ink">{name}</p>
                          <p className="text-xs capitalize text-muted">
                            {frequency.replace("_", " ")}
                            {account.dueDate ? ` · due ${formatDate(account.dueDate)}` : ""}
                          </p>
                        </div>
                        <Badge tone={balance === 0 ? "success" : "danger"}>
                          {balance === 0 ? "Cleared" : `${formatINR(balance)} due`}
                        </Badge>
                      </div>
                      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                        <div><dt className="text-muted">Total</dt><dd className="font-medium">{formatINR(account.totalPaise)}</dd></div>
                        <div><dt className="text-muted">Discount</dt><dd className="font-medium text-accent">{formatINR(account.discountPaise)}</dd></div>
                        <div><dt className="text-muted">Fine</dt><dd className="font-medium text-danger">{formatINR(account.finePaise)}</dd></div>
                        <div><dt className="text-muted">Paid</dt><dd className="font-medium">{formatINR(accountPaid)}</dd></div>
                      </dl>

                      {context.role === "owner" ? (
                        <details className="mt-3">
                          <summary className="cursor-pointer text-xs font-medium text-primary">
                            Adjust discount or fine
                          </summary>
                          <form action={adjustFeeAccount} className="mt-2 grid gap-2 rounded border border-line bg-surface-2 p-3 sm:grid-cols-2">
                            <input type="hidden" name="accountId" value={account.id} />
                            <input type="hidden" name="studentId" value={student.id} />
                            <Field label="Discount (₹)" htmlFor={`discount-${account.id}`}>
                              <input id={`discount-${account.id}`} name="discount" inputMode="decimal" defaultValue={(account.discountPaise / 100).toString()} className="input" />
                            </Field>
                            <Field label="Fine (₹)" htmlFor={`fine-${account.id}`}>
                              <input id={`fine-${account.id}`} name="fine" inputMode="decimal" defaultValue={(account.finePaise / 100).toString()} className="input" />
                            </Field>
                            <div className="sm:col-span-2">
                              <Field label="Reason" htmlFor={`reason-${account.id}`} required>
                                <input id={`reason-${account.id}`} name="reason" required minLength={3} className="input" />
                              </Field>
                            </div>
                            <button type="submit" className="btn-secondary btn-sm sm:col-span-2">Save adjustment</button>
                          </form>
                        </details>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Payments" description="Voiding keeps the record and requires a reason." icon="file" />
            {paymentRows.length === 0 ? (
              <EmptyState icon="file" title="No payments recorded" />
            ) : (
              <>
              <ul className="divide-y divide-[color:var(--glass-line)] md:hidden">
                {paymentRows.map((payment) => (
                  <li key={payment.id} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-ink">{payment.receiptNo}</p>
                        <p className="text-[0.6875rem] text-muted">
                          {formatDate(payment.paidAt)} · {payment.method.replace("_", " ")}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-ink">{formatINR(payment.amountPaise)}</p>
                        <Badge tone={payment.status === "paid" ? "success" : "danger"}>{payment.status}</Badge>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Link href={`/fees/receipt/${payment.id}`} className="btn-secondary btn-sm">
                        Receipt
                      </Link>
                      {context.role === "owner" && payment.status === "paid" ? (
                        <details className="relative">
                          <summary className="btn-ghost btn-sm cursor-pointer text-danger">Void</summary>
                          <form action={voidPayment} className="mt-2 w-full space-y-2 rounded-xl border border-[color:var(--glass-line)] bg-surface p-3">
                            <input type="hidden" name="paymentId" value={payment.id} />
                            <Field label="Void reason" htmlFor={`void-m-${payment.id}`} required>
                              <input id={`void-m-${payment.id}`} name="reason" required minLength={3} className="input" />
                            </Field>
                            <button type="submit" className="btn-danger btn-sm w-full">Confirm void</button>
                          </form>
                        </details>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
              <div className="table-wrap hidden rounded-none border-0 md:block">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Receipt</th>
                      <th>Date</th>
                      <th>Amount</th>
                      <th>Method</th>
                      <th>Status</th>
                      <th className="text-right">Open</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paymentRows.map((payment) => (
                      <tr key={payment.id}>
                        <td className="font-mono text-xs font-medium">{payment.receiptNo}</td>
                        <td className="text-xs">{formatDate(payment.paidAt)}</td>
                        <td className="font-semibold">{formatINR(payment.amountPaise)}</td>
                        <td className="text-xs capitalize">{payment.method.replace("_", " ")}</td>
                        <td><Badge tone={payment.status === "paid" ? "success" : "danger"}>{payment.status}</Badge></td>
                        <td className="text-right">
                          <div className="flex justify-end gap-1">
                            <Link href={`/fees/receipt/${payment.id}`} className="btn-ghost btn-sm">Receipt</Link>
                            {context.role === "owner" && payment.status === "paid" ? (
                              <details className="relative">
                                <summary className="btn-ghost btn-sm cursor-pointer text-danger">Void</summary>
                                <form action={voidPayment} className="absolute right-0 z-20 mt-1 w-56 space-y-2 rounded border border-line bg-surface p-3 shadow-pop">
                                  <input type="hidden" name="paymentId" value={payment.id} />
                                  <Field label="Void reason" htmlFor={`void-${payment.id}`} required>
                                    <input id={`void-${payment.id}`} name="reason" required minLength={3} className="input" />
                                  </Field>
                                  <button type="submit" className="btn-danger btn-sm w-full">Confirm void</button>
                                </form>
                              </details>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </Card>
        </div>

        <Card>
          <CardHeader title="Record a payment" description="A receipt is created automatically." icon="wallet" />
          {accounts.length === 0 ? (
            <EmptyState icon="wallet" title="Assign a fee first" />
          ) : (
            <form action={recordPayment} className="space-y-3 p-4">
              <input type="hidden" name="studentId" value={student.id} />
              <Field label="Fee account" htmlFor="ledger-account" required>
                <select id="ledger-account" name="feeAccountId" required className="input" defaultValue={accounts[0].account.id}>
                  {accounts.map(({ account, name }) => (
                    <option key={account.id} value={account.id}>{name}</option>
                  ))}
                </select>
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Amount (₹)" htmlFor="ledger-amount" required>
                  <input id="ledger-amount" name="amount" required inputMode="decimal" className="input" defaultValue={firstAccountBalance ? (firstAccountBalance / 100).toString() : ""} />
                </Field>
                <Field label="Method" htmlFor="ledger-method" required>
                  <select id="ledger-method" name="method" required className="input" defaultValue="cash">
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">Bank transfer</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </Field>
              </div>
              <Field label="Payment date" htmlFor="ledger-date" required>
                <input id="ledger-date" name="paidAt" type="date" required defaultValue={todayISO()} max={todayISO()} className="input" />
              </Field>
              <Field label="Reference" htmlFor="ledger-reference">
                <input id="ledger-reference" name="reference" className="input" />
              </Field>
              <Field label="Note" htmlFor="ledger-note">
                <input id="ledger-note" name="note" className="input" />
              </Field>
              <button type="submit" className="btn-primary w-full">Record & generate receipt</button>
            </form>
          )}
        </Card>
      </div>
    </>
  );
}
