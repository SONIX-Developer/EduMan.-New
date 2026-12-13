import { sql } from "drizzle-orm";
import { getDb } from "./db";

export type RateLimitResult = { allowed: boolean; remaining: number; retryAfterSeconds: number };

/**
 * Database-backed fixed-window limiter. Works across Worker isolates and
 * server restarts, unlike an in-memory counter.
 */
export async function rateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const db = getDb();
  const result = await db.execute(sql`
    INSERT INTO rate_limits (key, count, reset_at)
    VALUES (${key}, 1, now() + (${windowSeconds} * interval '1 second'))
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.reset_at <= now() THEN 1 ELSE rate_limits.count + 1 END,
      reset_at = CASE
        WHEN rate_limits.reset_at <= now() THEN now() + (${windowSeconds} * interval '1 second')
        ELSE rate_limits.reset_at
      END
    RETURNING count, reset_at
  `);

  const row = (result.rows as Array<{ count: number; reset_at: Date }>)[0];
  const count = Number(row?.count ?? 1);
  const resetAt = row?.reset_at ? new Date(row.reset_at).getTime() : Date.now() + windowSeconds * 1000;
  return {
    allowed: count <= limit,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds: Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)),
  };
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("cf-connecting-ip") ?? "unknown";
}
