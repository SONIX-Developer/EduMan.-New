# 02. Product Requirements Document (PRD)

**Product:** EduMan. — Manage Every Student  
**Target Release:** MVP v1.0 (Web & PWA)

---

## 1. User Personas & Role Goals

| Role | Primary Goals | Key Success Metric |
|---|---|---|
| **Owner / Principal** | Set up institute/branches, onboard staff and students, configure fees, monitor attendance/collections and oversee operations. | Complete institute setup and batch enrolment in < 30 minutes. |
| **Teacher / Staff** | View assigned batches and timetable, mark and confirm daily attendance, post classwork/homework, enter exam marks and answer parent queries. | Mark and finalise batch attendance in < 60 seconds. |
| **Parent** | Monitor linked children's attendance, timetable, homework, circulars, exam results and fee balances; switch easily between children. | Check child attendance, homework and due fees in ≤ 2 taps. |

---

## 2. Functional Requirements by Module

### M1. Institute & Workspace Management
- **FR-1.1:** Owner/Principal can create an institute profile with name, address, contact details, logo and a system-generated unique `organisationCode`.
- **FR-1.2:** Support multiple academic sessions/years (e.g., `2026-2027`) with an active session selector across all roles.
- **FR-1.3:** Multi-branch owners can create separate branch workspaces and switch active workspace context without data leakage.

### M2. Student & Parent Management
- **FR-2.1:** Owner/Principal (and permitted Staff) can create, search, filter and update student records (Name, Admission/GR No., Roll No., Class/Batch, DOB, Gender, Address, Status, optional Indian IDs like APAAR/PEN).
- **FR-2.2:** Support bulk CSV import with row-level validation preview for student onboarding.
- **FR-2.3:** Parent accounts are invited/created via verified email/identity flow and linked to one or more student records via explicit staff approval.
- **FR-2.4:** Parents have **no direct edit rights** on official student profiles; they may submit a structured **Profile Correction Request** for staff approval.
- **FR-2.5:** **Multi-Child Switcher:** Parents linked to ≥ 2 students see an active child selector in the header/drawer; switching updates all dashboard cards, attendance, timetable, homework, results and fee views immediately.

### M3. Staff & Academic Structure
- **FR-3.1:** Owner/Principal can add Teacher/Staff profiles, assign roles, subjects and batch allocations, and review staff leave requests.
- **FR-3.2:** Define academic hierarchy: `Course / Grade` → `Batch / Section` → `Subjects` → `Student Enrolments`.

### M4. Attendance Management
- **FR-4.1:** Teacher/Staff selects an assigned batch/class and date; system loads the active student roster in an unconfirmed draft state (`Present` default or unmarked per institute setting).
- **FR-4.2:** **Mandatory Review Gate:** Teacher must explicitly review and click **Confirm & Finalise Register**; draft attendance never auto-finalises.
- **FR-4.3:** Post-finalisation edits require a mandatory reason string and write an immutable audit log entry (`actorId`, `timestamp`, `oldStatus`, `newStatus`, `reason`).
- **FR-4.4:** Parent view displays a monthly colour-coded calendar (`Present`, `Absent`, `Late`, `Holiday`) and percentage summary.

### M5. Fee Management (External Payment Ledger)
- **FR-5.1:** Owner/Principal configures fee structures (one-time, monthly, term-wise or custom instalments) assigned by batch or individual student.
- **FR-5.2:** Record externally collected payments (`Cash`, `UPI`, `Bank Transfer`, `Cheque`) with reference number, payment date, discounts, scholarships or late fines.
- **FR-5.3:** Auto-calculate `Total Fee`, `Paid Fee`, `Balance Due` and overdue status; generate downloadable/printable PDF receipts with unique receipt numbers.
- **FR-5.4:** Payment voids or adjustments require Owner/Principal permission, a mandatory reason and audit logging.
- **FR-5.5:** Automated/manual due reminders stop automatically once `Balance Due == 0`.
- **FR-5.6:** Parent view shows `Total Fee`, `Paid Fee`, `Due Fee`, instalment breakdown and receipt downloads (no online payment gateway in v1).

### M6. Timetable, Events & Calendar
- **FR-6.1:** Owner/Principal creates weekly class/period timetables mapping `Day` + `Period/Slot` + `Subject` + `Teacher` + `Batch`.
- **FR-6.2:** Parents and Teachers view daily/weekly schedules with date navigation; Owner/Principal publishes institute holidays and calendar events.

### M7. Classwork, Homework & Study Materials
- **FR-7.1:** Teacher/Staff posts daily `Class Work` or `Home Work` entries tagged by batch, subject, date, due date and optional file attachments (PDF/images).
- **FR-7.2:** Parents view filtered `Class Work` and `Home Work` feeds for the active child and download permitted study materials (no online student submission in v1).

### M8. Exams & Results
- **FR-8.1:** Owner/Principal or assigned Teacher configures exams, subjects, max marks and passing marks.
- **FR-8.2:** Teachers enter marks; results remain hidden from parents until explicitly **Published** by Owner/Principal.
- **FR-8.3:** Parents view published exam scorecards/report summaries per child.

### M9. Communication & Notifications
- **FR-9.1:** Owner/Principal publishes institute-wide or batch-targeted `Circulars` and `Announcements` with optional attachments.
- **FR-9.2:** Parents can raise structured `Parent-Teacher Queries` scoped to their linked child; assigned staff reply in-app.
- **FR-9.3:** Optional AI drafting helper can generate notice or reminder text, requiring explicit human review and confirmation before publishing/sending.

### M10. Reports & Search
- **FR-10.1:** Role-scoped global search (students, batches, circulars) and CSV/PDF exports for attendance summaries, fee collection ledgers and due lists.

---

## 3. Non-Functional Requirements

- **Performance:** First Contentful Paint < 2.0s on 4G mobile; API p95 latency < 300ms on Cloudflare edge.
- **Responsiveness & PWA:** Usable from `360px` mobile width up to `1440px+` desktop; installable PWA with offline shell caching and clear offline banner.
- **Accessibility:** WCAG 2.1 AA contrast ratios, keyboard navigation and semantic form labels.
- **Data Integrity:** Server-side validation on all writes; zero reliance on client-supplied tenant IDs or role flags.
