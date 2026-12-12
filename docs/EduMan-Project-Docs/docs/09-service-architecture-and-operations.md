# 09. Service Architecture & Operations

**Status:** Selected planning baseline  
**Cost principle:** Free-first and quota-aware; no paid upgrade or billing activation without explicit approval.

## 1. Selected services and ownership
| Concern | Selected service | What it owns | What it does not replace |
|---|---|---|---|
| Web application | Next.js + React 19 | UI, routing and application rendering | Hosting runtime |
| Application runtime | Cloudflare Workers | Server-side execution and application endpoints | PostgreSQL |
| Next adapter | OpenNext | Next.js-to-Workers adaptation | Application framework |
| Relational database | Neon PostgreSQL | Persistent structured application data | ORM or connection pooler |
| Database connectivity | Cloudflare Hyperdrive | Worker-to-Postgres connection pooling/optimization | Database storage |
| ORM and migrations | Drizzle ORM + Drizzle Kit | Typed SQL access and schema migrations | Database hosting |
| Authentication | Better Auth | Credentials, sessions and authentication flows | EduMan role/tenant authorization |
| Object storage | Cloudflare R2 | Private binary files and attachments | Relational metadata and access policy |
| Transactional email | Resend | Verification, OTP, reset and approved transactional email | Authentication/session management |
| Bot protection | Cloudflare Turnstile | Challenge and token verification for selected forms | Rate limiting or authorization |
| Source control / CI | GitHub | Source history, reviews and automated checks | Production monitoring |

No second database, identity provider or object-storage provider is planned for MVP. Do not add Supabase, Firebase, Clerk or another parallel service without an approved ADR.

## 2. Request and data flow
1. A user opens the Next.js application hosted on Workers through OpenNext.
2. Better Auth validates the session and provides the authenticated identity.
3. EduMan server code resolves the active organisation membership and role.
4. Domain authorization checks the requested resource, parent-child link or teacher assignment.
5. Drizzle executes tenant-scoped queries against Neon PostgreSQL, using Hyperdrive where the selected driver/runtime combination has been verified.
6. Private files are stored in R2. The application stores object keys and metadata in PostgreSQL.
7. Resend sends approved transactional messages from server-side code.
8. Turnstile tokens are validated by the server through Siteverify before protected public actions proceed.

The browser never receives database credentials or service API keys.

## 3. Environment separation
Maintain separate local/development, preview and production configuration.

| Configuration | Development | Preview | Production |
|---|---|---|---|
| Database | Disposable Neon branch/database | Isolated preview database/branch | Production Neon database |
| Better Auth | Separate secret and trusted origins | Preview-specific secret/origins | Production secret and exact trusted origins |
| R2 | Development bucket/prefix | Preview bucket/prefix | Production private bucket |
| Resend | Test sender and safe test recipients | Restricted test delivery | Verified sending domain and approved templates |
| Turnstile | Development keys/hostname | Preview hostname keys | Production hostname keys |
| Worker secrets | Local development secrets | Preview environment secrets | Production Worker secrets |

Never copy production student data into development or preview. Never commit secret values. Document secret names and setup steps, not their values.

## 4. Database and migration operations
- Neon PostgreSQL is the source of truth.
- Drizzle schema and migrations are version-controlled.
- Use a reviewed migration process; do not run destructive schema changes automatically against production.
- Keep development and preview data synthetic.
- Use transactions for multi-record operations and idempotency controls for retryable operations.
- Add indexes based on measured query patterns, especially tenant, organisation, student, batch and date filters.
- Use least-privilege database roles.
- Verify Hyperdrive driver compatibility and transaction/session behaviour in Phase 0.
- Define backup retention, recovery point objective (RPO) and recovery time objective (RTO) before production launch.
- A backup is not proven until a restore drill succeeds. Keep an independent recovery copy where feasible and ensure the backup process does not expose student data.

## 5. Authentication and authorization operations
Better Auth owns authentication and session lifecycle. EduMan owns authorization.
- Configure exact trusted origins and secure cookie settings.
- Use email verification and password recovery through the Resend integration.
- Configure OTP/verification expiry and resend limits.
- Rate-limit authentication and account recovery endpoints.
- Revoke sessions when accounts are disabled or sensitive access is removed, as appropriate.
- Check organisation membership and role on every protected request.
- Check parent-child links and teacher assignments for every resource access.
- Keep Platform Super Admin capabilities isolated from institution data operations and audit exceptional support access.

