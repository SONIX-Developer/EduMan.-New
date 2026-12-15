/**
 * Local development seed. Creates one demo institute with staff, students,
 * attendance, fees, timetable, homework, an exam and a parent query.
 *
 * Never run against production. Credentials are for local testing only.
 */
import { config } from "dotenv";
import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { getDb } from "../src/lib/db";
import {
  academicSessions,
  account,
  attendanceRecords,
  attendanceRegisters,
  auditEvents,
  batches,
  circulars,
  classwork,
  counters,
  enrolments,
  events,
  examSubjects,
  exams,
  feeAccounts,
  feeStructures,
  marks,
  memberships,
  organisations,
  parentStudentLinks,
  payments,
  queries,
  queryReplies,
  students,
  subjects,
  teacherAssignments,
  timetableSlots,
  user,
} from "../src/lib/db/schema";

config({ path: ".env.local" });
config({ path: ".env" });

if (process.env.NODE_ENV === "production" && process.env.SEED_ALLOW !== "true") {
  throw new Error("Refusing to seed a production database. Set SEED_ALLOW=true only for a disposable environment.");
}

const id = (value: string) => `seed-${value}`;
const PASSWORD = "EdumanDemo123";
const ORG_ID = id("org");
const SESSION_ID = id("session");
const OWNER_USER = id("user-owner");
const TEACHER_USER = id("user-teacher");
const STAFF2_USER = id("user-staff2");
const PARENT_USER = id("user-parent");
const PARENT2_USER = id("user-parent2");
const OWNER_MEMBERSHIP = id("member-owner");
const TEACHER_MEMBERSHIP = id("member-teacher");
const STAFF2_MEMBERSHIP = id("member-staff2");
const PARENT_MEMBERSHIP = id("member-parent");
const PARENT2_MEMBERSHIP = id("member-parent2");

const STUDENTS = [
  { key: "aarav", first: "Aarav", last: "Sharma", dob: "2013-04-12", batch: "8a", roll: "01" },
  { key: "diya", first: "Diya", last: "Patel", dob: "2013-08-23", batch: "8a", roll: "02" },
  { key: "ishaan", first: "Ishaan", last: "Verma", dob: "2013-01-09", batch: "8a", roll: "03" },
  { key: "meera", first: "Meera", last: "Nair", dob: "2012-11-30", batch: "8b", roll: "01" },
  { key: "kabir", first: "Kabir", last: "Singh", dob: "2012-06-18", batch: "8b", roll: "02" },
  { key: "ananya", first: "Ananya", last: "Rao", dob: "2012-09-05", batch: "8b", roll: "03" },
];

