import { and, desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { academicSessions, batches, courses, subjects } from "./db/schema";

export async function getActiveSession(organisationId: string) {
  const db = getDb();
  const active = await db
    .select()
    .from(academicSessions)
    .where(
      and(eq(academicSessions.organisationId, organisationId), eq(academicSessions.isActive, true)),
    )
    .orderBy(desc(academicSessions.createdAt))
    .limit(1);
  if (active[0]) return active[0];

  const latest = await db
    .select()
    .from(academicSessions)
    .where(eq(academicSessions.organisationId, organisationId))
    .orderBy(desc(academicSessions.createdAt))
    .limit(1);
  return latest[0] ?? null;
}

export async function getBatches(organisationId: string, sessionId?: string | null) {
  const db = getDb();
  const conditions = [eq(batches.organisationId, organisationId)];
  if (sessionId) conditions.push(eq(batches.academicSessionId, sessionId));
  return db
    .select({
      id: batches.id,
      name: batches.name,
      section: batches.section,
      room: batches.room,
      academicSessionId: batches.academicSessionId,
      courseName: courses.name,
    })
    .from(batches)
    .leftJoin(courses, eq(courses.id, batches.courseId))
    .where(and(...conditions))
    .orderBy(batches.name);
}

export async function getSubjects(organisationId: string) {
  const db = getDb();
  return db
    .select({ id: subjects.id, name: subjects.name, code: subjects.code })
    .from(subjects)
    .where(eq(subjects.organisationId, organisationId))
    .orderBy(subjects.name);
}

export async function getSessions(organisationId: string) {
  const db = getDb();
  return db
    .select()
    .from(academicSessions)
    .where(eq(academicSessions.organisationId, organisationId))
    .orderBy(desc(academicSessions.startDate));
}
