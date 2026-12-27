import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BottomNav, BrandLogo, DesktopNav, MobileMenuButton } from "@/components/app/nav";
import { ProfileMenu } from "@/components/app/profile-menu";
import { SignOutButton } from "@/components/app/sign-out";
import { ThemeToggle } from "@/components/theme-toggle";
import { Icon } from "@/components/icons";
import { Avatar } from "@/components/ui";
import { AiAssistant } from "@/components/app/ai-assistant";
import { navForRole, primaryForRole } from "@/lib/nav";
import { ROLE_LABELS } from "@/lib/permissions";
import { requireContext } from "@/lib/session";
import { switchChild, switchOrganisation } from "@/app/actions/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const context = await requireContext();
  const items = navForRole(context.role);
  const primary = primaryForRole(context.role);
  const activeSession = new Date().getFullYear();
  const nameParts = context.user.name.trim().split(/\s+/);
  const photoSrc = context.user.image ? `/api/files/${context.user.image}` : null;
  const logoSrc = context.organisation.logoKey ? `/api/files/${context.organisation.logoKey}` : null;

  if (context.memberships.length === 0) redirect("/onboarding");

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17.5rem_1fr]">
      <aside className="glass sticky top-3 my-3 ml-3 hidden h-[calc(100dvh-1.5rem)] flex-col rounded-[2rem] lg:flex">
        <div className="flex h-16 items-center border-b border-[color:var(--glass-line)] px-4">
          <BrandLogo />
        </div>

        <div className="border-b border-[color:var(--glass-line)] p-3">
          <p className="mb-1.5 px-1 text-[0.6875rem] font-semibold text-muted">Workspace</p>
          {context.memberships.length > 1 ? (
            <form action={switchOrganisation} className="space-y-2">
              <label className="sr-only" htmlFor="sidebar-organisation">
                Active institute
              </label>
              <select
                id="sidebar-organisation"
                name="organisationId"
                defaultValue={context.organisation.id}
                className="input min-h-9 py-1.5 text-sm"
              >
                {context.memberships.map(({ organisation }) => (
                  <option key={organisation.id} value={organisation.id}>
                    {organisation.name}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn-secondary btn-sm w-full">
                Switch institute
              </button>
            </form>
          ) : (
            <div className="glass-pill w-full justify-start gap-2.5 rounded-2xl px-3 py-2 text-left">
              <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-primary-soft text-primary-deep">
                {logoSrc ? (
                  <Image src={logoSrc} alt="" width={36} height={36} className="h-full w-full object-cover" unoptimized />
                ) : (
                  <Icon name="building" size={18} />
                )}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{context.organisation.name}</p>
                <p className="mt-0.5 font-mono text-[0.6875rem] font-normal text-muted">{context.organisation.code}</p>
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <DesktopNav items={items} />
        </div>

        <div className="border-t border-[color:var(--glass-line)] p-3">
                      <div className="mb-2 flex items-center gap-2.5 rounded-2xl px-1 py-1.5">
            <Avatar first={nameParts[0] ?? "?"} last={nameParts[1]} src={photoSrc} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{context.user.name}</p>
              <p className="truncate text-[0.6875rem] text-muted">{ROLE_LABELS[context.role]}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <SignOutButton compact />
          </div>
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="glass sticky top-2 z-30 mx-2 rounded-[2rem] sm:top-3 sm:mx-4">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-2 lg:hidden">
              <BrandLogo responsive />
            </div>

            <div className="hidden min-w-0 flex-1 items-center gap-3 sm:flex">
              <form action="/search" className="relative max-w-md flex-1">
                <Icon
                  name="search"
                  size={17}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                />
                <input
                  type="search"
                  name="q"
                  placeholder="Search students, batches, circulars…"
                  aria-label="Search"
                  className="input min-h-9 rounded-full pl-9"
                />
              </form>
            </div>

            <div className="hidden sm:block">
              <span className="glass-pill">
                {activeSession}–{String(activeSession + 1).slice(2)}
              </span>
            </div>

            {/* One cluster, always on the right: menu, notices, profile. */}
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              <div className="lg:hidden">
                <MobileMenuButton items={items} />
              </div>
              <Link
                href="/circulars"
                className="press glass-control text-muted hover:text-ink"
                aria-label="Circulars and announcements"
                title="Circulars"
              >
                <Icon name="bell" size={19} />
              </Link>
              <ProfileMenu
                user={context.user}
                roleLabel={ROLE_LABELS[context.role]}
                organisation={{
                  name: context.organisation.name,
                  code: context.organisation.code,
                  logoKey: context.organisation.logoKey,
                }}
                isOwner={context.role === "owner"}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[color:var(--glass-line)] px-4 py-2 sm:px-6 lg:hidden">
            <p className="min-w-0 truncate text-xs font-medium text-muted">
              {context.organisation.name} · <span className="font-mono">{context.organisation.code}</span>
            </p>
            {context.memberships.length > 1 ? (
              <form action={switchOrganisation} className="flex items-center gap-1.5">
                <label className="sr-only" htmlFor="mobile-organisation">
                  Active institute
                </label>
                <select
                  id="mobile-organisation"
                  name="organisationId"
                  defaultValue={context.organisation.id}
                  className="max-w-[8.75rem] rounded-lg border border-[color:var(--glass-line)] bg-surface px-2 py-1 text-xs"
                >
                  {context.memberships.map(({ organisation }) => (
                    <option key={organisation.id} value={organisation.id}>
                      {organisation.name}
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn-secondary btn-sm px-2">
                  Switch
                </button>
              </form>
            ) : null}
          </div>

          {context.role === "parent" && context.children.length > 1 ? (
            <div className="border-t border-[color:var(--glass-line)] px-4 py-2 sm:px-6">
              <form action={switchChild} className="flex items-center gap-2">
                <Icon name="baby" size={16} className="shrink-0 text-muted" />
                <label htmlFor="active-child" className="shrink-0 text-xs font-medium text-muted">
                  Viewing
                </label>
                <select
                  id="active-child"
                  name="childId"
                  defaultValue={context.activeChildId ?? ""}
                  className="min-w-0 flex-1 rounded-lg border border-[color:var(--glass-line)] bg-surface px-2 py-1.5 text-xs font-medium"
                >
                  {context.children.map((child) => (
                    <option key={child.id} value={child.id}>
                      {child.firstName} {child.lastName}
                      {child.batchName ? ` · ${child.batchName}` : ""}
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn-secondary btn-sm">
                  Switch
                </button>
              </form>
            </div>
          ) : null}
        </header>
        <AiAssistant role={context.role} userName={context.user.name} />

        <main className="fade-up mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-28 sm:px-6 lg:pb-10">{children}</main>

        <BottomNav items={primary} />
      </div>
    </div>
  );
}
