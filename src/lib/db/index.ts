import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { cache } from "react";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

type GlobalStore = {
  __edumanPool?: Pool;
  __edumanDb?: Db;
};

const store = globalThis as unknown as GlobalStore;

function resolveConnectionString(bindingValue: string | undefined): string {
  const url = bindingValue ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Database is not configured. Set DATABASE_URL or bind Cloudflare Hyperdrive (HYPERDRIVE).",
    );
  }
  return url;
}

function workerConnection(): { connectionString: string } | null {
  try {
    const context = getCloudflareContext();
    const binding = (context.env as { HYPERDRIVE?: { connectionString?: string } } | undefined)
      ?.HYPERDRIVE;
    return { connectionString: resolveConnectionString(binding?.connectionString) };
  } catch {
    // Local Node.js development has no Cloudflare context.
    return null;
  }
}

// React cache() keeps one pool per request for server components. Cloudflare
// Workers bind sockets to the request that opened them, so the pool must never
// be shared across requests. Hyperdrive does the real cross-request pooling.
// Within one request the pool reuses connections: the dashboard runs many
// queries in parallel and each fresh connection costs a full handshake.
export const getDb = cache((): Db => {
  const worker = workerConnection();
  if (worker) {
    const pool = new Pool({
      connectionString: worker.connectionString,
      max: 3,
      maxUses: 50,
      idleTimeoutMillis: 2_000,
      connectionTimeoutMillis: 10_000,
    });
    pool.on("error", (error) => {
      console.error("Unexpected PostgreSQL pool error", error.message);
    });
    return drizzle({ client: pool, schema });
  }

  // Node.js (local preview, scripts and tests) can reuse one pool.
  if (!store.__edumanDb) {
    const pool = new Pool({
      connectionString: resolveConnectionString(undefined),
      max: 5,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
    });
    pool.on("error", (error) => {
      console.error("Unexpected PostgreSQL pool error", error.message);
    });
    store.__edumanPool = pool;
    store.__edumanDb = drizzle({ client: pool, schema });
  }
  return store.__edumanDb;
});

export function createDb(connectionString: string): { db: Db; pool: Pool } {
  const pool = new Pool({ connectionString, max: 5 });
  return { db: drizzle({ client: pool, schema }), pool };
}

export { schema };
