import { fetchWithPolicy } from "./http";

/**
 * Checks that an email address is well formed and that its domain can
 * receive mail. Uses DNS-over-HTTPS so it works in Node.js and in Cloudflare
 * Workers. Demo accounts and local `.local` addresses are always allowed.
 */
export const DEMO_EMAILS = new Set([
  "owner@eduman.local",
  "teacher@eduman.local",
  "staff@eduman.local",
  "parent@eduman.local",
  "parent2@eduman.local",
]);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

const cache = new Map<string, boolean>();

export function isDemoEmail(email: string): boolean {
  return DEMO_EMAILS.has(email.trim().toLowerCase());
}

async function domainHasMx(domain: string): Promise<boolean> {
  const cached = cache.get(domain);
  if (cached !== undefined) return cached;

  async function lookup(type: "MX" | "A"): Promise<boolean> {
    try {
      const response = await fetchWithPolicy(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`,
        { headers: { accept: "application/dns-json" } },
        { label: "dns", timeoutMs: 3_000, retries: 1, backoffMs: 150 },
      );
      if (!response.ok) return false;
      const data = (await response.json()) as { Answer?: Array<{ type?: number; data?: string }> };
      const answers = data.Answer ?? [];
      if (type === "MX") return answers.some((answer) => answer.type === 15 && Boolean(answer.data));
      return answers.some((answer) => answer.type === 1 && Boolean(answer.data));
    } catch {
      // If DNS lookup itself fails, do not block a real user.
      return true;
    }
  }

  let ok = await lookup("MX");
  if (!ok) ok = await lookup("A");
  // A transient lookup failure returns true above. Cache only clear results.
  cache.set(domain, ok);
  return ok;
}

export type EmailCheck = { ok: boolean; status: "ok" | "invalid" | "no-mailbox"; message?: string };

export async function checkEmailDeliverable(email: string): Promise<EmailCheck> {
  const value = email.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(value)) {
    return { ok: false, status: "invalid", message: "Enter a valid email address." };
  }
  if (isDemoEmail(value) || value.endsWith(".local")) return { ok: true, status: "ok" };

  const domain = value.split("@")[1] ?? "";
  if (!DOMAIN_PATTERN.test(domain)) {
    return { ok: false, status: "invalid", message: "Enter a valid email address." };
  }
  const hasMailbox = await domainHasMx(domain);
  if (!hasMailbox) {
    return {
      ok: false,
      status: "no-mailbox",
      message: "This email domain cannot receive mail. Check the address.",
    };
  }
  return { ok: true, status: "ok" };
}
