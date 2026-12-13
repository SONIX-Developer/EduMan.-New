"use client";

import { useState } from "react";
import { Icon } from "./icons";

export function CopyButton({ value, label = "Copy link" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button type="button" onClick={copy} className="btn-secondary btn-sm">
      <Icon name={copied ? "check" : "link"} size={14} />
      {copied ? "Copied" : label}
    </button>
  );
}
