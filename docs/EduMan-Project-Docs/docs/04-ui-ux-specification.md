# 04. UI/UX Specification & Design System

**Platform:** Responsive Web Application (Mobile-First + Desktop) with PWA Support  
**Design Philosophy:** Clean, high-trust administrative workspace inspired by modern SaaS clarity and mobile parent-portal immediacy.

---

## 1. Brand Design System

### Colour Tokens
| Token Name | Hex | Usage |
|---|---|---|
| `--color-primary` | `#204E72` | Primary headers, primary buttons, active nav indicators, focus rings |
| `--color-primary-deep` | `#0E324D` | Hover states, dark header accents, high-contrast badges |
| `--color-primary-soft` | `#B3CCE0` | Subtle highlights, selected chip backgrounds, info banners |
| `--color-accent-green` | `#3F6038` | Positive status badges, `Present` attendance, `Paid` fee indicators, brand swoosh |
| `--color-accent-green-soft` | `#B0C9AB` | Success alert fills, attendance progress fills |
| `--color-bg-light` | `#F8FAFC` / `#FFFFFF` | Light mode canvas and elevated card surfaces |
| `--color-bg-dark` | `#121417` / `#1A1D21` | **Carbon-black dark mode** surfaces (never navy), maintaining ≥ 4.5:1 WCAG AA contrast |
| `--color-danger` | `#B91C1C` | `Absent` status, `Overdue` fees, destructive confirmation actions |

### Typography
- **Brand Headings:** `Calistoga` (used selectively for login hero, brand title `EduMan.` and empty-state display headings).
- **UI & Body:** `Inter` (clean sans-serif for forms, tables, dashboards and mobile cards).
- **Identifiers & Codes:** `Space Mono` (Student UIDs, GR numbers, Receipt numbers, Organisation codes).

### Brand Assets
- **Full Logo (`assets/eduman-logo-full.png`):** Used on authentication screens, desktop sidebar header (expanded), and printable PDF receipts/reports.
- **Symbol-Only Logo (`assets/eduman-logo-symbol.png`):** Used on mobile top bar, collapsed desktop sidebar, browser favicon and PWA home-screen app icons (`192x192`, `512x512`).

---

## 2. Navigation Architecture & Multi-Child Switcher

### Responsive Navigation Shell
- **Mobile (`< 768px`):**
  - **Sticky Top Bar:** Symbol logo + Active Institute Name + Academic Year pill (`2026-27`) + Notification bell.
  - **Bottom Navigation Bar (4 primary tabs + Menu Drawer):** Mirrors the fast thumb-zone ergonomics observed in EduSprint Pro, tailored per role, plus a central/corner **Quick Menu Bottom Sheet** for secondary modules.
- **Desktop (`≥ 1024px`):**
  - **Left Collapsible Sidebar:** Full logo, Workspace/Institute Switcher, role-scoped module navigation and Theme toggle (`Light` / `Carbon Dark`).
  - **Top Utility Bar:** Global search (`Cmd/Ctrl + K`), Active Academic Session selector, Active Child Switcher (for Parents) and User Profile menu.

### Parent Multi-Child Switcher UX
- Placed prominently directly beneath the top bar on mobile (and in the top header on desktop) as an **Active Student Context Card** (showing child's initials/avatar, full name, Class/Batch, and UID — adapted from EduSprint Pro's top student banner).
- If the parent has ≥ 2 linked children, tapping the switcher opens a clean **Select Child** modal/sheet listing all linked children with their institute/class badges. Selecting a child updates all dashboard widgets and module views immediately without logging out.

---

## 3. Role-Specific Home Dashboards

Each role lands on a tailored, actionable home dashboard immediately after login:

### A. Owner / Principal Home Dashboard
- **Top KPI Strip (4 Cards):** Total Active Students, Today's Overall Attendance %, Fees Collected (This Month), Total Pending Dues.
- **Action Required Queue:** Unfinalised batch attendance registers for today, pending Parent Profile Correction requests, and pending Staff Leave requests.
- **Quick Actions:** `+ Add Student`, `Record Fee Payment`, `Post Circular`, `Create Batch`.
- **Recent Activity Feed:** Timestamped audit summary of fee entries, attendance finalisations and new enrolments.

### B. Teacher / Staff Home Dashboard
- **Today's Schedule Strip:** Chronological list of assigned classes/periods for today with batch name, subject and time slot.
- **Attendance Status Cards:** One-tap `Mark Attendance` or `Resume Draft` CTA for each assigned batch showing `Pending Review` vs. `Finalised` badge.
- **Quick Actions:** `Post Classwork / Homework`, `Enter Exam Marks`, `View Parent Queries`.
- **Recent Homework & Queries:** Latest posted assignments and unread parent messages for assigned batches.

### C. Parent Home Dashboard (Inspired by EduSprint Pro, Refined for Web/PWA)
- **Active Student Context Card:** Child's name, Class/Batch, Roll/UID, Academic Year (`2026-2027`) and **Switch Child** button (when multiple children are linked).
- **Quick-Access Module Grid (8 Tiles):** `Student Profile`, `Parent Profile`, `Attendance`, `Timetable`, `Events`, `Classwork & Homework`, `Circulars & Messages`, `Fees & Receipts`.
- **Live Snapshot Tabs (Inline Preview):** Tabbed card directly on home screen for `Today's Timetable`, `Attendance Summary` (donut chart + Present/Absent counts), `Recent Homework`, and `Fee Status` (`Paid` vs. `Due`).

---

## 4. Key Screen Flows & PWA Requirements

- **Attendance Marking Flow (Teacher):** Batch roster table/cards with large touch-friendly `P` / `A` / `L` toggles, search filter, running tally bar, and a sticky **Review & Finalise Attendance** confirmation modal.
- **Attendance Calendar View (Parent):** Monthly grid with green (`Present`), red (`Absent`), amber (`Late`) and purple (`Holiday`) indicators + monthly percentage ring.
- **Fee Ledger View (Parent & Staff):** Summary cards (`Total`, `Paid`, `Due`), instalment list and one-click PDF receipt download.
- **PWA Capabilities:**
  - `manifest.webmanifest` configured with EduMan symbol icons, `#204E72` theme colour and `standalone` display mode.
  - Service worker caches app shell and static assets for instant load; displays a non-intrusive offline indicator when network connectivity drops and disables write mutations until reconnected.
