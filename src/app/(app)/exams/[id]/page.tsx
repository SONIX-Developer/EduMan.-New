import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { PrintButton } from "@/components/print-button";
import { Badge, Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui";
import {
  addExamSubject,
  deleteExamSubject,
  enterMarks,
  toggleExamPublished,
} from "@/app/actions/exams";
import { getSubjects } from "@/lib/academics";
import { parentHasChild, studentBatchIds } from "@/lib/access";
import { getDb } from "@/lib/db";
import {
  academicSessions,
  batches,
  enrolments,
  examSubjects,
  exams,
  marks,
  students,
  subjects,
  teacherAssignments,
} from "@/lib/db/schema";
import { formatDate } from "@/lib/format";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ExamDetailPage({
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

  const [examRow] = await db
    .select({ exam: exams, batchName: batches.name, sessionName: academicSessions.name })
    .from(exams)
    .innerJoin(batches, eq(batches.id, exams.batchId))
    .innerJoin(academicSessions, eq(academicSessions.id, exams.academicSessionId))
    .where(and(eq(exams.id, id), eq(exams.organisationId, context.organisation.id)))
    .limit(1);
  if (!examRow) notFound();

  const exam = examRow.exam;

  if (context.role === "parent") {
    const childId = context.activeChildId;
    if (!childId) redirect("/exams?error=No%20linked%20child.");
    const linked = await parentHasChild(db, context.organisation.id, context.membership.id, childId);
    const childBatches = await studentBatchIds(db, context.organisation.id, childId);
    if (!linked || !childBatches.includes(exam.batchId)) {
      redirect("/exams?error=This%20exam%20is%20not%20for%20your%20child.");
    }
    if (!exam.published) {
      return (
        <>
          <PageHeader title={exam.name} description={`${examRow.batchName} · ${examRow.sessionName}`} />
          <Card>
            <EmptyState
              icon="lock"
              title="Results are not published yet"
              description="The institute will publish the result when marking is complete."
            />
          </Card>
        </>
      );
    }

    const [child] = await db
      .select()
      .from(students)
      .where(and(eq(students.id, childId), eq(students.organisationId, context.organisation.id)))
      .limit(1);
    const subjectRows = await db
      .select({ examSubject: examSubjects, subjectName: subjects.name })
      .from(examSubjects)
      .innerJoin(subjects, eq(subjects.id, examSubjects.subjectId))
      .where(eq(examSubjects.examId, exam.id))
      .orderBy(subjects.name);
    const markRows = subjectRows.length
      ? await db
          .select()
          .from(marks)
          .where(
            and(
              eq(marks.organisationId, context.organisation.id),
              eq(marks.studentId, childId),
              inArray(marks.examSubjectId, subjectRows.map((row) => row.examSubject.id)),
            ),
          )
      : [];
    const markMap = new Map(markRows.map((mark) => [mark.examSubjectId, mark.marks]));
    const totalMax = subjectRows.reduce((total, row) => total + row.examSubject.maxMarks, 0);
    const totalMarks = subjectRows.reduce((total, row) => total + (markMap.get(row.examSubject.id) ?? 0), 0);
    const allPassed = subjectRows.every(
      (row) => (markMap.get(row.examSubject.id) ?? 0) >= row.examSubject.passMarks,
    );
    const percentage = totalMax ? Math.round((totalMarks / totalMax) * 100) : 0;

    return (
      <>
        <PageAlerts error={query.error} ok={query.ok} />
        <div className="no-print">
          <PageHeader
            eyebrow={`${examRow.batchName} · ${examRow.sessionName}`}
            title={exam.name}
            description={`${child?.firstName} ${child?.lastName} · ${child?.uid}`}
            actions={
              <>
                <PrintButton label="Print result" />
                <Link href="/exams" className="btn-secondary">All results</Link>
              </>
            }
          />
        </div>

        <article className="card overflow-hidden">
          <div className="flex items-start justify-between gap-4 bg-primary px-5 py-4 text-white">
            <div>
              <p className="text-xs uppercase tracking-wider text-white/70">{context.organisation.name}</p>
              <h2 className="text-xl font-semibold">{exam.name}</h2>
              <p className="text-sm text-white/75">
                {child?.firstName} {child?.lastName} · {examRow.batchName} · {formatDate(exam.createdAt)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-white/70">Result</p>
              <p className="text-lg font-bold">{allPassed ? "Pass" : "Needs attention"}</p>
              <p className="text-sm text-white/75">{percentage}%</p>
            </div>
          </div>
          <div className="table-wrap rounded-none border-0">
            <table className="table min-w-0">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th className="text-right">Max</th>
                  <th className="text-right">Pass</th>
                  <th className="text-right">Marks</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {subjectRows.map(({ examSubject, subjectName }) => {
                  const value = markMap.get(examSubject.id);
                  const passed = (value ?? 0) >= examSubject.passMarks;
                  return (
                    <tr key={examSubject.id}>
                      <td className="font-medium">{subjectName}</td>
                      <td className="text-right">{examSubject.maxMarks}</td>
                      <td className="text-right">{examSubject.passMarks}</td>
                      <td className="text-right font-semibold">{value ?? "—"}</td>
                      <td>
                        <Badge tone={passed ? "success" : "danger"}>{passed ? "Pass" : "Fail"}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="grid grid-cols-3 gap-3 border-t border-line p-4 text-center">
            <div>
              <p className="text-xs text-muted">Total</p>
              <p className="text-lg font-bold">{totalMarks} / {totalMax}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Percentage</p>
              <p className="text-lg font-bold">{percentage}%</p>
            </div>
            <div>
              <p className="text-xs text-muted">Overall</p>
              <p className={`text-lg font-bold ${allPassed ? "text-accent" : "text-danger"}`}>{allPassed ? "Pass" : "Needs attention"}</p>
            </div>
          </div>
        </article>
        <p className="mt-3 text-xs text-muted">Published results are read-only. Contact the teacher to correct a mark.</p>
      </>
    );
  }

  const subjectRows = await db
    .select({ examSubject: examSubjects, subjectName: subjects.name })
    .from(examSubjects)
    .innerJoin(subjects, eq(subjects.id, examSubjects.subjectId))
    .where(eq(examSubjects.examId, exam.id))
    .orderBy(subjects.name);

  const roster = await db
    .select({
      id: students.id,
      firstName: students.firstName,
      lastName: students.lastName,
      uid: students.uid,
    })
    .from(enrolments)
    .innerJoin(students, eq(students.id, enrolments.studentId))
    .where(
      and(
        eq(enrolments.organisationId, context.organisation.id),
        eq(enrolments.batchId, exam.batchId),
        eq(enrolments.active, true),
      ),
    )
    .orderBy(students.firstName, students.lastName);

  const markRows = subjectRows.length
    ? await db
        .select()
        .from(marks)
        .where(
          and(
            eq(marks.organisationId, context.organisation.id),
            inArray(marks.examSubjectId, subjectRows.map((row) => row.examSubject.id)),
          ),
        )
    : [];
  const markMap = new Map(markRows.map((mark) => [`${mark.examSubjectId}:${mark.studentId}`, mark.marks]));

  let allowedSubjects = subjectRows;
  if (context.role === "teacher") {
    const assignments = await db
      .select({ subjectId: teacherAssignments.subjectId })
      .from(teacherAssignments)
      .where(
        and(
          eq(teacherAssignments.organisationId, context.organisation.id),
          eq(teacherAssignments.membershipId, context.membership.id),
          eq(teacherAssignments.batchId, exam.batchId),
        ),
      );
    const allowedIds = assignments.map((row) => row.subjectId);
    allowedSubjects = subjectRows.filter((row) => allowedIds.includes(row.examSubject.subjectId));
  }

  const subjectList = await getSubjects(context.organisation.id);
  const usedSubjectIds = new Set(subjectRows.map((row) => row.examSubject.subjectId));

  return (
    <>
      <PageAlerts error={query.error} ok={query.ok} />
      <PageHeader
        eyebrow={`${examRow.batchName} · ${examRow.sessionName}`}
        title={exam.name}
        description={exam.published ? "Results are visible to parents." : "Results are hidden from parents until published."}
        actions={
          <>
            {context.role === "owner" ? (
              <form action={toggleExamPublished}>
                <input type="hidden" name="examId" value={exam.id} />
                <input type="hidden" name="publish" value={exam.published ? "false" : "true"} />
                <button type="submit" className={exam.published ? "btn-secondary" : "btn-primary"}>
                  {exam.published ? "Hide results" : "Publish results"}
                </button>
              </form>
            ) : null}
            <Link href="/exams" className="btn-secondary">All exams</Link>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          {allowedSubjects.length === 0 ? (
            <Card>
              <EmptyState
                icon="book"
                title="No subjects to mark"
                description={context.role === "teacher" ? "You are not assigned to a subject in this batch." : "Add a subject to begin."}
              />
            </Card>
          ) : (
            allowedSubjects.map(({ examSubject, subjectName }) => {
              const entered = roster.filter((student) => markMap.has(`${examSubject.id}:${student.id}`)).length;
              return (
                <Card key={examSubject.id}>
                  <CardHeader
                    title={subjectName}
                    description={`Max ${examSubject.maxMarks} · Pass ${examSubject.passMarks} · ${entered}/${roster.length} entered`}
                    icon="chart"
                    action={
                      context.role === "owner" ? (
                        <form action={deleteExamSubject}>
                          <input type="hidden" name="examSubjectId" value={examSubject.id} />
                          <input type="hidden" name="examId" value={exam.id} />
                          <button type="submit" className="btn-ghost btn-sm text-danger">Remove</button>
                        </form>
                      ) : null
                    }
                  />
                  {roster.length === 0 ? (
                    <EmptyState icon="users" title="No students in this batch" />
                  ) : (
                    <form action={enterMarks} className="p-4">
                      <input type="hidden" name="examSubjectId" value={examSubject.id} />
                      <div className="grid gap-2 sm:grid-cols-2">
                        {roster.map((student) => (
                          <label key={student.id} className="flex items-center justify-between gap-3 rounded border border-line px-3 py-2">
                            <span className="min-w-0">
                              <span className="block truncate text-sm text-ink">{student.firstName} {student.lastName}</span>
                              <span className="block font-mono text-[0.625rem] text-muted">{student.uid}</span>
                            </span>
                            <input
                              type="number"
                              name={`mark_${student.id}`}
                              min={0}
                              max={examSubject.maxMarks}
                              defaultValue={markMap.get(`${examSubject.id}:${student.id}`) ?? ""}
                              className="input min-h-8 w-20 py-1 text-right"
                              aria-label={`Marks for ${student.firstName} in ${subjectName}`}
                              disabled={exam.published}
                            />
                          </label>
                        ))}
                      </div>
                      <div className="mt-3 flex justify-end">
                        <button type="submit" className="btn-primary btn-sm" disabled={exam.published || roster.length === 0}>
                          Save marks
                        </button>
                      </div>
                    </form>
                  )}
                </Card>
              );
            })
          )}
          {exam.published ? (
            <p className="text-xs text-muted">Unpublish the exam to change marks.</p>
          ) : null}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Exam details" icon="chart" />
            <dl className="space-y-2 p-4 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Batch</dt><dd>{examRow.batchName}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Session</dt><dd>{examRow.sessionName}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Subjects</dt><dd>{subjectRows.length}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Students</dt><dd>{roster.length}</dd></div>
              <div className="flex justify-between">
                <dt className="text-muted">Status</dt>
                <dd><Badge tone={exam.published ? "success" : "warning"}>{exam.published ? "Published" : "Draft"}</Badge></dd>
              </div>
            </dl>
          </Card>

          {context.role === "owner" ? (
            <Card>
              <CardHeader title="Add a subject" icon="plus" />
              <form action={addExamSubject} className="space-y-3 p-4">
                <input type="hidden" name="examId" value={exam.id} />
                <Field label="Subject" htmlFor="exam-subject" required>
                  <select id="exam-subject" name="subjectId" required className="input" defaultValue="">
                    <option value="" disabled>Choose subject</option>
                    {subjectList.filter((subject) => !usedSubjectIds.has(subject.id)).map((subject) => (
                      <option key={subject.id} value={subject.id}>{subject.name}</option>
                    ))}
                  </select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Max marks" htmlFor="exam-max" required>
                    <input id="exam-max" name="maxMarks" type="number" min={1} max={1000} defaultValue={100} required className="input" />
                  </Field>
                  <Field label="Pass marks" htmlFor="exam-pass" required>
                    <input id="exam-pass" name="passMarks" type="number" min={0} max={1000} defaultValue={35} required className="input" />
                  </Field>
                </div>
                <button type="submit" className="btn-secondary w-full">Add subject</button>
              </form>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
