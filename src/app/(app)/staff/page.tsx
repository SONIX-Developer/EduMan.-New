import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { CopyButton } from "@/components/copy-button";
import { Badge, Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui";
import { inviteStaff, reviewLeave, revokeInvitation, updateStaffPermissions } from "@/app/actions/staff";
import { getDb } from "@/lib/db";
import { invitations, leaveRequests, memberships, user } from "@/lib/db/schema";
import { formatDate, formatDateTime } from "@/lib/format";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; error?: string; ok?: string }>;
}) {
  const context = await requireOwner();
  const params = await searchParams;
  const db = getDb();
  const tab = params.tab === "leave" ? "leave" : "team";
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

  const [team, pendingInvites, leaveRows] = await Promise.all([
    db
      .select({ membership: memberships, name: user.name, email: user.email })
      .from(memberships)
      .innerJoin(user, eq(user.id, memberships.userId))
      .where(
        and(
          eq(memberships.organisationId, context.organisation.id),
          eq(memberships.active, true),
        ),
      )
      .orderBy(memberships.role, user.name),
    db
      .select()
      .from(invitations)
      .where(
        and(
          eq(invitations.organisationId, context.organisation.id),
          eq(invitations.role, "teacher"),
          eq(invitations.status, "pending"),
        ),
      )
      .orderBy(desc(invitations.createdAt)),
    db
      .select({ request: leaveRequests, name: user.name, email: user.email })
      .from(leaveRequests)
      .innerJoin(memberships, eq(memberships.id, leaveRequests.membershipId))
      .innerJoin(user, eq(user.id, memberships.userId))
      .where(eq(leaveRequests.organisationId, context.organisation.id))
      .orderBy(desc(leaveRequests.createdAt))
      .limit(100),
  ]);

  const staff = team.filter((item) => item.membership.role !== "parent");

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        title="Staff"
        description="Invite teachers and choose the extra duties they can perform."
        actions={<Link href="/batches" className="btn-secondary">Manage batch assignments</Link>}
      />

      <div className="mb-4 flex gap-2">
        <Link href="/staff" className={tab === "team" ? "btn-secondary btn-sm" : "btn-ghost btn-sm"} aria-current={tab === "team" ? "page" : undefined}>
          Team
        </Link>
        <Link href="/staff?tab=leave" className={tab === "leave" ? "btn-secondary btn-sm" : "btn-ghost btn-sm"} aria-current={tab === "leave" ? "page" : undefined}>
          Leave requests
          {leaveRows.filter((row) => row.request.status === "pending").length > 0 ? (
            <span className="rounded-full bg-danger px-1.5 text-[10px] font-bold text-white">
              {leaveRows.filter((row) => row.request.status === "pending").length}
            </span>
          ) : null}
        </Link>
      </div>

      {tab === "team" ? (
        <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
          <Card>
            <CardHeader title="Team members" icon="user" />
            <div className="table-wrap rounded-none border-0">
              <table className="table min-w-[680px]">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Role</th>
                    <th>Extra duties</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map(({ membership, name, email }) => (
                    <tr key={membership.id}>
                      <td>
                        <p className="font-medium text-ink">{name}</p>
                        <p className="text-xs text-muted">{email}</p>
                      </td>
                      <td>
                        <Badge tone={membership.role === "owner" ? "primary" : "neutral"}>
                          {membership.role === "owner" ? "Owner" : "Teacher"}
                        </Badge>
                      </td>
                      <td className="text-xs text-muted">
                        {membership.role === "owner"
                          ? "Full control"
                          : [
                              membership.canManageAdmissions ? "Admissions" : null,
                              membership.canRecordFees ? "Fees" : null,
                            ]
                              .filter(Boolean)
                              .join(", ") || "Default"}
                      </td>
                      <td className="text-right">
                        {membership.role === "teacher" ? (
                          <form action={updateStaffPermissions} className="flex flex-wrap items-center justify-end gap-2">
                            <input type="hidden" name="membershipId" value={membership.id} />
                            <label className="flex items-center gap-1 text-[11px] text-muted">
                              <input type="checkbox" name="canManageAdmissions" defaultChecked={membership.canManageAdmissions} />
                              Admissions
                            </label>
                            <label className="flex items-center gap-1 text-[11px] text-muted">
                              <input type="checkbox" name="canRecordFees" defaultChecked={membership.canRecordFees} />
                              Fees
                            </label>
                            <label className="flex items-center gap-1 text-[11px] text-muted">
                              <input type="checkbox" name="active" defaultChecked={membership.active} />
                              Active
                            </label>
                            <button type="submit" className="btn-secondary btn-sm">Save</button>
                          </form>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader title="Invite staff" icon="mail" />
              <form action={inviteStaff} className="space-y-3 p-4">
                <Field label="Staff email" htmlFor="staff-email" required>
                  <input id="staff-email" name="email" type="email" required className="input" placeholder="teacher@school.edu" />
                </Field>
                <button type="submit" className="btn-primary w-full">Send invitation</button>
                <p className="text-xs text-muted">
                  Invitations expire in 7 days. A teacher can sign in and accept with the invited email.
                </p>
              </form>
            </Card>

            <Card>
              <CardHeader title="Pending invitations" icon="link" />
              {pendingInvites.length === 0 ? (
                <EmptyState icon="mail" title="No pending invitations" />
              ) : (
                <ul className="divide-y divide-line">
                  {pendingInvites.map((invite) => (
                    <li key={invite.id} className="px-4 py-3">
                      <p className="text-sm font-medium text-ink">{invite.email}</p>
                      <p className="text-xs text-muted">Expires {formatDate(invite.expiresAt)}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <CopyButton value={`${appUrl}/invite/${invite.token}`} />
                        <form action={revokeInvitation}>
                          <input type="hidden" name="invitationId" value={invite.id} />
                          <button type="submit" className="btn-ghost btn-sm text-danger">Revoke</button>
                        </form>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      ) : (
        <Card>
          <CardHeader title="Leave requests" icon="calendar" />
          {leaveRows.length === 0 ? (
            <EmptyState icon="calendar" title="No leave requests" description="Staff leave requests appear here." />
          ) : (
            <div className="table-wrap rounded-none border-0">
              <table className="table">
                <thead>
                  <tr>
                    <th>Staff</th>
                    <th>Dates</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {leaveRows.map(({ request, name, email }) => (
                    <tr key={request.id}>
                      <td>
                        <p className="font-medium text-ink">{name}</p>
                        <p className="text-xs text-muted">{email}</p>
                      </td>
                      <td className="text-xs">{formatDate(request.fromDate)} → {formatDate(request.toDate)}</td>
                      <td className="max-w-[220px] text-xs">{request.reason}</td>
                      <td>
                        <Badge
                          tone={
                            request.status === "pending" ? "warning" : request.status === "approved" ? "success" : "danger"
                          }
                        >
                          {request.status}
                        </Badge>
                      </td>
                      <td className="text-right">
                        {request.status === "pending" ? (
                          <div className="flex justify-end gap-1">
                            <form action={reviewLeave}>
                              <input type="hidden" name="requestId" value={request.id} />
                              <input type="hidden" name="decision" value="approve" />
                              <button className="btn-primary btn-sm">Approve</button>
                            </form>
                            <form action={reviewLeave}>
                              <input type="hidden" name="requestId" value={request.id} />
                              <input type="hidden" name="decision" value="reject" />
                              <button className="btn-secondary btn-sm">Reject</button>
                            </form>
                          </div>
                        ) : (
                          <span className="text-xs text-muted">{formatDateTime(request.reviewedAt)}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
