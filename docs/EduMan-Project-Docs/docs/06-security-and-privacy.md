# 06. Security, Privacy & Child-Data Protection

**Release mandate:** Security and privacy controls are mandatory release gates. Every protected feature requires positive and negative authorization tests.

## 1. Identity and session security
- Better Auth manages authentication, credentials and sessions.
- Use secure, HTTP-only, appropriately scoped cookies and HTTPS.
- Apply suitable password policy, email verification, session expiry and revocation.
- Require stronger authentication/MFA for privileged Owner/Principal accounts where supported by the approved configuration.
- Rate-limit sign-in, sign-up, verification, OTP and password-reset endpoints.
- Never store raw passwords or expose session secrets to client-side JavaScript.
- Email OTP and verification links must be short-lived and protected against replay.

## 2. Server-side authorization and tenant isolation
- Deny by default: every protected route declares its required permission and resource scope.
- Resolve the active organisation from the authenticated user's active membership. A client-supplied tenant header or body field is not authority.
- Every tenant-owned database read and write must be scoped to the verified organisation.
- Verify parent-student links on every child-data operation.
- Verify teacher batch/subject assignments on every teacher operation.
- Check tenant and role permissions before returning or mutating an R2 object.
- Re-check authorization inside transactions for sensitive state changes where race conditions matter.
- Use database constraints and, if correctly compatible with pooled connections, PostgreSQL RLS as defence in depth. RLS does not replace application authorization.

## 3. Database, secrets and runtime
- Keep Neon credentials, Better Auth secrets, Resend API keys and Cloudflare credentials in encrypted environment secret stores.
- Never commit real .env files or credentials.
- Use separate development, preview and production credentials/databases.
- Use least-privilege database roles.
- Validate request input server-side with explicit schemas and length, enum and range limits.
- Use parameterized SQL through Drizzle.
- Configure CORS with an explicit origin allowlist where cross-origin requests are needed.
- Apply security headers and a reviewed Content Security Policy.
- Do not log passwords, cookies, tokens, full student records or unnecessary PII.

## 4. R2 file security
- R2 buckets remain private by default.
- Generate opaque object keys; do not include student names, phone numbers or statutory identifiers.
- Enforce file size, content signature and allowed type.
- Authorize upload/download/delete against the active tenant and user's role or verified child relationship.
- Use short-lived signed access or an authenticated Worker route.
- Set safe content disposition and prevent untrusted HTML/SVG from executing in the application origin.
- Test unauthenticated, cross-tenant and unauthorized file access.

## 5. Resend and Turnstile
- Resend API keys are server-only secrets.
- Implement delivery failure handling, retry limits and quota safeguards.
- Verify Turnstile tokens server-side through Siteverify. Reject invalid, expired or reused tokens.
- Apply rate limits independently of Turnstile; a CAPTCHA is not a substitute for abuse controls.

## 6. Auditability
Create append-only audit events for sensitive actions, including attendance finalisation and edits, fee payment creation/voiding/adjustments, parent-child link changes, staff permission changes and bulk exports.

Audit records should include actor, organisation, action, target, timestamp and a safe reason/context. Avoid storing full before/after student records when a minimal change summary is sufficient. Ordinary users must not be able to edit or delete audit history.

## 7. Child-data protection and India privacy alignment
EduMan handles personal information about minors. Privacy-by-design is mandatory.
- Determine the institution's and EduMan operator's legal roles through qualified legal review and contracts.
- Design parent/guardian verification and consent workflows appropriate to applicable Indian law and rules in force at launch.
- Do not assume that an account labelled Parent alone proves legal authority or consent.
- Minimise student data collection. Make statutory identifiers optional unless an institution has a documented lawful need.
- Do not use student personal data to train external AI models.
- Do not build behavioural advertising, profiling or student ranking features.
- Provide documented workflows for access, correction, erasure/retention review and grievance handling, subject to applicable record-retention obligations.
- Publish accurate privacy notices and retention schedules before production use.
- Obtain qualified legal review of DPDP Act 2023 obligations and rules/notifications in force at launch. This document is not legal advice.

## 8. PWA and client-side data
- Cache only the application shell and static assets by default.
- Do not cache authenticated student records, fee information, report cards or private files in service-worker caches.
- Clear sensitive in-memory state on sign-out and organisation/child switching.
- Do not put tokens or sensitive data in URLs, analytics events or browser local storage.

## 9. Mandatory security tests
- Tenant A cannot read, update, delete or export Tenant B records.
- Parent cannot access an unlinked child.
- Teacher cannot access an unassigned batch or subject.
- Revoked parent links and memberships stop granting access.
- Invalid/expired sessions and Turnstile tokens are rejected.
- Unauthorized R2 object access is denied.
- Sensitive mutations create audit events.
- No secrets or student PII appear in client bundles, logs or repository history.
