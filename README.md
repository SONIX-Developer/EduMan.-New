# EduMan — Manage Every Student

EduMan is a multi-tenant education management platform for schools, coaching centres, tuition classes, academies and training institutes.

This repository currently contains project documentation and reusable agent skills; it is not the application implementation.

## Start here
- [Project documentation index](docs/EduMan-Project-Docs/README.md)
- [Product blueprint](docs/EduMan-Project-Docs/docs/01-product-blueprint.md)
- [Technical architecture](docs/EduMan-Project-Docs/docs/05-technical-architecture.md)
- [Security and privacy](docs/EduMan-Project-Docs/docs/06-security-and-privacy.md)
- [Infrastructure and operations](docs/EduMan-Project-Docs/docs/09-service-architecture-and-operations.md)
- [AI agent instructions](docs/EduMan-Project-Docs/docs/08-ai-agent-instructions.md)
- [Reusable skills](.agents/skills/README.md), populated by the extraction workflow when successful.

## Agreed technology baseline
- Next.js + React 19 + TypeScript
- Cloudflare Workers with OpenNext
- Neon PostgreSQL with Cloudflare Hyperdrive
- Drizzle ORM and Drizzle Kit
- Better Auth
- Cloudflare R2
- Resend
- Cloudflare Turnstile
- GitHub for source control and CI

## Repository rules
- Editable Markdown in docs/EduMan-Project-Docs is canonical. ZIP files in archives are preserved source snapshots and may be historical.
- Never commit credentials, API keys, real student records or production exports.
- Do not deploy, enable paid services, attach billing or change production resources without explicit approval.
- Do not copy proprietary code or assets from reference products.
