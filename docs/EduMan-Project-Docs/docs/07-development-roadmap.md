# 07. Development Roadmap & Quality Gates

**Delivery approach:** Incremental, verification-gated phases. Do not build the full application in one unstructured pass.

## 1. Phased implementation
| Phase | Focus | Deliverables and exit criteria |
|---|---|---|
| 0 | Architecture proof and setup | Verify Next.js + React 19 + OpenNext on Workers; Neon connectivity through Hyperdrive; Drizzle migrations; Better Auth sessions; R2 private upload/download; Resend email; Turnstile Siteverify. Record an ADR and compatibility evidence. |
| 1 | Foundation and design system | Next.js/TypeScript scaffold, EduMan tokens and logos, responsive shell, navigation and PWA shell. Build, lint, type-check and accessibility checks pass. |
| 2 | Identity and workspace onboarding | Better Auth sign-up/sign-in/session flows, email verification, organisation creation, memberships and academic-session setup. Invalid sessions are rejected. |
| 3 | RBAC, tenant core and audit | Server-side permission middleware, organisation scoping, parent-child links, teacher assignments and append-only audit events. Negative cross-tenant tests pass. |
| 4 | People, batches and attendance | Student directory/import, staff and batch assignments, verified parent linking, multi-child switcher and reviewed attendance workflow. |
| 5 | Fees, timetable, homework and exams | Fee ledger and receipts, timetable, events, classwork/homework, study materials, exams and result publication. |
| 6 | Communication, reports and notifications | Circulars, announcements, parent-teacher queries, role-scoped exports, Resend notifications and human-reviewed AI drafts. |
| 7 | Hardening and launch readiness | Security review, rate limits, backup/restore drill, privacy workflows, monitoring, dependency/secret scans, production configuration and approved deployment. |

## 2. Mandatory technical spike (Phase 0)
Verify these integrations with a small, disposable test environment before building product features:
1. OpenNext build and Worker runtime compatibility for the selected Next.js version.
2. Neon PostgreSQL connectivity from Workers through Hyperdrive using a supported driver.
3. Drizzle schema, migration and transaction behaviour.
4. Better Auth session creation, cookie handling and protected server routes.
5. R2 private upload/download with tenant-aware authorization.
6. Resend delivery for verification, OTP and password-reset templates.
7. Turnstile token validation through server-side Siteverify.
8. Environment-specific secrets and local/preview/production configuration.

Do not place real student data in the spike.

## 3. Testing strategy
- Unit tests: fee calculations, attendance transitions, permission predicates and validation schemas.
- Integration tests: database constraints, transactions, Better Auth sessions, R2 access and email failure handling.
- Security tests: cross-tenant access, parent-child relationship checks, teacher assignments, revoked memberships and unauthorized file access.
- End-to-end tests: Owner creates institute and batch; links a parent to siblings; teacher finalises attendance; owner records a partial payment; parent views linked children and permitted records.
- Operational tests: backup restoration, rate-limit behaviour, email quota handling and monitoring alerts.

## 4. Mandatory release gates
1. Tenant isolation tests pass.
2. RBAC and multi-child scope tests pass.
3. Attendance finalisation and audit integrity verified.
4. Fee calculations and receipt generation verified.
5. R2 file authorization and validation verified.
6. Secret scanning and client-bundle checks clean.
7. Rate limits and email quota safeguards tested.
8. Privacy notices, consent and data-rights workflows reviewed.
9. Backup schedule and restore drill completed.
10. Responsive and PWA behaviour tested on mobile and desktop.
11. Error monitoring and uptime alerts configured.
12. Production deployment explicitly approved.

A release gate is not complete merely because a document says it is complete. Record dated test evidence and mark unverified items as Not Started, In Progress or Needs Attention.
