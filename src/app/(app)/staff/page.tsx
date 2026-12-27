import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { CopyButton } from "@/components/copy-button";
import { Avatar, Badge, Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui";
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
  const pendingLeaves = leaveRows.filter((row) => row.request.status === "pending").length;

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        title="Staff"
        description="Invite teachers and choose the extra duties they can perform."
        actions={
          <>
            <Link href="/staff#invite-teacher" className="btn-secondary">
              Add teacher
            </Link>
            <Link href="/staff#team" className="btn-primary">
              Manage teachers
            </Link>
          </>
        }
      />

      <div className="glass mb-5 inline-flex gap-1 rounded-full p-1">
        <Link
          href="/staff"
          className={`press rounded-full px-4 py-2 text-sm ${
            tab === "team"
              ? "bg-primary-soft/80 font-semibold text-primary-deep shadow-[inset_0_0.0625rem_0_rgba(255,255,255,0.6)]"
              : "font-medium text-muted hover:text-ink"
          }`}
          aria-current={tab === "team" ? "page" : undefined}
        >
          Team
        </Link>
        <Link
          href="/staff?tab=leave"
          className={`press inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm ${
            tab === "leave"
              ? "bg-primary-soft/80 font-semibold text-primary-deep shadow-[inset_0_0.0625rem_0_rgba(255,255,255,0.6)]"
              : "font-medium text-muted hover:text-ink"
          }`}
          aria-current={tab === "leave" ? "page" : undefined}
        >
          Leave requests
          {pendingLeaves > 0 ? (
            <span className="rounded-full bg-danger px-1.5 text-[0.625rem] font-bold leading-4 text-white">
              {pendingLeaves}
            </span>
          ) : null}
        </Link>
      </div>

      {tab === "team" ? (
        <div className="space-y-6">
          <Card id="team" className="scroll-mt-24 overflow-hidden">
            <CardHeader title="Team members" description={`${staff.length} people in this institute`} icon="user" />
            <div className="table-wrap rounded-none border-0">
              <table className="table min-w-[40rem]">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th className="w-28">Role</th>
                    <th className="w-44">Extra duties</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map(({ membership, name, email }) => {
                    const parts = name.trim().split(/\s+/);
                    const duties =
                      membership.role === "owner"
                        ? ["Full control"]
                        : [
                            membership.canManageAdmissions ? "Admissions" : null,
                            membership.canRecordFees ? "Fees" : null,
                          ].filter(Boolean);
                    return (
                      <tr key={membership.id}>
                        <td>
                          <div className="flex items-center gap-3">
                            <Avatar first={parts[0] ?? "?"} last={parts[1]} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-ink">{name}</p>
                              <p className="truncate text-xs text-muted">{email}</p>
                            </div>
                          </div>
                        </td>
                        <td>
                          <Badge tone={membership.role === "owner" ? "primary" : "neutral"}>
                            {membership.role === "owner" ? "Owner" : "Teacher"}
                          </Badge>
                        </td>
                        <td>
                          <div className="flex flex-wrap gap-1.5">
                            {duties.length > 0 ? (
                              duties.map((duty) => (
                                <span
                                  key={duty}
                                  className="rounded-full border border-[color:var(--glass-line)] bg-surface-2/60 px-2.5 py-0.5 text-xs text-muted"
                                >
                                  {duty}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-muted">Default</span>
                            )}
                          </div>
                        </td>
                        <td>
                          {membership.role === "teacher" ? (
                            <form
                              action={updateStaffPermissions}
                              className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2"
                            >
                              <input type="hidden" name="membershipId" value={membership.id} />
                              <label className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs text-muted">
                                <input
                                  type="checkbox"
                                  name="canManageAdmissions"
                                  defaultChecked={membership.canManageAdmissions}
                                  className="h-4 w-4 rounded accent-[var(--color-primary)]"
                                />
                                Admissions
                              </label>
                              <label className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs text-muted">
                                <input
                                  type="checkbox"
                                  name="canRecordFees"
                                  defaultChecked={membership.canRecordFees}
                                  className="h-4 w-4 rounded accent-[var(--color-primary)]"
                                />
                                Fees
                              </label>
                              <label className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs text-muted">
                                <input
                                  type="checkbox"
                                  name="active"
                                  defaultChecked={membership.active}
                                  className="h-4 w-4 rounded accent-[var(--color-primary)]"
                                />
                                Active
                              </label>
                              <button type="submit" className="btn-secondary btn-sm">
                                Save
                              </button>
                            </form>
                          ) : (
                            <span className="block text-right text-xs text-muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card id="invite-teacher" className="scroll-mt-24 overflow-hidden">
              <CardHeader title="Invite a teacher" icon="mail" />
              <form action={inviteStaff} className="space-y-3 p-4 sm:p-5">
                <Field label="Staff email" htmlFor="staff-email" required>
                  <input id="staff-email" name="email" type="email" required className="input" placeholder="teacher@school.edu" />
                </Field>
                <button type="submit" className="btn-primary w-full">Send invitation</button>
                <p className="text-xs text-muted">
                  Invitations expire in 7 days. A teacher can sign in and accept with the invited email.
                </p>
              </form>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader title="Pending invitations" icon="link" />
              {pendingInvites.length === 0 ? (
                <EmptyState icon="mail" title="No pending invitations" />
              ) : (
                <ul className="divide-y divide-[color:var(--glass-line)]">
                  {pendingInvites.map((invite) => (
                    <li key={invite.id} className="px-4 py-3 sm:px-5">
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
        <Card className="overflow-hidden">
          <CardHeader title="Leave requests" icon="calendar" />
          {leaveRows.length === 0 ? (
            <EmptyState icon="calendar" title="No leave requests" description="Staff leave requests appear here." />
          ) : (
            <div className="table-wrap rounded-none border-0">
              <table className="table min-w-[40rem]">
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
                      <td className="whitespace-nowrap text-xs">
                        {formatDate(request.fromDate)} → {formatDate(request.toDate)}
                      </td>
                      <td className="max-w-[13.75rem] text-xs">{request.reason}</td>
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
                          <div className="flex justify-end gap-2">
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
                          <span className="whitespace-nowrap text-xs text-muted">{formatDateTime(request.reviewedAt)}</span>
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
