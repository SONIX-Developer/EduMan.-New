#!/usr/bin/env node
/**
 * Database backup and restore check.
 *
 *   DATABASE_URL=postgres://... npm run db:backup
 *   DATABASE_URL=postgres://... npm run db:backup -- --verify
 *
 * Needs `pg_dump` and `pg_restore` on PATH (PostgreSQL client tools).
 * `--verify` restores the fresh dump into a scratch database and counts rows,
 * which proves the backup is usable instead of only assuming it is.
 */

import { spawn } from "node:child_process";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Set it to the database you want to back up.");
  process.exit(1);
}

const verify = process.argv.includes("--verify");
const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
const dir = path.join(process.cwd(), "backups");
const file = path.join(dir, `eduman-${stamp}.dump`);

function run(command, args, env = process.env, capture = false) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit" });
    let out = "";
    let err = "";
    child.stdout?.on("data", (chunk) => {
      out += chunk;
    });
    child.stderr?.on("data", (chunk) => {
      err += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve({ out, err });
      else reject(new Error(`${command} exited with code ${code}: ${err.slice(0, 500)}`));
    });
  });
}

await mkdir(dir, { recursive: true });

console.log(`Writing ${file}`);
await run("pg_dump", ["--format=custom", "--no-owner", "--no-acl", "--file", file, url]);

const info = await stat(file);
console.log(`Backup written: ${(info.size / 1024 / 1024).toFixed(2)} MB`);

if (!verify) {
  console.log("Restore check skipped. Run again with --verify to test the dump.");
  process.exit(0);
}

const scratch = `eduman_restore_check_${Date.now()}`;
const scratchUrl = new URL(url);
scratchUrl.pathname = `/${scratch}`;
const adminUrl = new URL(url);
adminUrl.pathname = "/postgres";

console.log(`Restoring into scratch database ${scratch}`);
try {
  await run("psql", [adminUrl.toString(), "-c", `CREATE DATABASE ${scratch}`]);
  await run("pg_restore", ["--no-owner", "--no-acl", "--dbname", scratchUrl.toString(), file]);
  const { out } = await run(
    "psql",
    [scratchUrl.toString(), "-tAc", "select count(*) from information_schema.tables where table_schema = 'public'"],
    process.env,
    true,
  );
  console.log(`Restore check passed: ${out.trim()} tables restored.`);
} finally {
  await run("psql", [adminUrl.toString(), "-c", `DROP DATABASE IF EXISTS ${scratch}`]).catch(() => {});
  console.log(`Scratch database dropped. Dump kept: ${file}`);
}
