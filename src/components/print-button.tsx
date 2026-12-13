"use client";

import { Icon } from "./icons";

export function PrintButton({ label = "Print / Save as PDF" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn-primary">
      <Icon name="printer" size={17} />
      {label}
    </button>
  );
}
