import Link from "next/link";
import { and, count, eq, inArray } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Icon } from "@/components/icons";
import { Badge, Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui";
import { createBatch, createSubject } from "@/app/actions/academics";
import { getActiveSession, getSessions, getSubjects } from "@/lib/academics";
import { teacherBatchIds } from "@/lib/access";
import { getDb } from "@/lib/db";
import { batches, enrolments, teacherAssignments } from "@/lib/db/schema";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function BatchesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const context = await requireRole(["owner", "teacher"]);
  const params = await searchParams;
  const db = getDb();
  const session = await getActiveSession(context.organisation.id);
  const sessions = await getSessions(context.organisation.id);
  const subjects = await getSubjects(context.organisation.id);

  const conditions = [eq(batches.organisationId, context.organisation.id)];
  if (context.role === "teacher") {
    const allowed = await teacherBatchIds(db, context.organisation.id, context.membership.id);
    if (allowed.length === 0) {
      return (
        <>
          <PageAlerts error={params.error} ok={params.ok} />
          <PageHeader title="Batches" description="Batches assigned to you." />
          <Card>
            <EmptyState icon="layers" title="No batches assigned" description="Ask the Owner / Principal to assign you to a batch." />
          </Card>
        </>
      );
    }
    conditions.push(inArray(batches.id, allowed));
  }

  const rows = await db
    .select({
      batch: batches,
      sessionName: batches.academicSessionId,
    })
    .from(batches)
    .where(and(...conditions))
    .orderBy(batches.name);

  const sessionNames = new Map(sessions.map((item) => [item.id, item.name]));
  const [studentCounts, assignmentCounts] = await Promise.all([
    db
      .select({ batchId: enrolments.batchId, value: count() })
      .from(enrolments)
      .where(and(eq(enrolments.organisationId, context.organisation.id), eq(enrolments.active, true)))
      .groupBy(enrolments.batchId),
    db
      .select({ batchId: teacherAssignments.batchId, value: count() })
      .from(teacherAssignments)
      .where(eq(teacherAssignments.organisationId, context.organisation.id))
      .groupBy(teacherAssignments.batchId),
  ]);
  const studentMap = new Map(studentCounts.map((row) => [row.batchId, Number(row.value)]));
  const assignmentMap = new Map(assignmentCounts.map((row) => [row.batchId, Number(row.value)]));

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        title="Batches"
        description={`${rows.length} batch${rows.length === 1 ? "" : "es"} · ${session ? `Active session ${session.name}` : "No active session"}`}
      />

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="All batches" icon="layers" />
          {rows.length === 0 ? (
            <EmptyState
              icon="layers"
              title="No batches yet"
              description="Create a batch to enrol students and take attendance."
            />
          ) : (
            <ul className="divide-y divide-line">
              {rows.map(({ batch }) => (
                <li key={batch.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <Link href={`/batches/${batch.id}`} className="truncate text-sm font-semibold text-ink hover:text-primary">
                      {batch.name}
                      {batch.section ? ` · ${batch.section}` : ""}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted">
                      {sessionNames.get(batch.academicSessionId) ?? "Session"} ·{" "}
                      {studentMap.get(batch.id) ?? 0} students · {assignmentMap.get(batch.id) ?? 0} assignments
                    </p>
                  </div>
                  <Link href={`/batches/${batch.id}`} className="btn-ghost btn-sm" aria-label={`Open ${batch.name}`}>
                    <Icon name="chevron-right" size={18} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          {context.role === "owner" ? (
            <>
              <Card>
                <CardHeader title="Create batch" icon="plus" />
                <form action={createBatch} className="space-y-3 p-4">
                  <Field label="Batch name" htmlFor="batch-name" required>
                    <input id="batch-name" name="name" required className="input" placeholder="Class 5" />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Section" htmlFor="batch-section">
                      <input id="batch-section" name="section" className="input" placeholder="A" />
                    </Field>
                    <Field label="Room" htmlFor="batch-room">
                      <input id="batch-room" name="room" className="input" placeholder="Room 12" />
                    </Field>
                  </div>
                  <Field label="Course / Grade" htmlFor="batch-course" hint="Optional grouping such as Grade 5.">
                    <input id="batch-course" name="courseName" className="input" placeholder="Grade 5" />
                  </Field>
                  <Field label="Academic session" htmlFor="batch-session" required>
                    <select
                      id="batch-session"
                      name="sessionId"
                      required
                      defaultValue={session?.id ?? ""}
                      className="input"
                    >
                      {sessions.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                          {item.isActive ? " (active)" : ""}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <button type="submit" className="btn-primary w-full">Create batch</button>
                </form>
              </Card>

              <Card>
                <CardHeader title="Subjects" description="Subjects are shared across batches." icon="book" />
                <div className="flex flex-wrap gap-2 p-4">
                  {subjects.length === 0 ? (
                    <p className="text-sm text-muted">No subjects yet.</p>
                  ) : (
                    subjects.map((subject) => (
                      <Badge key={subject.id} tone="primary">
                        {subject.name}
                        {subject.code ? ` · ${subject.code}` : ""}
                      </Badge>
                    ))
                  )}
                </div>
                <form action={createSubject} className="space-y-3 border-t border-line p-4">
                  <div className="grid grid-cols-[1fr_6.25rem] gap-3">
                    <Field label="New subject" htmlFor="subject-name">
                      <input id="subject-name" name="name" required className="input" placeholder="Mathematics" />
                    </Field>
                    <Field label="Code" htmlFor="subject-code">
                      <input id="subject-code" name="code" className="input uppercase" placeholder="MATH" />
                    </Field>
                  </div>
                  <button type="submit" className="btn-secondary w-full">Add subject</button>
                </form>
              </Card>
            </>
          ) : (
            <Card>
              <CardHeader title="Batch access" icon="shield" />
              <p className="p-4 text-sm text-muted">
                You can view rosters, take attendance and post work for batches assigned to you. Ask the
                Owner / Principal to change assignments.
              </p>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
