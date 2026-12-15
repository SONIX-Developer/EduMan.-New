# EduMan — Manage Every Student

EduMan is a multi-tenant education management platform for schools, coaching centres, tuition classes, academies and training institutes. Owners, teachers and parents share one calm workspace with server-enforced role scoping and institute isolation.

The application is implemented in this repository. Canonical product and architecture documents remain in [`docs/EduMan-Project-Docs`](docs/EduMan-Project-Docs/README.md); implementation-specific notes are in [`docs/EduMan-Project-Docs/docs/10-implementation-notes.md`](docs/EduMan-Project-Docs/docs/10-implementation-notes.md).

## What works

- **Accounts and onboarding** — email/password sign-up, sign-in, password reset, email verification (optional), institute creation with an academic session, staff and parent invitations.
- **Students** — searchable roster, profiles, enrolment, CSV import, correction requests and review.
- **Staff** — team list, invitations, delegated admissions/fee permissions, leave requests and owner review.
- **Batches and subjects** — batch creation, subjects, rosters and teacher/subject assignments.
- **Attendance** — draft registers, present/unmarked institute default, finalisation, audited edits with a reason, parent calendar.
- **Fees** — structures, assignments, ledger, cash/UPI/bank/cheque payments, adjustments, void with audit, printable receipts, money stored as integer paise.
- **Academics** — weekly timetable, holidays/events, classwork/homework with private attachments, exams, marks and published parent results.
- **Communication** — circulars for the institute or one batch, parent queries with threaded replies, search.
- **Reports** — fee collection, attendance, roster, exam and staff CSV exports; owner audit trail.
- **Settings** — institute profile and logo, attendance default, staff leave, account details.

## Local development

Prerequisites: Node.js 20+ and npm. The repo includes an embedded PostgreSQL for local development, so no system Postgres is required.

```bash
cp .env.example .env.local
# Set BETTER_AUTH_SECRET in .env.local:
# openssl rand -base64 32

npm install

# Terminal 1 — start the local database
npm run db:local

# Terminal 2 — create tables and demo data
npm run db:migrate
npm run db:seed

npm run dev
```

Open `http://localhost:3000`.

The development auth base URL is inferred from the request, so preview hostnames work without rebuilding public env vars. In production set `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` to the public origin.

### Local demo accounts

`npm run db:seed` creates one demo institute (`SEED8A`) with students, attendance, fees, timetable, homework, an exam, circulars and a parent query.

| Role | Email | Password |
| --- | --- | --- |
| Owner / Principal | `owner@eduman.local` | `EdumanDemo123` |
| Teacher | `teacher@eduman.local` | `EdumanDemo123` |
| Staff (second teacher) | `staff@eduman.local` | `EdumanDemo123` |
| Parent | `parent@eduman.local` | `EdumanDemo123` |
| Parent (second family) | `parent2@eduman.local` | `EdumanDemo123` |

These credentials are local test data only. The seed script refuses to run when `NODE_ENV=production` unless `SEED_ALLOW=true` is set for a disposable environment.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Next.js development server |
| `npm run build` | Production Next.js build |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint (Next.js core web vitals) |
| `npm test` | Vitest unit tests |
| `npm run db:local` | Embedded PostgreSQL on port 5432 |
| `npm run db:generate` | Generate Drizzle migrations |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Seed the local demo institute |
| `npm run cf:build` | OpenNext Cloudflare build |
| `npm run cf:preview` | OpenNext preview |

## Security model

- Every query is filtered by the authenticated organisation. Parent access requires an active verified link to the child; teacher access requires an assignment to the batch/subject.
- Only the Owner / Principal can manage staff, links, audit and institute-wide settings. Delegated permissions are limited to admissions and fee recording.
- Better Auth sessions are verified on every request. Sign-in and sign-up use Cloudflare Turnstile when configured, database-backed rate limits and a minimum password policy.
- Sensitive actions are written to an append-only audit trail.
- Private files are served through `/api/files/:id` after the same role checks. Local development stores files in PostgreSQL; production uses the R2 binding or the R2 S3 API.
- CSV exports and printed receipts contain personal data; access is role-checked and the UI warns staff to store exports securely.

## Deployment

The code is ready for Cloudflare Workers with OpenNext, Neon PostgreSQL (Hyperdrive) and R2. No deployment is performed by this repository.

Before deploying:

1. Create the Neon database and set `DATABASE_URL` (or the `HYPERDRIVE` binding) plus the real Hyperdrive ID in `wrangler.jsonc`.
2. Create the private R2 bucket from `wrangler.jsonc`, or set the `R2_*` S3 variables.
3. Add `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, `RESEND_API_KEY`, `RESEND_FROM`, Turnstile keys and R2 secrets with `wrangler secret put` (never commit them).
4. Run migrations against the production database with `npm run db:migrate`.
5. Build and deploy with `npm run cf:build` and the OpenNext/Wrangler deploy command after approval.

Never commit real student records, credentials or production exports.

## Limitations

- No online payment gateway; fees are recorded manually.
- Receipts print through the browser, not generated PDFs.
- Search uses case-insensitive matching, not a dedicated search index.
- Notifications are email-only (Resend); there is no SMS, WhatsApp or push channel.
- Email verification and Turnstile are skipped locally when their keys are empty.
- Multi-branch grouping beyond an institute workspace is not implemented.
- Legal/privacy text is planning guidance and needs qualified review before commercial launch.
