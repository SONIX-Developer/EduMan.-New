import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { getSession } from "@/lib/session";

const features = [
  {
    icon: "clipboard" as const,
    title: "Reviewed attendance",
    body: "Draft, review and finalise registers. Every later edit needs a reason and is audited.",
  },
  {
    icon: "wallet" as const,
    title: "Fee ledger and receipts",
    body: "Record cash, UPI, bank or cheque payments. Balances and printable receipts update instantly.",
  },
  {
    icon: "users" as const,
    title: "Verified parent links",
    body: "Parents see only children linked by staff. One parent can switch between siblings safely.",
  },
  {
    icon: "book" as const,
    title: "Classwork and homework",
    body: "Teachers post work with attachments. Parents see the latest work for the active child.",
  },
  {
    icon: "chart" as const,
    title: "Exams and reports",
    body: "Enter marks, keep results private until published, then share report summaries.",
  },
  {
    icon: "megaphone" as const,
    title: "Circulars and queries",
    body: "Send institute or batch notices. Parents raise queries and staff reply in one thread.",
  },
];

const roles = [
  {
    title: "Owner / Principal",
    points: ["Set up the institute and sessions", "Overview of fees, attendance and staff", "Audit log for sensitive actions"],
  },
  {
    title: "Teacher / Staff",
    points: ["Today's classes and batch rosters", "Fast attendance in under a minute", "Homework, marks and parent queries"],
  },
  {
    title: "Parent",
    points: ["Linked children only, no student login", "Attendance, timetable and homework", "Fee ledger, receipts and published results"],
  },
];

