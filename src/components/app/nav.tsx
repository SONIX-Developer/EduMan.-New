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
            className={`group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150 ${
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

export function BottomNav({ items, allItems }: { items: NavItem[]; allItems?: NavItem[] }) {
  const pathname = usePathname();
  const menuItems = allItems ?? items;
  return (
    <nav
      aria-label="Primary navigation"
      className="glass fixed bottom-4 left-1/2 -translate-x-1/2 rounded-xl bg-white/80 backdrop-blur sm:max-w-md w-full z-40"
    >
      <div className="mx-auto flex max-w-full items-stretch">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 px-2 py-2 text-sm font-medium transition-colors rounded-xl ${
                active ? "text-primary" : "text-muted"
              }`}
            >
              {active ? (
                <span className="absolute top-1/2 -translate-y-1/2 h-1 w-4 rounded-full bg-primary" />
              ) : null}
              <span
                className={`grid h-7 w-9 place-items-center rounded-full transition-colors ${
                  active ? "bg-primary-soft" : ""
                }`}
              >
                <Icon name={item.icon} size={19} />
              </span>
              <span className="w-full truncate text-center">{item.label}</span>
            </Link>
          );
        })}
        <MobileMenu items={menuItems} />
      </div>
    </nav>
  );
}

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
        className="relative flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-medium text-muted sm:text-[11px]"
        aria-label="Open menu"
      >
        <span className="grid h-7 w-9 place-items-center">
          <Icon name="menu" size={19} />
        </span>
        <span>Menu</span>
      </button>

      <dialog
        ref={dialogRef}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === dialogRef.current) setOpen(false);
        }}
        className="glass-strong m-0 mt-auto w-full max-w-none rounded-t-3xl p-0 text-ink backdrop:bg-[#08161c]/50 backdrop:backdrop-blur-sm sm:mx-auto sm:mb-6 sm:max-w-md sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-[color:var(--glass-line)] px-5 py-3.5">
          <span className="font-display text-lg">All modules</span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="btn-ghost min-h-8 px-2"
            aria-label="Close menu"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="grid max-h-[65dvh] grid-cols-2 gap-1.5 overflow-y-auto p-3">
          {items.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-3 text-sm font-medium ${
                  active ? "bg-primary-soft text-primary-deep" : "text-muted hover:bg-surface-2"
                }`}
              >
                <Icon name={item.icon} size={18} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </dialog>
    </>
  );
}

function MobileMenu({ items }: { items: NavItem[] }) {
  return <MobileMenuButton items={items} />;
}

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5">
      <Image
        src="/images/eduman-logo-symbol.png"
        alt="EduMan"
        width={34}
        height={34}
        className="h-9 w-9 object-contain"
      />
      {!compact ? (
        <span className="font-display text-2xl leading-none text-ink">
          EduMan<span className="text-accent">.</span>
        </span>
      ) : null}
    </Link>
  );
}
