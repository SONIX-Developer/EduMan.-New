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

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const dark = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => false);

  function toggle() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("eduman-theme", next ? "dark" : "light");
    } catch {
      // Storage can be unavailable in private mode; theming still works for this page.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={`btn-ghost ${compact ? "min-h-8 px-2" : ""}`}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Light theme" : "Dark theme"}
    >
      <Icon name={dark ? "sun" : "moon"} size={18} />
      {!compact ? <span className="hidden lg:inline">{dark ? "Light" : "Dark"}</span> : null}
    </button>
  );
}
