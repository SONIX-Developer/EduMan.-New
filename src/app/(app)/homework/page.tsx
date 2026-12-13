import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Icon } from "@/components/icons";
import { Badge, Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui";
import { createClasswork } from "@/app/actions/content";
import { getActiveSession, getBatches, getSubjects } from "@/lib/academics";
import { teacherBatchIds } from "@/lib/access";
import { getDb } from "@/lib/db";
import { attachments, batches, classwork, subjects } from "@/lib/db/schema";
import { formatDate, toDateInput } from "@/lib/format";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function HomeworkPage({
  searchParams,
}: {
  searchParams: Promise<{ batch?: string; error?: string; ok?: string }>;
}) {
  const context = await requireRole(["owner", "teacher", "parent"]);
  const params = await searchParams;
  const db = getDb();
  const session = await getActiveSession(context.organisation.id);
  const allBatches = await getBatches(context.organisation.id, session?.id);
  const subjectList = await getSubjects(context.organisation.id);

  let visibleBatches = allBatches;
  let batchIds: string[] = [];

  if (context.role === "owner") {
    if (params.batch && allBatches.some((batch) => batch.id === params.batch)) {
      batchIds = [params.batch];
    } else {
      batchIds = allBatches.map((batch) => batch.id);
    }
  } else if (context.role === "teacher") {
    const allowed = await teacherBatchIds(db, context.organisation.id, context.membership.id);
    visibleBatches = allBatches.filter((batch) => allowed.includes(batch.id));
    batchIds = allowed;
  } else {
    const child = context.children.find((item) => item.id === context.activeChildId);
    batchIds = child?.batchId ? [child.batchId] : [];
  }

  const items = batchIds.length
    ? await db
        .select({
          item: classwork,
          batchName: batches.name,
          subjectName: subjects.name,
        })
        .from(classwork)
        .innerJoin(batches, eq(batches.id, classwork.batchId))
        .innerJoin(subjects, eq(subjects.id, classwork.subjectId))
        .where(and(eq(classwork.organisationId, context.organisation.id), inArray(classwork.batchId, batchIds)))
        .orderBy(desc(classwork.createdAt))
        .limit(100)
    : [];

  const itemIds = items.map(({ item }) => item.id);
  const fileRows = itemIds.length
    ? await db
        .select()
        .from(attachments)
        .where(inArray(attachments.classworkId, itemIds))
    : [];
  const fileMap = new Map<string, typeof fileRows[number]>();
  for (const file of fileRows) {
    if (file.classworkId && !fileMap.has(file.classworkId)) fileMap.set(file.classworkId, file);
  }

  const canPost = context.role !== "parent";
  const postableSubjects = subjectList;

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        title="Classwork & homework"
        description={
          context.role === "parent"
            ? "Latest work posted for the active child&apos;s batch."
            : "Post work for a batch and keep parents informed."
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1.45fr_1fr]">
        <div className="space-y-4">
          {context.role === "owner" ? (
            <Card>
              <form className="flex flex-wrap items-end gap-2 p-4">
                <div>
                  <label htmlFor="homework-batch" className="label">Filter by batch</label>
                  <select id="homework-batch" name="batch" defaultValue={params.batch ?? ""} className="input min-h-9 w-56 py-1">
                    <option value="">All batches</option>
                    {visibleBatches.map((batch) => (
                      <option key={batch.id} value={batch.id}>{batch.name}</option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="btn-secondary">Apply</button>
              </form>
            </Card>
          ) : null}

          {items.length === 0 ? (
            <Card>
              <EmptyState
                icon="book"
                title="Nothing posted yet"
                description={canPost ? "Post classwork or homework for a batch." : "Teachers have not posted work for this batch yet."}
              />
            </Card>
          ) : (
            items.map(({ item, batchName, subjectName }) => {
              const file = fileMap.get(item.id);
              return (
                <article key={item.id} className="card card-pad">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge tone={item.kind === "homework" ? "primary" : "neutral"}>
                          {item.kind === "homework" ? "Homework" : "Classwork"}
                        </Badge>
                        <span className="text-xs text-muted">{subjectName} · {batchName}</span>
                      </div>
                      <h2 className="mt-2 text-base font-semibold text-ink">{item.title}</h2>
                      {item.description ? (
                        <p className="mt-1 whitespace-pre-line text-sm text-muted">{item.description}</p>
                      ) : null}
                    </div>
                    <div className="text-right text-xs text-muted">
                      <p>Posted {formatDate(item.createdAt)}</p>
                      {item.dueDate ? <p className="font-medium text-warning">Due {formatDate(item.dueDate)}</p> : null}
                    </div>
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
          <div className="space-y-6">
            <Card>
              <CardHeader title="Post work" icon="plus" />
              <form action={createClasswork} className="space-y-3 p-4">
                <Field label="Type" htmlFor="work-kind" required>
                  <select id="work-kind" name="kind" className="input" defaultValue="homework">
                    <option value="homework">Homework</option>
                    <option value="classwork">Classwork</option>
                  </select>
                </Field>
                <Field label="Batch" htmlFor="work-batch" required>
                  <select id="work-batch" name="batchId" required className="input" defaultValue={batchIds[0] ?? ""}>
                    {visibleBatches.map((batch) => (
                      <option key={batch.id} value={batch.id}>{batch.name}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Subject" htmlFor="work-subject" required>
                  <select id="work-subject" name="subjectId" required className="input" defaultValue="">
                    <option value="" disabled>Choose subject</option>
                    {postableSubjects.map((subject) => (
                      <option key={subject.id} value={subject.id}>{subject.name}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Title" htmlFor="work-title" required>
                  <input id="work-title" name="title" required className="input" placeholder="Chapter 4 exercises" />
                </Field>
                <Field label="Details" htmlFor="work-description">
                  <textarea id="work-description" name="description" rows={4} className="input" placeholder="What should students do?" />
                </Field>
                <Field label="Due date" htmlFor="work-due" hint="Optional.">
                  <input id="work-due" name="dueDate" type="date" min={toDateInput(new Date())} className="input" />
                </Field>
                <Field label="Attachment" htmlFor="work-file" hint="PDF, PNG, JPEG, WebP or text. Max 5 MB.">
                  <input id="work-file" name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt" className="input py-1.5" />
                </Field>
                <button
                  type="submit"
                  className="btn-primary w-full"
                  disabled={visibleBatches.length === 0 || postableSubjects.length === 0}
                >
                  Post to parents
                </button>
                {visibleBatches.length === 0 ? (
                  <p className="text-xs text-muted">Ask the Owner / Principal to assign you to a batch.</p>
                ) : null}
              </form>
            </Card>
            <Card>
              <CardHeader title="Tip" icon="info" />
              <p className="p-4 text-sm text-muted">
                Parents see work for the active child only. Keep titles short and put the task details in the
                description. Attachments are private and need a signed-in account.
              </p>
            </Card>
          </div>
        ) : (
          <Card>
            <CardHeader title="About work posts" icon="info" />
            <p className="p-4 text-sm text-muted">
              Work is posted by teachers for the child&apos;s batch. If you think something is missing, raise a
              query from the Queries page.
            </p>
            <div className="px-4 pb-4">
              <Link href="/queries" className="btn-secondary w-full">Ask a teacher</Link>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
