# 01. Product Blueprint — EduMan.

**Tagline:** Manage Every Student  
**Category:** Multi-Tenant Education Management SaaS (Web & PWA)

---

## 1. Product Vision & Purpose

**EduMan.** (*Education Management*) is a unified, secure education operations platform built for non-technical administrators, teachers and parents. It replaces paper attendance registers, manual fee ledgers, disconnected spreadsheets and fragmented messaging groups with structured, auditable workflows.

### Core Product Principles
1. **Simple:** Everyday tasks require zero technical training.
2. **Reliable:** Saved actions persist cleanly, display deterministic states and prevent silent data corruption.
3. **Private:** Strict institute-level tenant isolation; student records are visible only to authorised staff and verified parents.
4. **Affordable:** Built on a free-first infrastructure architecture with predictable operating limits.
5. **Accountable:** Sensitive mutations (attendance edits, fee adjustments, parent linking) require explicit permission and generate audit trails.
6. **Honest:** No feature, security control or compliance posture is claimed without verifiable test evidence.

---

## 2. Target Institutions & Users

| Institution Segment | Primary Operational Needs |
|---|---|
| **Schools (K–12)** | Class/section structure, daily/period attendance, annual/term fees, circulars, report cards and multi-child parent access. |
| **Coaching Centres & Tuition Classes** | Batch-wise scheduling, daily batch attendance, instalment fee tracking, homework/material sharing and parent reminders. |
| **Academies & Training Institutes** | Course/batch enrolments, instructor timetables, fee receipts and structured announcements. |
| **Multi-Branch Organisations** | Isolated branch/institute workspaces under one `Owner/Principal` account with clean workspace switching. |

---

## 3. Product Structure & Core Modules

EduMan is organised into **10 core functional modules**:
1. **Institute & Workspace Setup:** Organisation profile, unique organisation code, branches, academic sessions/years and workspace switching.
2. **Student Management:** Central student directory, roll/GR/UID identifiers, batch/class placement, status tracking and document metadata.
3. **Parent & Guardian Linking:** Parent accounts, verified contact info, multi-child linking and controlled correction requests.
4. **Staff Management:** Teacher/staff profiles, subject/batch assignments and leave requests (excluding payroll).
5. **Academics (Courses, Subjects & Batches):** Academic hierarchy, class/section/batch definitions, subject mappings and student enrolments.
6. **Attendance:** Batch/class attendance register with mandatory teacher review before finalisation, post-finalisation audit trail and parent visibility.
7. **Fee Management:** Fee structures, instalments, discounts/fines, external payment recording (cash/UPI/bank transfer), balances and downloadable receipts.
8. **Timetable, Events & Calendar:** Class/period schedules, teacher allocations, holidays and institute events.
9. **Homework, Study Materials & Exams:** Classwork/homework posts, study PDFs/attachments, exam setup, marks entry and published results.
10. **Communication, Reports & Optional AI Drafting:** Circulars, announcements, parent-teacher queries, role-scoped exports and human-approved AI notice drafts.

---

## 4. Scope Boundaries (v1 Initial Release)

| In Initial Scope | Explicitly Excluded from Initial Scope |
|---|---|
| Multi-institute / multi-branch workspaces | In-app payment gateway / money custody (external payment logging only) |
| 3 core roles: `Owner/Principal`, `Teacher/Staff`, `Parent` | Independent student login credentials |
| Multi-child parent account with active student switcher | Online student homework submission / file upload by students |
| Batch/class attendance with teacher review & audit log | Automated WhatsApp sending |
| External fee tracking, balances, receipts & reminders | Staff salary and payroll processing |
| Timetable, calendar events, circulars & classwork/homework | Institute expense / accounting ledger |
| Exam marks & published results / report card view | Library, transport, hostel and inventory management |
| Responsive Web App + PWA support | Automated certificate generation & unreviewed AI actions |

---

## 5. Reference Study: EduSprint Pro Parent/Student Portal

Analysis of the supplied parent/student mobile app recording (`EduSprint Pro v2.0.19`, MVM Educational Campus) establishes baseline user expectations for parent-facing workflows.

