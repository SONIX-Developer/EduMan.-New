"use client";

import { useState } from "react";
import { Alert, Field } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

export function ResendVerification({ email: initialEmail }: { email?: string }) {
  const [email, setEmail] = useState(initialEmail ?? "");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await authClient.sendVerificationEmail({
        email: email.trim().toLowerCase(),
        callbackURL: "/dashboard",
      });
      setSent(true);
    } catch {
      setError("Could not send the verification email. Try again shortly.");
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return <Alert tone="success">Verification email sent. Check your inbox and spam folder.</Alert>;
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {error ? <Alert tone="error">{error}</Alert> : null}
      <Field label="Account email" htmlFor="verify-email">
        <input
          id="verify-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          className="input"
          placeholder="you@institute.edu"
        />
      </Field>
      <button type="submit" className="btn-secondary w-full" disabled={loading}>
        {loading ? "Sending…" : "Resend verification email"}
      </button>
    </form>
  );
}
