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
    <nav aria-label="Main navigation" className="space-y-0.5">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded px-3 py-2 text-sm font-medium transition-colors ${
              active
                ? "bg-primary-soft text-primary-deep"
                : "text-muted hover:bg-surface-2 hover:text-ink"
            }`}
          >
            <Icon name={item.icon} size={18} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium ${
                active ? "text-primary" : "text-muted"
              }`}
            >
              <Icon name={item.icon} size={20} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
        <MobileMenu items={items} />
      </div>
    </nav>
  );
}

function MobileMenu({ items }: { items: NavItem[] }) {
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
        className="flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium text-muted"
        aria-label="Open menu"
      >
        <Icon name="menu" size={20} />
        <span>Menu</span>
      </button>

      <dialog
        ref={dialogRef}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === dialogRef.current) setOpen(false);
        }}
        className="m-0 mt-auto w-full max-w-none rounded-t-xl border border-line bg-surface p-0 text-ink backdrop:bg-black/40 sm:mx-auto sm:mb-6 sm:max-w-md sm:rounded-xl"
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="text-sm font-semibold">All modules</span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="btn-ghost min-h-8 px-2"
            aria-label="Close menu"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="grid max-h-[65dvh] grid-cols-2 gap-1 overflow-y-auto p-3">
          {items.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded px-3 py-3 text-sm font-medium ${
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
