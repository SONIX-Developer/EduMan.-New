"use server";

import { and, eq, gt } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";
import {
  academicSessions,
  invitations,
  memberships,
  organisations,
  parentStudentLinks,
  students,
} from "@/lib/db/schema";
import { generateOrgCode, newId } from "@/lib/ids";
import {
  clearOrgCookies,
  getAppContext,
  getSession,
  setChildCookie,
  setOrgCookie,
} from "@/lib/session";

const orgSchema = z.object({
  name: z.string().trim().min(2, "Institute name is required.").max(120),
  address: z.string().trim().max(300).optional().default(""),
  phone: z.string().trim().max(30).optional().default(""),
  email: z.string().trim().email("Enter a valid institute email.").optional().or(z.literal("")),
  sessionName: z.string().trim().min(4, "Academic session name is required.").max(40),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a start date."),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter an end date."),
});

function onboardingError(message: string): never {
  redirect(`/onboarding?error=${encodeURIComponent(message)}`);
}

export async function createOrganisation(formData: FormData) {
  const session = await getSession();
  if (!session?.user) redirect("/login");

  const existing = await getAppContext();
  // Owners may add another institute from the Institute page; the form marks it.
  const adding = formData.get("mode") === "add";
  if (existing && !adding) redirect("/dashboard");

  const parsed = orgSchema.safeParse({
    name: formData.get("name"),
    address: formData.get("address") ?? "",
    phone: formData.get("phone") ?? "",
    email: formData.get("email") ?? "",
    sessionName: formData.get("sessionName"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
  });

  if (!parsed.success) onboardingError(parsed.error.issues[0]?.message ?? "Check the form.");
  if (parsed.data.endDate <= parsed.data.startDate) {
    onboardingError("The session end date must be after the start date.");
  }

  const db = getDb();
  const organisationId = newId();
  const membershipId = newId();
  let code = "";
  try {
    code = await generateOrgCode(parsed.data.name);
    await db.transaction(async (tx) => {
      await tx.insert(organisations).values({
        id: organisationId,
        name: parsed.data.name,
        code,
        address: parsed.data.address || null,
        phone: parsed.data.phone || null,
        email: parsed.data.email || null,
        createdBy: session.user.id,
      });
      await tx.insert(memberships).values({
        id: membershipId,
        organisationId,
        userId: session.user.id,
        role: "owner",
      });
      await tx.insert(academicSessions).values({
        id: newId(),
        organisationId,
        name: parsed.data.sessionName,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        isActive: true,
      });
    });
  } catch (error) {
    console.error("Create organisation failed", error instanceof Error ? error.message : "unknown");
    onboardingError("Could not create the institute. Try again.");
  }

  await recordAudit({
    organisationId,
    actorUserId: session.user.id,
    action: "organisation.created",
    entity: "organisation",
    entityId: organisationId,
    summary: `Institute ${parsed.data.name} created with session ${parsed.data.sessionName}.`,
  });

  await setOrgCookie(organisationId);
  redirect("/dashboard?ok=Institute%20created.%20Invite%20your%20staff%20next.");
}

export async function acceptInvitation(formData: FormData) {
  const session = await getSession();
  if (!session?.user) redirect("/login");

  const token = String(formData.get("token") ?? "");
  if (!token) onboardingError("Invitation token is missing.");

  const db = getDb();
  const rows = await db
    .select({ invitation: invitations, organisation: organisations })
    .from(invitations)
    .innerJoin(organisations, eq(organisations.id, invitations.organisationId))
    .where(
      and(
        eq(invitations.token, token),
        eq(invitations.status, "pending"),
        gt(invitations.expiresAt, new Date()),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row) onboardingError("This invitation is invalid or has expired.");
  if (row.invitation.email.toLowerCase() !== session.user.email.toLowerCase()) {
    onboardingError("Sign in with the email address that was invited.");
  }

  const existing = await db
    .select({ id: memberships.id, organisationId: memberships.organisationId })
    .from(memberships)
    .where(
      and(
        eq(memberships.organisationId, row.invitation.organisationId),
        eq(memberships.userId, session.user.id),
      ),
    )
    .limit(1);

  try {
    await db.transaction(async (tx) => {
      let membershipId = existing[0]?.id;

      if (!membershipId) {
        membershipId = newId();
        await tx.insert(memberships).values({
          id: membershipId,
          organisationId: row.invitation.organisationId,
          userId: session.user.id,
          role: row.invitation.role,
        });
      } else {
        await tx
          .update(memberships)
          .set({ active: true, role: row.invitation.role })
          .where(eq(memberships.id, membershipId));
      }

      if (row.invitation.role === "parent" && row.invitation.studentId) {
        const studentRows = await tx
          .select({ id: students.id })
          .from(students)
          .where(
            and(
              eq(students.id, row.invitation.studentId),
              eq(students.organisationId, row.invitation.organisationId),
            ),
          )
          .limit(1);
        if (studentRows.length === 0) throw new Error("Invited student no longer exists.");

        const linkRows = await tx
          .select({ id: parentStudentLinks.id })
          .from(parentStudentLinks)
          .where(
            and(
              eq(parentStudentLinks.parentMembershipId, membershipId),
              eq(parentStudentLinks.studentId, row.invitation.studentId),
            ),
          )
          .limit(1);

        if (linkRows.length > 0) {
          await tx
            .update(parentStudentLinks)
            .set({
              status: "active",
              verifiedByMembershipId: row.invitation.invitedByMembershipId,
              verifiedAt: new Date(),
            })
            .where(eq(parentStudentLinks.id, linkRows[0].id));
        } else {
          await tx.insert(parentStudentLinks).values({
            id: newId(),
            organisationId: row.invitation.organisationId,
            parentMembershipId: membershipId,
            studentId: row.invitation.studentId,
            status: "active",
            verifiedByMembershipId: row.invitation.invitedByMembershipId,
            verifiedAt: new Date(),
          });
        }
      }

      await tx
        .update(invitations)
        .set({ status: "accepted" })
        .where(eq(invitations.id, row.invitation.id));
    });
  } catch (error) {
    console.error("Accept invitation failed", error instanceof Error ? error.message : "unknown");
    onboardingError("Could not accept the invitation. Ask an administrator for a new one.");
  }

  await recordAudit(
    {
      organisationId: row.invitation.organisationId,
      actorUserId: session.user.id,
      action: "invitation.accepted",
      entity: "invitation",
      entityId: row.invitation.id,
      summary: `${session.user.email} accepted a ${row.invitation.role} invitation.`,
    },
    undefined,
  );

  await setOrgCookie(row.invitation.organisationId);
  redirect("/dashboard?ok=Invitation%20accepted.%20Welcome%20to%20EduMan.");
}

export async function switchOrganisation(formData: FormData) {
  const context = await getAppContext();
  if (!context) redirect("/login");
  const organisationId = String(formData.get("organisationId") ?? "");
  const target = context.memberships.find(
    (membership) => membership.organisation.id === organisationId,
  );
  if (!target) redirect("/dashboard?error=You%20are%20not%20a%20member%20of%20that%20institute.");
  await setOrgCookie(organisationId);
  redirect("/dashboard");
}

export async function switchChild(formData: FormData) {
  const context = await getAppContext();
  if (!context || context.role !== "parent") redirect("/login");
  const childId = String(formData.get("childId") ?? "");
  const child = context.children.find((item) => item.id === childId);
  if (!child) redirect("/dashboard?error=That%20child%20is%20not%20linked%20to%20your%20account.");
  await setChildCookie(childId);
  const next = String(formData.get("next") ?? "/dashboard");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}

export async function signOutAction() {
  try {
    await getAuth().api.signOut({ headers: await headers() });
  } catch {
    // Clear local cookies even if the remote session is already gone.
  }
  await clearOrgCookies();
  redirect("/login");
}
