import type { Db } from "./db";
import { getDb } from "./db";
import { auditEvents } from "./db/schema";
import { newId } from "./ids";

type AuditDb = Pick<Db, "insert">;

export type AuditInput = {
  organisationId: string;
  actorUserId: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  summary: string;
};

export async function recordAudit(input: AuditInput, tx?: AuditDb): Promise<void> {
  const db = tx ?? getDb();
  await db.insert(auditEvents).values({
    id: newId(),
    organisationId: input.organisationId,
    actorUserId: input.actorUserId,
    action: input.action,
    entity: input.entity,
    entityId: input.entityId ?? null,
    summary: input.summary.slice(0, 500),
  });
}
