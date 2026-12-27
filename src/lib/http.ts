/**
 * Outbound HTTP with a timeout, bounded retries and a small circuit breaker.
 * Every external call (email, captcha, DNS, AI, object storage) goes through
 * here so a slow or failing provider cannot hold a request open.
 */

export type HttpPolicy = {
  /** Per-attempt timeout. Default 8 seconds. */
  timeoutMs?: number;
  /** Extra attempts for idempotent calls. Default 2. */
  retries?: number;
  /** First backoff step. Default 250 ms, doubled per attempt. */
  backoffMs?: number;
  /** Name used in logs and for the circuit breaker. */
  label?: string;
};

export class HttpError extends Error {
  status: number;
  timedOut: boolean;

  constructor(message: string, status: number, timedOut = false) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.timedOut = timedOut;
  }
}

const BREAKER_THRESHOLD = 5;
const BREAKER_COOLDOWN_MS = 30_000;

type BreakerEntry = { failures: number; openedAt: number };
const breakers = new Map<string, BreakerEntry>();

function retryableStatus(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

function retryableMethod(method: string): boolean {
  // POST is excluded on purpose: a retried POST can charge twice or send a
  // second email. Only methods that are safe to repeat are retried.
  return method === "GET" || method === "HEAD" || method === "PUT" || method === "DELETE";
}

function breakerOpen(label: string): boolean {
  const entry = breakers.get(label);
  if (!entry) return false;
  if (Date.now() - entry.openedAt > BREAKER_COOLDOWN_MS) {
    breakers.delete(label);
    return false;
  }
  return entry.failures >= BREAKER_THRESHOLD;
}

function recordFailure(label: string) {
  const entry = breakers.get(label) ?? { failures: 0, openedAt: Date.now() };
  entry.failures += 1;
  if (entry.failures >= BREAKER_THRESHOLD) entry.openedAt = Date.now();
  breakers.set(label, entry);
}

function recordSuccess(label: string) {
  breakers.delete(label);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryDelayMs(response: Response | null, attempt: number, backoffMs: number): number {
  const retryAfter = response?.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) return Math.min(2_000, seconds * 1_000);
  }
  return Math.min(2_000, backoffMs * 2 ** attempt);
}

/**
 * Runs a fetch with a hard timeout, retries for safe methods, and a breaker
 * that stops hammering a provider that just failed several times in a row.
 */
export async function fetchWithPolicy(
  input: string | URL,
  init: RequestInit = {},
  policy: HttpPolicy = {},
): Promise<Response> {
  const { timeoutMs = 8_000, retries = 2, backoffMs = 250, label = "http" } = policy;
  const method = (init.method ?? "GET").toUpperCase();
  const attempts = retryableMethod(method) ? retries : 0;

  if (breakerOpen(label)) {
    throw new HttpError(`${label} is temporarily unavailable`, 503);
  }

  let lastError: unknown = null;

  for (let attempt = 0; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response | null = null;

    try {
      response = await fetch(input, { ...init, signal: controller.signal });
      if (retryableStatus(response.status) && attempt < attempts) {
        await sleep(retryDelayMs(response, attempt, backoffMs));
        continue;
      }
      if (response.status >= 500 || response.status === 429) {
        recordFailure(label);
      } else {
        recordSuccess(label);
      }
      return response;
    } catch (error) {
      lastError = error;
      const timedOut = controller.signal.aborted;
      if (attempt < attempts) {
        await sleep(retryDelayMs(response, attempt, backoffMs));
        continue;
      }
      recordFailure(label);
      throw new HttpError(
        timedOut ? `${label} timed out after ${timeoutMs} ms` : `${label} request failed`,
        503,
        timedOut,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new HttpError(`${label} request failed`, 503);
}
