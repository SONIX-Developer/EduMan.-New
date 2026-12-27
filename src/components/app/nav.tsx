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
            className={`press group relative flex min-h-11 items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium ${
              active
                ? "bg-primary-soft/80 text-primary-deep shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]"
                : "text-muted hover:bg-surface-2/80 hover:text-ink"
            }`}
          >
            {active ? (
              <span className="absolute left-1.5 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-primary" />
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
 * Floating glass pill. The active tab sits in its own capsule that glides
 * between items. Tabs are equal width, so the capsule needs no measurement.
 */
export function BottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const activeIndex = items.findIndex((item) => isActive(pathname, item.href));
  const capsuleWidth = `calc((100% - 0.75rem) / ${items.length})`;

  return (
    <nav
      aria-label="Primary navigation"
      className="bottom-nav fixed bottom-[calc(env(safe-area-inset-bottom,0px)+0.85rem)] left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-full lg:hidden"
    >
      <ul className="relative flex items-stretch py-1.5">
        {activeIndex >= 0 ? (
          <span
            aria-hidden="true"
            className="nav-capsule"
            style={{
              left: "0.375rem",
              width: capsuleWidth,
              transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
            }}
          />
        ) : null}
        {items.map((item, index) => {
          const active = index === activeIndex;
          return (
            <li key={item.href} className="min-w-0 flex-1 basis-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                title={item.label}
                className="press relative z-10 flex min-h-14 items-center justify-center rounded-[1.35rem]"
              >
                <span
                  className={`grid h-10 w-10 place-items-center rounded-full transition-[color,transform] duration-200 ${
                    active ? "nav-icon-on -translate-y-px" : "text-muted"
                  }`}
                >
                  <Icon name={item.icon} size={22} />
                </span>
                <span className="sr-only">{item.label}</span>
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
        className="press glass-control text-ink"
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
        className="menu-sheet glass-strong fixed inset-x-0 top-0 m-0 w-full max-w-none rounded-b-[2rem] border-x-0 border-t-0 p-0 text-ink backdrop:bg-[#08161c]/40 backdrop:backdrop-blur-md sm:top-5 sm:mx-auto sm:w-[calc(100%-2rem)] sm:max-w-md sm:rounded-[2rem]"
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
                className={`press flex min-h-11 items-center gap-2.5 rounded-2xl px-3.5 py-3 text-sm font-medium ${
                  active ? "bg-primary-soft/80 text-primary-deep shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]" : "text-muted hover:bg-surface-2/70"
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

export function BrandLogo({ compact = false, responsive = false }: { compact?: boolean; responsive?: boolean }) {
  return (
    <Link href="/dashboard" className="flex min-w-0 shrink-0 items-center gap-2.5" aria-label="EduMan home">
      <Image
        src="/images/eduman-logo-symbol.png"
        alt=""
        width={48}
        height={48}
        className="h-11 w-11 shrink-0 object-contain sm:h-12 sm:w-12"
      />
      {!compact ? (
        <span
          className={`font-display text-3xl leading-none tracking-tight text-ink ${
            responsive ? "hidden sm:inline" : ""
          }`}
        >
          EduMan<span className="text-accent">.</span>
        </span>
      ) : null}
    </Link>
  );
}
