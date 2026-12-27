/**
 * Structured logs: one JSON line per event, with a request id and no secrets
 * or full email addresses. Cloudflare captures these in Workers Logs.
 */

type Level = "debug" | "info" | "warn" | "error";

const SENSITIVE_KEY = /(password|token|secret|authorization|cookie|api[-_]?key|session)/i;

function maskEmail(value: string): string {
  const [name, domain] = value.split("@");
  if (!domain) return value;
  const head = name.slice(0, 1);
  return `${head}***@${domain}`;
}

const EMAIL_VALUE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 3) return "[truncated]";
  if (typeof value === "string") {
    const clipped = value.length > 300 ? `${value.slice(0, 300)}…` : value;
    return EMAIL_VALUE.test(clipped) ? maskEmail(clipped) : clipped;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Error) return { name: value.name, message: value.message };
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => clean(item, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SENSITIVE_KEY.test(key) ? "[redacted]" : clean(item, depth + 1);
    }
    return out;
  }
  return "[unserializable]";
}

export function logEvent(level: Level, event: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({
    level,
    event,
    time: new Date().toISOString(),
    ...(clean(fields) as Record<string, unknown>),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export const logInfo = (event: string, fields?: Record<string, unknown>) => logEvent("info", event, fields);
export const logWarn = (event: string, fields?: Record<string, unknown>) => logEvent("warn", event, fields);
export const logError = (event: string, fields?: Record<string, unknown>) => logEvent("error", event, fields);

/**
 * Reuses an upstream request id when the edge or a proxy already set one, so
 * one request can be followed across hops. Falls back to a fresh UUID.
 */
export function requestId(request?: Request): string {
  const upstream =
    request?.headers.get("cf-ray")?.split("-")[0] ?? request?.headers.get("x-request-id") ?? "";
  return /^[A-Za-z0-9_-]{6,64}$/.test(upstream) ? upstream : crypto.randomUUID();
}
