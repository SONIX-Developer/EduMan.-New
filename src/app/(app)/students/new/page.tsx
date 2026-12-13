import { PageAlerts } from "@/components/app/page-alerts";
import { Field, LinkButton, PageHeader } from "@/components/ui";
import { createStudent } from "@/app/actions/students";
import { getActiveSession, getBatches } from "@/lib/academics";
import { canManageStudents } from "@/lib/permissions";
import { requireRole } from "@/lib/session";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function NewStudentPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const context = await requireRole(["owner", "teacher"]);
  if (!canManageStudents(context.membership)) redirect("/students?error=You%20cannot%20add%20students.");
  const params = await searchParams;
  const session = await getActiveSession(context.organisation.id);
  const batches = await getBatches(context.organisation.id, session?.id);

  return (
    <>
      <PageAlerts error={params.error} />
      <PageHeader
        title="Add student"
        description="Only store data the institute needs. Statutory IDs are optional."
        actions={<LinkButton href="/students" variant="secondary">Back to students</LinkButton>}
      />

      <form action={createStudent} className="space-y-6">
        <section className="card card-pad space-y-4">
          <h2 className="text-base font-semibold text-ink">Student details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" htmlFor="firstName" required>
              <input id="firstName" name="firstName" required className="input" placeholder="Aarav" />
            </Field>
            <Field label="Last name" htmlFor="lastName" required>
              <input id="lastName" name="lastName" required className="input" placeholder="Sharma" />
            </Field>
            <Field label="Admission / GR number" htmlFor="admissionNo">
              <input id="admissionNo" name="admissionNo" className="input" placeholder="ADM-1001" />
            </Field>
            <Field label="Roll number" htmlFor="rollNo">
              <input id="rollNo" name="rollNo" className="input" placeholder="12" />
            </Field>
            <Field label="Date of birth" htmlFor="dateOfBirth">
              <input id="dateOfBirth" name="dateOfBirth" type="date" className="input" />
            </Field>
            <Field label="Gender" htmlFor="gender">
              <select id="gender" name="gender" className="input" defaultValue="">
                <option value="">Not specified</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </Field>
            <Field label="Status" htmlFor="status">
              <select id="status" name="status" className="input" defaultValue="active">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="alumni">Alumni</option>
              </select>
            </Field>
            <Field label="Batch" htmlFor="batchId" hint={session ? `Session ${session.name}` : "Create an academic session first."}>
              <select id="batchId" name="batchId" className="input" defaultValue="">
                <option value="">Not enrolled yet</option>
                {batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Address" htmlFor="address">
            <textarea id="address" name="address" rows={2} className="input" />
          </Field>
        </section>

        <section className="card card-pad space-y-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Guardian contact</h2>
            <p className="mt-0.5 text-xs text-muted">
              The guardian email is used to invite the parent. A parent account is not created automatically.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Guardian phone" htmlFor="guardianPhone">
              <input id="guardianPhone" name="guardianPhone" className="input" placeholder="+91 98765 43210" />
            </Field>
            <Field label="Guardian email" htmlFor="guardianEmail" required hint="Required for parent links.">
              <input id="guardianEmail" name="guardianEmail" type="email" required className="input" placeholder="parent@example.com" />
            </Field>
          </div>
        </section>

        <section className="card card-pad space-y-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Optional statutory IDs</h2>
            <p className="mt-0.5 text-xs text-muted">
              Leave blank unless the institute has a documented need. Avoid entering real identifiers in demo data.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="APAAR ID" htmlFor="apaarId">
              <input id="apaarId" name="apaarId" className="input font-mono" />
            </Field>
            <Field label="PEN" htmlFor="penId">
              <input id="penId" name="penId" className="input font-mono" />
            </Field>
          </div>
        </section>

        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn-primary">Save student</button>
          <LinkButton href="/students" variant="secondary">Cancel</LinkButton>
        </div>
      </form>
    </>
  );
}
