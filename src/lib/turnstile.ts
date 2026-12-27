import { fetchWithPolicy } from "./http";
import { logWarn } from "./log";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type TurnstileResult = { ok: boolean; skipped: boolean; error?: string };

/**
 * Server-side Turnstile validation through Siteverify. When no secret is
 * configured (local development), validation is skipped with a warning.
 */
export async function verifyTurnstile(
  token: string | null | undefined,
  remoteIp?: string,
): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    return { ok: true, skipped: true };
  }
  if (!token) {
    return { ok: false, skipped: false, error: "Please complete the human verification challenge." };
  }

  const body = new URLSearchParams();
  body.set("secret", secret);
  body.set("response", token);
  if (remoteIp) body.set("remoteip", remoteIp);

  try {
    // Captcha verification is idempotent for a single token, but a POST here
    // is still not retried so a slow check cannot hold the sign-in open.
    const response = await fetchWithPolicy(
      SITEVERIFY,
      { method: "POST", body },
      { label: "turnstile", timeoutMs: 5_000, retries: 0 },
    );
    const data = (await response.json()) as { success?: boolean; "error-codes"?: string[] };
    if (!data.success) {
      return {
        ok: false,
        skipped: false,
        error: "Human verification failed. Please try again.",
      };
    }
    return { ok: true, skipped: false };
  } catch (error) {
    logWarn("turnstile.unreachable", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, skipped: false, error: "Verification service is unreachable. Try again." };
  }
}
