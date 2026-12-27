import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { logError, logInfo, requestId } from "@/lib/log";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const id = requestId(request);
  const startedAt = Date.now();

  try {
    await getDb().execute(sql`select 1`);
    const durationMs = Date.now() - startedAt;
    logInfo("health.ok", { requestId: id, durationMs });
    return Response.json(
      { ok: true, database: "up", requestId: id },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": id } },
    );
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    logError("health.failed", { requestId: id, durationMs, error });
    return Response.json(
      { ok: false, database: "unknown", requestId: id },
      { status: 503, headers: { "Cache-Control": "no-store", "X-Request-Id": id } },
    );
  }
}
