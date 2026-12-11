# 07. Development Roadmap & Quality Gates

**Delivery Approach:** Incremental, verification-gated phases. Do not start application coding until Phase 0 architectural checks are signed off.

---

## 1. Phased Implementation Plan

| Phase | Focus Area | Key Deliverables | Exit / Acceptance Criteria |
|---|---|---|---|
| **Phase 0** | **Architecture Proof & Setup** | Verify Firebase JWT verification in Cloudflare Workers, Firestore REST/SDK compatibility, storage choice (R2 vs. Firebase Storage) and free-tier quota guardrails. | Signed-off ADR (Architecture Decision Record) + passing technical spike script. |
| **Phase 1** | **Foundation & Design System** | Vite + React + TypeScript scaffold, EduMan brand tokens (`#204E72`, `#3F6038`, light & carbon-black dark modes), official logos, responsive shell and PWA manifest. | Clean build, lint, type-check, PWA installability check and WCAG contrast verification. |
| **Phase 2** | **Identity & Workspace Onboarding** | Firebase Auth integration, user profile creation, Institute/Branch creation (`organisationCode`), academic session setup and Workspace Switcher. | Verified sign-up/sign-in, server-side JWT rejection of invalid/expired tokens. |
| **Phase 3** | **RBAC, Tenant Core & Audit Engine** | `organisationMemberships`, 3-role RBAC middleware (`Owner/Principal`, `Teacher/Staff`, `Parent`), Firestore rules and `auditLogs` writer. | **100% pass on automated negative cross-tenant read/write tests.** |
| **Phase 4** | **People, Batches & Attendance** | Student directory + CSV import, Staff & Batch assignment, verified Parent-Student linking, Multi-Child Switcher and Teacher-reviewed Attendance workflow. | Unreviewed attendance cannot finalise; post-finalisation edits create audit logs; multi-child switcher isolates data accurately. |
| **Phase 5** | **Fees, Timetable, Homework & Exams** | External fee structures/payments/receipts, weekly timetable, events, classwork/homework posts, study materials and exam marks/publication. | Partial payment & balance math verified; reminders stop at zero due; unpublished marks hidden from parents. |
| **Phase 6** | **Communication, Reports & AI Drafts** | Circulars, announcements, parent-teacher queries, role-scoped CSV/PDF exports and human-gated AI notice drafting. | Human approval enforced before any send; Resend daily/monthly quota caps tested. |
| **Phase 7** | **Hardening, Privacy & Launch Readiness** | End-to-end security review, rate limiting, dependency/secret scans, backup/restore drill, DPDP privacy notice/workflows and production Workers deploy. | All 10 Release Gates below signed off with dated test evidence. |

---

## 2. Testing Strategy

1. **Unit Tests:** Fee balance/instalment calculations, attendance state machine transitions, permission predicate helpers and input validation schemas.
2. **Integration & Security Tests (Mandatory):**
   - Cross-tenant isolation suite (Tenant A token attempting to read/update/delete Tenant B students, attendance, fees or files).
   - Role boundary suite (`Parent` attempting staff mutations; `Teacher` accessing unassigned batch; `Parent` querying unlinked `studentId`).
3. **End-to-End (E2E) Workflow Tests:**
   - Owner creates institute → adds batch → enrols 2 siblings → links 1 parent → Teacher marks & finalises attendance → Owner records partial fee payment → Parent logs in, views Child 1, switches to Child 2, and downloads receipt.

---

## 3. Mandatory Release Acceptance Gates

| Gate | Required Verification Evidence |
|---|---|
| **1. Tenant Isolation** | Automated cross-tenant API + Firestore rule denial tests pass with zero leaks. |
| **2. RBAC & Multi-Child Scope** | Positive & negative tests pass for all 3 roles and parent-student link revocation. |
| **3. Attendance Integrity** | Automated test confirms draft register cannot appear as finalised to parents without explicit teacher confirmation. |
| **4. Fee Ledger Accuracy** | Tests verify partial payments, discounts, fines, balance calculation, receipt generation and reminder stop at zero balance. |
| **5. File Access Control** | Unauthenticated or cross-tenant file download requests return `403/404`; invalid file types/sizes rejected. |
| **6. Input & Secret Hygiene** | CI secret scan clean; zero secrets in frontend bundle; strict schema validation on all endpoints. |
| **7. Cost & Quota Kill Switches** | Rate limits and email/AI quota caps tested; fails safely without triggering paid overages. |
| **8. Privacy & DPDP Controls** | Privacy notice, parent consent flow, correction request workflow and data retention rules documented and active. |
| **9. Backup & Recovery** | Firestore export/backup schedule configured and a test restore verified. |
| **10. Responsive & PWA UX** | Verified on mobile (`360px`) and desktop (`1440px`) in Light and Carbon-Black Dark modes. |
