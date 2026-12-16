"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "./icons";

function subscribeToTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function getThemeSnapshot() {
  return document.documentElement.classList.contains("dark");
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { finished: Promise<void> };
};

/**
 * One tap changes the theme. The new colours spread from the icon the user
 * pressed, and the sun / moon icon turns in place.
 */
export function ThemeToggle({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  const dark = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => false);

  function toggle(event: React.MouseEvent<HTMLButtonElement>) {
    const button = event.currentTarget;
    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const root = document.documentElement;
    root.style.setProperty("--theme-x", `${x}px`);
    root.style.setProperty("--theme-y", `${y}px`);

    const apply = () => {
      const next = !root.classList.contains("dark");
      root.classList.toggle("dark", next);
      root.classList.add("theme-changing");
      try {
        localStorage.setItem("eduman-theme", next ? "dark" : "light");
      } catch {
        // Storage can be unavailable in private mode; theming still works for this page.
      }
      window.setTimeout(() => root.classList.remove("theme-changing"), 480);
    };

    const doc = document as ViewTransitionDocument;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (doc.startViewTransition && !reduceMotion) {
      doc.startViewTransition(apply);
    } else {
      apply();
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={`press theme-toggle ${compact ? "theme-toggle-compact" : ""} ${className}`}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      aria-pressed={dark}
      title={dark ? "Light theme" : "Dark theme"}
    >
      <span className={`theme-icon ${dark ? "is-dark" : "is-light"}`} aria-hidden="true">
        <span className="theme-icon-part theme-icon-sun">
          <Icon name="sun" size={compact ? 18 : 19} />
        </span>
        <span className="theme-icon-part theme-icon-moon">
          <Icon name="moon" size={compact ? 18 : 19} />
        </span>
      </span>
      {!compact ? <span className="hidden lg:inline">{dark ? "Light" : "Dark"}</span> : null}
    </button>
  );
}
