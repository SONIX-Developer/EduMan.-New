/**
 * Adds two extra demo accounts (staff and parent) to the existing demo
 * institute (code SEED8A). Safe to run more than once.
 *
 * Usage: DATABASE_URL=... npx tsx scripts/add-demo-accounts.ts
 */
import { config } from "dotenv";
import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "../src/lib/db";
import {
  account,
  batches,
  memberships,
  organisations,
  parentStudentLinks,
  students,
  subjects,
  teacherAssignments,
  user,
} from "../src/lib/db/schema";

config({ path: ".env.local" });
config({ path: ".env" });

const PASSWORD = "EdumanDemo123";

type DemoAccount = {
  key: string;
  name: string;
  email: string;
  role: "teacher" | "parent";
  canManageAdmissions?: boolean;
  canRecordFees?: boolean;
};

const ACCOUNTS: DemoAccount[] = [
  {
    key: "staff",
    name: "Anita Desai",
    email: "staff@eduman.local",
    role: "teacher",
  },
  {
    key: "parent2",
    name: "Rajesh Patel",
    email: "parent2@eduman.local",
    role: "parent",
  },
];

async function main() {
  const db = getDb();
  const [org] = await db
    .select()
    .from(organisations)
    .where(eq(organisations.code, "SEED8A"))
    .limit(1);
  if (!org) throw new Error("Demo institute SEED8A not found.");

  const [ownerUser] = await db.select().from(user).where(eq(user.email, "owner@eduman.local")).limit(1);
  const [ownerMembership] = ownerUser
    ? await db
        .select()
        .from(memberships)
        .where(and(eq(memberships.organisationId, org.id), eq(memberships.userId, ownerUser.id)))
        .limit(1)
    : [];
  if (!ownerMembership) throw new Error("Demo owner membership not found.");

  const passwordHash = await hashPassword(PASSWORD);
  const now = new Date();
  const membershipByKey: Record<string, string> = {};

  for (const demo of ACCOUNTS) {
    let [existingUser] = await db.select().from(user).where(eq(user.email, demo.email)).limit(1);
    if (!existingUser) {
      const id = `seed-user-${demo.key}`;
      await db.insert(user).values({
        id,
        name: demo.name,
        email: demo.email,
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      });
      [existingUser] = await db.select().from(user).where(eq(user.id, id)).limit(1);
    }

    const [existingAccount] = await db
      .select()
      .from(account)
      .where(and(eq(account.userId, existingUser.id), eq(account.providerId, "credential")))
      .limit(1);
    if (existingAccount) {
      await db
        .update(account)
        .set({ password: passwordHash, updatedAt: now })
        .where(eq(account.id, existingAccount.id));
    } else {
      await db.insert(account).values({
        id: `seed-account-${demo.key}`,
        accountId: existingUser.id,
        providerId: "credential",
        userId: existingUser.id,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      });
    }

    let [membership] = await db
      .select()
      .from(memberships)
      .where(and(eq(memberships.organisationId, org.id), eq(memberships.userId, existingUser.id)))
      .limit(1);
    if (!membership) {
      const id = `seed-member-${demo.key}`;
      await db.insert(memberships).values({
        id,
        organisationId: org.id,
        userId: existingUser.id,
        role: demo.role,
        canManageAdmissions: demo.canManageAdmissions ?? false,
        canRecordFees: demo.canRecordFees ?? false,
        active: true,
        createdAt: now,
      });
      [membership] = await db.select().from(memberships).where(eq(memberships.id, id)).limit(1);
    }
    membershipByKey[demo.key] = membership.id;
    console.log(`[demo] ${demo.email} ready (${demo.role}).`);
  }

  // Link the second parent to the last three demo students (STU-0004 to STU-0006).
  const parentLinks = [
    { uid: "STU-0004", key: "meera" },
    { uid: "STU-0005", key: "kabir" },
    { uid: "STU-0006", key: "ananya" },
  ];
  const parent2MembershipId = membershipByKey.parent2;
  for (const item of parentLinks) {
    const [student] = await db
      .select()
      .from(students)
      .where(and(eq(students.organisationId, org.id), eq(students.uid, item.uid)))
      .limit(1);
    if (!student) continue;
    const [link] = await db
      .select()
      .from(parentStudentLinks)
      .where(
        and(
          eq(parentStudentLinks.parentMembershipId, parent2MembershipId),
          eq(parentStudentLinks.studentId, student.id),
        ),
      )
      .limit(1);
    if (!link) {
      await db.insert(parentStudentLinks).values({
        id: `seed-link2-${item.key}`,
        organisationId: org.id,
        parentMembershipId: parent2MembershipId,
        studentId: student.id,
        status: "active",
        verifiedByMembershipId: ownerMembership.id,
        verifiedAt: now,
      });
    }
    if (student.guardianEmail !== "parent2@eduman.local") {
      await db
        .update(students)
        .set({ guardianEmail: "parent2@eduman.local", updatedAt: now })
        .where(eq(students.id, student.id));
    }
  }

  // Give the second staff account its own batches so the dashboard has data.
  const staffMembershipId = membershipByKey.staff;
  const assignments = [
    { batch: "Grade 8 B", subject: "English", id: "seed-assign-5" },
    { batch: "Grade 9 A", subject: "Mathematics", id: "seed-assign-6" },
  ];
  for (const item of assignments) {
    const [batch] = await db
      .select()
      .from(batches)
      .where(and(eq(batches.organisationId, org.id), eq(batches.name, item.batch)))
      .limit(1);
    const [subject] = await db
      .select()
      .from(subjects)
      .where(and(eq(subjects.organisationId, org.id), eq(subjects.name, item.subject)))
      .limit(1);
    if (!batch || !subject) continue;
    const [existing] = await db
      .select()
      .from(teacherAssignments)
      .where(
        and(
          eq(teacherAssignments.membershipId, staffMembershipId),
          eq(teacherAssignments.batchId, batch.id),
          eq(teacherAssignments.subjectId, subject.id),
        ),
      )
      .limit(1);
    if (!existing) {
      await db.insert(teacherAssignments).values({
        id: item.id,
        organisationId: org.id,
        membershipId: staffMembershipId,
        batchId: batch.id,
        subjectId: subject.id,
      });
    }
  }

  console.log("[demo] Extra demo accounts are ready.");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("[demo] Failed:", error instanceof Error ? error.message : error);
    process.exit(1);
  });