## 6. R2 object lifecycle
- Buckets remain private.
- Store only opaque object keys and minimal metadata in PostgreSQL.
- Use authenticated Worker routes or short-lived signed access after authorization.
- Enforce upload size, file signature and allowed type.
- Define retention/deletion behaviour for replaced and orphaned objects.
- Avoid public URLs for student records, receipts and report cards.
- Reconcile object deletion and database metadata changes safely.

## 7. Resend email operations
Required transactional categories:
1. Email verification.
2. Six-digit OTP, if enabled for the selected Better Auth flow.
3. Password reset.
4. Parent/staff invitation and account notices.
5. Approved operational notifications.

Controls:
- Verify a sending domain before production delivery.
- Keep API keys server-side.
- Use templates with minimal personal information.
- Apply resend cooldowns, per-account limits and monthly quota safeguards.
- Handle provider errors without exposing internal details.
- Do not send bulk marketing or school notices until recipient consent, authorization and communication rules are defined.

The exact free allowance can change. Check Resend's current official pricing before launch; do not design critical workflows around an assumed permanent free quota.

## 8. Turnstile operations
- Use Turnstile on selected public or abuse-prone forms.
- Validate every token server-side through Cloudflare Siteverify.
- Reject invalid, expired or reused tokens.
- Bind expected hostname/action where supported.
- Combine Turnstile with application-level rate limiting and abuse monitoring.
- Do not treat a successful challenge as proof of identity or permission.

## 9. Monitoring, analytics and background work
These are optional operational additions, not core data services.

| Capability | Candidate | Timing |
|---|---|---|
| Application error monitoring | Sentry or Cloudflare-native observability | Add before external pilot |
| External uptime checks | Better Stack or equivalent | Add before external pilot |
| Product analytics | PostHog or privacy-reviewed alternative | Defer until a defined product question exists |
| Background jobs | Cloudflare Queues | Add only when reliable asynchronous processing is required |
| Dependency/security automation | GitHub Dependabot and repository security features | Enable after reviewing repository settings |

Analytics must not collect identifiable student behaviour, sensitive academic information or unnecessary personal data. Prefer aggregated, minimised operational metrics.

## 10. CI/CD and release process
GitHub should run automated checks for pull requests and approved releases:
- Formatting, lint and TypeScript checks.
- Unit and integration tests.
- Build using the pinned Next.js/OpenNext toolchain.
- Migration validation against a disposable database.
- Dependency and secret scanning.
- Security tests for tenant isolation and RBAC.
- Preview deployment only with isolated preview resources.
- Production deployment only after explicit approval and release-gate sign-off.

Protect production secrets and avoid printing environment values in build logs.

## 11. Cost and quota guardrails
- Review current official free-tier limits before launch and regularly thereafter.
- Monitor database compute/storage, R2 storage/operations, Worker requests/CPU and email usage.
- Add application-level limits for bulk imports, exports, email sends and file uploads.
- Fail safely when quotas are reached; do not silently trigger paid usage.
- Keep a service inventory recording account owner, environment, secret name, quota and recovery procedure.
- No billing activation, paid plan upgrade or paid third-party integration without explicit approval.

## 12. Launch checklist
- [ ] OpenNext Worker build and runtime compatibility verified.
- [ ] Neon connection through Hyperdrive verified.
- [ ] Drizzle migrations and restore process verified.
- [ ] Better Auth email/session flows verified.
- [ ] R2 private access and cross-tenant denial tests pass.
- [ ] Resend production sender/domain verified.
- [ ] Turnstile Siteverify tested server-side.
- [ ] Rate limits and quota safeguards tested.
- [ ] Error monitoring and uptime checks configured.
- [ ] Backup/restore drill completed and RPO/RTO documented.
- [ ] Privacy notice, consent and retention workflows reviewed.
- [ ] Tenant isolation and role-boundary tests pass.
- [ ] Production deployment explicitly approved.
