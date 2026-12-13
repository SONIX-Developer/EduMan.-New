import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Badge, Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui";
import { recordPayment } from "@/app/actions/fees";
import { getDb } from "@/lib/db";
import { feeAccounts, feeStructures, payments, students } from "@/lib/db/schema";
import { formatINR, todayISO } from "@/lib/format";
import { canRecordFees } from "@/lib/permissions";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function RecordPaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ student?: string; error?: string; ok?: string }>;
}) {
  const context = await requireRole(["owner", "teacher"]);
  const params = await searchParams;

  if (!canRecordFees(context.membership)) {
    return (
      <Card>
        <EmptyState icon="lock" title="Fee access is not enabled" description="Ask the Owner / Principal for the fee collection duty." />
      </Card>
    );
  }

  const db = getDb();
  const studentList = await db
    .select({ id: students.id, firstName: students.firstName, lastName: students.lastName, uid: students.uid })
    .from(students)
    .where(and(eq(students.organisationId, context.organisation.id), eq(students.status, "active")))
    .orderBy(students.firstName)
    .limit(500);

  const selectedId = params.student && studentList.some((student) => student.id === params.student)
    ? params.student
    : "";
  const selected = studentList.find((student) => student.id === selectedId);

  let accounts: Array<{
    id: string;
    name: string;
    totalPaise: number;
    discountPaise: number;
    finePaise: number;
    dueDate: string | null;
    paidPaise: number;
  }> = [];

  if (selected) {
    const rows = await db
      .select({
        account: feeAccounts,
        name: feeStructures.name,
      })
      .from(feeAccounts)
      .innerJoin(feeStructures, eq(feeStructures.id, feeAccounts.structureId))
      .where(
        and(
          eq(feeAccounts.organisationId, context.organisation.id),
          eq(feeAccounts.studentId, selected.id),
        ),
      );
    const paidRows = await db
      .select({
        accountId: payments.feeAccountId,
        total: sql<number>`coalesce(sum(${payments.amountPaise}), 0)`,
      })
      .from(payments)
      .where(
        and(
          eq(payments.organisationId, context.organisation.id),
          eq(payments.studentId, selected.id),
          eq(payments.status, "paid"),
        ),
      )
      .groupBy(payments.feeAccountId);
    const paidMap = new Map(paidRows.map((row) => [row.accountId, Number(row.total)]));
    accounts = rows.map(({ account, name }) => ({
      id: account.id,
      name,
      totalPaise: account.totalPaise,
      discountPaise: account.discountPaise,
      finePaise: account.finePaise,
      dueDate: account.dueDate,
      paidPaise: paidMap.get(account.id) ?? 0,
    }));
  }

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        title="Record payment"
        description="Record money collected outside EduMan. No online payment is processed."
        actions={<Link href="/fees" className="btn-secondary">Back to fees</Link>}
      />

      <Card className="mb-6">
        <CardHeader title="Choose a student" icon="users" />
        <form className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="student-select" className="label">Student</label>
            <select id="student-select" name="student" className="input" defaultValue={selectedId}>
              <option value="">Select a student</option>
              {studentList.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.firstName} {student.lastName} ({student.uid})
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn-secondary">Open ledger</button>
        </form>
      </Card>

      {selected ? (
        accounts.length === 0 ? (
          <Card>
            <EmptyState
              icon="wallet"
              title="No fee account for this student"
              description="Assign a fee structure first, then record the payment against it."
              action={<Link href="/fees/structures" className="btn-primary btn-sm">Assign a fee</Link>}
            />
          </Card>
        ) : (
          <Card>
            <CardHeader title={`${selected.firstName} ${selected.lastName}`} description={selected.uid} icon="wallet" />
            <form action={recordPayment} className="space-y-4 p-4">
              <input type="hidden" name="studentId" value={selected.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Fee account" htmlFor="payment-account" required>
                  <select id="payment-account" name="feeAccountId" required className="input" defaultValue={accounts[0]?.id}>
                    {accounts.map((account) => {
                      const balance = Math.max(
                        0,
                        account.totalPaise - account.discountPaise + account.finePaise - account.paidPaise,
                      );
                      return (
                        <option key={account.id} value={account.id}>
                          {account.name} · balance {formatINR(balance)}
                        </option>
                      );
                    })}
                  </select>
                </Field>
                <Field label="Amount (₹)" htmlFor="payment-amount" required>
                  <input id="payment-amount" name="amount" required inputMode="decimal" className="input" placeholder="5000" />
                </Field>
                <Field label="Method" htmlFor="payment-method" required>
                  <select id="payment-method" name="method" required className="input" defaultValue="cash">
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">Bank transfer</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </Field>
                <Field label="Payment date" htmlFor="payment-date" required>
                  <input id="payment-date" name="paidAt" type="date" required defaultValue={todayISO()} max={todayISO()} className="input" />
                </Field>
                <Field label="Reference" htmlFor="payment-reference" hint="UPI/UTR, cheque number or receipt book reference.">
                  <input id="payment-reference" name="reference" className="input" />
                </Field>
                <Field label="Note" htmlFor="payment-note">
                  <input id="payment-note" name="note" className="input" />
                </Field>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {accounts.map((account) => {
                    const balance = Math.max(
                      0,
                      account.totalPaise - account.discountPaise + account.finePaise - account.paidPaise,
                    );
                    return (
                      <Badge key={account.id} tone={balance > 0 ? "danger" : "success"}>
                        {account.name}: {formatINR(balance)} due
                      </Badge>
                    );
                  })}
                </div>
                <button type="submit" className="btn-primary">Record payment</button>
              </div>
            </form>
          </Card>
        )
      ) : (
        <Card>
          <EmptyState icon="users" title="Select a student" description="Choose a student above to open the fee accounts." />
        </Card>
      )}
    </>
  );
}
