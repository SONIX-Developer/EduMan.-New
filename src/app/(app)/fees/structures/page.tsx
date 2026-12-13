import { and, eq } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Badge, Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui";
import { assignFeeToStudent, createFeeStructure } from "@/app/actions/fees";
import { getActiveSession, getBatches, getSessions } from "@/lib/academics";
import { getDb } from "@/lib/db";
import { batches, feeStructures, students } from "@/lib/db/schema";
import { formatINR } from "@/lib/format";
import { requireOwner } from "@/lib/session";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function FeeStructuresPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const context = await requireOwner();
  const params = await searchParams;
  const db = getDb();
  const session = await getActiveSession(context.organisation.id);
  const sessions = await getSessions(context.organisation.id);
  const batchList = await getBatches(context.organisation.id, session?.id);

  const [structures, studentList] = await Promise.all([
    db
      .select({
        structure: feeStructures,
        batchName: batches.name,
      })
      .from(feeStructures)
      .leftJoin(batches, eq(batches.id, feeStructures.batchId))
      .where(eq(feeStructures.organisationId, context.organisation.id))
      .orderBy(feeStructures.createdAt),
    db
      .select({ id: students.id, firstName: students.firstName, lastName: students.lastName, uid: students.uid })
      .from(students)
      .where(and(eq(students.organisationId, context.organisation.id), eq(students.status, "active")))
      .orderBy(students.firstName)
      .limit(500),
  ]);

  if (sessions.length === 0) redirect("/settings?error=Create%20an%20academic%20session%20first.");

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        title="Fee structures"
        description="Define fee amounts, then assign them to a batch or a student."
        actions={<a href="/fees" className="btn-secondary">Back to fees</a>}
      />

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title="Structures" icon="layers" />
          {structures.length === 0 ? (
            <EmptyState icon="wallet" title="No fee structures" description="Create a structure to start billing students." />
          ) : (
            <ul className="divide-y divide-line">
              {structures.map(({ structure, batchName }) => (
                <li key={structure.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{structure.name}</p>
                    <p className="text-xs text-muted">
                      {formatINR(structure.amountPaise)} · {structure.frequency.replace("_", " ")}
                      {batchName ? ` · ${batchName}` : " · individual"}
                      {structure.dueDay ? ` · due day ${structure.dueDay}` : ""}
                    </p>
                  </div>
                  <Badge tone={structure.active ? "success" : "neutral"}>
                    {structure.active ? "Active" : "Inactive"}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Create structure" icon="plus" />
            <form action={createFeeStructure} className="space-y-3 p-4">
              <Field label="Fee name" htmlFor="fee-name" required>
                <input id="fee-name" name="name" required className="input" placeholder="Tuition fee · Term 1" />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Amount (₹)" htmlFor="fee-amount" required>
                  <input id="fee-amount" name="amount" required inputMode="decimal" className="input" placeholder="12500" />
                </Field>
                <Field label="Frequency" htmlFor="fee-frequency">
                  <select id="fee-frequency" name="frequency" className="input" defaultValue="one_time">
                    <option value="one_time">One time</option>
                    <option value="monthly">Monthly</option>
                    <option value="term">Term</option>
                    <option value="custom">Custom</option>
                  </select>
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Academic session" htmlFor="fee-session" required>
                  <select id="fee-session" name="sessionId" required className="input" defaultValue={session?.id ?? sessions[0]?.id}>
                    {sessions.map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Batch (optional)" htmlFor="fee-batch" hint="Assigns the fee to every active student in the batch.">
                  <select id="fee-batch" name="batchId" className="input" defaultValue="">
                    <option value="">Individual only</option>
                    {batchList.map((batch) => (
                      <option key={batch.id} value={batch.id}>{batch.name}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Due day (optional)" htmlFor="fee-dueday" hint="Day of the month, 1–31.">
                  <input id="fee-dueday" name="dueDay" type="number" min={1} max={31} className="input" />
                </Field>
                <Field label="Due date (optional)" htmlFor="fee-duedate">
                  <input id="fee-duedate" name="dueDate" type="date" className="input" />
                </Field>
              </div>
              <Field label="Description" htmlFor="fee-description">
                <textarea id="fee-description" name="description" rows={2} className="input" />
              </Field>
              <button type="submit" className="btn-primary w-full">Create structure</button>
            </form>
          </Card>

          <Card>
            <CardHeader title="Assign to a student" description="Use when the fee is not tied to a whole batch." icon="user" />
            <form action={assignFeeToStudent} className="space-y-3 p-4">
              <Field label="Structure" htmlFor="assign-structure" required>
                <select id="assign-structure" name="structureId" required className="input" defaultValue="">
                  <option value="" disabled>Choose fee</option>
                  {structures.map(({ structure }) => (
                    <option key={structure.id} value={structure.id}>{structure.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Student" htmlFor="assign-student" required>
                <select id="assign-student" name="studentId" required className="input" defaultValue="">
                  <option value="" disabled>Choose student</option>
                  {studentList.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.firstName} {student.lastName} ({student.uid})
                    </option>
                  ))}
                </select>
              </Field>
              <button type="submit" className="btn-secondary w-full" disabled={structures.length === 0 || studentList.length === 0}>
                Assign fee
              </button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
