"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { GoogleButton } from "@/components/auth/google-button";
import { Icon } from "@/components/icons";
import { TurnstileField } from "@/components/turnstile";
import { Alert, Field } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

function resetTurnstile() {
  try {
    (window as unknown as { turnstile?: { reset: () => void } }).turnstile?.reset();
  } catch {
    // Widget is optional in local development.
  }
}

export function LoginForm({ googleEnabled = false }: { googleEnabled?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Keep the button inert until React is ready. A native submit before
  // hydration would put the password in the URL.
  const [ready, setReady] = useState(false);
  const next = searchParams.get("next");

  useEffect(() => setReady(true), []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    const formData = new FormData(event.currentTarget);
    const token = String(formData.get("turnstileToken") ?? "");

    try {
      const { error: authError } = await authClient.signIn.email({
        email: String(formData.get("email") ?? "").trim(),
        password: String(formData.get("password") ?? ""),
        rememberMe: true,
        fetchOptions: token ? { headers: { "x-turnstile-token": token } } : undefined,
      });

      if (authError) {
        setError(authError.message ?? "Could not sign in. Check your details and try again.");
        resetTurnstile();
        return;
      }

      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
      router.replace(safeNext);
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
      resetTurnstile();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <GoogleButton enabled={googleEnabled} label="Continue with Google" callbackURL="/dashboard" />

      <div className="flex items-center gap-3">
        <div className="h-[0.0625rem] flex-1 bg-line" />
        <span className="text-xs font-medium text-muted">or with email</span>
        <div className="h-[0.0625rem] flex-1 bg-line" />
      </div>

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {searchParams.get("reset") ? (
          <Alert tone="success" title="Password updated">
            Sign in with your new password.
          </Alert>
        ) : null}
        {error ? <Alert tone="error">{error}</Alert> : null}

        <Field label="Email address" htmlFor="email" required>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="input"
            placeholder="you@institute.edu"
          />
        </Field>

        <Field label="Password" htmlFor="password" required>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="input"
            placeholder="Your password"
          />
        </Field>

        <div className="flex items-center justify-between">
          <Link href="/forgot-password" className="link text-sm">
            Forgot password?
          </Link>
        </div>

        <TurnstileField siteKey={siteKey} />

        <button type="submit" className="btn-primary w-full" disabled={loading || !ready}>
          {loading ? "Signing in…" : "Sign in"}
          {!loading ? <Icon name="arrow-right" size={18} /> : null}
        </button>

        <p className="text-center text-sm text-muted">
          New to EduMan?{" "}
          <Link href="/signup" className="link">
            Create an account
          </Link>
        </p>
      </form>
    </div>
  );
}
