"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { GoogleButton } from "@/components/auth/google-button";
import { PasswordChecklist, passwordRules } from "@/components/auth/password-checklist";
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

type EmailState = { checking: boolean; ok: boolean; message: string };

export function SignupForm({ googleEnabled = false }: { googleEnabled?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [emailState, setEmailState] = useState<EmailState | null>(null);
  const emailSeq = useRef(0);

  useEffect(() => setReady(true), []);

  // Check the email domain while the user types (debounced).
  useEffect(() => {
    const value = email.trim().toLowerCase();
    if (!value || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
      setEmailState(null);
      return;
    }
    const seq = ++emailSeq.current;
    setEmailState({ checking: true, ok: false, message: "Checking email…" });
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/auth/email-check?email=${encodeURIComponent(value)}`);
        const data = (await response.json()) as { ok?: boolean; message?: string };
        if (seq !== emailSeq.current) return;
        setEmailState({
          checking: false,
          ok: Boolean(data.ok),
          message: data.message ?? (data.ok ? "Email looks good." : "Check the email address."),
        });
      } catch {
        if (seq !== emailSeq.current) return;
        setEmailState({ checking: false, ok: true, message: "" });
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [email]);

  const rulesPass = passwordRules(password).every((rule) => rule.pass);
  const match = password.length > 0 && password === confirm;
  const emailOk = emailState === null || emailState.ok;
  const canSubmit = ready && !loading && rulesPass && match && emailOk && emailState?.checking !== true;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const token = String(new FormData(event.currentTarget).get("turnstileToken") ?? "");
    const cleanEmail = email.trim().toLowerCase();

    if (name.trim().length < 2) return setError("Enter your full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) return setError("Enter a valid email address.");
    if (emailState && !emailState.ok) return setError(emailState.message);
    if (!rulesPass) return setError("Password must be at least 8 characters and include a letter and a number.");
    if (password !== confirm) return setError("Passwords do not match.");

    setLoading(true);
    try {
      const { error: authError } = await authClient.signUp.email({
        name: name.trim(),
        email: cleanEmail,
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
        router.replace(`/verify-email?email=${encodeURIComponent(cleanEmail)}`);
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
    <div className="space-y-4">
      <GoogleButton enabled={googleEnabled} label="Sign up with Google" />

      <div className="flex items-center gap-3">
        <div className="h-[0.0625rem] flex-1 bg-line" />
        <span className="text-xs font-medium text-muted">or with email</span>
        <div className="h-[0.0625rem] flex-1 bg-line" />
      </div>

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error ? <Alert tone="error">{error}</Alert> : null}

        <Field label="Full name" htmlFor="name" required>
          <input
            id="name"
            name="name"
            autoComplete="name"
            required
            className="input"
            placeholder="Ananya Rao"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>

        <Field
          label="Email address"
          htmlFor="email"
          required
          error={emailState && !emailState.checking && !emailState.ok ? emailState.message : undefined}
          hint={emailState?.ok ? emailState.message : undefined}
        >
          <div className="relative">
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              className="input pr-10"
              placeholder="you@institute.edu"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={emailState ? !emailState.ok : undefined}
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
              {emailState?.checking ? (
                <span className="block h-4 w-4 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
              ) : emailState?.ok ? (
                <Icon name="check-circle" size={17} className="text-success" />
              ) : emailState && !emailState.ok ? (
                <Icon name="x-circle" size={17} className="text-danger" />
              ) : null}
            </span>
          </div>
        </Field>

        <Field label="Password" htmlFor="password" required>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            className="input"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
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
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </Field>

        <PasswordChecklist password={password} confirm={confirm} showMatch />

        <TurnstileField siteKey={siteKey} />

        <button type="submit" className="btn-primary w-full" disabled={!canSubmit}>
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
    </div>
  );
}
