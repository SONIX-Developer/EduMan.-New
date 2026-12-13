"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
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

export function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const password = String(formData.get("password") ?? "");
    const confirm = String(formData.get("confirm") ?? "");
    const token = String(formData.get("turnstileToken") ?? "");

    if (name.length < 2) return setError("Enter your full name.");
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return setError("Password must be at least 8 characters and include a letter and a number.");
    }
    if (password !== confirm) return setError("Passwords do not match.");

    setLoading(true);
    try {
      const { error: authError } = await authClient.signUp.email({
        name,
        email,
        password,
        fetchOptions: token ? { headers: { "x-turnstile-token": token } } : undefined,
      });

      if (authError) {
        setError(authError.message ?? "Could not create the account.");
        resetTurnstile();
        return;
      }

      const session = await authClient.getSession();
      if (!session.data) {
        router.replace(`/verify-email?email=${encodeURIComponent(email)}`);
        return;
      }

      const next = searchParams.get("next");
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/onboarding");
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
      resetTurnstile();
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <Alert tone="error">{error}</Alert> : null}

      <Field label="Full name" htmlFor="name" required>
        <input id="name" name="name" autoComplete="name" required className="input" placeholder="Ananya Rao" />
      </Field>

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

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Password" htmlFor="password" required hint="At least 8 characters, letter + number.">
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            className="input"
          />
        </Field>
        <Field label="Confirm password" htmlFor="confirm" required>
          <input
            id="confirm"
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
            className="input"
          />
        </Field>
      </div>

      <TurnstileField siteKey={siteKey} />

      <button type="submit" className="btn-primary w-full" disabled={loading}>
        {loading ? "Creating account…" : "Create account"}
        {!loading ? <Icon name="arrow-right" size={18} /> : null}
      </button>

      <p className="text-xs text-muted">
        By creating an account you agree to use EduMan lawfully and to enter only data you are allowed to
        process. See the <Link href="/privacy" className="link">privacy notice</Link>.
      </p>
      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="link">
          Sign in
        </Link>
      </p>
    </form>
  );
}
