# 03. Roles & Permissions Specification

**Role Architecture:** 3 Core Operational Roles (`Owner/Principal`, `Teacher/Staff`, `Parent`) + isolated `Platform Super Admin` boundary.  
**Authorization Principle:** Deny by default. All permissions are evaluated server-side inside the active `organisationId` context.

---

## 1. Role Definitions & Access Boundaries

| Role | Primary Identity | Scope & Data Boundary |
|---|---|---|
| **Owner / Principal** | Institute founder, director, principal or branch head. | Full administrative control over owned or explicitly delegated `organisationId` workspace(s). Can manage multiple branches/institutes. |
| **Teacher / Staff** | Educators, batch coordinators and administrative staff. | Scoped strictly to assigned batches/subjects and delegated operational tasks within their active `organisationId`. Cannot change institute ownership, billing or system security settings. |
| **Parent** | Verified parent or legal guardian of one or more enrolled students. | Read-only access to permitted records of **verified linked children only**, plus parent-teacher query messaging and profile correction requests. No independent student login exists in v1. |
| **Platform Super Admin** *(Internal)* | SaaS platform operator. | Manages tenant provisioning, abuse/support escalation and plan quotas; cannot silently alter institute academic/financial records without audit logging. |

---

## 2. Permission Matrix

**Legend:** `FULL` = Create, Read, Update, Delete/Void (with audit) | `CRUD` = Create, Read, Update, Delete | `CRU` = Create, Read, Update | `READ` = View only | `SCOPED` = Restricted to assigned batches or linked children | `REQ` = Submit request for approval | `NONE` = Denied.

| Module / Action | Owner / Principal | Teacher / Staff | Parent |
|---|:---:|:---:|:---:|
| **Institute & Branch Settings** | `FULL` | `READ` (basic info) | `READ` (name/logo/contact) |
| **Academic Session / Year Setup** | `FULL` | `READ` | `READ` (switch view year) |
| **Staff Onboarding & Role Assignment** | `FULL` | `READ` (own profile) | `NONE` |
| **Staff Leave Requests** | `FULL` (approve/reject) | `CRU` (own requests) | `NONE` |
| **Courses, Subjects & Batches** | `FULL` | `READ` (`SCOPED` batches) | `READ` (`SCOPED` child batch) |
| **Student Directory & Profiles** | `FULL` | `READ` (`SCOPED` batches)* | `READ` (`SCOPED` linked child) + `REQ` edits |
| **Parent-Student Linking & Revocation** | `FULL` (audited) | `NONE`* | `READ` (own linked children) |
| **Attendance — Mark & Finalise** | `FULL` | `CRU` (`SCOPED` batches) | `NONE` |
| **Attendance — Post-Finalisation Edit** | `FULL` (reason + audit) | `CRU` (`SCOPED`, reason + audit) | `NONE` |
| **Attendance — View Calendar & Summary** | `FULL` | `READ` (`SCOPED` batches) | `READ` (`SCOPED` linked child) |
| **Fee Structures & Discounts** | `FULL` | `NONE`* | `READ` (`SCOPED` child structure) |
| **Fee Payment Entry & Receipts** | `FULL` | `NONE`* | `READ` (`SCOPED` ledger & receipts) |
| **Fee Void / Adjustment** | `FULL` (reason + audit) | `NONE` | `NONE` |
| **Timetable & Calendar Events** | `FULL` | `READ` / `CRU` (assigned slots) | `READ` (`SCOPED` child schedule) |
| **Classwork, Homework & Materials** | `FULL` | `CRUD` (`SCOPED` subjects/batches) | `READ` (`SCOPED` linked child) |
| **Exams & Marks Entry** | `FULL` | `CRU` (`SCOPED` subjects) | `NONE` (draft marks) |
| **Publish Exam Results / Report Card** | `FULL` | `READ` (`SCOPED`) | `READ` (`SCOPED` published only) |
| **Circulars & Announcements** | `FULL` | `CRU` (`SCOPED` batch notices) | `READ` (institute & child batch) |
| **Parent-Teacher Queries** | `FULL` | `CRU` (`SCOPED` batches) | `CRU` (`SCOPED` linked child) |
| **Reports & Bulk CSV/PDF Exports** | `FULL` | `READ` (`SCOPED` batch reports) | `READ` (own fee receipts/report card) |
| **AI Notice / Reminder Drafting** | `CRU` (human approval) | `CRU` (`SCOPED`, human approval) | `NONE` |
| **Audit Logs** | `READ` (institute scope) | `NONE` | `NONE` |

*\*Note: If an Owner/Principal explicitly delegates front-desk or fee-collection duties to a specific Staff member via feature flags (`canManageAdmissions`, `canRecordFees`), those permissions apply strictly within the active institute and are logged.*

---

## 3. Multi-Child & Multi-Institute Access Rules

1. **First-Class Parent-Student Links (`parentStudentLinks`):**
   - Access is never inferred by matching phone numbers or surnames alone. A staff-verified link document (`status: 'active'`, `verifiedBy`, `verifiedAt`) must exist.
   - Multiple guardians (e.g., Mother and Father) can hold separate verified links to the same student.
   - Revoking a link immediately invalidates API and database access to that student's records.
2. **Multi-Child Context Switching:**
   - When a parent has multiple active `parentStudentLinks`, the UI maintains an `activeStudentId`.
   - Every API call requesting child data passes `studentId`, and the Worker verifies `parentStudentLinks[userId + '_' + studentId].status == 'active'` before returning data.
3. **Multi-Institute / Multi-Branch Context:**
   - A user's `organisationMemberships` map determines which institutes they can access and their role per institute (`role` is per-membership, not global).
   - Switching institutes clears client cache and switches the `X-Organisation-Id` header validated against server-side membership.
