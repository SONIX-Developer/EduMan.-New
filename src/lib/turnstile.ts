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
    const response = await fetch(SITEVERIFY, { method: "POST", body });
    const data = (await response.json()) as { success?: boolean; "error-codes"?: string[] };
    if (!data.success) {
      return {
        ok: false,
        skipped: false,
        error: "Human verification failed. Please try again.",
      };
    }
    return { ok: true, skipped: false };
  } catch {
    return { ok: false, skipped: false, error: "Verification service is unreachable. Try again." };
  }
}
