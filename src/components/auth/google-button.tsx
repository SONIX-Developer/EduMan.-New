"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function GoogleButton({
  enabled,
  label = "Continue with Google",
  callbackURL = "/onboarding",
}: {
  enabled: boolean;
  label?: string;
  callbackURL?: string;
}) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function onClick() {
    setMessage(null);
    if (!enabled) {
      setMessage("Google sign-in is not set up yet. Use email and password for now.");
      return;
    }
    setLoading(true);
    try {
      const { error } = await authClient.signIn.social({ provider: "google", callbackURL });
      if (error) {
        setMessage(error.message ?? "Google sign-in did not start. Try again.");
        setLoading(false);
      }
    } catch {
      setMessage("Google sign-in did not start. Try again.");
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <button type="button" onClick={onClick} disabled={loading} className="btn-google w-full">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.5 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.57-5.17 3.57-8.65Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.95H1.27v3.09A12 12 0 0 0 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.27 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.37-2.29V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4-3.09Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4 3.09C6.22 6.88 8.87 4.77 12 4.77Z"
          />
        </svg>
        {loading ? "Opening Google…" : label}
      </button>
      {message ? (
        <p className="rounded-2xl border border-[color:var(--glass-line)] bg-surface-2/70 px-3 py-2 text-xs text-muted">
          {message}
        </p>
      ) : null}
    </div>
  );
}
