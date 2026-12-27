import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Badge, Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui";
import { createExam } from "@/app/actions/exams";
import { getActiveSession, getBatches, getSessions } from "@/lib/academics";
import { teacherBatchIds } from "@/lib/access";
import { getDb } from "@/lib/db";
import { academicSessions, batches, exams } from "@/lib/db/schema";
import { formatDate } from "@/lib/format";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ExamsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const context = await requireRole(["owner", "teacher", "parent"]);
  const params = await searchParams;
  const db = getDb();
  const session = await getActiveSession(context.organisation.id);
  const allBatches = await getBatches(context.organisation.id, session?.id);
  const sessions = await getSessions(context.organisation.id);

  let batchIds: string[] = [];
  if (context.role === "owner") {
    batchIds = allBatches.map((batch) => batch.id);
  } else if (context.role === "teacher") {
    batchIds = await teacherBatchIds(db, context.organisation.id, context.membership.id);
  } else {
    const child = context.children.find((item) => item.id === context.activeChildId);
    batchIds = child?.batchId ? [child.batchId] : [];
  }

  const rows = batchIds.length
    ? await db
        .select({
          exam: exams,
          batchName: batches.name,
          sessionName: academicSessions.name,
        })
        .from(exams)
        .innerJoin(batches, eq(batches.id, exams.batchId))
        .innerJoin(academicSessions, eq(academicSessions.id, exams.academicSessionId))
        .where(
          and(
            eq(exams.organisationId, context.organisation.id),
            inArray(exams.batchId, batchIds),
            context.role === "parent" ? eq(exams.published, true) : undefined,
          ),
        )
        .orderBy(desc(exams.createdAt))
    : [];

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        title="Exams & results"
        description={
          context.role === "parent"
            ? "Published results for the active child."
            : "Create exams, enter marks and publish results to parents."
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Exams" icon="chart" />
          {rows.length === 0 ? (
            <EmptyState
              icon="chart"
              title={context.role === "parent" ? "No published results" : "No exams yet"}
              description={
                context.role === "parent"
                  ? "Results appear after the institute publishes them."
                  : "Create an exam for a batch to start entering marks."
              }
            />
          ) : (
            <div className="table-wrap rounded-none border-0">
              <table className="table">
                <thead>
                  <tr>
                    <th>Exam</th>
                    <th>Batch</th>
                    <th>Session</th>
                    <th>Status</th>
                    <th className="text-right">Open</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ exam, batchName, sessionName }) => (
                    <tr key={exam.id}>
                      <td>
                        <Link href={`/exams/${exam.id}`} className="font-medium text-ink hover:text-primary">
                          {exam.name}
                        </Link>
                        <p className="text-[0.6875rem] text-muted">Created {formatDate(exam.createdAt)}</p>
                      </td>
                      <td className="text-sm">{batchName}</td>
                      <td className="text-xs">{sessionName}</td>
                      <td>
                        <Badge tone={exam.published ? "success" : "warning"}>
                          {exam.published ? "Published" : "Draft"}
                        </Badge>
                      </td>
                      <td className="text-right">
                        <Link href={`/exams/${exam.id}`} className="btn-secondary btn-sm">
                          {context.role === "parent" ? "View result" : "Open"}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {context.role === "owner" ? (
          <Card>
            <CardHeader title="Create an exam" icon="plus" />
            <form action={createExam} className="space-y-3 p-4">
              <Field label="Exam name" htmlFor="exam-name" required>
                <input id="exam-name" name="name" required className="input" placeholder="Mid-term examination" />
              </Field>
              <Field label="Batch" htmlFor="exam-batch" required>
                <select id="exam-batch" name="batchId" required className="input" defaultValue="">
                  <option value="" disabled>Choose batch</option>
                  {allBatches.map((batch) => (
                    <option key={batch.id} value={batch.id}>{batch.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Academic session" htmlFor="exam-session" required>
                <select id="exam-session" name="sessionId" required className="input" defaultValue={session?.id ?? sessions[0]?.id}>
                  {sessions.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </select>
              </Field>
              <button type="submit" className="btn-primary w-full" disabled={allBatches.length === 0}>
                Create exam
              </button>
            </form>
          </Card>
        ) : (
          <Card>
            <CardHeader title="How results work" icon="info" />
            <p className="p-4 text-sm text-muted">
              {context.role === "parent"
                ? "The institute enters marks and publishes results when they are ready. Contact the teacher if a subject is missing."
                : "Enter marks for your assigned subjects. The Owner / Principal decides when results become visible to parents."}
            </p>
          </Card>
        )}
      </div>
    </>
  );
}
