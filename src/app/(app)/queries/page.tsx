import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Badge, Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui";
import { createQuery } from "@/app/actions/queries";
import { teacherBatchIds } from "@/lib/access";
import { getDb } from "@/lib/db";
import { queries, students, user } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/format";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function QueriesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const context = await requireRole(["owner", "teacher", "parent"]);
  const params = await searchParams;
  const db = getDb();

  let scope;
  if (context.role === "parent") {
    scope = eq(queries.parentMembershipId, context.membership.id);
  } else if (context.role === "teacher") {
    const batchIds = await teacherBatchIds(db, context.organisation.id, context.membership.id);
    scope = batchIds.length ? inArray(queries.batchId, batchIds) : eq(queries.parentMembershipId, "never");
  }

  const rows = await db
    .select({
      query: queries,
      studentName: students.firstName,
      studentLast: students.lastName,
      studentUid: students.uid,
      parentName: user.name,
    })
    .from(queries)
    .innerJoin(students, eq(students.id, queries.studentId))
    .innerJoin(user, eq(user.id, queries.parentMembershipId))
    .where(and(eq(queries.organisationId, context.organisation.id), scope))
    .orderBy(desc(queries.createdAt))
    .limit(100);

  const open = rows.filter(({ query }) => query.status === "open").length;

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        title="Queries"
        description={
          context.role === "parent"
            ? "Ask a teacher about your child. Replies stay in one thread."
            : "Parent questions for your batches. Reply or close when resolved."
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1.45fr_1fr]">
        <Card>
          <CardHeader title="Conversations" description={`${open} open`} icon="message" />
          {rows.length === 0 ? (
            <EmptyState
              icon="message"
              title="No queries yet"
              description={context.role === "parent" ? "Start a query using the form." : "Parent queries appear here."}
            />
          ) : (
            <ul className="divide-y divide-line">
              {rows.map(({ query, studentName, studentLast, studentUid, parentName }) => (
                <li key={query.id} className="px-4 py-3">
                  <Link href={`/queries/${query.id}`} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{query.subject}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {studentName} {studentLast} · {studentUid} · {parentName}
                      </p>
                      <p className="mt-1 line-clamp-1 text-xs text-muted">{query.message}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <Badge tone={query.status === "open" ? "warning" : query.status === "answered" ? "success" : "neutral"}>
                        {query.status}
                      </Badge>
                      <p className="mt-1 text-[0.625rem] text-muted">{formatDateTime(query.createdAt)}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {context.role === "parent" ? (
          <Card>
            <CardHeader title="Ask a teacher" icon="plus" />
            {context.children.length === 0 ? (
              <EmptyState icon="baby" title="No linked children" />
            ) : (
              <form action={createQuery} className="space-y-3 p-4">
                <Field label="Child" htmlFor="query-child" required>
                  <select id="query-child" name="studentId" required className="input" defaultValue={context.activeChildId ?? ""}>
                    {context.children.map((child) => (
                      <option key={child.id} value={child.id}>
                        {child.firstName} {child.lastName} ({child.uid})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Subject" htmlFor="query-subject" required>
                  <input id="query-subject" name="subject" required className="input" placeholder="Homework question" />
                </Field>
                <Field label="Message" htmlFor="query-message" required>
                  <textarea id="query-message" name="message" rows={5} required className="input" placeholder="Write your question clearly." />
                </Field>
                <button type="submit" className="btn-primary w-full">Send query</button>
              </form>
            )}
          </Card>
        ) : (
          <Card>
            <CardHeader title="Query etiquette" icon="info" />
            <p className="p-4 text-sm text-muted">
              Reply within the thread so parents can follow the conversation. Close a query when it is fully
              resolved. Do not include sensitive documents in a message.
            </p>
          </Card>
        )}
      </div>
    </>
  );
}
