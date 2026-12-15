import { and, eq, gt } from "drizzle-orm";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./auth";
import { getDb } from "./db";
import {
  batches,
  enrolments,
  invitations,
  memberships,
  organisations,
  parentStudentLinks,
  students,
  type Membership,
  type Organisation,
} from "./db/schema";

export const ORG_COOKIE = "eduman_org";
export const CHILD_COOKIE = "eduman_child";

export type AuthUser = { id: string; name: string; email: string; image: string | null };

export type AppMembership = { membership: Membership; organisation: Organisation };

export type ChildSummary = {
  id: string;
  firstName: string;
  lastName: string;
  uid: string;
  batchId: string | null;
  batchName: string | null;
};

export type AppContext = {
  user: AuthUser;
  memberships: AppMembership[];
  membership: Membership;
  organisation: Organisation;
  role: "owner" | "teacher" | "parent";
  children: ChildSummary[];
  activeChildId: string | null;
};

export const getSession = cache(async () => {
  const requestHeaders = await headers();
  return getAuth().api.getSession({ headers: requestHeaders });
});

export const getAppContext = cache(async (): Promise<AppContext | null> => {
  const session = await getSession();
  if (!session?.user) return null;

  const db = getDb();
  const rows = await db
    .select({ membership: memberships, organisation: organisations })
    .from(memberships)
    .innerJoin(organisations, eq(organisations.id, memberships.organisationId))
    .where(and(eq(memberships.userId, session.user.id), eq(memberships.active, true)));

  if (rows.length === 0) return null;

  const cookieStore = await cookies();
  const cookieOrg = cookieStore.get(ORG_COOKIE)?.value;
  const active = rows.find((row) => row.organisation.id === cookieOrg) ?? rows[0];
  const { membership, organisation } = active;

  const children: ChildSummary[] = [];
  let activeChildId: string | null = null;

  if (membership.role === "parent") {
    const links = await db
      .select({
        student: students,
        batchId: batches.id,
        batchName: batches.name,
      })
      .from(parentStudentLinks)
      .innerJoin(students, eq(students.id, parentStudentLinks.studentId))
      .leftJoin(
        enrolments,
        and(eq(enrolments.studentId, students.id), eq(enrolments.active, true)),
      )
      .leftJoin(batches, eq(batches.id, enrolments.batchId))
      .where(
        and(
          eq(parentStudentLinks.parentMembershipId, membership.id),
          eq(parentStudentLinks.status, "active"),
          eq(students.organisationId, organisation.id),
        ),
      );

    const seen = new Set<string>();
    for (const link of links) {
      if (seen.has(link.student.id)) continue;
      seen.add(link.student.id);
      children.push({
        id: link.student.id,
        firstName: link.student.firstName,
        lastName: link.student.lastName,
        uid: link.student.uid,
        batchId: link.batchId ?? null,
        batchName: link.batchName ?? null,
      });
    }

    const childCookie = cookieStore.get(CHILD_COOKIE)?.value;
    activeChildId =
      children.find((child) => child.id === childCookie)?.id ?? children[0]?.id ?? null;
  }

  return {
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image ?? null,
    },
    memberships: rows,
    membership,
    organisation,
    role: membership.role,
    children,
    activeChildId,
  };
});

export async function requireContext(): Promise<AppContext> {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  const context = await getAppContext();
  if (!context) redirect("/onboarding");
  return context;
}

export async function requireRole(roles: Array<"owner" | "teacher" | "parent">): Promise<AppContext> {
  const context = await requireContext();
  if (!roles.includes(context.role)) redirect("/dashboard?error=You%20do%20not%20have%20access%20to%20that%20page.");
  return context;
}

export async function requireOwner(): Promise<AppContext> {
  return requireRole(["owner"]);
}

export const getPendingInvitations = cache(async (email: string) => {
  const db = getDb();
  return db
    .select({ invitation: invitations, organisation: organisations })
    .from(invitations)
    .innerJoin(organisations, eq(organisations.id, invitations.organisationId))
    .where(
      and(
        eq(invitations.email, email.toLowerCase()),
        eq(invitations.status, "pending"),
        gt(invitations.expiresAt, new Date()),
      ),
    );
});

export async function setOrgCookie(orgId: string) {
  const cookieStore = await cookies();
  cookieStore.set(ORG_COOKIE, orgId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function setChildCookie(childId: string) {
  const cookieStore = await cookies();
  cookieStore.set(CHILD_COOKIE, childId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearOrgCookies() {
  const cookieStore = await cookies();
  cookieStore.delete(ORG_COOKIE);
  cookieStore.delete(CHILD_COOKIE);
}
