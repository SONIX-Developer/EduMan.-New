import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/* ---------------------------------------------------------------------------
 * Better Auth tables. Column and property names must match Better Auth's
 * expected schema; the Drizzle adapter reads these property keys.
 * ------------------------------------------------------------------------- */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ---------------------------------------------------------------------------
 * Domain enums
 * ------------------------------------------------------------------------- */

export const roleEnum = pgEnum("role", ["owner", "teacher", "parent"]);
export const instituteKindEnum = pgEnum("institute_kind", ["tuition", "classes", "academy", "institute", "organization"]);
export const studentStatusEnum = pgEnum("student_status", ["active", "inactive", "alumni"]);
export const attendanceStatusEnum = pgEnum("attendance_status", ["present", "absent", "late", "unmarked", "holiday"]);
export const registerStatusEnum = pgEnum("register_status", ["draft", "finalised"]);
export const feeFrequencyEnum = pgEnum("fee_frequency", ["one_time", "monthly", "term", "custom"]);
export const paymentMethodEnum = pgEnum("payment_method", ["cash", "upi", "bank_transfer", "cheque"]);
export const paymentStatusEnum = pgEnum("payment_status", ["paid", "void"]);
export const contentKindEnum = pgEnum("content_kind", ["classwork", "homework"]);
export const eventTypeEnum = pgEnum("event_type", ["holiday", "event"]);
export const circularAudienceEnum = pgEnum("circular_audience", ["all", "batch"]);
export const queryStatusEnum = pgEnum("query_status", ["open", "answered", "closed"]);
export const leaveStatusEnum = pgEnum("leave_status", ["pending", "approved", "rejected"]);
export const requestStatusEnum = pgEnum("request_status", ["pending", "approved", "rejected"]);
export const invitationStatusEnum = pgEnum("invitation_status", ["pending", "accepted", "revoked", "expired"]);

/* ---------------------------------------------------------------------------
 * Tenancy
 * ------------------------------------------------------------------------- */

export const organisations = pgTable(
  "organisations",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    code: text("code").notNull(),
    address: text("address"),
    phone: text("phone"),
    email: text("email"),
    logoKey: text("logo_key"),
    kind: instituteKindEnum("kind").notNull().default("institute"),
    attendanceDefault: text("attendance_default").notNull().default("present"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("organisations_code_unique").on(t.code)],
);

export const memberships = pgTable(
  "memberships",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: roleEnum("role").notNull(),
    canManageAdmissions: boolean("can_manage_admissions").notNull().default(false),
    canRecordFees: boolean("can_record_fees").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("memberships_org_user_unique").on(t.organisationId, t.userId),
    index("memberships_org_idx").on(t.organisationId),
    index("memberships_user_idx").on(t.userId),
  ],
);

export const invitations = pgTable(
  "invitations",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: roleEnum("role").notNull(),
    studentId: text("student_id"),
    token: text("token").notNull(),
    status: invitationStatusEnum("status").notNull().default("pending"),
    invitedByMembershipId: text("invited_by_membership_id").references(() => memberships.id, {
      onDelete: "set null",
    }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("invitations_token_unique").on(t.token),
    index("invitations_org_idx").on(t.organisationId),
    index("invitations_email_idx").on(t.email),
  ],
);

/* ---------------------------------------------------------------------------
 * Academic structure
 * ------------------------------------------------------------------------- */

export const academicSessions = pgTable(
  "academic_sessions",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    isActive: boolean("is_active").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("academic_sessions_org_name_unique").on(t.organisationId, t.name),
    index("academic_sessions_org_idx").on(t.organisationId),
  ],
);

export const courses = pgTable(
  "courses",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("courses_org_idx").on(t.organisationId)],
);

export const subjects = pgTable(
  "subjects",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    code: text("code"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("subjects_org_name_unique").on(t.organisationId, t.name),
    index("subjects_org_idx").on(t.organisationId),
  ],
);

