"use client";

import { useEffect, useState } from "react";
import { Icon } from "./icons";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("eduman-theme", next ? "dark" : "light");
    } catch {
      // Storage can be unavailable in private mode; theming still works for this page.
    }
    setDark(next);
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
