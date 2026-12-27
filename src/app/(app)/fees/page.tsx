import Link from "next/link";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Icon } from "@/components/icons";
import { Badge, Card, CardHeader, EmptyState, LinkButton, PageHeader, StatCard } from "@/components/ui";
import { getDb } from "@/lib/db";
import {
  feeAccounts,
  feeStructures,
  payments,
  students,
} from "@/lib/db/schema";
import { currentMonthRange, formatDate, formatINR, monthLabel } from "@/lib/format";
import { canRecordFees } from "@/lib/permissions";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function FeesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const context = await requireRole(["owner", "teacher", "parent"]);
  const params = await searchParams;

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      {context.role === "parent" ? <ParentFees context={context} /> : <StaffFees context={context} />}
    </>
  );
}

type Context = Awaited<ReturnType<typeof requireRole>>;

const METHOD_LABELS: Record<string, string> = {
  cash: "Cash",
  upi: "UPI",
  bank_transfer: "Bank transfer",
  cheque: "Cheque",
};

async function StaffFees({ context }: { context: Context }) {
  if (context.role === "teacher" && !canRecordFees(context.membership)) {
    return (
      <Card>
        <EmptyState
          icon="lock"
          title="Fee access is not enabled"
          description="Ask the Owner / Principal to grant you the fee collection duty."
        />
      </Card>
    );
  }

  const db = getDb();
  const org = context.organisation.id;
  const month = currentMonthRange();

  const [billedRow, paidRow, monthRow, recent, structureCount, dueStudents] = await Promise.all([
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
      .select({
        payment: payments,
        studentName: students.firstName,
        studentLast: students.lastName,
        studentUid: students.uid,
      })
      .from(payments)
      .innerJoin(students, eq(students.id, payments.studentId))
      .where(eq(payments.organisationId, org))
      .orderBy(desc(payments.createdAt))
      .limit(8),
    db
      .select({ id: feeStructures.id })
      .from(feeStructures)
      .where(and(eq(feeStructures.organisationId, org), eq(feeStructures.active, true))),
    db
      .select({ studentId: feeAccounts.studentId })
      .from(feeAccounts)
      .where(eq(feeAccounts.organisationId, org)),
  ]);

  const billed = Number(billedRow[0]?.total ?? 0);
  const paid = Number(paidRow[0]?.total ?? 0);
  const due = Math.max(0, billed - paid);

  return (
    <>
      <PageHeader
        title="Fees"
        description={`Fee ledger and external payment records · ${monthLabel()}`}
        actions={
          <>
            <LinkButton href="/fees/structures" variant="secondary" className="w-full sm:w-auto">
              Fee structures
            </LinkButton>
            <LinkButton href="/fees/record" className="w-full sm:w-auto">
              <Icon name="plus" size={16} /> Record payment
            </LinkButton>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total billed" value={formatINR(billed)} icon="wallet" />
        <StatCard label="Collected" value={formatINR(paid)} icon="check-circle" tone="success" />
        <StatCard label="Collected in month" value={formatINR(Number(monthRow[0]?.total ?? 0))} icon="chart" tone="success" hint={monthLabel()} />
        <StatCard label="Outstanding" value={formatINR(due)} icon="alert" tone={due > 0 ? "danger" : "neutral"} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader title="Recent payments" icon="wallet" action={<Link href="/fees/record" className="link text-xs">Record</Link>} />
          {recent.length === 0 ? (
            <EmptyState icon="wallet" title="No payments yet" description="Record the first payment to start the ledger." />
          ) : (
            <>
              <ul className="divide-y divide-[color:var(--glass-line)] md:hidden">
                {recent.map(({ payment, studentName, studentLast, studentUid }) => (
                  <li key={payment.id} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">
                          {studentName} {studentLast}
                        </p>
                        <p className="font-mono text-[0.6875rem] text-muted">
                          {studentUid} · {payment.receiptNo}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-ink">{formatINR(payment.amountPaise)}</p>
                        <p className="text-[0.6875rem] text-muted">{formatDate(payment.paidAt)}</p>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge tone={payment.status === "paid" ? "success" : "danger"}>{payment.status}</Badge>
                      <span className="text-[0.6875rem] text-muted">{METHOD_LABELS[payment.method]}</span>
                      <Link
                        href={`/fees/receipt/${payment.id}`}
                        className="ml-auto text-xs font-medium text-primary hover:underline"
                      >
                        Open receipt
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="table-wrap hidden rounded-none border-0 md:block">
              <table className="table">
                <thead>
                  <tr>
                    <th>Receipt</th>
                    <th>Student</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map(({ payment, studentName, studentLast, studentUid }) => (
                    <tr key={payment.id}>
                      <td>
                        <Link href={`/fees/receipt/${payment.id}`} className="font-mono text-xs font-medium text-primary hover:underline">
                          {payment.receiptNo}
                        </Link>
                      </td>
                      <td>
                        <p className="text-sm">{studentName} {studentLast}</p>
                        <p className="font-mono text-[0.6875rem] text-muted">{studentUid}</p>
                      </td>
                      <td className="font-semibold">{formatINR(payment.amountPaise)}</td>
                      <td className="text-xs">{METHOD_LABELS[payment.method]}</td>
                      <td className="text-xs">{formatDate(payment.paidAt)}</td>
                      <td>
                        <Badge tone={payment.status === "paid" ? "success" : "danger"}>{payment.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Quick actions" icon="plus" />
            <div className="space-y-2 p-4">
              <LinkButton href="/fees/record" className="w-full justify-start" variant="secondary">
                <Icon name="wallet" size={17} /> Record a payment
              </LinkButton>
              <LinkButton href="/fees/structures" className="w-full justify-start" variant="secondary">
                <Icon name="layers" size={17} /> Manage fee structures
              </LinkButton>
              <LinkButton href="/reports" className="w-full justify-start" variant="secondary">
                <Icon name="download" size={17} /> Export fee reports
              </LinkButton>
            </div>
          </Card>

          <Card>
            <CardHeader title="Structure summary" icon="layers" />
            <div className="space-y-2 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">Active structures</span>
                <span className="font-semibold">{structureCount.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Fee accounts</span>
                <span className="font-semibold">{dueStudents.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Recovery</span>
                <span className="font-semibold">{billed ? Math.round((paid / billed) * 100) : 0}%</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full rounded-full bg-accent" style={{ width: `${billed ? Math.min(100, Math.round((paid / billed) * 100)) : 0}%` }} />
              </div>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

async function ParentFees({ context }: { context: Context }) {
  const db = getDb();
  const childId = context.activeChildId;

  if (!childId) {
    return <Card><EmptyState icon="baby" title="No linked children" description="Ask the institute to link your child." /></Card>;
  }

  const [student] = await db
    .select()
    .from(students)
    .where(and(eq(students.id, childId), eq(students.organisationId, context.organisation.id)))
    .limit(1);
  if (!student) return <Card><EmptyState icon="alert" title="Child record unavailable" /></Card>;

  const [accounts, paymentRows] = await Promise.all([
    db
      .select({
        account: feeAccounts,
        structureName: feeStructures.name,
        frequency: feeStructures.frequency,
      })
      .from(feeAccounts)
      .innerJoin(feeStructures, eq(feeStructures.id, feeAccounts.structureId))
      .where(
        and(
          eq(feeAccounts.organisationId, context.organisation.id),
          eq(feeAccounts.studentId, childId),
        ),
      )
      .orderBy(desc(feeAccounts.createdAt)),
    db
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.organisationId, context.organisation.id),
          eq(payments.studentId, childId),
        ),
      )
      .orderBy(desc(payments.paidAt))
      .limit(50),
  ]);

  const paidByAccount = new Map<string, number>();
  for (const payment of paymentRows) {
    if (payment.status === "paid" && payment.feeAccountId) {
      paidByAccount.set(payment.feeAccountId, (paidByAccount.get(payment.feeAccountId) ?? 0) + payment.amountPaise);
    }
  }

  const billed = accounts.reduce(
    (total, row) => total + row.account.totalPaise - row.account.discountPaise + row.account.finePaise,
    0,
  );
  const paid = paymentRows
    .filter((payment) => payment.status === "paid")
    .reduce((total, payment) => total + payment.amountPaise, 0);
  const due = Math.max(0, billed - paid);

  return (
    <>
      <PageHeader
        eyebrow={student.uid}
        title={`${student.firstName}'s fees`}
        description={`${context.organisation.name} · ${formatDate(new Date())}`}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Total billed" value={formatINR(billed)} icon="wallet" />
        <StatCard label="Paid" value={formatINR(paid)} icon="check-circle" tone="success" />
        <StatCard label="Balance due" value={formatINR(due)} icon="alert" tone={due > 0 ? "danger" : "neutral"} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Fee breakdown" icon="layers" />
          {accounts.length === 0 ? (
            <EmptyState icon="wallet" title="No fee assigned" description="The institute has not assigned a fee yet." />
          ) : (
            <ul className="divide-y divide-line">
              {accounts.map(({ account, structureName, frequency }) => {
                const accountPaid = paidByAccount.get(account.id) ?? 0;
                const balance = Math.max(
                  0,
                  account.totalPaise - account.discountPaise + account.finePaise - accountPaid,
                );
                return (
                  <li key={account.id} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-ink">{structureName}</p>
                        <p className="text-xs capitalize text-muted">
                          {frequency.replace("_", " ")}
                          {account.dueDate ? ` · due ${formatDate(account.dueDate)}` : ""}
                        </p>
                      </div>
                      <Badge tone={balance === 0 ? "success" : "danger"}>{balance === 0 ? "Paid" : "Due"}</Badge>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:flex sm:flex-wrap sm:justify-between">
                      <span className="text-muted">Total {formatINR(account.totalPaise)}</span>
                      {account.discountPaise > 0 ? <span className="text-accent">Discount {formatINR(account.discountPaise)}</span> : null}
                      {account.finePaise > 0 ? <span className="text-danger">Fine {formatINR(account.finePaise)}</span> : null}
                      <span className="font-semibold text-ink">Balance {formatINR(balance)}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Receipts" description="Download or print a receipt." icon="file" />
          {paymentRows.length === 0 ? (
            <EmptyState icon="file" title="No receipts yet" />
          ) : (
            <ul className="divide-y divide-line">
              {paymentRows.map((payment) => (
                <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-ink">{payment.receiptNo}</p>
                    <p className="text-xs text-muted">
                      {formatDate(payment.paidAt)} · {METHOD_LABELS[payment.method] ?? payment.method}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-sm font-semibold">{formatINR(payment.amountPaise)}</span>
                    {payment.status === "paid" ? (
                      <Link href={`/fees/receipt/${payment.id}`} className="btn-secondary btn-sm">
                        Receipt
                      </Link>
                    ) : (
                      <Badge tone="danger">void</Badge>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
