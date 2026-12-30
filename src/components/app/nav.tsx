"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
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
                ? "bg-primary-soft/80 text-primary-deep shadow-[inset_0_0.0625rem_0_rgba(255,255,255,0.65)]"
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

type DragState = {
  pointerId: number;
  rect: { left: number; width: number };
  pad: number;
  tabWidth: number;
  startX: number;
  lastT: number;
  velocity: number;
  moved: boolean;
  suppressClick: boolean;
  tabs: HTMLElement[];
};

const PAD_REM = 0.3125;

/**
 * Floating Liquid Glass pill. The lens is a real object: it follows the finger
 * one to one, stretches while it is pulled, then springs to the nearest tab.
 * Everything moves with `transform` only, so nothing but the compositor runs.
 */
export function BottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const trackRef = useRef<HTMLUListElement>(null);
  const capsuleRef = useRef<HTMLSpanElement>(null);
  const frameRef = useRef(0);
  const motion = useRef({ x: 0, v: 0 });
  const [dragging, setDragging] = useState(false);
  const activeIndex = items.findIndex((item) => isActive(pathname, item.href));
  // The starting position never changes, so React never overwrites the
  // transform that the drag and the spring write directly on the lens.
  const [initialIndex] = useState(activeIndex >= 0 ? activeIndex : 0);
  const drag = useRef<DragState>({
    pointerId: -1,
    rect: { left: 0, width: 0 },
    pad: 0,
    tabWidth: 0,
    startX: 0,
    lastT: 0,
    velocity: 0,
    moved: false,
    suppressClick: false,
    tabs: [],
  });

  const paint = useCallback((x: number, stretch = 1) => {
    const capsule = capsuleRef.current;
    if (!capsule) return;
    motion.current.x = x;
    const squash = 1 - (stretch - 1) * 0.5;
    capsule.style.transform = `translate3d(${x * 100}%, 0, 0) scale(${stretch}, ${squash})`;
  }, []);

  const stop = useCallback(() => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
  }, []);

  /* Release phase: a spring, seeded with the speed of the finger. */
  const settle = useCallback(
    (target: number, velocity: number) => {
      stop();
      const m = motion.current;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        m.v = 0;
        paint(target);
        return;
      }
      m.v = Math.max(-14, Math.min(14, velocity));
      const stiffness = 240;
      const damping = 26;
      let last = performance.now();
      const step = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        const accel = (target - m.x) * stiffness - m.v * damping;
        m.v += accel * dt;
        m.x += m.v * dt;
        if (Math.abs(target - m.x) < 0.002 && Math.abs(m.v) < 0.05) {
          m.v = 0;
          paint(target);
          frameRef.current = 0;
          return;
        }
        paint(m.x, 1 + Math.min(0.14, Math.abs(target - m.x) * 0.18));
        frameRef.current = requestAnimationFrame(step);
      };
      frameRef.current = requestAnimationFrame(step);
    },
    [paint, stop],
  );

  useEffect(() => stop, [stop]);

  const firstRun = useRef(true);

  useEffect(() => {
    if (activeIndex < 0 || drag.current.pointerId !== -1) return;
    if (firstRun.current) {
      // First paint must not glide in from the wrong tab.
      firstRun.current = false;
      motion.current.x = activeIndex;
      paint(activeIndex);
      return;
    }
    settle(activeIndex, 0);
  }, [activeIndex, paint, settle]);

  function measure() {
    const track = trackRef.current;
    if (!track) return null;
    const rect = track.getBoundingClientRect();
    const rootSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const pad = rootSize * PAD_REM;
    const tabWidth = (rect.width - pad * 2) / items.length;
    if (!Number.isFinite(tabWidth) || tabWidth <= 0) return null;
    const tabs = Array.from(track.querySelectorAll<HTMLElement>("[data-tab]"));
    return { rect, pad, tabWidth, tabs };
  }

  function onPointerDown(event: React.PointerEvent<HTMLUListElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const box = measure();
    if (!box) return;
    stop();
    const state = drag.current;
    state.pointerId = event.pointerId;
    state.rect = box.rect;
    state.pad = box.pad;
    state.tabWidth = box.tabWidth;
    state.tabs = box.tabs;
    state.startX = event.clientX;
    state.lastT = performance.now();
    state.velocity = 0;
    state.moved = false;
    state.suppressClick = false;
    setDragging(true);
  }

  function onPointerMove(event: React.PointerEvent<HTMLUListElement>) {
    const state = drag.current;
    if (state.pointerId !== event.pointerId) return;
    const max = items.length - 1;
    let x = (event.clientX - state.rect.left - state.pad) / state.tabWidth - 0.5;
    // Rubber band at the two ends: the lens leans out, then gives up.
    if (x < 0) x *= 0.25;
    else if (x > max) x = max + (x - max) * 0.25;

    const now = performance.now();
    state.velocity = (x - motion.current.x) / Math.max(0.008, (now - state.lastT) / 1000);
    state.lastT = now;

    if (!state.moved && Math.abs(event.clientX - state.startX) > state.pad * 2) {
      state.moved = true;
      // Capture only after a real drag, so a plain tap still reaches the link.
      event.currentTarget.setPointerCapture(event.pointerId);
    }

    const pull = 1 + Math.min(0.18, Math.abs(x - Math.round(x)) * 0.34);
    paint(x, pull);

    for (let index = 0; index < state.tabs.length; index += 1) {
      state.tabs[index].classList.toggle("is-near", Math.abs(index - x) < 0.75);
    }
  }

  function finish(event: React.PointerEvent<HTMLUListElement>) {
    const state = drag.current;
    if (state.pointerId !== event.pointerId) return;
    state.pointerId = -1;
    setDragging(false);
    for (const tab of state.tabs) tab.classList.remove("is-near");

    const max = items.length - 1;
    const target = Math.max(0, Math.min(max, Math.round(motion.current.x)));

    if (!state.moved) {
      // A tap: the link navigates, the lens just settles back.
      settle(activeIndex >= 0 ? activeIndex : target, 0);
      return;
    }

    state.suppressClick = true;
    window.setTimeout(() => {
      state.suppressClick = false;
    }, 320);
    settle(target, state.velocity);
    if (target !== activeIndex) router.push(items[target].href);
  }

  function onPointerCancel() {
    const state = drag.current;
    if (state.pointerId === -1) return;
    state.pointerId = -1;
    setDragging(false);
    for (const tab of state.tabs) tab.classList.remove("is-near");
    settle(activeIndex >= 0 ? activeIndex : 0, 0);
  }

  return (
    <nav
      aria-label="Primary navigation"
      data-drag={dragging ? "true" : undefined}
      className="bottom-nav fixed bottom-[calc(env(safe-area-inset-bottom,0rem)+0.75rem)] left-1/2 z-40 w-[calc(100%-2rem)] max-w-[27rem] -translate-x-1/2 rounded-full lg:hidden"
    >
      <ul
        ref={trackRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={onPointerCancel}
        onClickCapture={(event) => {
          if (drag.current.suppressClick) {
            event.preventDefault();
            event.stopPropagation();
            drag.current.suppressClick = false;
          }
        }}
        className="relative flex items-stretch p-[0.3125rem]"
      >
        <span
          ref={capsuleRef}
          aria-hidden="true"
          className={`nav-capsule ${activeIndex >= 0 || dragging ? "" : "invisible"}`}
          style={{
            width: `calc((100% - 0.625rem) / ${items.length})`,
            transform: `translate3d(${initialIndex * 100}%, 0, 0)`,
          }}
        />
        {items.map((item, index) => {
          const active = index === activeIndex;
          return (
            <li key={item.href} className="min-w-0 flex-1 basis-0">
              <Link
                href={item.href}
                data-tab={index}
                draggable={false}
                aria-current={active ? "page" : undefined}
                title={item.label}
                className="relative z-10 flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-full px-1"
              >
                <span
                  className={`nav-tab-icon grid h-8 w-8 place-items-center rounded-full ${
                    active ? "nav-icon-on" : "text-muted"
                  }`}
                >
                  <Icon name={item.icon} size={21} />
                </span>
                <span
                  className={`nav-tab-label text-[0.6875rem] font-semibold leading-none ${
                    active ? "text-primary-deep" : "text-muted"
                  }`}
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
 * Top-right hamburger. Opens the full module list in a sheet that grows from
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
        className="menu-sheet glass-strong fixed inset-x-0 top-0 m-0 w-full max-w-none rounded-b-[2rem] p-0 text-ink backdrop:bg-[#08161c]/40 sm:top-5 sm:mx-auto sm:w-[calc(100%-2rem)] sm:max-w-md sm:rounded-[2rem]"
        aria-label="All modules"
      >
        <div className="flex items-center justify-between px-5 py-4">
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
                  active
                    ? "bg-primary-soft/80 text-primary-deep shadow-[inset_0_0.0625rem_0_rgba(255,255,255,0.55)]"
                    : "text-muted hover:bg-surface-2/70"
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
