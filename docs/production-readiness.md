# Production readiness

This page maps the 32-point "Production-Ready App Checklist" to EduMan. Each
point says what is true in this repo today and how to check it. Nothing here is
a promise about infrastructure that is not in the repo.

The app runs on Cloudflare Workers (OpenNext), with Neon Postgres through
Hyperdrive, Better Auth, and R2 or database storage for uploads.

## 01 FAST

| # | Point | State |
|---|-------|-------|
| 1 | Caching | Postgres and Hyperdrive handle the hot path. Next keeps page data in the client router cache for 30 s (`staleTimes` in `next.config.ts`). No Redis: the app has no shared cache tier, and adding one before traffic exists would add a failure point. |
| 2 | Pagination | The students list is paged at 50 rows with a count and Previous / Next links. Every other list query has a fixed `limit`. Report exports are the only unbounded read and are limited to owners and rate limited. |
| 3 | Compression | Cloudflare Brotli-compresses text responses at the edge. There is no Next.js server to configure. |
| 4 | Lazy images | All page images are `next/image`, which lazy-loads below the fold. No raw `<img>` tags exist in `src`. |
| 5 | N+1 queries | The dashboard is one SQL statement per role. Other pages join in the query or run `Promise.all`. Teacher scope is resolved once per page. |
| 6 | WebP / AVIF | `next/image` serves AVIF and WebP where the runtime can convert. Uploaded files keep their original format because conversion needs the image pipeline; allowed types are PDF, PNG, JPEG and WebP. |
| 7 | Debounced search | `SearchField` submits its form 350 ms after typing stops and cancels the pending submit on the next keystroke. Used on Students and Search. |

## 02 SECURE

| # | Point | State |
|---|-------|-------|
| 8 | Server-side keys | Every secret is read from `process.env` on the server (`src/lib`). No key reaches the client bundle. See `.env.example`. |
| 9 | Rate limiting | Database-backed fixed windows in `src/lib/rate-limit.ts`, shared across Worker isolates. Applied to sign-in and sign-up (10 per 15 min per IP), password reset (5), email check (30 per 10 min), AI chat (30 per min), file reads (300 per 5 min per user) and report exports (30 per 10 min per user). |
| 10 | Password hashing | Better Auth hashes with scrypt and a per-user salt. Argon2id is not available in the Workers runtime, so scrypt is the supported choice. Passwords are never stored or logged in clear. |
| 11 | Secure cookies | Session cookies are `HttpOnly`, `SameSite=Lax` and `Secure` in production. Org and child selection cookies are set in `src/lib/session.ts` with the same flags. |
| 12 | SQL injection | All queries go through Drizzle with bound parameters. Input is validated with Zod in server actions. |
| 13 | RBAC | `getAppContext` resolves the membership on the server. `requireRole` and `src/lib/permissions.ts` gate every page and action, and queries are scoped to the organisation. |

## 03 RELIABLE

| # | Point | State |
|---|-------|-------|
| 14 | Rollbacks | Cloudflare keeps every Worker version. Roll back in the dashboard (Deployments → version → Rollback) or with `wrangler rollback`. |
| 15 | Latency monitoring | Workers Logs is on (`observability` in `wrangler.jsonc`). Structured events carry `durationMs` for health, email, AI and storage calls, so p50/p95 can be read from Workers Logs. |
| 16 | Timeouts and retries | `src/lib/http.ts` adds per-call timeouts, bounded retries with backoff for safe methods, and a breaker that stops calling a failing provider. Used for Resend, Turnstile, DNS checks and ModelArk. R2 calls carry a 15 s timeout. POSTs are never retried, so a mail or a completion is not sent twice. |
| 17 | Backups | Neon keeps point-in-time history for the configured window. `npm run db:backup` writes a compressed `pg_dump`; add `-- --verify` to restore it into a scratch database and count tables. Run it on a schedule outside the app. |
| 18 | Tracing | Not added. Workers Logs plus request ids cover the current scale; OpenTelemetry needs a collector endpoint and a paid backend. |
| 19 | Integration tests | `npm test` runs the Vitest suite, including `src/lib/__tests__/workflows.test.ts` (attendance, fees, marks and access rules) against a test database. |
| 20 | Structured logging | `src/lib/log.ts` writes one JSON line per event with a request id. Keys that look like secrets are redacted and emails are masked. `x-request-id` is returned on API responses. |

## 04 PRETTY

| # | Point | State |
|---|-------|-------|
| 21 | Responsive layouts | Every page is checked at 390, 768 and 1920 px with zero horizontal overflow. The phone uses the floating Liquid Glass pill with icons and labels; tablets and desktops use the sidebar. Cards, tiles and bars have no outlines at any width. |
| 22 | Page transitions | Small, fast state transitions on shared curves (`--ease-out`, 220ms): card and tile lift, press scale, pop-in, fade-up and the lens spring. Hover lift is gated to fine pointers, and reduced motion removes it. Route changes use the Next router cache. No long page-level animation. |
| 23 | Skeleton loaders | `src/app/(app)/loading.tsx` shows a shaped, outline-free skeleton card while a route loads. |
| 24 | Empty states | `EmptyState` is used on every list, with a short next action when the user can act. The owner dashboard folds an empty action list into one compact "All caught up" row. |
| 25 | Optimistic UI | Quick client actions (theme, profile menu, search, the bottom-nav lens and route selection) update at once. Forms submit with Next server actions and show a busy state on the button; money and attendance records wait for the server receipt or finalisation before they change. |
| 26 | Layout shift | Images carry width and height, stat cards have a stable minimum height, and the nav pill reserves its space and labels. |

## 05 SCALABLE

| # | Point | State |
|---|-------|-------|
| 27 | Job queue | Not needed yet. Emails are sent inline with a 10 s timeout; move them to Cloudflare Queues when volume grows. |
| 28 | Horizontal scaling | Workers scale on their own. Each request gets its own database pool, so no state is held in memory between requests. |
| 29 | Load balancing | Handled by Cloudflare. |
| 30 | Circuit breakers | `src/lib/http.ts` opens a breaker after 5 failures for 30 s per provider. |
| 31 | Idempotency | Recording the same payment twice (same staff member, student, amount, date and method within two minutes) returns the existing receipt instead of a second one. A repeated student add with the same name and guardian email within five minutes opens the existing student. |
| 32 | Stateless servers | Sessions live in Postgres, uploads live in R2 or Postgres, and no request data is kept in module memory except a per-request pool and the breaker counters. |

## How to check

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

```bash
# health, with a request id in the response
curl -i https://eduman--new.bysumeeth.workers.dev/api/health

# backup and restore check (needs PostgreSQL client tools)
DATABASE_URL=... npm run db:backup -- --verify
```