### A. Strictly Observed Functionality (From Video Evidence)
1. **Session Verification & Academic Year Context:** Splash verification (`Verifying saved student`) leading to an institution-branded header (`MVM EDUCATIONAL CAMPUS`), active student card (`Name`, `Class: X - B`, `UID: MVM9797`), and active academic session badge (`2026-2027`) with a `Change Year` option in the menu.
2. **Dashboard Quick-Action Grid (8 Modules):** `Student Profile`, `Parent Profile`, `Attendance` (with unread badge count), `Timetable`, `Event`, `Student Activity`, `ECampus`, and `Fees`.
3. **Dashboard Live Feed Tabs:** Horizontal tabbed preview directly on the home screen for `Events`, `Attendance` (date-range summary donut + Present/Absent counts), `Class Work`, and `Home Work`, each showing empty-state handling (`Events Not Found!`) or recent items.
4. **Student Profile Screen:** Displays initials/photo avatar, masked phone (`99******31`), `Roll No`, `Blood Group`, `Class`, and expandable `Full Details` (mother's name, section, division, UID, GR number, gender, house, DOB, caste/category, address, and Indian statutory IDs: `Saral Number`, `Apaar ID`, `PEN Number`, `Academic Bank Credit Number`).
5. **Parent Profile Screen:** Displays parent name, relation (`FATHER`), contact info (email, masked mobile, DOB), professional details (profession, company, designation) and academic background.
6. **Attendance Calendar Screen:** Monthly calendar grid with colour-coded circular day markers (`Present` green, `Absent` red, `Holiday` purple), month navigation arrows, and a `Monthly Summary` donut chart showing percentage and day counts.
7. **Timetable Screen:** Horizontal week-strip date selector with month toggle and period-by-period cards (`Period 1-ENGLISH`, subject name, assigned teacher name, total period count pill).
8. **Student Activity Screen:** Date strip + search bar + segmented toggle between `Class Work` and `Home Work`, listing period/subject entries, descriptions, teacher names, and empty state (`Nothing has been posted yet`).
9. **ECampus Communication Hub:** Sub-menu for `Ecampus Circular` (expandable notices with attachment counts), `Ecampus Message` (school-wide announcements/rules with search), and `Achievements`.
10. **Fees Details Screen:** Displays `Paid Fee`, `Due Fee`, `Total Fee` summary cards and a `Pay Fees` action button.
11. **Bottom-Sheet Navigation & Student Switcher Entry Point:** Floating menu button opens a drawer with top quick links (`Home`, `Notification`, `Students`, `Settings`) plus module shortcuts (`Photo Gallery`, `Report Card`, `Contact Us`, `Change Year`). `Settings` exposes `Manage Students`, `Change Password`, `App Theme` (10 colour swatches with confirmation dialog), `App Version`, and `Sign Out`.

### B. Assumptions & EduMan Adaptations (Not Directly Observed in Video)
- **Multi-Child Switching Mechanics:** While `Students` (menu) and `Manage Students` (settings) were observed in EduSprint Pro, the multi-child switcher modal itself was not opened in the recording. EduMan will implement an explicit, one-tap **Active Child Switcher** in the persistent top bar and dashboard header that reloads all scoped modules for the selected child.
- **Online Payment Gateway (`Pay Fees`):** EduSprint Pro displays a `Pay Fees` button, but the checkout flow was not opened. Per EduMan's confirmed scope, EduMan replaces online checkout with **Fee Summary, Instalment Schedule, Payment History, and Downloadable Receipts** for externally collected payments.
- **Theme Engine:** Unlike EduSprint Pro's 10 arbitrary user-selectable colours, EduMan enforces its official brand identity (`#204E72` Primary Blue, `#3F6038` Primary Green) with **Light Mode** and **Carbon-Black Dark Mode** for visual consistency and contrast compliance.
- **Unobserved Backend / Staff Screens:** Owner/Principal and Teacher/Staff interfaces were not in the recording; EduMan designs these from first principles to fulfil the confirmed 3-role architecture.

---

## 6. Undecided / Open Decisions

The following items are intentionally left open and must be resolved via documented product decisions before commercial launch:
1. **Pricing & Subscription Tiers:** Free vs. paid tier thresholds (student count caps, branch limits, storage caps) and INR billing cadence are undecided.
2. **File Storage Provider Selection:** Choice between **Cloudflare R2** (zero-egress cost profile) and **Firebase Storage** (requires Blaze billing plan) awaits Phase 0 cost/architecture sign-off.
3. **SMS & Email Notification Policy:** Whether transactional email (`Resend` free tier: 100/day, 3,000/month) is enabled at MVP and whether optional paid SMS gateways will ever be integrated.
4. **Sub-Role Granularity:** Whether `Owner/Principal` and `Teacher/Staff` require finer permission toggles (e.g., Accountant or Receptionist sub-scopes) in v1.1 after initial launch.
5. **Statutory Student Fields:** Which Indian educational identifiers (`APAAR ID`, `PEN`, `GR Number`, `Saral ID`) are optional vs. institution-configured for schools vs. coaching centres.
