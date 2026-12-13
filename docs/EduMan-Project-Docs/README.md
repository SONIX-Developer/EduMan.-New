# EduMan. — Manage Every Student

**Project documentation pack**  
**Baseline:** Fresh-start planning baseline, December 2026  
**Delivery:** Responsive web application with PWA support

## Project overview
EduMan is a multi-tenant education operations platform for schools, coaching centres, tuition classes, academies, training institutes and multi-branch educational organisations. It provides role-scoped workflows for student and parent records, staff, attendance, fees, academics, communication and reporting.

## Confirmed product decisions
- Core roles: Owner / Principal, Teacher / Staff, and Parent. Platform Super Admin is a separate internal boundary.
- No independent student login in v1. Verified parents access linked children and can switch between them.
- Mobile-first responsive web application with PWA support.
- Institute and branch data must remain isolated.
- Official EduMan logo assets and approved brand palette remain authoritative.
- Subscription pricing and paid plans remain undecided.

## Canonical document structure
- README.md — project index and repository guide
- assets/ — official full and symbol logos
- docs/01-product-blueprint.md — vision, scope and open decisions
- docs/02-prd.md — functional and non-functional requirements
- docs/03-roles-and-permissions.md — role matrix and tenant boundaries
- docs/04-ui-ux-specification.md — navigation, dashboards and design system
- docs/05-technical-architecture.md — selected application and service architecture
- docs/06-security-and-privacy.md — security and India privacy alignment
- docs/07-development-roadmap.md — phases, tests and release gates
- docs/08-ai-agent-instructions.md — binding engineering rules
- docs/09-service-architecture-and-operations.md — services, environments, operations and cost controls
- docs/10-implementation-notes.md — implemented routes, data model, access checks and local setup

## Agreed technology baseline
Next.js + React 19 + TypeScript; Cloudflare Workers + OpenNext; Neon PostgreSQL + Hyperdrive; Drizzle ORM and Drizzle Kit; Better Auth; Cloudflare R2; Resend; Cloudflare Turnstile; GitHub.

See [Document 09](docs/09-service-architecture-and-operations.md) for responsibilities and operational controls.

## Reference material and implementation independence
EduSprint Pro was used only to understand observed parent-facing workflows. Its source code, proprietary assets and private implementation details must not be copied. EduMan's schemas, interfaces and implementation must be original.

## Repository hygiene
- Markdown documents here are the canonical editable documentation.
- ZIP archives in archives/ are retained source snapshots and are not automatically updated when Markdown changes.
- Never commit secrets, real student data, database dumps or production exports.
- Legal compliance statements are planning guidance and require qualified legal review before commercial launch.
