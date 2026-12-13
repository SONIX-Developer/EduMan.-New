# 10 — Implementation notes

**Status:** Implemented, December 2026
**Scope:** Notes that describe how the canonical plan was built. Product requirements remain in documents 01–09.

## Runtime and stack

| Layer | Implementation |
| --- | --- |
| Framework | Next.js 15.5 App Router, React 19, TypeScript |
| Styling | Tailwind CSS 3.4 with CSS-variable brand tokens and a light/dark theme |
| Database | PostgreSQL 19. Local: embedded PostgreSQL. Production: Neon via `DATABASE_URL` or the Cloudflare `HYPERDRIVE` binding with `pg` |
| ORM | Drizzle ORM and Drizzle Kit |
| Auth | Better Auth 1.7 with the Drizzle adapter |
| Files | Cloudflare R2 binding → R2 S3 API (`aws4fetch`) → PostgreSQL base64 fallback for local development |
| Email | Resend; without a key, invitation and reset links are logged in development |
| Bot protection | Cloudflare Turnstile on sign-in and sign-up when keys are configured |
| Deployment target | Cloudflare Workers with OpenNext |

## Data model

`src/lib/db/schema.ts` defines the tenant-aware schema:

- Better Auth tables: `user`, `session`, `account`, `verification`.
- Tenancy: `organisations`, `memberships`, `invitations`.
- Academics: `academic_sessions`, `courses`, `subjects`, `batches`, `enrolments`, `teacher_assignments`.
- People: `students`, `parent_student_links`, `correction_requests`.
- Attendance: `attendance_registers`, `attendance_records`.
- Fees: `fee_structures`, `fee_accounts`, `payments`.
- Content: `timetable_slots`, `events`, `classwork`, `exams`, `exam_subjects`, `marks`, `circulars`, `queries`, `query_replies`, `attachments`.
- Operations: `leave_requests`, `audit_events`, `counters`, `rate_limits`, `app_settings`, `object_blobs`.

Money is always stored as integer paise. Receipt numbers and student UIDs use per-institute counters. Attendance supports `unmarked` so an institute can choose a present-by-default or unmarked-by-default register; finalisation requires every student to be marked.

## Access control

- `requireContext()` resolves the signed-in user, active membership, organisation and linked children.
- `requireRole()` and `requireOwner()` guard pages and actions.
- `src/lib/access.ts` contains reusable checks for teacher batch/subject assignments, teacher rosters, parent-child links and batch ownership.
- Every read and write includes `organisationId`. Parent pages use the active child cookie and re-check the link on every request.
- Only finalised attendance registers are shown to parents.
- Exam results are hidden from parents until the Owner publishes the exam.
- Private files are checked against classwork batch, circular audience, institute logo or ownership before bytes are returned.

## Auth and abuse controls

- `src/lib/auth.ts` configures Better Auth with a database-backed rate limiter in `hooks.before`.
- Turnstile tokens arrive through the `x-turnstile-token` header.
- Password policy: 8–128 characters with at least one letter and one number.
- Email verification is optional locally (`REQUIRE_EMAIL_VERIFICATION`).
- The browser client uses the current origin. Production must set `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL`.
- Development trusted origins are derived from the request; production only trusts the configured URLs.

## Routes

| Area | Routes |
| --- | --- |
| Public | `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, `/privacy` |
| Onboarding | `/onboarding`, `/invite/[token]` |
| Workspace | `/dashboard`, `/search`, `/settings` |
| Students | `/students`, `/students/new`, `/students/[id]`, `/students/import` |
| Staff and batches | `/staff`, `/batches`, `/batches/[id]` |
| Attendance | `/attendance`, `/attendance/[batchId]` |
| Fees | `/fees`, `/fees/structures`, `/fees/record`, `/fees/student/[id]`, `/fees/receipt/[id]` |
| Academics | `/timetable`, `/homework`, `/exams`, `/exams/[id]` |
| Communication | `/circulars`, `/queries`, `/queries/[id]` |
| Owner tools | `/reports`, `/audit` |
| Parent | `/children` (plus parent views of attendance, fees, exams, timetable, homework, circulars and queries) |
| APIs | `/api/auth/[...all]`, `/api/health`, `/api/files/[id]`, `/api/reports/[kind]` |

## Local setup and tests

```bash
npm install
npm run db:local        # terminal 1
npm run db:migrate
npm run db:seed
npm run dev             # terminal 2
```

Checks used for this implementation:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Unit tests cover money parsing/formatting/words, fee balance, role permissions and CSV/date formatting.

## Intentional limitations

- Manual fee recording only; no payment gateway.
- Browser print for receipts; no PDF service.
- `ILIKE` search rather than a search index.
- Email-only notifications.
- No multi-branch grouping beyond separate institute workspaces.
- Local files use PostgreSQL; production should use R2.
- The seed institute and credentials are local test data and must never be loaded into production.
