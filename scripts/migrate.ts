import { config } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import path from "node:path";

config({ path: ".env.local" });
config({ path: ".env" });

async function main() {
  const connectionString =
    process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:5432/eduman";
  const pool = new Pool({ connectionString, max: 2 });

  try {
    const db = drizzle(pool);
    console.log("[migrate] Applying migrations from ./drizzle …");
    await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "drizzle") });
    console.log("[migrate] Done.");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("[migrate] Failed:", error);
  process.exit(1);
});
