import { and, desc, eq, inArray, or } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Icon } from "@/components/icons";
import { Badge, Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui";
import { createCircular, deleteCircular } from "@/app/actions/content";
import { getActiveSession, getBatches } from "@/lib/academics";
import { teacherBatchIds } from "@/lib/access";
import { getDb } from "@/lib/db";
import { attachments, batches, circulars, user } from "@/lib/db/schema";
import { formatDate } from "@/lib/format";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function CircularsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const context = await requireRole(["owner", "teacher", "parent"]);
  const params = await searchParams;
  const db = getDb();
  const session = await getActiveSession(context.organisation.id);
  const allBatches = await getBatches(context.organisation.id, session?.id);

  let teacherBatches: string[] = [];
  if (context.role === "teacher") {
    teacherBatches = await teacherBatchIds(db, context.organisation.id, context.membership.id);
  }
  const childBatch = context.children.find((item) => item.id === context.activeChildId)?.batchId ?? null;

  const scope =
    context.role === "owner"
      ? undefined
      : context.role === "teacher"
        ? teacherBatches.length
          ? or(eq(circulars.audience, "all"), inArray(circulars.batchId, teacherBatches))
          : eq(circulars.audience, "all")
        : childBatch
          ? or(eq(circulars.audience, "all"), eq(circulars.batchId, childBatch))
          : eq(circulars.audience, "all");

  const rows = await db
    .select({ circular: circulars, batchName: batches.name, authorName: user.name })
    .from(circulars)
    .leftJoin(batches, eq(batches.id, circulars.batchId))
    .leftJoin(user, eq(user.id, circulars.createdBy))
    .where(and(eq(circulars.organisationId, context.organisation.id), scope))
    .orderBy(desc(circulars.publishedAt))
    .limit(100);

  const circularIds = rows.map(({ circular }) => circular.id);
  const fileRows = circularIds.length
    ? await db.select().from(attachments).where(inArray(attachments.circularId, circularIds))
    : [];
  const fileMap = new Map<string, typeof fileRows[number]>();
  for (const file of fileRows) {
    if (file.circularId && !fileMap.has(file.circularId)) fileMap.set(file.circularId, file);
  }

  const canPost = context.role !== "parent";
  const postBatches = context.role === "owner" ? allBatches : allBatches.filter((batch) => teacherBatches.includes(batch.id));

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        title="Circulars & announcements"
        description={
          context.role === "parent"
            ? "Notices for the institute and the active child's batch."
            : "Share notices with everyone or a specific batch."
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1.45fr_1fr]">
        <div className="space-y-4">
          {rows.length === 0 ? (
            <Card>
              <EmptyState icon="megaphone" title="No circulars yet" description={canPost ? "Publish the first notice." : "Notices from the institute appear here."} />
            </Card>
          ) : (
            rows.map(({ circular, batchName, authorName }) => {
              const file = fileMap.get(circular.id);
              return (
                <article key={circular.id} className="card card-pad">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={circular.audience === "all" ? "primary" : "neutral"}>
                          {circular.audience === "all" ? "Institute-wide" : batchName ?? "Batch"}
                        </Badge>
                        <span className="text-xs text-muted">{formatDate(circular.publishedAt)}</span>
                      </div>
                      <h2 className="mt-2 text-base font-semibold text-ink">{circular.title}</h2>
                      <p className="mt-1 whitespace-pre-line text-sm text-muted">{circular.body}</p>
                      {authorName ? <p className="mt-2 text-[0.6875rem] text-muted">Posted by {authorName}</p> : null}
                    </div>
                    {context.role === "owner" ? (
                      <form action={deleteCircular}>
                        <input type="hidden" name="circularId" value={circular.id} />
                        <button type="submit" className="btn-ghost btn-sm text-danger">Remove</button>
                      </form>
                    ) : null}
                  </div>
                  {file ? (
                    <a href={`/api/files/${file.id}`} className="btn-secondary btn-sm mt-3">
                      <Icon name="download" size={14} /> {file.name}
                    </a>
                  ) : null}
                </article>
              );
            })
          )}
        </div>

        {canPost ? (
          <Card>
            <CardHeader title="Publish a circular" icon="megaphone" />
            <form action={createCircular} className="space-y-3 p-4">
              <Field label="Title" htmlFor="circular-title" required>
                <input id="circular-title" name="title" required className="input" placeholder="Parent-teacher meeting" />
              </Field>
              <Field label="Message" htmlFor="circular-body" required>
                <textarea id="circular-body" name="body" rows={6} required className="input" placeholder="Write the notice clearly…" />
              </Field>
              <Field label="Audience" htmlFor="circular-audience" required>
                <select
                  id="circular-audience"
                  name="audience"
                  className="input"
                  defaultValue={context.role === "teacher" ? "batch" : "all"}
                  disabled={context.role === "teacher"}
                >
                  {context.role === "owner" ? <option value="all">Whole institute</option> : null}
                  <option value="batch">One batch</option>
                </select>
              </Field>
              {context.role === "teacher" ? <input type="hidden" name="audience" value="batch" /> : null}
              <Field label="Batch" htmlFor="circular-batch" hint={context.role === "teacher" ? "You can post to assigned batches." : "Required for a batch notice."}>
                <select id="circular-batch" name="batchId" className="input" defaultValue="">
                  <option value="">—</option>
                  {postBatches.map((batch) => (
                    <option key={batch.id} value={batch.id}>{batch.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Attachment" htmlFor="circular-file" hint="Optional. PDF or image, max 5 MB.">
                <input id="circular-file" name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt" className="input py-1.5" />
              </Field>
              <button type="submit" className="btn-primary w-full">Publish circular</button>
            </form>
          </Card>
        ) : (
          <Card>
            <CardHeader title="Need to reply?" icon="message" />
            <p className="p-4 text-sm text-muted">
              Circulars are read-only for parents. Use Queries to ask a teacher about a notice.
            </p>
          </Card>
        )}
      </div>
    </>
  );
}
