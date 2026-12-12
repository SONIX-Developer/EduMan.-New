# 01. Product Blueprint — EduMan.

**Tagline:** Manage Every Student  
**Category:** Multi-tenant Education Management SaaS (Web & PWA)

## 1. Product vision
EduMan is a secure education operations platform for non-technical administrators, teachers and parents. It replaces paper registers, manual fee ledgers, disconnected spreadsheets and fragmented communication with structured, auditable workflows.

### Core principles
1. Simple everyday workflows.
2. Reliable persistence and explicit action states.
3. Privacy through strict institute-level tenant isolation.
4. Affordable, free-first infrastructure with visible quota controls.
5. Auditability for sensitive operations.
6. Honest status reporting backed by test evidence.

## 2. Target institutions
| Institution | Primary needs |
|---|---|
| Schools (K–12) | Classes, attendance, fees, circulars, report cards and parent access |
| Coaching centres and tuition classes | Batch schedules, attendance, instalments and study materials |
| Academies and training institutes | Course/batch enrolments, timetables and receipts |
| Multi-branch organisations | Separate workspaces and branch switching |

## 3. Core functional modules
1. Institute, branch and academic-session setup.
2. Student management.
3. Verified parent/guardian linking and multi-child switching.
4. Staff management and assignments.
5. Courses, subjects, classes, sections and batches.
6. Attendance with review, finalisation and audit history.
7. Fee structures, external payment recording and receipts.
8. Timetable, events and calendar.
9. Classwork, homework, study materials and exams.
10. Communication, reports and optional human-reviewed AI drafting.

## 4. v1 scope boundaries
| Included | Excluded unless separately approved |
|---|---|
| Three operational roles: Owner/Principal, Teacher/Staff, Parent | Independent student logins |
| Multi-institute and multi-branch workspaces | Online payment gateway or custody of funds |
| Parent access to verified linked children | Student homework submissions |
| Attendance with review and audit | Automated WhatsApp sending |
| External fee tracking and receipts | Payroll and expense accounting |
| Timetable, circulars, homework and results | Library, transport, hostel and inventory |
| Responsive web application and PWA | Unreviewed AI actions |

## 5. Reference study
EduSprint Pro was reviewed only as a functional reference for parent-facing expectations. EduMan must implement original screens, data structures and workflows. The recording showed parent/student portal flows; it did not establish the reference product's backend design or staff/admin workflows.

## 6. Confirmed technical baseline
- Next.js + React 19 + TypeScript
- Cloudflare Workers with OpenNext
- Neon PostgreSQL with Hyperdrive connectivity
- Drizzle ORM and migrations
- Better Auth
- Cloudflare R2 private object storage
- Resend transactional email
- Cloudflare Turnstile
- GitHub source control and CI

See [05 — Technical Architecture](05-technical-architecture.md) and [09 — Service Architecture & Operations](09-service-architecture-and-operations.md). Do not substitute Firebase/Firestore, Supabase, Clerk or another provider without an explicit architecture decision.

## 7. Open decisions
1. Subscription pricing, institution limits and billing cadence.
2. Final sub-role permission granularity for delegated staff.
3. Which statutory student identifiers are optional or institution-configurable.
4. Production backup retention, recovery objectives and independent backup destination.
5. Final domain and production email-sending domain.
6. Additional background-processing or analytics requirements after workload evidence exists.

Core database, authentication, storage, email, bot-protection and runtime providers are selected; they are not open provider choices.
