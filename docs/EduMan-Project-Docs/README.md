# EduMan. — Manage Every Student

**Complete Project Documentation Pack**  
**Baseline Version:** 1.0 (Fresh Start — Aligned with Planning Reference v2.0, December 2026)  
**Target Platform:** Responsive Web Application with Progressive Web App (PWA) Support

---

## Project Overview

**EduMan.** (*Education Management*) is a multi-tenant education operations SaaS platform built for schools, coaching centres, tuition classes, academies, training institutes and multi-branch educational organisations. It replaces scattered registers, spreadsheets and informal chat threads with role-scoped digital workflows for student and parent records, batch attendance, fee tracking, academics, communication and reporting.

### Confirmed Product Decisions
- **Target Institutions:** Schools, coaching centres, tuition classes, academies, training institutes and multi-branch educational organisations.
- **Core Roles (3-Role Model):** `Owner / Principal`, `Teacher / Staff`, and `Parent` (with optional Platform Super Admin boundary for SaaS operations).
- **Student Access:** Parents manage their verified linked children; there is **no independent student login** in the initial release.
- **Multi-Child Support:** Parents linked to multiple children across one or more classes/institutes can switch seamlessly between active child profiles.
- **Platform Delivery:** Responsive Web Application (mobile-first + desktop) with PWA installability and offline-resilient shell.
- **Actionable Home Dashboards:** Each of the three core roles opens to a dedicated, role-specific home dashboard.
- **Brand Identity:** Official **EduMan.** wordmark, *Manage Every Student* tagline, registration-book-with-learners symbol, and `#204E72` / `#3F6038` palette.
- **Pricing & Subscription Model:** Explicitly **undecided** (captured in Open Decisions; core platform operates on a free-first infrastructure baseline).

---

## Directory Structure

```text
EduMan-Project-Docs/
├── README.md                                  # Project index, confirmed decisions & repository guide
├── assets/
│   ├── eduman-logo-full.png                   # Official EduMan full logo (symbol + wordmark + tagline)
│   └── eduman-logo-symbol.png                 # Official EduMan cropped symbol-only mark (PWA/favicon)
├── docs/
│   ├── 01-product-blueprint.md                # Vision, target institutions, scope, reference audit & open decisions
│   ├── 02-prd.md                              # Functional requirements, modules & core user workflows
│   ├── 03-roles-and-permissions.md            # RBAC matrix, tenant boundaries & multi-child linking rules
│   ├── 04-ui-ux-specification.md              # Navigation, role dashboards, responsive PWA & design system
│   ├── 05-technical-architecture.md           # Recommended stack, modules, Firestore schema & multi-tenancy
│   ├── 06-security-and-privacy.md             # Auth, RBAC enforcement, tenant isolation, child safety & India DPDP
│   ├── 07-development-roadmap.md              # Phased delivery plan, QA gates & acceptance criteria
│   └── 08-ai-agent-instructions.md            # Engineering rules, implementation constraints & quality standards
└── EduMan-Project-Documentation-Pack.pdf      # Consolidated, print-ready PDF of the entire documentation pack
```

---

## Document Index

| # | Document | Purpose |
|---|---|---|
| 01 | [Product Blueprint](docs/01-product-blueprint.md) | Vision, target institutions, scope boundaries, EduSprint Pro reference analysis (observed vs. assumed) and undecided items. |
| 02 | [Product Requirements Document (PRD)](docs/02-prd.md) | Detailed modules, end-to-end user workflows, functional requirements and edge-case rules. |
| 03 | [Roles & Permissions](docs/03-roles-and-permissions.md) | Permission matrix across `Owner/Principal`, `Teacher/Staff` and `Parent`, plus multi-child and multi-institute access rules. |
| 04 | [UI/UX Specification](docs/04-ui-ux-specification.md) | Navigation architecture, role-specific home dashboards, student switcher UX, responsive breakpoints, PWA behaviour and brand design system. |
| 05 | [Technical Architecture](docs/05-technical-architecture.md) | React + TypeScript + Vite frontend, Cloudflare Workers API, Firebase Auth, Cloud Firestore data model, file storage and multi-tenant isolation. |
| 06 | [Security & Privacy](docs/06-security-and-privacy.md) | Non-negotiable security controls, token verification, child-data protection, responsible AI guardrails and India DPDP Act 2023 alignment. |
| 07 | [Development Roadmap](docs/07-development-roadmap.md) | 8-phase implementation roadmap, priorities, test strategy and mandatory release acceptance gates. |
| 08 | [AI Agent Instructions](docs/08-ai-agent-instructions.md) | Strict coding constraints, architectural guardrails, free-first billing rules and definition-of-done standards for AI builders. |

---

## Reference Materials Used
1. **EduMan Planning Baseline v2.0 (7 Dec 2026):** Brand identity, architectural baseline, free-first cost rules, security charter and scope boundaries.
2. **EduSprint Pro Mobile App Recording (`video_1.mp4`):** Observed parent/student portal flows (startup verification, academic year selector, student profile, parent profile, attendance calendar, period-wise timetable, events, classwork/homework tabs, eCampus circulars/messages, fee summary, bottom-sheet quick menu, student switcher entry point and theme customisation). Note: `video_2.mp4` is an unrelated developer portfolio reel and is excluded from EduMan product scope.
