import Link from "next/link";
import { and, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { SearchField } from "@/components/app/search-field";
import { Icon } from "@/components/icons";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { teacherBatchIds, teacherStudents } from "@/lib/access";
import { getDb } from "@/lib/db";
import {
  batches,
  circulars,
  classwork,
  enrolments,
  memberships,
  queries,
  students,
  user,
} from "@/lib/db/schema";
import { formatDate } from "@/lib/format";
import { requireContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; error?: string; ok?: string }>;
}) {
  const context = await requireContext();
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const db = getDb();
  const like = `%${q}%`;

  let studentRows: Array<{ id: string; firstName: string; lastName: string; uid: string; status: string; batchName: string | null }> = [];
  let staffRows: Array<{ name: string; email: string; role: string }> = [];
  let batchRows: Array<{ id: string; name: string; section: string | null }> = [];
  let workRows: Array<{ id: string; title: string; kind: string; batchName: string; subjectName: string; createdAt: Date }> = [];
  let circularRows: Array<{ id: string; title: string; audience: string; batchName: string | null }> = [];
  let queryRows: Array<{ id: string; subject: string; status: string }> = [];

  if (q.length >= 2) {
    if (context.role === "parent") {
      const childIds = context.children.map((child) => child.id);
      if (childIds.length) {
        const batchIds = context.children
          .map((child) => child.batchId)
          .filter((value): value is string => Boolean(value));
        const [work, notices, talks] = await Promise.all([
          batchIds.length
            ? db
                .select({
                  id: classwork.id,
                  title: classwork.title,
                  kind: classwork.kind,
                  batchName: batches.name,
                  subjectName: sql<string>`(select name from subjects where subjects.id = ${classwork.subjectId})`,
                  createdAt: classwork.createdAt,
                })
                .from(classwork)
                .innerJoin(batches, eq(batches.id, classwork.batchId))
                .where(
                  and(
                    eq(classwork.organisationId, context.organisation.id),
                    inArray(classwork.batchId, batchIds),
                    or(ilike(classwork.title, like), ilike(classwork.description, like)),
                  ),
                )
                .limit(12)
            : Promise.resolve([]),
          db
            .select({ id: circulars.id, title: circulars.title, audience: circulars.audience, batchName: batches.name })
            .from(circulars)
            .leftJoin(batches, eq(batches.id, circulars.batchId))
            .where(
              and(
                eq(circulars.organisationId, context.organisation.id),
                or(
                  eq(circulars.audience, "all"),
                  batchIds.length ? inArray(circulars.batchId, batchIds) : sql`false`,
                ),
                or(ilike(circulars.title, like), ilike(circulars.body, like)),
              ),
            )
            .limit(12),
          db
            .select({ id: queries.id, subject: queries.subject, status: queries.status })
            .from(queries)
            .where(
              and(
                eq(queries.organisationId, context.organisation.id),
                eq(queries.parentMembershipId, context.membership.id),
                or(ilike(queries.subject, like), ilike(queries.message, like)),
              ),
            )
            .limit(12),
        ]);
        workRows = work;
        circularRows = notices;
        queryRows = talks;
      }
    } else {
      let scopedStudentIds: string[] | null = null;
      let scopedBatchIds: string[] | null = null;
      if (context.role === "teacher") {
        scopedStudentIds = await teacherStudents(db, context.organisation.id, context.membership.id);
        scopedBatchIds = await teacherBatchIds(db, context.organisation.id, context.membership.id);
      }

      const [studentResults, staffResults, batchResults, work, notices, talks] = await Promise.all([
        scopedStudentIds && scopedStudentIds.length === 0
          ? Promise.resolve([])
          : db
              .select({
                id: students.id,
                firstName: students.firstName,
                lastName: students.lastName,
                uid: students.uid,
                status: students.status,
                batchName: batches.name,
              })
              .from(students)
              .leftJoin(
                enrolments,
                and(eq(enrolments.studentId, students.id), eq(enrolments.active, true)),
              )
              .leftJoin(batches, eq(batches.id, enrolments.batchId))
              .where(
                and(
                  eq(students.organisationId, context.organisation.id),
                  scopedStudentIds ? inArray(students.id, scopedStudentIds) : undefined,
                  or(
                    ilike(students.firstName, like),
                    ilike(students.lastName, like),
                    ilike(students.uid, like),
                    ilike(students.admissionNo, like),
                  ),
                ),
              )
              .limit(12),
        context.role === "owner"
          ? db
              .select({ name: user.name, email: user.email, role: memberships.role })
              .from(memberships)
              .innerJoin(user, eq(user.id, memberships.userId))
              .where(
                and(
                  eq(memberships.organisationId, context.organisation.id),
                  eq(memberships.active, true),
                  or(ilike(user.name, like), ilike(user.email, like)),
                ),
              )
              .limit(12)
          : Promise.resolve([]),
        scopedBatchIds && scopedBatchIds.length === 0
          ? Promise.resolve([])
          : db
              .select({ id: batches.id, name: batches.name, section: batches.section })
              .from(batches)
              .where(
                and(
                  eq(batches.organisationId, context.organisation.id),
                  scopedBatchIds ? inArray(batches.id, scopedBatchIds) : undefined,
                  or(ilike(batches.name, like), ilike(batches.section, like)),
                ),
              )
              .limit(12),
        scopedBatchIds && scopedBatchIds.length === 0
          ? Promise.resolve([])
          : db
              .select({
                id: classwork.id,
                title: classwork.title,
                kind: classwork.kind,
                batchName: batches.name,
                subjectName: sql<string>`(select name from subjects where subjects.id = ${classwork.subjectId})`,
                createdAt: classwork.createdAt,
              })
              .from(classwork)
              .innerJoin(batches, eq(batches.id, classwork.batchId))
              .where(
                and(
                  eq(classwork.organisationId, context.organisation.id),
                  scopedBatchIds ? inArray(classwork.batchId, scopedBatchIds) : undefined,
                  or(ilike(classwork.title, like), ilike(classwork.description, like)),
                ),
              )
              .limit(12),
        db
          .select({ id: circulars.id, title: circulars.title, audience: circulars.audience, batchName: batches.name })
          .from(circulars)
          .leftJoin(batches, eq(batches.id, circulars.batchId))
          .where(
            and(
              eq(circulars.organisationId, context.organisation.id),
              scopedBatchIds
                ? or(eq(circulars.audience, "all"), scopedBatchIds.length ? inArray(circulars.batchId, scopedBatchIds) : sql`false`)
                : undefined,
              or(ilike(circulars.title, like), ilike(circulars.body, like)),
            ),
          )
          .limit(12),
        scopedBatchIds
          ? scopedBatchIds.length
            ? db
                .select({ id: queries.id, subject: queries.subject, status: queries.status })
                .from(queries)
                .where(
                  and(
                    eq(queries.organisationId, context.organisation.id),
                    inArray(queries.batchId, scopedBatchIds),
                    or(ilike(queries.subject, like), ilike(queries.message, like)),
                  ),
                )
                .limit(12)
            : Promise.resolve([])
          : db
              .select({ id: queries.id, subject: queries.subject, status: queries.status })
              .from(queries)
              .where(
                and(
                  eq(queries.organisationId, context.organisation.id),
                  or(ilike(queries.subject, like), ilike(queries.message, like)),
                ),
              )
              .limit(12),
      ]);

      studentRows = studentResults;
      staffRows = staffResults;
      batchRows = batchResults;
      workRows = work;
      circularRows = notices;
      queryRows = talks;
    }
  }

  const totalResults =
    studentRows.length + staffRows.length + batchRows.length + workRows.length + circularRows.length + queryRows.length;

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        title="Search"
        description={context.role === "parent" ? "Search homework, circulars and your queries." : "Search students, staff, batches and communication."}
      />

      <Card className="mb-6">
        <form className="flex flex-wrap items-end gap-2 p-4">
          <div className="min-w-56 flex-1">
            <label htmlFor="global-search" className="label">Keywords</label>
            <SearchField
              id="global-search"
              name="q"
              defaultValue={q}
              label="Keywords"
              placeholder="Name, UID, batch, title…"
              autoFocus
            />
          </div>
          <button type="submit" className="btn-primary">Search</button>
        </form>
      </Card>

      {q.length < 2 ? (
        <Card><EmptyState icon="search" title="Type at least 2 characters" description="Results are limited to what your role can see." /></Card>
      ) : totalResults === 0 ? (
        <Card><EmptyState icon="search" title={`No results for “${q}”`} description="Try a shorter name, a UID or a different keyword." /></Card>
      ) : (
        <div className="space-y-6">
          {studentRows.length > 0 ? (
            <Card>
              <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Students</h2>
              <ul className="divide-y divide-line">
                {studentRows.map((student) => (
                  <li key={student.id}>
                    <Link href={`/students/${student.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2">
                      <div>
                        <p className="text-sm font-medium text-ink">{student.firstName} {student.lastName}</p>
                        <p className="font-mono text-[0.6875rem] text-muted">{student.uid}{student.batchName ? ` · ${student.batchName}` : ""}</p>
                      </div>
                      <Badge tone={student.status === "active" ? "success" : "neutral"}>{student.status}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {staffRows.length > 0 ? (
            <Card>
              <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Staff</h2>
              <ul className="divide-y divide-line">
                {staffRows.map((member) => (
                  <li key={member.email} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink">{member.name}</p>
                      <p className="text-[0.6875rem] text-muted">{member.email}</p>
                    </div>
                    <Badge tone="primary">{member.role}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {batchRows.length > 0 ? (
            <Card>
              <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Batches</h2>
              <ul className="divide-y divide-line">
                {batchRows.map((batch) => (
                  <li key={batch.id}>
                    <Link href={`/batches/${batch.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2">
                      <p className="text-sm font-medium text-ink">{batch.name}</p>
                      <span className="text-[0.6875rem] text-muted">{batch.section ?? "—"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {workRows.length > 0 ? (
            <Card>
              <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Homework & classwork</h2>
              <ul className="divide-y divide-line">
                {workRows.map((work) => (
                  <li key={work.id} className="px-4 py-3">
                    <p className="text-sm font-medium text-ink">{work.title}</p>
                    <p className="text-[0.6875rem] text-muted">{work.kind} · {work.subjectName} · {work.batchName} · {formatDate(work.createdAt)}</p>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {circularRows.length > 0 ? (
            <Card>
              <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Circulars</h2>
              <ul className="divide-y divide-line">
                {circularRows.map((circular) => (
                  <li key={circular.id}>
                    <Link href="/circulars" className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2">
                      <p className="text-sm font-medium text-ink">{circular.title}</p>
                      <span className="flex items-center gap-1 text-[0.6875rem] text-muted">
                        <Icon name="megaphone" size={12} /> {circular.audience === "all" ? "All" : circular.batchName}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {queryRows.length > 0 ? (
            <Card>
              <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Queries</h2>
              <ul className="divide-y divide-line">
                {queryRows.map((item) => (
                  <li key={item.id}>
                    <Link href={`/queries/${item.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2">
                      <p className="text-sm font-medium text-ink">{item.subject}</p>
                      <Badge tone={item.status === "open" ? "warning" : item.status === "answered" ? "success" : "neutral"}>{item.status}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      )}
    </>
  );
}