export default async function LandingPage() {
  const session = await getSession();

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="glass sticky top-0 z-30 rounded-none border-x-0 border-t-0">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <Image
              src="/images/eduman-logo-symbol.png"
              alt="EduMan logo"
              width={36}
              height={36}
              className="h-9 w-9 object-contain"
              priority
            />
            <span className="font-display text-2xl leading-none text-ink">
              EduMan<span className="text-accent">.</span>
            </span>
          </Link>
          <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main">
            <a href="#features" className="hidden rounded px-3 py-2 text-sm text-muted hover:text-ink sm:block">
              Features
            </a>
            <a href="#roles" className="hidden rounded px-3 py-2 text-sm text-muted hover:text-ink sm:block">
              Roles
            </a>
            <ThemeToggle compact />
            {session?.user ? (
              <Link href="/dashboard" className="btn-primary btn-sm sm:px-4 sm:py-2">
                Open workspace
              </Link>
            ) : (
              <>
                <Link href="/login" className="btn-ghost btn-sm">
                  Sign in
                </Link>
                <Link href="/signup" className="btn-primary btn-sm sm:px-4 sm:py-2">
                  Get started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden border-b border-[color:var(--glass-line)]">
          <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-emerald-200/30 blur-3xl dark:bg-emerald-500/10" />
          <div className="pointer-events-none absolute -left-24 top-24 h-80 w-80 rounded-full bg-sky-200/40 blur-3xl dark:bg-sky-500/10" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
            <div>
              <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-semibold text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                Multi-institute · India-ready · Free to start
              </p>
              <h1 className="max-w-xl font-display text-[2.6rem] leading-[1.05] text-ink sm:text-6xl">
                Manage every student.
                <span className="text-accent"> Clearly.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
                EduMan replaces paper registers, spreadsheets and scattered messages with one calm workspace
                for principals, teachers and parents. Tenant isolation and audit trails are built in.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link href={session?.user ? "/dashboard" : "/signup"} className="btn-primary px-5 py-2.5">
                  {session?.user ? "Open workspace" : "Create your institute"}
                  <Icon name="arrow-right" size={18} />
                </Link>
                <Link href="/login" className="btn-secondary px-5 py-2.5">
                  Sign in to EduMan
                </Link>
              </div>
              <dl className="mt-9 grid max-w-lg grid-cols-3 gap-4 border-t border-line pt-5">
                <div>
                  <dt className="text-xs text-muted">Roles</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-ink">Owner · Teacher · Parent</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Works on</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-ink">Mobile + desktop</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Data</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-ink">Institute-isolated</dd>
                </div>
              </dl>
            </div>

            <div className="relative mx-auto w-full max-w-md">
              <div className="card overflow-hidden p-0 shadow-pop">
                <div className="brand-panel flex items-center justify-between border-b border-line px-5 py-4">
                  <div>
                    <p className="text-xs text-white/70">Today · Attendance</p>
                    <p className="font-semibold">Class 8 · Section A</p>
                  </div>
                  <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">Draft</span>
                </div>
                <ul className="divide-y divide-line">
                  {[
                    ["Aarav Sharma", "P"],
                    ["Diya Patel", "P"],
                    ["Kabir Verma", "A"],
                    ["Meera Nair", "L"],
                  ].map(([name, status]) => (
                    <li key={name} className="flex items-center justify-between px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-8 w-8 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary-deep">
                          {name.split(" ").map((part) => part[0]).join("")}
                        </span>
                        <span className="text-sm font-medium text-ink">{name}</span>
                      </div>
                      <span
                        className={`grid h-8 w-8 place-items-center rounded text-xs font-bold ${
                          status === "P"
                            ? "bg-accent-soft text-accent"
                            : status === "A"
                              ? "bg-red-100 text-danger dark:bg-red-950/60"
                              : "bg-amber-100 text-warning dark:bg-amber-950/60"
                        }`}
                      >
                        {status}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="border-t border-line bg-surface-2 px-5 py-3 text-xs text-muted">
                  Draft stays private until a teacher reviews and finalises it.
                </div>
              </div>
              <div className="glass-strong absolute -bottom-5 -left-4 hidden w-52 rounded-2xl p-3 sm:block">
                <p className="text-xs text-muted">Fees this month</p>
                <p className="mt-1 text-xl font-bold text-ink">₹1,24,500</p>
                <p className="mt-0.5 text-xs font-medium text-accent">+12% vs last month</p>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl text-ink sm:text-4xl">The daily work, made simple</h2>
            <p className="mt-2 text-sm text-muted sm:text-base">
              Focus on the workflows that matter. No noisy dashboards, no hidden fields.
            </p>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <div key={feature.title} className="card card-pad">
                <span className="grid h-10 w-10 place-items-center rounded bg-primary-soft text-primary-deep">
                  <Icon name={feature.icon} />
                </span>
                <h3 className="mt-4 text-sm font-semibold text-ink">{feature.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{feature.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="roles" className="border-y border-[color:var(--glass-line)] bg-surface/40 backdrop-blur-sm">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl text-ink sm:text-4xl">One workspace for each role</h2>
              <p className="mt-2 text-sm text-muted sm:text-base">
                Views are scoped on the server. A parent never sees an unlinked child. A teacher never sees
                an unassigned batch.
              </p>
            </div>
            <div className="mt-8 grid gap-4 lg:grid-cols-3">
              {roles.map((role) => (
                <div key={role.title} className="card card-pad">
                  <h3 className="text-lg font-semibold text-ink">{role.title}</h3>
                  <ul className="mt-3 space-y-2">
                    {role.points.map((point) => (
                      <li key={point} className="flex gap-2 text-sm text-muted">
                        <Icon name="check" size={18} className="mt-0.5 shrink-0 text-accent" />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="brand-panel flex flex-col items-start justify-between gap-5 rounded-2xl p-7 shadow-pop sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-2xl">Ready to set up your institute?</h2>
              <p className="mt-1 max-w-xl text-sm text-white/75">
                Create an account, add your academic session and invite your staff. Setup takes minutes.
              </p>
            </div>
            <Link
              href={session?.user ? "/dashboard" : "/signup"}
              className="btn bg-white px-5 py-2.5 text-[#154e63] hover:bg-white/90"
            >
              Get started
              <Icon name="arrow-right" size={18} />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-[color:var(--glass-line)] bg-surface/40 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-muted sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} EduMan. Manage Every Student.</p>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-ink">
              Privacy
            </Link>
            <Link href="/login" className="hover:text-ink">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
