import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { asc, and, eq } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Avatar, Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { closeQuery, replyToQuery } from "@/app/actions/queries";
import { hasTeacherBatch } from "@/lib/access";
import { getDb } from "@/lib/db";
import { memberships, queries, queryReplies, students, user } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/format";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function QueryDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const context = await requireRole(["owner", "teacher", "parent"]);
  const { id } = await params;
  const query = await searchParams;
  const db = getDb();

  const [row] = await db
    .select({
      query: queries,
      student: students,
      parentName: user.name,
    })
    .from(queries)
    .innerJoin(students, eq(students.id, queries.studentId))
    .innerJoin(user, eq(user.id, queries.parentMembershipId))
    .where(and(eq(queries.id, id), eq(queries.organisationId, context.organisation.id)))
    .limit(1);
  if (!row) notFound();

  const item = row.query;

  if (context.role === "parent" && item.parentMembershipId !== context.membership.id) {
    redirect("/queries?error=You%20can%20only%20open%20your%20own%20query.");
  }
  if (context.role === "teacher") {
    if (!item.batchId) redirect("/queries?error=This%20query%20is%20not%20assigned%20to%20your%20batch.");
    const assigned = await hasTeacherBatch(db, context.organisation.id, context.membership.id, item.batchId);
    if (!assigned) redirect("/queries?error=This%20query%20is%20not%20in%20one%20of%20your%20batches.");
  }

  const replies = await db
    .select({ reply: queryReplies, authorName: user.name, authorRole: memberships.role })
    .from(queryReplies)
    .innerJoin(memberships, eq(memberships.id, queryReplies.authorMembershipId))
    .innerJoin(user, eq(user.id, memberships.userId))
    .where(eq(queryReplies.queryId, item.id))
    .orderBy(asc(queryReplies.createdAt));

  return (
    <>
      <PageAlerts error={query.error} ok={query.ok} />
      <PageHeader
        eyebrow={`${row.student.firstName} ${row.student.lastName} · ${row.student.uid}`}
        title={item.subject}
        description={`Raised by ${row.parentName} · ${formatDateTime(item.createdAt)}`}
        actions={
          <div className="flex items-center gap-2">
            <Badge tone={item.status === "open" ? "warning" : item.status === "answered" ? "success" : "neutral"}>
              {item.status}
            </Badge>
            <Link href="/queries" className="btn-secondary">All queries</Link>
          </div>
        }
      />

      <div className="mx-auto max-w-3xl space-y-4">
        <Card>
          <div className="flex gap-3 p-4">
            <Avatar first={row.parentName.charAt(0)} last={row.parentName.split(" ")[1]} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{row.parentName} <span className="font-normal text-muted">· Parent</span></p>
                <span className="text-[0.6875rem] text-muted">{formatDateTime(item.createdAt)}</span>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-ink">{item.message}</p>
            </div>
          </div>
        </Card>

        {replies.map(({ reply, authorName, authorRole }) => (
          <Card key={reply.id} className={authorRole === "parent" ? "" : "bg-primary-soft/25"}>
            <div className="flex gap-3 p-4">
              <Avatar first={authorName.charAt(0)} last={authorName.split(" ")[1]} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">
                    {authorName} <span className="font-normal text-muted">· {authorRole === "parent" ? "Parent" : "Staff"}</span>
                  </p>
                  <span className="text-[0.6875rem] text-muted">{formatDateTime(reply.createdAt)}</span>
                </div>
                <p className="mt-2 whitespace-pre-line text-sm text-ink">{reply.message}</p>
              </div>
            </div>
          </Card>
        ))}

        {item.status === "closed" ? (
          <Card>
            <EmptyState icon="check-circle" title="Query closed" description="Reopen it by raising a new query if you need more help." />
          </Card>
        ) : (
          <Card>
            <CardHeader title="Reply" icon="message" />
            <form action={replyToQuery} className="space-y-3 p-4">
              <input type="hidden" name="queryId" value={item.id} />
              <label htmlFor="reply-message" className="label">Message</label>
              <textarea id="reply-message" name="message" rows={4} required maxLength={2000} className="input" />
              <div className="flex justify-between gap-2">
                <button type="submit" className="btn-primary">Send reply</button>
                <button type="submit" formAction={closeQuery} className="btn-secondary">
                  Close query
                </button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </>
  );
}
