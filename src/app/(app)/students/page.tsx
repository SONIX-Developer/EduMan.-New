import Link from "next/link";
import { and, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { SearchField } from "@/components/app/search-field";
import { Icon } from "@/components/icons";
import { Badge, Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { getActiveSession, getBatches } from "@/lib/academics";
import { teacherStudents } from "@/lib/access";
import { getDb } from "@/lib/db";
import {
  batches,
  correctionRequests,
  enrolments,
  memberships,
  students,
  user,
} from "@/lib/db/schema";
import { formatDate } from "@/lib/format";
import { canManageStudents } from "@/lib/permissions";
import { requireRole } from "@/lib/session";
import { reviewCorrection } from "@/app/actions/students";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    batch?: string;
    status?: string;
    tab?: string;
    page?: string;
    error?: string;
    ok?: string;
  }>;
}) {
  const context = await requireRole(["owner", "teacher"]);
  const params = await searchParams;
  const db = getDb();
  const session = await getActiveSession(context.organisation.id);
  const batchOptions = await getBatches(context.organisation.id, session?.id);
  const tab = params.tab === "corrections" ? "corrections" : "all";

  if (tab === "corrections" && context.role === "owner") {
    const requests = await db
      .select({
        request: correctionRequests,
        student: students,
        parentName: user.name,
        parentEmail: user.email,
      })
      .from(correctionRequests)
      .innerJoin(students, eq(students.id, correctionRequests.studentId))
      .innerJoin(memberships, eq(memberships.id, correctionRequests.parentMembershipId))
      .innerJoin(user, eq(user.id, memberships.userId))
      .where(eq(correctionRequests.organisationId, context.organisation.id))
      .orderBy(desc(correctionRequests.createdAt))
      .limit(100);

    return (
      <>
        <PageAlerts error={params.error} ok={params.ok} />
        <PageHeader
          title="Students"
          description="Profile correction requests from parents."
          actions={<LinkButton href="/students" variant="secondary">All students</LinkButton>}
        />
        <div className="mb-4 flex gap-2">
          <Link href="/students" className="btn-ghost btn-sm">All students</Link>
          <Link href="/students?tab=corrections" className="btn-secondary btn-sm" aria-current="page">
            Correction requests
          </Link>
        </div>
        <Card>
          {requests.length === 0 ? (
            <EmptyState icon="check-circle" title="No correction requests" description="Parent requests appear here for review." />
          ) : (
            <div className="table-wrap rounded-none border-0">
              <table className="table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Field</th>
                    <th>Current</th>
                    <th>Requested</th>
                    <th>Parent</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((row) => (
                    <tr key={row.request.id}>
                      <td>
                        <Link href={`/students/${row.student.id}`} className="font-medium text-ink hover:text-primary">
                          {row.student.firstName} {row.student.lastName}
                        </Link>
                        <p className="font-mono text-xs text-muted">{row.student.uid}</p>
                      </td>
                      <td className="text-xs">{row.request.field}</td>
                      <td className="max-w-[140px] truncate text-xs text-muted">
                        {row.request.oldValue ?? "—"}
                      </td>
                      <td className="max-w-[160px] truncate text-xs font-medium">{row.request.newValue}</td>
                      <td>
                        <p className="text-xs">{row.parentName}</p>
                        <p className="text-[11px] text-muted">{row.parentEmail}</p>
                      </td>
                      <td>
                        <Badge
                          tone={
                            row.request.status === "pending"
                              ? "warning"
                              : row.request.status === "approved"
                                ? "success"
                                : "danger"
                          }
                        >
                          {row.request.status}
                        </Badge>
                      </td>
                      <td className="text-right">
                        {row.request.status === "pending" ? (
                          <div className="flex justify-end gap-1">
                            <form action={reviewCorrection}>
                              <input type="hidden" name="requestId" value={row.request.id} />
                              <input type="hidden" name="decision" value="approve" />
                              <button className="btn-primary btn-sm">Approve</button>
                            </form>
                            <form action={reviewCorrection}>
                              <input type="hidden" name="requestId" value={row.request.id} />
                              <input type="hidden" name="decision" value="reject" />
                              <button className="btn-secondary btn-sm">Reject</button>
                            </form>
                          </div>
                        ) : (
                          <span className="text-xs text-muted">{formatDate(row.request.reviewedAt)}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </>
    );
  }

  const conditions: SQL[] = [eq(students.organisationId, context.organisation.id)];

  if (context.role === "teacher") {
    const allowedIds = await teacherStudents(db, context.organisation.id, context.membership.id);
    if (allowedIds.length === 0) {
      return (
        <>
          <PageAlerts error={params.error} ok={params.ok} />
          <PageHeader title="Students" description="Students in your assigned batches." />
          <Card>
            <EmptyState icon="users" title="No students in your batches" description="Ask the Owner / Principal to assign you to a batch." />
          </Card>
        </>
      );
    }
    conditions.push(inArray(students.id, allowedIds));
  }

  if (params.q?.trim()) {
    const q = `%${params.q.trim()}%`;
    const search = or(
      ilike(students.firstName, q),
      ilike(students.lastName, q),
      ilike(students.uid, q),
      ilike(students.admissionNo, q),
    );
    if (search) conditions.push(search);
  }
  if (params.status && ["active", "inactive", "alumni"].includes(params.status)) {
    conditions.push(eq(students.status, params.status as "active" | "inactive" | "alumni"));
  }
  if (params.batch) {
    const enrolled = await db
      .select({ studentId: enrolments.studentId })
      .from(enrolments)
      .where(
        and(
          eq(enrolments.organisationId, context.organisation.id),
          eq(enrolments.batchId, params.batch),
          eq(enrolments.active, true),
        ),
      );
    conditions.push(inArray(students.id, enrolled.map((row) => row.studentId)));
  }

  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [{ total }] = await db
    .select({ total: sql<number>`count(distinct ${students.id})::int` })
    .from(students)
    .where(and(...conditions));
  const totalCount = Number(total ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  function pageHref(target: number): string {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    if (params.batch) query.set("batch", params.batch);
    if (params.status) query.set("status", params.status);
    if (target > 1) query.set("page", String(target));
    const search = query.toString();
    return search ? `/students?${search}` : "/students";
  }

  // One row per student. A student with two batches is grouped, so the page
  // holds the same students the count query above counted.
  const rows = await db
    .select({
      student: students,
      batchNames: sql<string | null>`string_agg(distinct ${batches.name}, ', ')`,
    })
    .from(students)
    .leftJoin(
      enrolments,
      and(eq(enrolments.studentId, students.id), eq(enrolments.active, true)),
    )
    .leftJoin(batches, eq(batches.id, enrolments.batchId))
    .where(and(...conditions))
    .groupBy(students.id)
    .orderBy(students.firstName, students.lastName, students.uid)
    .limit(PAGE_SIZE)
    .offset((currentPage - 1) * PAGE_SIZE);

  const correctionCount = await db
    .select({ id: correctionRequests.id })
    .from(correctionRequests)
    .where(
      and(
        eq(correctionRequests.organisationId, context.organisation.id),
        eq(correctionRequests.status, "pending"),
      ),
    );

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        title="Students"
        description={`${totalCount} student${totalCount === 1 ? "" : "s"} visible in ${context.organisation.name}.`}
        actions={
          canManageStudents(context.membership) ? (
            <>
              <LinkButton href="/students/import" variant="secondary">
                <Icon name="upload" size={16} /> Import CSV
              </LinkButton>
              <LinkButton href="/students/new">
                <Icon name="plus" size={16} /> Add student
              </LinkButton>
            </>
          ) : null
        }
      />

      {context.role === "owner" ? (
        <div className="mb-4 flex gap-2">
          <Link href="/students" className="btn-secondary btn-sm" aria-current="page">
            All students
          </Link>
          <Link href="/students?tab=corrections" className="btn-ghost btn-sm">
            Correction requests
            {correctionCount.length > 0 ? (
              <span className="rounded-full bg-danger px-1.5 text-[10px] font-bold text-white">
                {correctionCount.length}
              </span>
            ) : null}
          </Link>
        </div>
      ) : null}

      <Card className="mb-4">
        <form className="grid gap-3 p-4 sm:grid-cols-[1fr_200px_160px_auto]">
          <div>
            <label htmlFor="student-search" className="sr-only">Search students</label>
            <SearchField
              id="student-search"
              name="q"
              defaultValue={params.q ?? ""}
              label="Search students"
              placeholder="Search name, UID or admission number"
            />
          </div>
          <div>
            <label htmlFor="student-batch" className="sr-only">Batch</label>
            <select id="student-batch" name="batch" defaultValue={params.batch ?? ""} className="input">
              <option value="">All batches</option>
              {batchOptions.map((batch) => (
                <option key={batch.id} value={batch.id}>
                  {batch.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="student-status" className="sr-only">Status</label>
            <select id="student-status" name="status" defaultValue={params.status ?? ""} className="input">
              <option value="">All status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="alumni">Alumni</option>
            </select>
          </div>
          <button type="submit" className="btn-secondary">Filter</button>
        </form>
      </Card>

      <Card>
        {rows.length === 0 ? (
          <EmptyState
            icon="users"
            title="No students found"
            description={canManageStudents(context.membership) ? "Add a student or import a CSV to get started." : "No students match these filters."}
            action={canManageStudents(context.membership) ? <LinkButton href="/students/new">Add student</LinkButton> : undefined}
          />
        ) : (
          <div className="table-wrap rounded-none border-0">
            <table className="table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Batch</th>
                  <th>Roll</th>
                  <th>Guardian</th>
                  <th>Status</th>
                  <th className="text-right">Open</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.student.id}>
                    <td>
                      <Link href={`/students/${row.student.id}`} className="font-medium text-ink hover:text-primary">
                        {row.student.firstName} {row.student.lastName}
                      </Link>
                      <p className="font-mono text-xs text-muted">{row.student.uid}</p>
                    </td>
                    <td>{row.batchNames ?? <span className="text-xs text-muted">Not enrolled</span>}</td>
                    <td>{row.student.rollNo ?? "—"}</td>
                    <td>
                      <p className="text-xs">{row.student.guardianPhone ?? "—"}</p>
                      <p className="text-[11px] text-muted">{row.student.guardianEmail}</p>
                    </td>
                    <td>
                      <Badge tone={row.student.status === "active" ? "success" : "neutral"}>
                        {row.student.status}
                      </Badge>
                    </td>
                    <td className="text-right">
                      <Link href={`/students/${row.student.id}`} className="btn-ghost btn-sm" aria-label={`Open ${row.student.firstName}`}>
                        <Icon name="chevron-right" size={18} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalCount > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--glass-line)] px-4 py-3">
            <p className="text-xs text-muted">
              Showing {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, totalCount)} of {totalCount}
            </p>
            {totalPages > 1 ? (
              <div className="flex items-center gap-2">
                {currentPage > 1 ? (
                  <Link href={pageHref(currentPage - 1)} className="btn-secondary btn-sm" rel="prev">
                    Previous
                  </Link>
                ) : null}
                <span className="text-xs text-muted">
                  Page {currentPage} of {totalPages}
                </span>
                {currentPage < totalPages ? (
                  <Link href={pageHref(currentPage + 1)} className="btn-secondary btn-sm" rel="next">
                    Next
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </Card>
    </>
  );
}
