# 06. Security, Privacy & Child-Data Protection

**Release Mandate:** Security and privacy controls are mandatory release gates. No feature is marked complete without positive and negative authorization tests.

---

## 1. Authentication & Session Security

- **Identity Provider:** Firebase Authentication handles credential storage, password hashing and password recovery. EduMan never stores raw passwords.
- **Stateless Token Verification:** Every API request to Cloudflare Workers must include `Authorization: Bearer <Firebase_ID_Token>`. The Worker verifies JWT signature (against Google's public JWKS keys), `iss`, `aud`, `exp`, and `iat` before processing.
- **Privileged Account Hygiene:** Enforce strong password policies, rate-limit authentication/invitation endpoints, and support MFA for `Owner/Principal` accounts.
- **Session Lifecycle:** Short-lived ID tokens (1 hour) refreshed via Firebase SDK; revoking a user's `organisationMembership` immediately blocks API access on the next request.

---

## 2. Authorization & Tenant Isolation

- **Deny-by-Default RBAC:** Every Worker route declares required role(s) and resource predicates. Unmapped routes return `403 Forbidden`.
- **Cross-Tenant Boundary Enforcement:**
  - Layer 1 (API): Worker derives `organisationId` from verified `organisationMemberships` and injects it into all reads/writes.
  - Layer 2 (Database): Firestore Security Rules independently enforce `resource.data.organisationId == request.auth.token.orgId` (or deny direct client writes entirely, routing all mutations through Workers).
  - Layer 3 (Storage): Bucket objects are private (`publicAccessPrevention`); downloads require an authorized Worker check.
- **Input Validation & Injection Defence:** Strict schema validation (e.g., Zod) at every Worker endpoint checking types, lengths, enums and ownership invariants. React auto-escaping + strict Content-Security-Policy (CSP) prevent XSS.
- **CORS & Secrets:** Explicit origin allowlist for the EduMan frontend domain; all API keys and service credentials stored exclusively in encrypted Cloudflare Worker Secrets.

---

## 3. Auditability & File Security

- **Immutable Audit Trail (`auditLogs`):** Mandatory logging for:
  - Post-finalisation attendance edits
  - Fee payment creation, voiding or discount/fine changes
  - Parent-student link creation, modification or revocation
  - Staff role/permission changes and bulk data exports
- **Safe File Handling:** Enforce max file size (e.g., 10 MB), MIME-type allowlist (`PDF`, `PNG`, `JPEG`, `WEBP`), server-generated UUID object keys and `Content-Disposition` headers to prevent stored XSS.

---

## 4. Child-Data Protection & Indian Privacy Compliance (DPDP Act, 2023)

Because EduMan processes educational and personal records of minors, privacy-by-design is mandatory:

1. **Applicable Indian Legal Alignment (Digital Personal Data Protection Act, 2023):**
   - **Data Fiduciary / Processor Clarity:** Educational institutions act as Data Fiduciaries for their student records; EduMan operates as a Data Processor enforcing strict tenant isolation and contractual purpose limitation. *(Note: Obtain formal legal review prior to commercial launch.)*
   - **Verifiable Parental Consent & Account Model:** Because children under 18 require verifiable parental consent under Section 9 of the DPDP Act, EduMan grants account access exclusively to verified Parents/Guardians in v1 and excludes direct child logins.
   - **No Behavioural Tracking or Profiling:** EduMan prohibits tracking, behavioural monitoring, targeted advertising or profiling of children.
2. **Data Minimisation:** Collect only operational student fields required by the institution. Sensitive identifiers (e.g., APAAR ID, PEN, blood group) are optional and visibility-restricted.
3. **Data Principal Rights Workflows:** Provide documented institute workflows for parents to:
   - **Access** their linked child's personal data summary
   - **Request Correction** of inaccurate student/parent details
   - **Request Erasure / Retention Expiry** subject to statutory school record-keeping obligations
   - **Grievance Redressal** via published institute and platform contact channels
4. **Safety Defaults:**
   - Zero public student directories or public profile URLs.
   - Zero public file links for student documents or report cards.
   - **Responsible AI Guardrails:** Student PII is never used to train external AI models; AI cannot rank students, infer sensitive traits or send messages without explicit human review.
