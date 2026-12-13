import { redirect } from "next/navigation";
import { PageAlerts } from "@/components/app/page-alerts";
import { CsvImport } from "@/components/students/csv-import";
import { LinkButton, PageHeader } from "@/components/ui";
import { getActiveSession, getBatches } from "@/lib/academics";
import { canManageStudents } from "@/lib/permissions";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ImportStudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const context = await requireRole(["owner", "teacher"]);
  if (!canManageStudents(context.membership)) redirect("/students?error=You%20cannot%20import%20students.");
  const params = await searchParams;
  const session = await getActiveSession(context.organisation.id);
  const batches = await getBatches(context.organisation.id, session?.id);

  return (
    <>
      <PageAlerts error={params.error} />
      <PageHeader
        title="Import students"
        description="Validate every row before saving. Invalid rows block the whole import."
        actions={<LinkButton href="/students" variant="secondary">Back to students</LinkButton>}
      />
      <CsvImport batches={batches.map((batch) => ({ id: batch.id, name: batch.name }))} />
    </>
  );
}