export const batches = pgTable(
  "batches",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    courseId: text("course_id").references(() => courses.id, { onDelete: "set null" }),
    academicSessionId: text("academic_session_id")
      .notNull()
      .references(() => academicSessions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    section: text("section"),
    room: text("room"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("batches_session_name_unique").on(t.organisationId, t.academicSessionId, t.name),
    index("batches_org_idx").on(t.organisationId),
  ],
);

/* ---------------------------------------------------------------------------
 * People and relationships
 * ------------------------------------------------------------------------- */

export const students = pgTable(
  "students",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    uid: text("uid").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    admissionNo: text("admission_no"),
    rollNo: text("roll_no"),
    dateOfBirth: date("date_of_birth", { mode: "string" }),
    gender: text("gender"),
    address: text("address"),
    guardianPhone: text("guardian_phone"),
    guardianEmail: text("guardian_email"),
    status: studentStatusEnum("status").notNull().default("active"),
    apaarId: text("apaar_id"),
    penId: text("pen_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("students_org_uid_unique").on(t.organisationId, t.uid),
    index("students_org_idx").on(t.organisationId),
    index("students_org_name_idx").on(t.organisationId, t.firstName, t.lastName),
  ],
);

export const enrolments = pgTable(
  "enrolments",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    batchId: text("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "cascade" }),
    academicSessionId: text("academic_session_id")
      .notNull()
      .references(() => academicSessions.id, { onDelete: "cascade" }),
    rollNo: text("roll_no"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("enrolments_unique").on(t.studentId, t.batchId, t.academicSessionId),
    index("enrolments_org_idx").on(t.organisationId),
    index("enrolments_batch_idx").on(t.batchId),
  ],
);

export const teacherAssignments = pgTable(
  "teacher_assignments",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    membershipId: text("membership_id")
      .notNull()
      .references(() => memberships.id, { onDelete: "cascade" }),
    batchId: text("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "cascade" }),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("teacher_assignments_unique").on(t.membershipId, t.batchId, t.subjectId),
    index("teacher_assignments_org_idx").on(t.organisationId),
    index("teacher_assignments_membership_idx").on(t.membershipId),
  ],
);

export const parentStudentLinks = pgTable(
  "parent_student_links",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    parentMembershipId: text("parent_membership_id")
      .notNull()
      .references(() => memberships.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("active"),
    verifiedByMembershipId: text("verified_by_membership_id").references(() => memberships.id, {
      onDelete: "set null",
    }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("parent_links_unique").on(t.parentMembershipId, t.studentId),
    index("parent_links_org_idx").on(t.organisationId),
    index("parent_links_student_idx").on(t.studentId),
  ],
);

/* ---------------------------------------------------------------------------
 * Attendance
 * ------------------------------------------------------------------------- */

export const attendanceRegisters = pgTable(
  "attendance_registers",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    batchId: text("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    status: registerStatusEnum("status").notNull().default("draft"),
    createdBy: text("created_by").references(() => memberships.id, { onDelete: "set null" }),
    finalisedBy: text("finalised_by").references(() => memberships.id, { onDelete: "set null" }),
    finalisedAt: timestamp("finalised_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("attendance_registers_unique").on(t.batchId, t.date),
    index("attendance_registers_org_idx").on(t.organisationId),
  ],
);

export const attendanceRecords = pgTable(
  "attendance_records",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    registerId: text("register_id")
      .notNull()
      .references(() => attendanceRegisters.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    status: attendanceStatusEnum("status").notNull(),
    note: text("note"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("attendance_records_unique").on(t.registerId, t.studentId),
    index("attendance_records_org_idx").on(t.organisationId),
    index("attendance_records_student_idx").on(t.studentId),
  ],
);

/* ---------------------------------------------------------------------------
 * Fees
 * ------------------------------------------------------------------------- */

export const feeStructures = pgTable(
  "fee_structures",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    academicSessionId: text("academic_session_id")
      .notNull()
      .references(() => academicSessions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    batchId: text("batch_id").references(() => batches.id, { onDelete: "set null" }),
    amountPaise: integer("amount_paise").notNull(),
    frequency: feeFrequencyEnum("frequency").notNull().default("one_time"),
    dueDay: integer("due_day"),
    description: text("description"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("fee_structures_org_idx").on(t.organisationId),
    index("fee_structures_batch_idx").on(t.batchId),
  ],
);

export const feeAccounts = pgTable(
  "fee_accounts",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    structureId: text("structure_id")
      .notNull()
      .references(() => feeStructures.id, { onDelete: "cascade" }),
    totalPaise: integer("total_paise").notNull(),
    discountPaise: integer("discount_paise").notNull().default(0),
    finePaise: integer("fine_paise").notNull().default(0),
    dueDate: date("due_date", { mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("fee_accounts_unique").on(t.studentId, t.structureId),
    index("fee_accounts_org_idx").on(t.organisationId),
    index("fee_accounts_student_idx").on(t.studentId),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    feeAccountId: text("fee_account_id").references(() => feeAccounts.id, { onDelete: "set null" }),
    amountPaise: integer("amount_paise").notNull(),
    method: paymentMethodEnum("method").notNull(),
    reference: text("reference"),
    paidAt: date("paid_at", { mode: "string" }).notNull(),
    note: text("note"),
    receiptNo: text("receipt_no").notNull(),
    status: paymentStatusEnum("status").notNull().default("paid"),
    voidReason: text("void_reason"),
    createdBy: text("created_by").references(() => memberships.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("payments_receipt_unique").on(t.organisationId, t.receiptNo),
    index("payments_org_idx").on(t.organisationId),
    index("payments_student_idx").on(t.studentId),
    index("payments_paid_at_idx").on(t.organisationId, t.paidAt),
  ],
);

/* ---------------------------------------------------------------------------
 * Timetable, content, exams, communication
 * ------------------------------------------------------------------------- */

export const timetableSlots = pgTable(
  "timetable_slots",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    batchId: text("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "cascade" }),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    teacherMembershipId: text("teacher_membership_id").references(() => memberships.id, {
      onDelete: "set null",
    }),
    dayOfWeek: integer("day_of_week").notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    room: text("room"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("timetable_slots_org_idx").on(t.organisationId),
    index("timetable_slots_batch_idx").on(t.batchId),
    index("timetable_slots_teacher_idx").on(t.teacherMembershipId),
  ],
);

export const events = pgTable(
  "events",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    date: date("date", { mode: "string" }).notNull(),
    type: eventTypeEnum("type").notNull().default("event"),
    createdBy: text("created_by").references(() => memberships.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("events_org_idx").on(t.organisationId),
    index("events_date_idx").on(t.organisationId, t.date),
  ],
);

export const classwork = pgTable(
  "classwork",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    batchId: text("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "cascade" }),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    kind: contentKindEnum("kind").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    dueDate: date("due_date", { mode: "string" }),
    postedBy: text("posted_by").references(() => memberships.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("classwork_org_idx").on(t.organisationId),
    index("classwork_batch_idx").on(t.batchId),
  ],
);

export const attachments = pgTable(
  "attachments",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    storageKey: text("storage_key").notNull(),
    classworkId: text("classwork_id").references(() => classwork.id, { onDelete: "cascade" }),
    circularId: text("circular_id"),
    createdBy: text("created_by").references(() => memberships.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("attachments_storage_key_unique").on(t.storageKey),
    index("attachments_org_idx").on(t.organisationId),
    index("attachments_classwork_idx").on(t.classworkId),
  ],
);

export const objectBlobs = pgTable("object_blobs", {
  key: text("key").primaryKey(),
  contentType: text("content_type").notNull(),
  size: integer("size").notNull(),
  data: text("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const exams = pgTable(
  "exams",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    batchId: text("batch_id")
      .notNull()
      .references(() => batches.id, { onDelete: "cascade" }),
    academicSessionId: text("academic_session_id")
      .notNull()
      .references(() => academicSessions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    published: boolean("published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("exams_org_idx").on(t.organisationId),
    index("exams_batch_idx").on(t.batchId),
  ],
);

export const examSubjects = pgTable(
  "exam_subjects",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    examId: text("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    maxMarks: integer("max_marks").notNull().default(100),
    passMarks: integer("pass_marks").notNull().default(35),
  },
  (t) => [
    uniqueIndex("exam_subjects_unique").on(t.examId, t.subjectId),
    index("exam_subjects_org_idx").on(t.organisationId),
  ],
);

export const marks = pgTable(
  "marks",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    examSubjectId: text("exam_subject_id")
      .notNull()
      .references(() => examSubjects.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    marks: integer("marks").notNull(),
    enteredBy: text("entered_by").references(() => memberships.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("marks_unique").on(t.examSubjectId, t.studentId),
    index("marks_org_idx").on(t.organisationId),
    index("marks_student_idx").on(t.studentId),
  ],
);

export const circulars = pgTable(
  "circulars",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    audience: circularAudienceEnum("audience").notNull().default("all"),
    batchId: text("batch_id").references(() => batches.id, { onDelete: "set null" }),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
    createdBy: text("created_by").references(() => memberships.id, { onDelete: "set null" }),
  },
  (t) => [
    index("circulars_org_idx").on(t.organisationId),
    index("circulars_batch_idx").on(t.batchId),
  ],
);

export const queries = pgTable(
  "queries",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    batchId: text("batch_id").references(() => batches.id, { onDelete: "set null" }),
    parentMembershipId: text("parent_membership_id")
      .notNull()
      .references(() => memberships.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    message: text("message").notNull(),
    status: queryStatusEnum("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("queries_org_idx").on(t.organisationId),
    index("queries_student_idx").on(t.studentId),
    index("queries_parent_idx").on(t.parentMembershipId),
  ],
);

export const queryReplies = pgTable(
  "query_replies",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    queryId: text("query_id")
      .notNull()
      .references(() => queries.id, { onDelete: "cascade" }),
    message: text("message").notNull(),
    authorMembershipId: text("author_membership_id").references(() => memberships.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("query_replies_org_idx").on(t.organisationId),
    index("query_replies_query_idx").on(t.queryId),
  ],
);

export const leaveRequests = pgTable(
  "leave_requests",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    membershipId: text("membership_id")
      .notNull()
      .references(() => memberships.id, { onDelete: "cascade" }),
    fromDate: date("from_date", { mode: "string" }).notNull(),
    toDate: date("to_date", { mode: "string" }).notNull(),
    reason: text("reason").notNull(),
    status: leaveStatusEnum("status").notNull().default("pending"),
    reviewedByMembershipId: text("reviewed_by_membership_id").references(() => memberships.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("leave_requests_org_idx").on(t.organisationId),
    index("leave_requests_membership_idx").on(t.membershipId),
  ],
);

export const correctionRequests = pgTable(
  "correction_requests",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    parentMembershipId: text("parent_membership_id")
      .notNull()
      .references(() => memberships.id, { onDelete: "cascade" }),
    field: text("field").notNull(),
    oldValue: text("old_value"),
    newValue: text("new_value").notNull(),
    status: requestStatusEnum("status").notNull().default("pending"),
    reviewedByMembershipId: text("reviewed_by_membership_id").references(() => memberships.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("correction_requests_org_idx").on(t.organisationId),
    index("correction_requests_student_idx").on(t.studentId),
  ],
);

export const auditEvents = pgTable(
  "audit_events",
  {
    id: text("id").primaryKey(),
    organisationId: text("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("audit_events_org_idx").on(t.organisationId),
    index("audit_events_created_idx").on(t.organisationId, t.createdAt),
  ],
);

export const counters = pgTable(
  "counters",
  {
    organisationId: text("organisation_id").notNull(),
    name: text("name").notNull(),
    value: integer("value").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.organisationId, t.name] })],
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type User = typeof user.$inferSelect;
export type Organisation = typeof organisations.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type Student = typeof students.$inferSelect;
export type Batch = typeof batches.$inferSelect;
