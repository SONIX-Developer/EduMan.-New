# 05. Technical Architecture

**Architecture Style:** Serverless Edge API + Document Store + SPA/PWA Frontend  
**Core Mandate:** Zero secrets in client code; all authorization, tenant scoping and privileged mutations execute server-side on Cloudflare Workers.

---

## 1. Recommended Technology Stack

| Layer | Selection | Responsibility & Constraints |
|---|---|---|
| **Frontend** | **React 19 + TypeScript + Vite** | Mobile-first responsive SPA with PWA service worker (`vite-plugin-pwa`), Tailwind CSS design tokens and client-side routing. |
| **Backend / API** | **Cloudflare Workers** (Hono / TypeScript) | Stateless REST/JSON API handling token verification, RBAC, tenant scoping, business invariants, audit logging and exports. |
| **Authentication** | **Firebase Authentication** | Email/password & Google Sign-In; issues short-lived JWT ID tokens verified server-side on every Worker request. |
| **Primary Database** | **Cloud Firestore** | Multi-tenant operational document store; accessed via Worker API (using REST/compatible SDK) + strict Firestore Security Rules as defence-in-depth. |
| **File Storage** | **Cloudflare R2** *(Primary)* or **Firebase Storage** *(if Blaze approved)* | Private-by-default object storage for circulars, study materials and fee receipts via short-lived signed/proxied Worker URLs. |
| **Transactional Email** | **Resend** *(Optional)* | Server-side parent invites and approved notices within free-tier quotas (100/day, 3,000/month). |
| **Observability** | **Cloudflare Workers Logs + Structured Audit Collection** | Request tracing and immutable security/business audit events without logging PII or tokens. |

### Phase 0 Architecture Decision Gate
Before full feature generation, execute a lightweight technical spike verifying:
1. Firebase ID token JWT signature/issuer/audience verification in the Cloudflare Workers V8 isolate runtime (using Web Crypto / `jose` rather than Node-dependent `firebase-admin`).
2. Firestore REST API / Workers-compatible client latency and composite index behaviour.
3. Final storage choice (Cloudflare R2 vs. Firebase Storage) aligned with zero-billing constraints.

---

## 2. Logical System Modules

```text
[React PWA Client]
   │  HTTPS + Bearer <Firebase_ID_Token> + X-Organisation-Id
   ▼
[Cloudflare Worker API Gateway]
   ├── 1. Auth & Session Middleware (Verify JWT, load user & active membership)
   ├── 2. RBAC & Scope Guard (Enforce Role + Batch/Child boundary)
   ├── 3. Core Domain Services:
   │      ├── Tenant & Academic Service (Orgs, Branches, Sessions, Batches)
   │      ├── People & Linking Service (Students, Staff, Parent-Student Links)
   │      ├── Attendance Service (Draft -> Review -> Finalise -> Audit)
   │      ├── Fee Ledger Service (Structures, External Payments, Receipts)
   │      ├── Learning & Schedule Service (Timetable, Homework, Exams, Results)
   │      └── Comms & AI Draft Service (Circulars, Queries, Human-Gated AI)
   └── 4. Persistence & Storage Adapters (Firestore + R2/Storage + Resend)
```

---

## 3. Multi-Tenant Database Structure (Cloud Firestore)

Every tenant-owned collection carries a mandatory, server-enforced `organisationId` field.

### Top-Level Collections
1. `users/{userId}` — Global user profile (`email`, `displayName`, `phone`, `status`, `createdAt`).
2. `organisations/{organisationId}` — Institute/branch record (`name`, `code`, `logoUrl`, `activeSessionId`, `ownerUserId`, `settings`).
3. `organisationMemberships/{membershipId}` — Composite key `{organisationId}_{userId}` (`organisationId`, `userId`, `role`: `'owner' | 'staff' | 'parent'`, `subPermissions[]`, `assignedBatchIds[]`, `status`).
4. `academicSessions/{sessionId}` — `{organisationId, name, startDate, endDate, isCurrent}`.
5. `batches/{batchId}` — `{organisationId, sessionId, courseName, name, section, subjects[], teacherIds[]}`.
6. `students/{studentId}` — `{organisationId, sessionId, batchId, uid, grNumber, rollNo, fullName, dob, gender, guardianSummary, statutoryIds, status}`.
7. `parentStudentLinks/{linkId}` — Composite `{organisationId}_{parentUserId}_{studentId}` (`organisationId`, `parentUserId`, `studentId`, `relation`, `status`: `'pending' | 'active' | 'revoked'`, `verifiedBy`, `verifiedAt`).
8. `staff/{staffId}` — `{organisationId, userId, fullName, designation, subjects[], assignedBatchIds[], status}`.
9. `attendance/{attendanceId}` — Composite `{organisationId}_{batchId}_{date}` (`organisationId`, `batchId`, `date`, `status`: `'draft' | 'finalised'`, `records: { [studentId]: 'P'|'A'|'L' }`, `finalisedBy`, `finalisedAt`).
10. `feeStructures/{structureId}` & `studentFees/{studentFeeId}` — `{organisationId, studentId, sessionId, totalAmount, discountAmount, fineAmount, paidAmount, dueAmount, instalments[]}`.
11. `feePayments/{paymentId}` — `{organisationId, studentFeeId, studentId, amount, mode, referenceNo, receiptNo, paidDate, recordedBy, status}`.
12. `timetableSlots/{slotId}` — `{organisationId, sessionId, batchId, dayOfWeek, periodNo, startTime, endTime, subject, teacherId}`.
13. `activities/{activityId}` — `{organisationId, batchId, subject, type`: `'classwork' | 'homework'`, `date, title, description, attachmentKeys[], createdBy}`.
14. `exams/{examId}` & `examResults/{resultId}` — `{organisationId, examId, studentId, marksBySubject, total, percentage, published}`.
15. `circulars/{circularId}` & `queries/{queryId}` — Announcements, circulars and parent-teacher query threads.
16. `auditLogs/{logId}` — Append-only records (`organisationId`, `actorId`, `actorRole`, `action`, `targetType`, `targetId`, `reason`, `before`, `after`, `timestamp`).

---

## 4. Multi-Tenant Isolation Strategy

- **Server-Derived Tenant Context:** The Worker extracts `X-Organisation-Id`, queries `organisationMemberships/{orgId}_{uid}`, and rejects requests if `status !== 'active'`. Client-supplied `organisationId` inside JSON bodies is ignored/overwritten by the verified server context.
- **Query Scoping:** Every Firestore query includes `where('organisationId', '==', verifiedOrgId)` plus role-specific filters (`batchId in assignedBatchIds` for Teachers; `studentId in verifiedLinkedStudentIds` for Parents).
- **Storage Path Isolation:** Files are stored under `{organisationId}/{category}/{entityId}/{uuid}-{filename}` and served only after Worker permission verification.
