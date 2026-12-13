import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Avatar, Badge, Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui";
import { assignTeacher, removeAssignment } from "@/app/actions/academics";
import { getSubjects } from "@/lib/academics";
import { hasTeacherBatch } from "@/lib/access";
import { getDb } from "@/lib/db";
import {
  academicSessions,
  batches,
  courses,
  enrolments,
  memberships,
  students,
  subjects,
  teacherAssignments,
  user,
} from "@/lib/db/schema";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function BatchDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const context = await requireRole(["owner", "teacher"]);
  const { id } = await params;
  const query = await searchParams;
  const db = getDb();

  const rows = await db
    .select({ batch: batches, sessionName: academicSessions.name, courseName: courses.name })
    .from(batches)
    .innerJoin(academicSessions, eq(academicSessions.id, batches.academicSessionId))
    .leftJoin(courses, eq(courses.id, batches.courseId))
    .where(and(eq(batches.id, id), eq(batches.organisationId, context.organisation.id)))
    .limit(1);
  const row = rows[0];
  if (!row) notFound();

  if (context.role === "teacher") {
    const allowed = await hasTeacherBatch(db, context.organisation.id, context.membership.id, id);
    if (!allowed) redirect("/batches?error=That%20batch%20is%20not%20assigned%20to%20you.");
  }

  const [roster, assignments, subjectOptions, staffOptions] = await Promise.all([
    db
      .select({ student: students, rollNo: enrolments.rollNo })
      .from(enrolments)
      .innerJoin(students, eq(students.id, enrolments.studentId))
      .where(
        and(
          eq(enrolments.organisationId, context.organisation.id),
          eq(enrolments.batchId, id),
          eq(enrolments.active, true),
        ),
      )
      .orderBy(students.firstName),
    db
      .select({
        assignment: teacherAssignments,
        teacherName: user.name,
        teacherEmail: user.email,
        subjectName: subjects.name,
      })
      .from(teacherAssignments)
      .innerJoin(memberships, eq(memberships.id, teacherAssignments.membershipId))
      .innerJoin(user, eq(user.id, memberships.userId))
      .innerJoin(subjects, eq(subjects.id, teacherAssignments.subjectId))
      .where(
        and(
          eq(teacherAssignments.organisationId, context.organisation.id),
          eq(teacherAssignments.batchId, id),
        ),
      )
      .orderBy(subjects.name),
    getSubjects(context.organisation.id),
    db
      .select({ membershipId: memberships.id, name: user.name, role: memberships.role })
      .from(memberships)
      .innerJoin(user, eq(user.id, memberships.userId))
      .where(
        and(
          eq(memberships.organisationId, context.organisation.id),
          eq(memberships.active, true),
        ),
      )
      .orderBy(user.name),
  ]);

  const teacherOptions = staffOptions.filter((option) => option.role !== "parent");

  return (
    <>
      <PageAlerts error={query.error} ok={query.ok} />
      <PageHeader
        eyebrow={`${row.courseName ?? "Batch"} · ${row.sessionName}`}
        title={`${row.batch.name}${row.batch.section ? ` · ${row.batch.section}` : ""}`}
        description={`${roster.length} student${roster.length === 1 ? "" : "s"} · ${assignments.length} subject assignment${assignments.length === 1 ? "" : "s"}`}
        actions={<Link href="/batches" className="btn-secondary">Back to batches</Link>}
      />

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Roster" description="Active enrolments in the current session." icon="users" />
            {roster.length === 0 ? (
              <EmptyState
                icon="users"
                title="No students enrolled"
                description="Enrol students from the student profile or CSV import."
              />
            ) : (
              <div className="table-wrap rounded-none border-0">
                <table className="table min-w-[480px]">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>UID</th>
                      <th>Roll</th>
                      <th className="text-right">Open</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roster.map(({ student, rollNo }) => (
                      <tr key={student.id}>
                        <td>
                          <Link href={`/students/${student.id}`} className="font-medium text-ink hover:text-primary">
                            {student.firstName} {student.lastName}
                          </Link>
                        </td>
                        <td className="font-mono text-xs">{student.uid}</td>
                        <td>{rollNo ?? student.rollNo ?? "—"}</td>
                        <td className="text-right">
                          <Link href={`/students/${student.id}`} className="btn-ghost btn-sm">View</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Subject assignments" icon="book" />
            {assignments.length === 0 ? (
              <EmptyState icon="book" title="No teachers assigned" description="Assign a teacher to a subject so they can mark attendance and post work." />
            ) : (
              <ul className="divide-y divide-line">
                {assignments.map(({ assignment, teacherName, teacherEmail, subjectName }) => (
                  <li key={assignment.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar first={teacherName.charAt(0)} last={teacherName.split(" ")[1]} size="sm" />
                      <div>
                        <p className="text-sm font-medium text-ink">{teacherName}</p>
                        <p className="text-xs text-muted">{subjectName} · {teacherEmail}</p>
                      </div>
                    </div>
                    {context.role === "owner" ? (
                      <form action={removeAssignment}>
                        <input type="hidden" name="assignmentId" value={assignment.id} />
                        <input type="hidden" name="batchId" value={id} />
                        <button type="submit" className="btn-ghost btn-sm text-danger">Remove</button>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Batch details" icon="layers" />
            <dl className="space-y-2 p-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Session</dt>
                <dd className="font-medium">{row.sessionName}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Course / Grade</dt>
                <dd className="font-medium">{row.courseName ?? "—"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Room</dt>
                <dd className="font-medium">{row.batch.room ?? "—"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Status</dt>
                <dd><Badge tone="success">Active</Badge></dd>
              </div>
            </dl>
          </Card>

          {context.role === "owner" ? (
            <Card>
              <CardHeader title="Assign a teacher" description="Pick a subject and a staff member." icon="user" />
              <form action={assignTeacher} className="space-y-3 p-4">
                <input type="hidden" name="batchId" value={id} />
                <Field label="Subject" htmlFor="assign-subject" required>
                  <select id="assign-subject" name="subjectId" required className="input" defaultValue="">
                    <option value="" disabled>Choose subject</option>
                    {subjectOptions.map((subject) => (
                      <option key={subject.id} value={subject.id}>{subject.name}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Teacher / Staff" htmlFor="assign-teacher" required>
                  <select id="assign-teacher" name="membershipId" required className="input" defaultValue="">
                    <option value="" disabled>Choose staff</option>
                    {teacherOptions.map((option) => (
                      <option key={option.membershipId} value={option.membershipId}>
                        {option.name} ({option.role})
                      </option>
                    ))}
                  </select>
                </Field>
                {subjectOptions.length === 0 || teacherOptions.length === 0 ? (
                  <p className="text-xs text-muted">Add a subject and invite staff before assigning.</p>
                ) : null}
                <button type="submit" className="btn-secondary w-full" disabled={subjectOptions.length === 0 || teacherOptions.length === 0}>
                  Assign teacher
                </button>
              </form>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
