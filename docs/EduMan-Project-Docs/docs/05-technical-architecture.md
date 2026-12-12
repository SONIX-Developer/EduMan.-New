# 05. Technical Architecture

**Architecture style:** Next.js application on Cloudflare Workers, backed by relational PostgreSQL.  
**Runtime adapter:** OpenNext for Cloudflare.  
**Authority boundary:** Authentication, authorization, tenant scoping and privileged mutations are enforced server-side.

## 1. Selected technology stack
| Layer | Selected service | Responsibility |
|---|---|---|
| Application | Next.js + React 19 + TypeScript | Responsive web application and PWA |
| Styling | Tailwind CSS | Design tokens and responsive UI |
| Runtime / hosting | Cloudflare Workers | Server-side Next.js runtime and application endpoints |
| Next.js adapter | OpenNext for Cloudflare | Builds and adapts Next.js for Workers |
| Database | Neon PostgreSQL | Relational system of record |
| Database connectivity | Cloudflare Hyperdrive | Worker-to-Postgres connection pooling and optimization |
| ORM / migrations | Drizzle ORM + Drizzle Kit | Typed queries, schema definitions and versioned migrations |
| Authentication | Better Auth | Credentials, sessions, account lifecycle and auth flows |
| Object storage | Cloudflare R2 | Private files and attachments |
| Transactional email | Resend | Verification, OTP, password reset and approved messages |
| Bot protection | Cloudflare Turnstile | Public form abuse protection with server-side Siteverify |
| Source control / CI | GitHub | Version control, reviews and automated checks |

Do not add Supabase, Firebase Authentication, Firestore or Clerk alongside the selected services. A provider change requires a documented Architecture Decision Record (ADR) and explicit approval.

## 2. Logical request architecture
Browser / PWA → Cloudflare Workers + OpenNext → Better Auth session → server-side organisation/role/resource authorization → Drizzle → Hyperdrive → Neon PostgreSQL.

The Worker application also accesses private R2 objects, sends transactional email through Resend, and validates Turnstile tokens through Siteverify. The browser never receives privileged database credentials or service secrets.

## 3. Database and data model
PostgreSQL is the source of truth. Use relational constraints, foreign keys, indexes and transactions for school, user, membership, academic, attendance, fee and communication records.

Core entities are expected to include:
- Users and Better Auth identity/session tables.
- Organisations, branches and organisation memberships.
- Academic sessions, courses, batches, subjects and enrolments.
- Students, staff and verified parent-student links.
- Attendance registers and attendance records.
- Fee structures, student fee accounts, payments and receipts.
- Timetable slots, events, classwork, homework and attachments.
- Exams, marks and published results.
- Circulars, queries, notifications and append-only audit events.

Every tenant-owned record must carry an organisation key or be reachable through a relation checked against the active tenant. Use composite uniqueness and foreign-key constraints where appropriate to prevent cross-tenant relationships.

### Database access rules
- Use Drizzle for application queries and Drizzle Kit for versioned migrations.
- Keep migrations in source control and apply them through a reviewed process.
- Use parameterized queries and server-side schema validation.
- Use transactions for multi-record operations such as fee adjustments, attendance finalisation and parent-link changes.
- Consider PostgreSQL Row-Level Security as defence in depth only after validating pooled connection/session-context behaviour. Application authorization and tenant-scoped queries remain mandatory.
- Never expose Neon credentials or database admin credentials to the browser.

## 4. Authentication and authorization
Better Auth handles authentication and session lifecycle. It does not replace EduMan's domain authorization.

For every protected operation, the server verifies:
1. The session is valid and the account is active.
2. The user has an active membership in the selected organisation.
3. The role and delegated permission allow the operation.
4. The target resource belongs to that organisation.
5. A parent has an active verified link to the requested child, or a teacher has the relevant batch/subject assignment.

Never trust a client-supplied organisationId, role, userId or studentId without resolving and validating the relationship server-side.

## 5. Object storage
Use Cloudflare R2 for private objects such as institute logos, circular attachments, study materials, profile images and generated receipts.
- Keep buckets private; do not enable public listing or public student-document URLs.
- Store object keys and metadata in PostgreSQL, not file bytes.
- Use server-generated object keys and enforce size/type limits.
- Authorize every upload, download, replacement and deletion.
- Use short-lived signed access or authenticated Worker proxying after checking tenant and role permissions.
- Validate file content and MIME type; never trust a filename or browser-provided content type alone.
- Avoid personal data in object keys.

## 6. Email and bot protection
Resend is the transactional email provider. Better Auth email flows should call a controlled server-side email adapter for verification, OTP and password reset messages. Add school invitations and approved operational notices only when those workflows are implemented.

Cloudflare Turnstile protects selected public forms. The server must call Siteverify and reject missing, invalid, expired or replayed tokens. A client-side widget alone is not protection.

## 7. Runtime and deployment
- Deploy Next.js to Cloudflare Workers using the OpenNext adapter.
- Keep Worker bindings and secrets environment-specific.
- Use Hyperdrive for Neon connectivity where compatible with the selected driver and runtime.
- Verify OpenNext, Better Auth, Drizzle and database-driver compatibility in a technical spike before feature implementation.
- Do not switch to Vinext or another adapter without an explicit ADR and approval.
- Do not deploy or alter production resources without approval.

## 8. Background work and optional services
Cloudflare Queues may be introduced when reliable asynchronous processing is required for bulk email, report generation or retryable workloads. It is not a mandatory MVP dependency.

Sentry may be used for application error monitoring. Better Stack or an equivalent service may be used for external uptime checks. PostHog or product analytics should be deferred until there is a justified product question and a privacy-reviewed event plan. Never collect identifiable student activity for behavioural profiling.

## 9. Architecture invariants
- PostgreSQL remains the source of truth.
- Tenant isolation and role checks happen on the server for every request.
- Sensitive student files remain private.
- No secrets in client bundles, logs or repository files.
- No direct student accounts in v1.
- No production claim is marked tested without dated evidence.
