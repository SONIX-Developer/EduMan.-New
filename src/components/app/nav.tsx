"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import type { NavItem } from "@/lib/nav";

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function DesktopNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main navigation" className="space-y-1">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`press group relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium ${
              active
                ? "bg-primary-soft/90 text-primary-deep shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]"
                : "text-muted hover:bg-surface-2 hover:text-ink"
            }`}
          >
            {active ? (
              <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary" />
            ) : null}
            <Icon name={item.icon} size={18} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Floating primary navigation. On compact screens it is the tab bar; on
 * large screens the sidebar takes over.
 */
export function BottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary navigation"
      className="bottom-nav fixed bottom-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-3xl lg:hidden"
    >
      <ul className="flex items-stretch gap-0.5 p-1">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href} className="min-w-0 flex-1">
                    <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`press flex min-h-[3.25rem] flex-col items-center justify-center gap-1 rounded-2xl px-0.5 py-1.5 text-[0.6875rem] leading-none ${
                  active ? "text-primary-deep" : "text-muted"
                }`}
              >
                <span
                  className={`grid h-7 w-12 place-items-center rounded-full ${
                    active ? "bg-primary-soft" : ""
                  }`}
                >
                  <Icon name={item.icon} size={19} />
                </span>
                <span
                  className={`w-full truncate text-center ${active ? "font-semibold" : "font-medium"}`}
                >
                  {item.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Top-left hamburger. Opens the full module list in a sheet that grows from
 * the trigger, so the spatial relationship stays clear.
 */
export function MobileMenuButton({ items }: { items: NavItem[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="press grid h-11 w-11 place-items-center rounded-xl border border-[color:var(--glass-line)] bg-surface-2/70 text-ink"
        aria-label="Open menu"
        aria-haspopup="dialog"
      >
        <Icon name="menu" size={20} />
      </button>

      <dialog
        ref={dialogRef}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === dialogRef.current) setOpen(false);
        }}
        className="menu-sheet glass-strong fixed inset-x-0 top-0 m-0 w-full max-w-none rounded-b-3xl border-x-0 border-t-0 p-0 text-ink backdrop:bg-[#08161c]/45 backdrop:backdrop-blur-sm sm:top-5 sm:mx-auto sm:w-[calc(100%-2rem)] sm:max-w-md sm:rounded-3xl"
        aria-label="All modules"
      >
        <div className="flex items-center justify-between border-b border-[color:var(--glass-line)] px-5 py-3.5">
          <span className="font-display text-lg">All modules</span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="press grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2"
            aria-label="Close menu"
          >
            <Icon name="close" size={19} />
          </button>
        </div>
        <nav aria-label="All modules" className="grid max-h-[70dvh] grid-cols-2 gap-1.5 overflow-y-auto p-3">
          {items.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`press flex min-h-11 items-center gap-2.5 rounded-2xl px-3 py-3 text-sm font-medium ${
                  active ? "bg-primary-soft text-primary-deep" : "text-muted hover:bg-surface-2"
                }`}
              >
                <Icon name={item.icon} size={18} />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </dialog>
    </>
  );
}

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/dashboard" className="flex shrink-0 items-center gap-2.5" aria-label="EduMan home">
      <Image
        src="/images/eduman-logo-symbol.png"
        alt=""
        width={48}
        height={48}
        className="h-11 w-11 shrink-0 object-contain sm:h-12 sm:w-12"
      />
      {!compact ? (
        <span className="font-display text-3xl leading-none tracking-tight text-ink">
          EduMan<span className="text-accent">.</span>
        </span>
      ) : null}
    </Link>
  );
}
