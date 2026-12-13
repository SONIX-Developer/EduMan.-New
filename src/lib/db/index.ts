import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

type GlobalStore = {
  __edumanPool?: Pool;
  __edumanDb?: Db;
};

const store = globalThis as unknown as GlobalStore;

function resolveConnectionString(): string {
  let url = process.env.DATABASE_URL;

  try {
    const context = getCloudflareContext();
    const binding = (context.env as { HYPERDRIVE?: { connectionString?: string } } | undefined)
      ?.HYPERDRIVE;
    if (binding?.connectionString) url = binding.connectionString;
  } catch {
    // Local development has no Cloudflare context. DATABASE_URL is used instead.
  }

  if (!url) {
    throw new Error(
      "Database is not configured. Set DATABASE_URL or bind Cloudflare Hyperdrive (HYPERDRIVE).",
    );
  }
  return url;
}

export function getDb(): Db {
  if (!store.__edumanDb) {
    const pool = new Pool({
      connectionString: resolveConnectionString(),
      max: 5,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
    });
    pool.on("error", (error) => {
      console.error("Unexpected PostgreSQL pool error", error.message);
    });
    store.__edumanPool = pool;
    store.__edumanDb = drizzle(pool, { schema });
  }
  return store.__edumanDb;
}

export function createDb(connectionString: string): { db: Db; pool: Pool } {
  const pool = new Pool({ connectionString, max: 5 });
  return { db: drizzle(pool, { schema }), pool };
}

export { schema };
