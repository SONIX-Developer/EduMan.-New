import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandLogo, BottomNav, DesktopNav } from "@/components/app/nav";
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

  if (context.memberships.length === 0) redirect("/onboarding");

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[258px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-16 items-center border-b border-line px-4">
          <BrandLogo />
        </div>

        <div className="border-b border-line p-3">
          <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
            Workspace
          </p>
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
            <div className="rounded bg-surface-2 px-3 py-2">
              <p className="truncate text-sm font-semibold text-ink">{context.organisation.name}</p>
              <p className="mt-0.5 font-mono text-[11px] text-muted">{context.organisation.code}</p>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <DesktopNav items={items} />
        </div>

        <div className="border-t border-line p-3">
          <div className="mb-2 flex items-center gap-2.5 rounded px-1 py-1.5">
            <Avatar first={context.user.name.charAt(0)} last={context.user.name.split(" ")[1]} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{context.user.name}</p>
              <p className="truncate text-[11px] text-muted">{ROLE_LABELS[context.role]}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <SignOutButton />
          </div>
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <div className="lg:hidden">
              <BrandLogo compact />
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
                  className="input min-h-9 pl-9"
                />
              </form>
            </div>

            <div className="ml-auto flex items-center gap-1.5">
              <span className="hidden rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-semibold text-muted sm:inline">
                {activeSession}–{String(activeSession + 1).slice(2)}
              </span>
              <Link
                href="/circulars"
                className="btn-ghost min-h-9 px-2"
                aria-label="Circulars and announcements"
                title="Circulars"
              >
                <Icon name="bell" size={19} />
              </Link>
              <Link href="/settings" className="lg:hidden" aria-label="Account settings">
                <Avatar
                  first={context.user.name.charAt(0)}
                  last={context.user.name.split(" ")[1]}
                  size="sm"
                />
              </Link>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2 sm:px-6 lg:hidden">
            <p className="truncate text-xs font-medium text-muted">
              {context.organisation.name} · <span className="font-mono">{context.organisation.code}</span>
            </p>
            {context.memberships.length > 1 ? (
              <form action={switchOrganisation}>
                <label className="sr-only" htmlFor="mobile-organisation">
                  Active institute
                </label>
                <select
                  id="mobile-organisation"
                  name="organisationId"
                  defaultValue={context.organisation.id}
                  className="max-w-[140px] rounded border border-line bg-surface px-2 py-1 text-xs"
                >
                  {context.memberships.map(({ organisation }) => (
                    <option key={organisation.id} value={organisation.id}>
                      {organisation.name}
                    </option>
                  ))}
                </select>
                <button type="submit" className="sr-only">
                  Switch
                </button>
              </form>
            ) : null}
          </div>

          {context.role === "parent" && context.children.length > 1 ? (
            <div className="border-t border-line bg-surface-2 px-4 py-2 sm:px-6">
              <form action={switchChild} className="flex items-center gap-2">
                <Icon name="baby" size={16} className="shrink-0 text-muted" />
                <label htmlFor="active-child" className="shrink-0 text-xs font-medium text-muted">
                  Viewing
                </label>
                <select
                  id="active-child"
                  name="childId"
                  defaultValue={context.activeChildId ?? ""}
                  className="min-w-0 flex-1 rounded border border-line bg-surface px-2 py-1.5 text-xs font-medium"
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

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-10">{children}</main>

        <BottomNav items={primary} />
      </div>
    </div>
  );
}
