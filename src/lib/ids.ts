import { eq, sql } from "drizzle-orm";
import type { Db } from "./db";
import { getDb } from "./db";
import { organisations } from "./db/schema";

export function newId(): string {
  return crypto.randomUUID();
}

export function newToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

type Executor = Pick<Db, "execute">;

export async function nextCounter(
  organisationId: string,
  name: string,
  tx?: Executor,
): Promise<number> {
  const db = tx ?? getDb();
  const result = await db.execute(sql`
    INSERT INTO counters (organisation_id, name, value)
    VALUES (${organisationId}, ${name}, 1)
    ON CONFLICT (organisation_id, name)
    DO UPDATE SET value = counters.value + 1
    RETURNING value
  `);
  const rows = result.rows as Array<{ value: number }>;
  return Number(rows[0]?.value ?? 1);
}

export async function nextStudentUid(organisationId: string, tx?: Executor): Promise<string> {
  const value = await nextCounter(organisationId, "student", tx);
  return `STU-${String(value).padStart(4, "0")}`;
}

export async function nextReceiptNo(
  organisationId: string,
  year: number,
  tx?: Executor,
): Promise<string> {
  const value = await nextCounter(organisationId, `receipt-${year}`, tx);
  return `R-${year}-${String(value).padStart(4, "0")}`;
}

export async function generateOrgCode(name: string): Promise<string> {
  const db = getDb();
  const base =
    name
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase()
      .slice(0, 5) || "EDU";

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const suffix = newToken().replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 4).padEnd(4, "X");
    const code = `${base}${suffix}`;
    const existing = await db
      .select({ id: organisations.id })
      .from(organisations)
      .where(eq(organisations.code, code))
      .limit(1);
    if (existing.length === 0) return code;
  }
  throw new Error("Could not generate a unique organisation code. Try again.");
}

export function slugHandle(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}
