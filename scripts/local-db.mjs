import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, ".local-db");
const port = Number(process.env.LOCAL_DB_PORT ?? 5432);

mkdirSync(dataDir, { recursive: true });

const firstRun = !existsSync(path.join(dataDir, "PG_VERSION"));

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  port,
  user: "postgres",
  password: "postgres",
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});

let stopping = false;

async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`\n[local-db] ${signal} received — stopping Postgres…`);
  try {
    await pg.stop();
  } catch (error) {
    console.error("[local-db] stop failed:", error.message);
  }
  process.exit(0);
}

try {
  if (firstRun) {
    console.log("[local-db] Initialising a new PostgreSQL cluster…");
    await pg.initialise();
  }
  await pg.start();
  try {
    await pg.createDatabase("eduman");
  } catch {
    // Database already exists.
  }
  console.log(`[local-db] PostgreSQL ready on 127.0.0.1:${port}`);
  console.log("[local-db] Database: eduman  User: postgres  Password: postgres");
  console.log("[local-db] Keep this terminal open. Press Ctrl+C to stop.");
} catch (error) {
  console.error("[local-db] Failed to start:", error);
  process.exit(1);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

await new Promise(() => {});
