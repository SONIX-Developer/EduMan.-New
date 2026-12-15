import Image from "next/image";
import Link from "next/link";
import { and, count, eq } from "drizzle-orm";
import { PageAlerts } from "@/components/app/page-alerts";
import { Icon } from "@/components/icons";
import { Badge, Card, CardHeader, Field, LinkButton, PageHeader, StatCard } from "@/components/ui";
import { updateOrganisation } from "@/app/actions/settings";
import { getActiveSession } from "@/lib/academics";
import { getDb } from "@/lib/db";
import { batches, feeStructures, memberships, students } from "@/lib/db/schema";
import { ROLE_LABELS } from "@/lib/permissions";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function InstitutePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const context = await requireOwner();
  const params = await searchParams;
  const db = getDb();
  const org = context.organisation.id;
  const session = await getActiveSession(org);

  const [studentCount, staffCount, batchCount, structureCount] = await Promise.all([
    db
      .select({ total: count() })
      .from(students)
      .where(and(eq(students.organisationId, org), eq(students.status, "active"))),
    db
      .select({ total: count() })
      .from(memberships)
      .where(and(eq(memberships.organisationId, org), eq(memberships.active, true))),
    db.select({ total: count() }).from(batches).where(eq(batches.organisationId, org)),
    db
      .select({ total: count() })
      .from(feeStructures)
      .where(and(eq(feeStructures.organisationId, org), eq(feeStructures.active, true))),
  ]);

  const logoSrc = context.organisation.logoKey
    ? `/api/files/${context.organisation.logoKey}`
    : null;

  const links = [
    { href: "/staff", title: "Team and permissions", body: "Invite teachers and choose extra duties.", icon: "user" as const },
    { href: "/settings", title: "Settings and session", body: "Academic session, leave and account security.", icon: "settings" as const },
    { href: "/reports", title: "Reports and exports", body: "Download attendance, fees and student CSV files.", icon: "download" as const },
    { href: "/audit", title: "Audit trail", body: "See every sensitive change made in the institute.", icon: "shield" as const },
  ];

  return (
    <>
      <PageAlerts error={params.error} ok={params.ok} />
      <PageHeader
        eyebrow={ROLE_LABELS[context.role]}
        title="Institute"
        description="Your institute profile, logo, identity and quick controls in one place."
        actions={
          <>
            <LinkButton href="/students/new" variant="secondary">
              <Icon name="plus" size={16} /> Add student
            </LinkButton>
            <LinkButton href="/fees/record">
              <Icon name="wallet" size={16} /> Record payment
            </LinkButton>
          </>
        }
      />

      <div className="card overflow-hidden">
        <div className="brand-panel relative px-5 py-6 sm:px-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white/15 text-white ring-1 ring-white/25">
              {logoSrc ? (
                <Image
                  src={logoSrc}
                  alt={`${context.organisation.name} logo`}
                  width={64}
                  height={64}
                  className="h-full w-full object-cover"
                  unoptimized
                />
              ) : (
                <Icon name="building" size={28} />
              )}
            </span>
            <div className="min-w-0">
              <p className="font-display text-2xl leading-tight sm:text-3xl">{context.organisation.name}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/75">
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-mono">{context.organisation.code}</span>
                <span>{session ? `Session ${session.name}` : "No active session"}</span>
                <span>{context.organisation.address ?? "No address added"}</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Active students" value={String(studentCount[0]?.total ?? 0)} icon="users" />
        <StatCard label="Members" value={String(staffCount[0]?.total ?? 0)} icon="user" tone="success" />
        <StatCard label="Batches" value={String(batchCount[0]?.total ?? 0)} icon="layers" />
        <StatCard label="Active fee structures" value={String(structureCount[0]?.total ?? 0)} icon="wallet" tone="success" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.25fr_1fr]">
        <Card>
          <CardHeader
            title="Institute profile"
            description="Shown on receipts, printed results and invite pages."
            icon="building"
            action={<Badge tone="primary">Owner only</Badge>}
          />
          <form action={updateOrganisation} className="space-y-4 p-4 sm:p-5">
            <input type="hidden" name="returnTo" value="/institute" />
            <Field label="Institute name" htmlFor="institute-name" required>
              <input
                id="institute-name"
                name="name"
                required
                maxLength={120}
                defaultValue={context.organisation.name}
                className="input"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Phone" htmlFor="institute-phone">
                <input
                  id="institute-phone"
                  name="phone"
                  maxLength={30}
                  defaultValue={context.organisation.phone ?? ""}
                  className="input"
                />
              </Field>
              <Field label="Email" htmlFor="institute-email">
                <input
                  id="institute-email"
                  name="email"
                  type="email"
                  maxLength={160}
                  defaultValue={context.organisation.email ?? ""}
                  className="input"
                />
              </Field>
            </div>
            <Field label="Address" htmlFor="institute-address">
              <textarea
                id="institute-address"
                name="address"
                rows={3}
                maxLength={300}
                defaultValue={context.organisation.address ?? ""}
                className="input"
              />
            </Field>
            <Field label="Attendance default" htmlFor="institute-attendance" hint="How new registers start before marking.">
              <select
                id="institute-attendance"
                name="attendanceDefault"
                className="input"
                defaultValue={context.organisation.attendanceDefault}
              >
                <option value="present">Everyone present</option>
                <option value="unmarked">Leave everyone unmarked</option>
              </select>
            </Field>
            <Field label="Institute logo" htmlFor="institute-logo" hint="PNG, JPEG or WebP. Max 5 MB. You can also change the logo from the profile icon.">
              <input
                id="institute-logo"
                name="logo"
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                className="input py-1.5 file:mr-2 file:rounded-lg file:border-0 file:bg-primary-soft file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-primary-deep"
              />
            </Field>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <button type="submit" className="btn-primary">
                Save institute profile
              </button>
              <Link href="/settings" className="btn-ghost">
                More settings
              </Link>
            </div>
          </form>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Quick links" icon="layers" />
            <div className="grid gap-2 p-4">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex items-center gap-3 rounded-xl border border-[color:var(--glass-line)] bg-surface-2/50 px-3 py-2.5 transition hover:border-primary/40 hover:bg-surface-2"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-deep">
                    <Icon name={link.icon} size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink">{link.title}</span>
                    <span className="block text-xs text-muted">{link.body}</span>
                  </span>
                  <Icon name="chevron-right" size={17} className="shrink-0 text-muted" />
                </Link>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Institute code" description="Share this code with your team." icon="shield" />
            <div className="space-y-2 p-4 text-sm">
              <p className="font-mono text-lg font-semibold tracking-wide text-ink">{context.organisation.code}</p>
              <p className="text-xs text-muted">
                Parents and staff join through invitations sent from the Staff page or a student profile.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
