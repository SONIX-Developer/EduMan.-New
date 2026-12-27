import { fetchWithPolicy } from "./http";
import { logError, logInfo, logWarn } from "./log";

const RESEND_ENDPOINT = "https://api.resend.com/emails";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function emailLayout(opts: {
  heading: string;
  body: string;
  actionLabel?: string;
  actionUrl?: string;
  footer?: string;
}): string {
  const cta =
    opts.actionLabel && opts.actionUrl
      ? `<p style="margin:24px 0"><a href="${escapeHtml(opts.actionUrl)}" style="background:#204E72;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(opts.actionLabel)}</a></p>
         <p style="color:#5b6b7c;font-size:13px;word-break:break-all">If the button does not work, open this link:<br />${escapeHtml(opts.actionUrl)}</p>`
      : "";

  return `<!doctype html>
<html><body style="margin:0;background:#f8fafc;font-family:Inter,Arial,sans-serif;color:#0f172a">
  <div style="max-width:560px;margin:0 auto;padding:32px 20px">
    <div style="background:#204E72;color:#fff;padding:18px 24px;border-radius:12px 12px 0 0;font-size:20px;font-weight:700">EduMan.</div>
    <div style="background:#fff;padding:28px 24px;border:1px solid #e2e8f0;border-top:0;border-radius:0 0 12px 12px">
      <h1 style="margin:0 0 12px;font-size:22px">${escapeHtml(opts.heading)}</h1>
      <div style="line-height:1.6;color:#334155">${opts.body}</div>
      ${cta}
      <p style="margin-top:28px;color:#64748b;font-size:12px">${escapeHtml(
        opts.footer ?? "This is a transactional message from EduMan. Do not reply to this email.",
      )}</p>
    </div>
  </div>
</body></html>`;
}

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

export type SendEmailResult = { ok: boolean; dev: boolean; error?: string };

/**
 * Sends a transactional email through Resend. When RESEND_API_KEY is absent
 * (local development), the message is logged without any real delivery.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    logInfo("email.dev", {
      to: input.to,
      subject: input.subject,
      body: input.text ?? input.html.replace(/<[^>]+>/g, " ").slice(0, 500),
    });
    return { ok: true, dev: true };
  }

  const from = process.env.RESEND_FROM ?? "EduMan <noreply@example.com>";

  const startedAt = Date.now();
  try {
    const response = await fetchWithPolicy(
      RESEND_ENDPOINT,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          text: input.text,
        }),
      },
      // A POST is not retried: a retry could send the same mail twice.
      { label: "resend", timeoutMs: 10_000, retries: 0 },
    );

    const durationMs = Date.now() - startedAt;
    if (!response.ok) {
      const detail = await response.text();
      logError("email.failed", { status: response.status, durationMs, detail: detail.slice(0, 200) });
      return { ok: false, dev: false, error: "Email delivery failed" };
    }
    logInfo("email.sent", { durationMs });
    return { ok: true, dev: false };
  } catch (error) {
    logWarn("email.unreachable", {
      durationMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, dev: false, error: "Email provider unreachable" };
  }
}

export async function sendVerificationEmail(email: string, name: string, url: string) {
  return sendEmail({
    to: email,
    subject: "Verify your EduMan email",
    html: emailLayout({
      heading: "Verify your email",
      body: `<p>Hello ${escapeHtml(name)},</p><p>Confirm your email address to activate your EduMan account. This link expires soon.</p>`,
      actionLabel: "Verify email",
      actionUrl: url,
    }),
    text: `Hello ${name}, verify your EduMan email: ${url}`,
  });
}

export async function sendPasswordResetEmail(email: string, name: string, url: string) {
  return sendEmail({
    to: email,
    subject: "Reset your EduMan password",
    html: emailLayout({
      heading: "Reset your password",
      body: `<p>Hello ${escapeHtml(name)},</p><p>We received a request to reset your password. If this was not you, ignore this email.</p>`,
      actionLabel: "Reset password",
      actionUrl: url,
    }),
    text: `Hello ${name}, reset your EduMan password: ${url}`,
  });
}

export async function sendInvitationEmail(opts: {
  email: string;
  organisationName: string;
  inviterName: string;
  role: string;
  url: string;
}) {
  return sendEmail({
    to: opts.email,
    subject: `${opts.inviterName} invited you to ${opts.organisationName} on EduMan`,
    html: emailLayout({
      heading: `Join ${opts.organisationName}`,
      body: `<p>${escapeHtml(opts.inviterName)} invited you to EduMan as a <strong>${escapeHtml(
        opts.role,
      )}</strong>.</p><p>Accept the invitation to access your workspace. The invitation expires in 7 days.</p>`,
      actionLabel: "Accept invitation",
      actionUrl: opts.url,
    }),
    text: `${opts.inviterName} invited you to ${opts.organisationName} on EduMan: ${opts.url}`,
  });
}
