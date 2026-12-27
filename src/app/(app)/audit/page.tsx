import Link from "next/link";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { getDb } from "@/lib/db";
import { auditEvents, user } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/format";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; error?: string; ok?: string }>;
}) {
  const context = await requireOwner();
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const db = getDb();

  const rows = await db
    .select({ event: auditEvents, actorName: user.name })
    .from(auditEvents)
    .leftJoin(user, eq(user.id, auditEvents.actorUserId))
    .where(
      and(
        eq(auditEvents.organisationId, context.organisation.id),
        q
          ? or(
              ilike(auditEvents.action, `%${q}%`),
              ilike(auditEvents.summary, `%${q}%`),
              ilike(auditEvents.entity, `%${q}%`),
            )
          : undefined,
      ),
    )
    .orderBy(desc(auditEvents.createdAt))
    .limit(150);

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        title="Audit trail"
        description="Who changed what, and when. Records are written automatically and cannot be edited here."
      />

      <Card>
        <form className="flex flex-wrap items-end gap-2 border-b border-line p-4">
          <div className="min-w-56 flex-1">
            <label htmlFor="audit-search" className="label">Search</label>
            <input id="audit-search" name="q" defaultValue={q} className="input" placeholder="Action, entity or summary" />
          </div>
          <button type="submit" className="btn-primary">Search</button>
          {q ? <Link href="/audit" className="btn-secondary">Clear</Link> : null}
        </form>

        {rows.length === 0 ? (
          <EmptyState icon="shield" title="No audit records" description={q ? "Try another search." : "Actions will appear here as staff use the system."} />
        ) : (
          <div className="table-wrap rounded-none border-0">
            <table className="table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>Action</th>
                  <th>Summary</th>
                  <th>Entity</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ event, actorName }) => (
                  <tr key={event.id}>
                    <td className="whitespace-nowrap text-xs">{formatDateTime(event.createdAt)}</td>
                    <td className="text-sm">{actorName ?? "System"}</td>
                    <td><Badge tone="neutral">{event.action}</Badge></td>
                    <td className="text-sm">
                      <p className="text-ink">{event.summary}</p>
                      {event.entityId ? <p className="font-mono text-[0.625rem] text-muted">{event.entityId}</p> : null}
                    </td>
                    <td className="text-xs">{event.entity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="border-t border-line px-4 py-3 text-xs text-muted">
          Showing the latest 150 records{q ? " that match your search" : ""}. Audit records are append-only.
        </p>
      </Card>
    </>
  );
}