async function main() {
  const db = getDb();
  const existing = await db
    .select({ id: organisations.id })
    .from(organisations)
    .where(eq(organisations.code, "SEED8A"))
    .limit(1);
  if (existing.length > 0) {
    console.log("[seed] Demo institute already exists (code SEED8A). Nothing to do.");
    return;
  }

  const password = await hashPassword(PASSWORD);
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx.insert(user).values([
      { id: OWNER_USER, name: "Priya Menon", email: "owner@eduman.local", emailVerified: true },
      { id: TEACHER_USER, name: "Rahul Iyer", email: "teacher@eduman.local", emailVerified: true },
      { id: STAFF2_USER, name: "Anita Desai", email: "staff@eduman.local", emailVerified: true },
      { id: PARENT_USER, name: "Sunita Sharma", email: "parent@eduman.local", emailVerified: true },
      { id: PARENT2_USER, name: "Rajesh Patel", email: "parent2@eduman.local", emailVerified: true },
    ]);

    await tx.insert(account).values(
      [OWNER_USER, TEACHER_USER, STAFF2_USER, PARENT_USER, PARENT2_USER].map((userId) => ({
        id: id(`account-${userId}`),
        accountId: userId,
        providerId: "credential",
        userId,
        password,
        createdAt: now,
        updatedAt: now,
      })),
    );

    await tx.insert(organisations).values({
      id: ORG_ID,
      name: "Sunrise Public School",
      code: "SEED8A",
      address: "12 Lake Road, Bengaluru 560001",
      phone: "+91 80 4000 1234",
      email: "office@sunrise.local",
      attendanceDefault: "present",
      createdBy: OWNER_USER,
    });

    await tx.insert(memberships).values([
      { id: OWNER_MEMBERSHIP, organisationId: ORG_ID, userId: OWNER_USER, role: "owner" },
      {
        id: TEACHER_MEMBERSHIP,
        organisationId: ORG_ID,
        userId: TEACHER_USER,
        role: "teacher",
        canManageAdmissions: true,
        canRecordFees: true,
      },
      {
        id: STAFF2_MEMBERSHIP,
        organisationId: ORG_ID,
        userId: STAFF2_USER,
        role: "teacher",
      },
      { id: PARENT_MEMBERSHIP, organisationId: ORG_ID, userId: PARENT_USER, role: "parent" },
      { id: PARENT2_MEMBERSHIP, organisationId: ORG_ID, userId: PARENT2_USER, role: "parent" },
    ]);

    await tx.insert(academicSessions).values({
      id: SESSION_ID,
      organisationId: ORG_ID,
      name: "2026–27",
      startDate: "2026-04-01",
      endDate: "2027-03-31",
      isActive: true,
    });

    const subjectDefs = [
      { key: "maths", name: "Mathematics" },
      { key: "science", name: "Science" },
      { key: "english", name: "English" },
      { key: "social", name: "Social Science" },
    ];
    await tx.insert(subjects).values(
      subjectDefs.map((subject) => ({
        id: id(`subject-${subject.key}`),
        organisationId: ORG_ID,
        name: subject.name,
      })),
    );

    await tx.insert(batches).values([
      { id: id("batch-8a"), organisationId: ORG_ID, academicSessionId: SESSION_ID, name: "Grade 8 A", section: "A", room: "Room 12" },
      { id: id("batch-8b"), organisationId: ORG_ID, academicSessionId: SESSION_ID, name: "Grade 8 B", section: "B", room: "Room 14" },
      { id: id("batch-9a"), organisationId: ORG_ID, academicSessionId: SESSION_ID, name: "Grade 9 A", section: "A", room: "Room 21" },
    ]);

    await tx.insert(teacherAssignments).values([
      { id: id("assign-1"), organisationId: ORG_ID, membershipId: TEACHER_MEMBERSHIP, batchId: id("batch-8a"), subjectId: id("subject-maths") },
      { id: id("assign-2"), organisationId: ORG_ID, membershipId: TEACHER_MEMBERSHIP, batchId: id("batch-8a"), subjectId: id("subject-science") },
      { id: id("assign-3"), organisationId: ORG_ID, membershipId: TEACHER_MEMBERSHIP, batchId: id("batch-8b"), subjectId: id("subject-maths") },
      { id: id("assign-4"), organisationId: ORG_ID, membershipId: TEACHER_MEMBERSHIP, batchId: id("batch-9a"), subjectId: id("subject-maths") },
      { id: id("assign-5"), organisationId: ORG_ID, membershipId: STAFF2_MEMBERSHIP, batchId: id("batch-8b"), subjectId: id("subject-english") },
      { id: id("assign-6"), organisationId: ORG_ID, membershipId: STAFF2_MEMBERSHIP, batchId: id("batch-9a"), subjectId: id("subject-maths") },
    ]);

    const studentRows = STUDENTS.map((student, index) => ({
      id: id(`student-${student.key}`),
      organisationId: ORG_ID,
      uid: `STU-${String(index + 1).padStart(4, "0")}`,
      firstName: student.first,
      lastName: student.last,
      admissionNo: `ADM-2026-${String(index + 1).padStart(3, "0")}`,
      rollNo: student.roll,
      dateOfBirth: student.dob,
      gender: index % 2 === 0 ? "male" : "female",
      address: "Bengaluru",
      guardianPhone: index === 0 ? "+91 98450 11111" : `+91 98450 2${String(index).padStart(4, "0")}`,
      guardianEmail: index < 3 ? "parent@eduman.local" : "parent2@eduman.local",
      status: "active" as const,
    }));
    await tx.insert(students).values(studentRows);

    await tx.insert(enrolments).values(
      STUDENTS.map((student) => ({
        id: id(`enrolment-${student.key}`),
        organisationId: ORG_ID,
        studentId: id(`student-${student.key}`),
        batchId: id(`batch-${student.batch}`),
        academicSessionId: SESSION_ID,
        rollNo: student.roll,
        active: true,
      })),
    );

    await tx.insert(parentStudentLinks).values([
      ...STUDENTS.slice(0, 3).map((student) => ({
        id: id(`link-${student.key}`),
        organisationId: ORG_ID,
        parentMembershipId: PARENT_MEMBERSHIP,
        studentId: id(`student-${student.key}`),
        status: "active",
        verifiedByMembershipId: OWNER_MEMBERSHIP,
        verifiedAt: now,
      })),
      ...STUDENTS.slice(3).map((student) => ({
        id: id(`link2-${student.key}`),
        organisationId: ORG_ID,
        parentMembershipId: PARENT2_MEMBERSHIP,
        studentId: id(`student-${student.key}`),
        status: "active",
        verifiedByMembershipId: OWNER_MEMBERSHIP,
        verifiedAt: now,
      })),
    ]);

    const structureId = id("fee-term1");
    await tx.insert(feeStructures).values({
      id: structureId,
      organisationId: ORG_ID,
      academicSessionId: SESSION_ID,
      name: "Term 1 tuition",
      amountPaise: 1_500_000,
      frequency: "term",
      description: "Tuition for the first term.",
    });

    await tx.insert(feeAccounts).values(
      STUDENTS.map((student) => ({
        id: id(`account-${student.key}`),
        organisationId: ORG_ID,
        studentId: id(`student-${student.key}`),
        structureId,
        totalPaise: 1_500_000,
        dueDate: "2026-07-15",
      })),
    );

    await tx.insert(payments).values([
      {
        id: id("payment-1"),
        organisationId: ORG_ID,
        studentId: id("student-aarav"),
        feeAccountId: id("account-aarav"),
        amountPaise: 1_500_000,
        method: "upi",
        reference: "UPI-88213",
        paidAt: "2026-07-02",
        receiptNo: "R-2026-0001",
        status: "paid",
        createdBy: OWNER_MEMBERSHIP,
      },
      {
        id: id("payment-2"),
        organisationId: ORG_ID,
        studentId: id("student-diya"),
        feeAccountId: id("account-diya"),
        amountPaise: 750_000,
        method: "cash",
        paidAt: "2026-07-10",
        receiptNo: "R-2026-0002",
        status: "paid",
        createdBy: OWNER_MEMBERSHIP,
      },
      {
        id: id("payment-3"),
        organisationId: ORG_ID,
        studentId: id("student-meera"),
        feeAccountId: id("account-meera"),
        amountPaise: 1_500_000,
        method: "bank_transfer",
        reference: "NEFT-7712",
        paidAt: "2026-08-04",
        receiptNo: "R-2026-0003",
        status: "paid",
        createdBy: OWNER_MEMBERSHIP,
      },
    ]);

    // Attendance for recent weeks, per batch.
    const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"];
    const registerRows: Array<typeof attendanceRegisters.$inferInsert> = [];
    const recordRows: Array<typeof attendanceRecords.$inferInsert> = [];
    for (const batch of ["8a", "8b", "9a"]) {
      for (const [dayIndex, day] of days.entries()) {
        const registerId = id(`register-${batch}-${day}`);
        registerRows.push({
          id: registerId,
          organisationId: ORG_ID,
          batchId: id(`batch-${batch}`),
          date: day,
          status: "finalised",
          createdBy: TEACHER_MEMBERSHIP,
          finalisedBy: OWNER_MEMBERSHIP,
          finalisedAt: now,
        });
        const batchStudents = STUDENTS.filter((student) => student.batch === batch);
        for (const [studentIndex, student] of batchStudents.entries()) {
          const marker = (dayIndex + studentIndex) % 11;
          recordRows.push({
            id: id(`record-${batch}-${day}-${student.key}`),
            organisationId: ORG_ID,
            registerId,
            studentId: id(`student-${student.key}`),
            status: marker === 0 ? "absent" : marker === 5 ? "late" : "present",
            updatedAt: now,
          });
        }
      }
    }
    await tx.insert(attendanceRegisters).values(registerRows);
    await tx.insert(attendanceRecords).values(recordRows);

    const slots = [];
    for (const batch of ["8a", "8b"]) {
      for (let day = 1; day <= 5; day += 1) {
        slots.push({
          id: id(`slot-${batch}-${day}`),
          organisationId: ORG_ID,
          batchId: id(`batch-${batch}`),
          subjectId: id(`subject-${["maths", "science", "english", "social", "maths"][day - 1]}`),
          teacherMembershipId: TEACHER_MEMBERSHIP,
          dayOfWeek: day,
          startTime: "09:00",
          endTime: "09:45",
          room: batch === "8a" ? "Room 12" : "Room 14",
        });
      }
    }
    await tx.insert(timetableSlots).values(slots);

    await tx.insert(events).values({
      id: id("event-holiday"),
      organisationId: ORG_ID,
      title: "Christmas holiday",
      description: "The institute is closed.",
      date: "2026-12-25",
      type: "holiday",
      createdBy: OWNER_MEMBERSHIP,
    });

    await tx.insert(classwork).values([
      {
        id: id("work-1"),
        organisationId: ORG_ID,
        batchId: id("batch-8a"),
        subjectId: id("subject-maths"),
        kind: "homework",
        title: "Chapter 6 exercises",
        description: "Solve questions 1 to 10. Show all steps.",
        dueDate: "2026-12-18",
        postedBy: TEACHER_MEMBERSHIP,
      },
      {
        id: id("work-2"),
        organisationId: ORG_ID,
        batchId: id("batch-8a"),
        subjectId: id("subject-science"),
        kind: "classwork",
        title: "Photosynthesis diagram",
        description: "Label the diagram in your notebook.",
        postedBy: TEACHER_MEMBERSHIP,
      },
    ]);

    const examId = id("exam-1");
    await tx.insert(exams).values({
      id: examId,
      organisationId: ORG_ID,
      batchId: id("batch-8a"),
      academicSessionId: SESSION_ID,
      name: "Unit test 1",
      published: true,
    });

    const examSubjectDefs = [
      { key: "maths", max: 50, pass: 17 },
      { key: "science", max: 50, pass: 17 },
      { key: "english", max: 40, pass: 14 },
    ];
    await tx.insert(examSubjects).values(
      examSubjectDefs.map((subject) => ({
        id: id(`exam-subject-${subject.key}`),
        organisationId: ORG_ID,
        examId,
        subjectId: id(`subject-${subject.key}`),
        maxMarks: subject.max,
        passMarks: subject.pass,
      })),
    );

    const markRows = [];
    const batchA = STUDENTS.slice(0, 3);
    for (const [index, student] of batchA.entries()) {
      for (const [subjectIndex, subject] of examSubjectDefs.entries()) {
        markRows.push({
          id: id(`mark-${student.key}-${subject.key}`),
          organisationId: ORG_ID,
          examSubjectId: id(`exam-subject-${subject.key}`),
          studentId: id(`student-${student.key}`),
          marks: Math.min(subject.max, 32 + index * 4 + subjectIndex * 2),
          enteredBy: TEACHER_MEMBERSHIP,
        });
      }
    }
    await tx.insert(marks).values(markRows);

    await tx.insert(circulars).values([
      {
        id: id("circular-1"),
        organisationId: ORG_ID,
        title: "Parent-teacher meeting",
        body: "The parent-teacher meeting is on 20 December 2026 from 10:00 to 13:00. Please come with the report card.",
        audience: "all",
        createdBy: OWNER_MEMBERSHIP,
      },
      {
        id: id("circular-2"),
        organisationId: ORG_ID,
        title: "Geometry box required",
        body: "Students of Grade 8 A must bring a geometry box from Monday.",
        audience: "batch",
        batchId: id("batch-8a"),
        createdBy: TEACHER_MEMBERSHIP,
      },
    ]);

    const queryId = id("query-1");
    await tx.insert(queries).values({
      id: queryId,
      organisationId: ORG_ID,
      studentId: id("student-aarav"),
      batchId: id("batch-8a"),
      parentMembershipId: PARENT_MEMBERSHIP,
      subject: "Extra help with fractions",
      message: "Aarav is finding fractions difficult. Can he get some practice sheets?",
      status: "answered",
    });
    await tx.insert(queryReplies).values({
      id: id("query-reply-1"),
      organisationId: ORG_ID,
      queryId,
      message: "I will share a practice sheet this week and go over it in class on Thursday.",
      authorMembershipId: TEACHER_MEMBERSHIP,
    });

    await tx.insert(counters).values([
      { organisationId: ORG_ID, name: "student", value: STUDENTS.length },
      { organisationId: ORG_ID, name: "receipt-2026", value: 3 },
    ]);

    await tx.insert(auditEvents).values([
      {
        id: id("audit-1"),
        organisationId: ORG_ID,
        actorUserId: OWNER_USER,
        action: "organisation.created",
        entity: "organisation",
        entityId: ORG_ID,
        summary: "Demo institute created by the seed script.",
      },
      {
        id: id("audit-2"),
        organisationId: ORG_ID,
        actorUserId: OWNER_USER,
        action: "student.imported",
        entity: "student",
        summary: `${STUDENTS.length} students added for the demo institute.`,
      },
    ]);

  });

  console.log("[seed] Demo institute ready.");
  console.log("[seed] Sign in with:");
  console.log("       owner@eduman.local   / EdumanDemo123  (Owner / Principal)");
  console.log("       teacher@eduman.local / EdumanDemo123  (Teacher / Staff)");
  console.log("       staff@eduman.local   / EdumanDemo123  (Teacher / Staff)");
  console.log("       parent@eduman.local  / EdumanDemo123  (Parent)");
  console.log("       parent2@eduman.local / EdumanDemo123  (Parent)");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("[seed] Failed:", error);
    process.exit(1);
  });
