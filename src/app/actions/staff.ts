"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { invitations, leaveRequests, memberships } from "@/lib/db/schema";
import { sendInvitationEmail } from "@/lib/email";
import { newId, newToken } from "@/lib/ids";
import { requireContext } from "@/lib/session";

function back(path: string, key: "error" | "ok", message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(message)}`);
}

export async function inviteStaff(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/staff", "error", "Only an Owner / Principal can invite staff.");

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!z.string().email().safeParse(email).success) back("/staff", "error", "Enter a valid email address.");

  const db = getDb();
  const existingInvite = await db
    .select({ id: invitations.id })
    .from(invitations)
    .where(
      and(
        eq(invitations.organisationId, context.organisation.id),
        eq(invitations.email, email),
        eq(invitations.role, "teacher"),
        eq(invitations.status, "pending"),
      ),
    )
    .limit(1);
  if (existingInvite.length > 0) {
    back("/staff", "error", "A pending invitation already exists for that email.");
  }

  const token = newToken();
  const invitationId = newId();
  try {
    await db.insert(invitations).values({
      id: invitationId,
      organisationId: context.organisation.id,
      email,
      role: "teacher",
      token,
      status: "pending",
      invitedByMembershipId: context.membership.id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
  } catch (error) {
    console.error("Invite staff failed", error instanceof Error ? error.message : "unknown");
    back("/staff", "error", "Could not create the invitation.");
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  await sendInvitationEmail({
    email,
    organisationName: context.organisation.name,
    inviterName: context.user.name,
    role: "Teacher / Staff",
    url: `${appUrl}/invite/${token}`,
  });

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "staff.invited",
    entity: "invitation",
    entityId: invitationId,
    summary: "Teacher invitation created.",
  });

  redirect(`/staff?ok=${encodeURIComponent("Staff invitation created. Share the invite link if email delivery is not configured.")}`);
}

export async function updateStaffPermissions(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/staff", "error", "Only an Owner / Principal can change staff permissions.");

  const membershipId = String(formData.get("membershipId") ?? "");
  const db = getDb();
  const rows = await db
    .select()
    .from(memberships)
    .where(
      and(eq(memberships.id, membershipId), eq(memberships.organisationId, context.organisation.id)),
    )
    .limit(1);
  const target = rows[0];
  if (!target) back("/staff", "error", "Staff member not found.");
  if (target.role !== "teacher") back("/staff", "error", "Owner permissions cannot be changed here.");
  if (target.id === context.membership.id) back("/staff", "error", "You cannot change your own permissions.");

  await db
    .update(memberships)
    .set({
      canManageAdmissions: formData.get("canManageAdmissions") === "on",
      canRecordFees: formData.get("canRecordFees") === "on",
      active: formData.get("active") === "on",
    })
    .where(eq(memberships.id, membershipId));

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "staff.permissions_updated",
    entity: "membership",
    entityId: membershipId,
    summary: "Staff delegated permissions updated.",
  });

  redirect("/staff?ok=Permissions%20updated.");
}

export async function revokeInvitation(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/staff", "error", "Only an Owner / Principal can revoke invitations.");
  const invitationId = String(formData.get("invitationId") ?? "");
  const db = getDb();
  await db
    .update(invitations)
    .set({ status: "revoked" })
    .where(
      and(
        eq(invitations.id, invitationId),
        eq(invitations.organisationId, context.organisation.id),
        eq(invitations.status, "pending"),
      ),
    );
  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "invitation.revoked",
    entity: "invitation",
    entityId: invitationId,
    summary: "Pending invitation revoked.",
  });
  redirect("/staff?ok=Invitation%20revoked.");
}

export async function requestLeave(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "teacher" && context.role !== "owner") {
    back("/settings", "error", "Only staff can request leave.");
  }
  const fromDate = String(formData.get("fromDate") ?? "");
  const toDate = String(formData.get("toDate") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    back("/settings", "error", "Choose valid leave dates.");
  }
  if (toDate < fromDate) back("/settings", "error", "End date must be on or after the start date.");
  if (reason.length < 3 || reason.length > 500) back("/settings", "error", "Add a short reason.");

  const db = getDb();
  await db.insert(leaveRequests).values({
    id: newId(),
    organisationId: context.organisation.id,
    membershipId: context.membership.id,
    fromDate,
    toDate,
    reason,
    status: "pending",
  });
  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "leave.requested",
    entity: "leave_request",
    summary: `Leave requested from ${fromDate} to ${toDate}.`,
  });
  redirect("/settings?ok=Leave%20request%20sent.");
}

export async function reviewLeave(formData: FormData) {
  const context = await requireContext();
  if (context.role !== "owner") back("/staff", "error", "Only an Owner / Principal can review leave.");
  const requestId = String(formData.get("requestId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!["approve", "reject"].includes(decision)) back("/staff?tab=leave", "error", "Invalid decision.");

  const db = getDb();
  const rows = await db
    .select()
    .from(leaveRequests)
    .where(
      and(
        eq(leaveRequests.id, requestId),
        eq(leaveRequests.organisationId, context.organisation.id),
        eq(leaveRequests.status, "pending"),
      ),
    )
    .limit(1);
  if (rows.length === 0) back("/staff?tab=leave", "error", "Request not found.");

  await db
    .update(leaveRequests)
    .set({
      status: decision === "approve" ? "approved" : "rejected",
      reviewedByMembershipId: context.membership.id,
      reviewedAt: new Date(),
    })
    .where(eq(leaveRequests.id, requestId));

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: decision === "approve" ? "leave.approved" : "leave.rejected",
    entity: "leave_request",
    entityId: requestId,
    summary: `Leave request ${decision}d.`,
  });
  redirect(`/staff?tab=leave&ok=${encodeURIComponent(`Leave ${decision}d.`)}`);
}
