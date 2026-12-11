# 08. AI Agent Engineering Instructions

**Audience:** AI coding agents and human engineers building the EduMan codebase.  
**Status:** Binding implementation rules.

---

## 1. Non-Negotiable Project Rules

1. **Preserve Confirmed Decisions:**
   - Product name: **EduMan.** | Tagline: **Manage Every Student.**
   - Target users: Schools, coaching centres, tuition classes, academies, training institutes and multi-branch organisations.
   - Roles: Exactly three operational roles (`Owner/Principal`, `Teacher/Staff`, `Parent`) plus isolated Platform Super Admin boundary.
   - Student access: **No independent student login** in v1; parents manage linked children with a **multi-child switcher**.
   - Platform: Responsive Web App + PWA.
2. **Original Implementation Only:**
   - Do **not** copy any source code, proprietary assets, UI strings or private implementation details from EduSprint Pro or any third-party proprietary ERP. All code, schemas and UI components must be written cleanly from scratch for EduMan.
3. **Preserve Brand Identity:**
   - Use the supplied `assets/eduman-logo-full.png` and `assets/eduman-logo-symbol.png` without redesigning them.
   - Strictly follow the EduMan palette (`#204E72`, `#0E324D`, `#B3CCE0`, `#3F6038`, `#B0C9AB`, and carbon-black dark surfaces `#121417`/`#1A1D21`).
4. **Do Not Invent Excluded Scope:**
   - Do **not** build payment gateways, automated WhatsApp integrations, student logins, student homework uploads, payroll, expense ledgers, library/transport modules or certificate generators unless explicitly approved in an updated PRD.
5. **Respect Undecided Items:**
   - Do **not** hardcode subscription pricing tiers or paid paywalls while pricing remains undecided.

---

## 2. Technical & Security Constraints

- **Server-Side Authority:** Never trust `organisationId`, `role`, `userId` or `studentId` from client request bodies without verifying the Firebase ID token and querying `organisationMemberships` / `parentStudentLinks` inside Cloudflare Workers.
- **Workers Runtime Compatibility:** Do not import Node-only `firebase-admin` APIs into Cloudflare Workers; use Web Crypto JWT verification and Firestore REST/Workers-compatible APIs verified in Phase 0.
- **No Mock Data as Done:** Never leave hardcoded mock arrays in production components or mark a feature complete without real Firestore persistence and passing tests.
- **Free-First Billing Guardrail:** Never enable paid cloud services (such as Firebase Blaze Storage, paid SMS or paid AI endpoints) or attach billing credentials without explicit project owner approval.
- **Safe Logging:** Never log JWT tokens, passwords, full student records or PII to console/observability logs.

---

## 3. Workflow & Quality Standards for AI Builders

1. **Step-by-Step Execution:** Build incrementally following `07-development-roadmap.md` (Phase 0 → Phase 7). Do not attempt to generate the entire application in a single unstructured pass.
2. **Every PR / Task Must Include:**
   - Input validation schema (server-side)
   - Tenant & role authorization check
   - Audit log call (for sensitive state mutations)
   - Empty, loading and error UI states
   - At least one positive test and one negative authorization/validation test
3. **Honest Status Reporting:** Use strict status labels (`Not Started`, `In Progress`, `Implemented`, `Tested`, `Needs Attention`). Never label a security or privacy control `Tested` without dated test execution evidence.
