import Image from "next/image";
import Link from "next/link";
import { and, count, desc, eq } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Icon } from "@/components/icons";
import { Badge, Card, CardHeader, Field, PageHeader } from "@/components/ui";
import { requestLeave } from "@/app/actions/staff";
import { updateOrganisation } from "@/app/actions/settings";
import { getActiveSession } from "@/lib/academics";
import { getDb } from "@/lib/db";
import { leaveRequests, memberships } from "@/lib/db/schema";
import { todayISO } from "@/lib/format";
import { ROLE_LABELS } from "@/lib/permissions";
import { requireContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const context = await requireContext();
  const params = await searchParams;
  const db = getDb();
  const session = await getActiveSession(context.organisation.id);
  const [staffCount] = await db
    .select({ total: count() })
    .from(memberships)
    .where(and(eq(memberships.organisationId, context.organisation.id), eq(memberships.active, true)));
  const myLeave =
    context.role === "parent"
      ? []
      : await db
          .select()
          .from(leaveRequests)
          .where(
            and(
              eq(leaveRequests.organisationId, context.organisation.id),
              eq(leaveRequests.membershipId, context.membership.id),
            ),
          )
          .orderBy(desc(leaveRequests.createdAt))
          .limit(8);

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        title="Settings"
        description="Your account, the active institute and institute-wide preferences."
      />

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          {context.role === "owner" ? (
            <Card>
              <CardHeader title="Institute profile" description="Shown on receipts and printed results." icon="building" />
              <form action={updateOrganisation} className="space-y-3 p-4">
                <Field label="Institute name" htmlFor="org-name" required>
                  <input id="org-name" name="name" required maxLength={120} defaultValue={context.organisation.name} className="input" />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Phone" htmlFor="org-phone">
                    <input id="org-phone" name="phone" maxLength={30} defaultValue={context.organisation.phone ?? ""} className="input" />
                  </Field>
                  <Field label="Email" htmlFor="org-email">
                    <input id="org-email" name="email" type="email" maxLength={160} defaultValue={context.organisation.email ?? ""} className="input" />
                  </Field>
                </div>
                <Field label="Address" htmlFor="org-address">
                  <textarea id="org-address" name="address" rows={3} maxLength={300} defaultValue={context.organisation.address ?? ""} className="input" />
                </Field>
                <Field label="Attendance default" htmlFor="org-attendance" hint="How new registers start before marking.">
                  <select id="org-attendance" name="attendanceDefault" className="input" defaultValue={context.organisation.attendanceDefault}>
                    <option value="present">Everyone present</option>
                    <option value="unmarked">Leave everyone unmarked</option>
                  </select>
                </Field>
                <Field label="Logo" htmlFor="org-logo" hint="PNG, JPEG or WebP. Max 5 MB. You can also change the logo from the profile icon.">
                  <input id="org-logo" name="logo" type="file" accept=".png,.jpg,.jpeg,.webp" className="input py-1.5 file:mr-2 file:rounded-lg file:border-0 file:bg-primary-soft file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-primary-deep" />
                </Field>
                {context.organisation.logoKey ? (
                  <div className="flex items-center gap-3 rounded border border-line p-3">
                    <Image
                      src={`/api/files/${context.organisation.logoKey}`}
                      alt="Current institute logo"
                      width={48}
                      height={48}
                      className="h-12 w-12 rounded object-contain"
                      unoptimized
                    />
                    <p className="text-xs text-muted">Current logo. Upload a new file to replace it.</p>
                  </div>
                ) : null}
                <button type="submit" className="btn-primary">Save institute settings</button>
              </form>
            </Card>
          ) : (
            <Card>
              <CardHeader title="Institute" icon="building" />
              <dl className="grid gap-3 p-4 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-muted">Name</dt><dd className="font-medium">{context.organisation.name}</dd></div>
                <div><dt className="text-xs text-muted">Code</dt><dd className="font-mono">{context.organisation.code}</dd></div>
                <div><dt className="text-xs text-muted">Phone</dt><dd>{context.organisation.phone ?? "—"}</dd></div>
                <div><dt className="text-xs text-muted">Email</dt><dd className="truncate">{context.organisation.email ?? "—"}</dd></div>
                <div className="sm:col-span-2"><dt className="text-xs text-muted">Address</dt><dd>{context.organisation.address ?? "—"}</dd></div>
              </dl>
              <p className="border-t border-line px-4 py-3 text-xs text-muted">
                Only an Owner / Principal can change institute details.
              </p>
            </Card>
          )}

          <Card>
            <CardHeader title="Academic session" icon="calendar" />
            {session ? (
              <dl className="grid gap-3 p-4 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-muted">Active session</dt><dd className="font-medium">{session.name}</dd></div>
                <div><dt className="text-xs text-muted">Dates</dt><dd>{session.startDate} to {session.endDate}</dd></div>
              </dl>
            ) : (
              <p className="p-4 text-sm text-muted">No active academic session. The Owner can create one during onboarding.</p>
            )}
          </Card>

          {context.role !== "parent" ? (
            <Card>
              <CardHeader title="Staff leave" description="Request leave and track its status." icon="calendar" />
              <form action={requestLeave} className="space-y-3 p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="From" htmlFor="leave-from" required>
                    <input id="leave-from" name="fromDate" type="date" required min={todayISO()} className="input" />
                  </Field>
                  <Field label="To" htmlFor="leave-to" required>
                    <input id="leave-to" name="toDate" type="date" required min={todayISO()} className="input" />
                  </Field>
                </div>
                <Field label="Reason" htmlFor="leave-reason" required>
                  <input id="leave-reason" name="reason" required minLength={3} maxLength={500} className="input" placeholder="Family function" />
                </Field>
                <button type="submit" className="btn-secondary w-full">Request leave</button>
              </form>
              {myLeave.length > 0 ? (
                <ul className="divide-y divide-line border-t border-line">
                  {myLeave.map((request) => (
                    <li key={request.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div>
                        <p className="text-sm text-ink">{request.fromDate} → {request.toDate}</p>
                        <p className="text-[0.6875rem] text-muted">{request.reason}</p>
                      </div>
                      <Badge tone={request.status === "pending" ? "warning" : request.status === "approved" ? "success" : "danger"}>
                        {request.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Your account" icon="user" />
            <dl className="space-y-3 p-4 text-sm">
              <div><dt className="text-xs text-muted">Name</dt><dd className="font-medium">{context.user.name}</dd></div>
              <div><dt className="text-xs text-muted">Email</dt><dd className="truncate">{context.user.email}</dd></div>
              <div>
                <dt className="text-xs text-muted">Role in this institute</dt>
                <dd className="mt-1"><Badge tone="primary">{ROLE_LABELS[context.role]}</Badge></dd>
              </div>
            </dl>
            <div className="border-t border-line p-4 text-xs text-muted">
              <p>To change your password, sign out and use the “Forgot password” link on the sign-in page.</p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Institute at a glance" icon="shield" />
            <dl className="grid grid-cols-2 gap-3 p-4 text-sm">
              <div><dt className="text-xs text-muted">Members</dt><dd className="text-lg font-semibold">{staffCount?.total ?? 0}</dd></div>
              <div><dt className="text-xs text-muted">Institute code</dt><dd className="font-mono text-xs">{context.organisation.code}</dd></div>
            </dl>
          </Card>

          {context.role === "owner" ? (
            <Card>
              <CardHeader title="Owner tools" icon="settings" />
              <div className="space-y-2 p-4">
                <Link href="/reports" className="btn-secondary w-full justify-between">
                  Reports & CSV exports <Icon name="arrow-right" size={16} />
                </Link>
                <Link href="/audit" className="btn-secondary w-full justify-between">
                  Audit trail <Icon name="arrow-right" size={16} />
                </Link>
                <Link href="/staff" className="btn-secondary w-full justify-between">
                  Manage staff & permissions <Icon name="arrow-right" size={16} />
                </Link>
                <Link href="/institute" className="btn-secondary w-full justify-between">
                  Open the Institute section <Icon name="arrow-right" size={16} />
                </Link>
              </div>
            </Card>
          ) : null}

          <Card>
            <CardHeader title="Security" icon="lock" />
            <p className="p-4 text-xs text-muted">
              Sessions are verified on every request. Parents see only linked children, teachers see only assigned
              batches and the Owner sees the whole institute. Sensitive actions are written to the audit trail.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
