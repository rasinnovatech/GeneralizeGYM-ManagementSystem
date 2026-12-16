import { desc, eq, isNull, or } from 'drizzle-orm';
import { db } from '../config/database.js';
import { auditLogs } from '../db/schema.js';
import { ids } from '../utils/id.js';

export type AuditCategory = 'member' | 'payment' | 'system' | 'security' | 'trainer' | 'access' | 'config';

export async function appendAudit(input: {
  gymId?: string | null;
  actorId?: string | null;
  actorLabel?: string | null;
  action: string;
  category: AuditCategory;
  entityType?: string | null;
  entityId?: string | null;
  detail?: string | null;
}) {
  try {
    await db.insert(auditLogs).values({
      id: ids.uuid(),
      gymId: input.gymId ?? null,
      actorId: input.actorId ?? null,
      actorLabel: input.actorLabel ?? null,
      action: input.action,
      category: input.category,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      detail: input.detail ? input.detail.slice(0, 500) : null,
    });
  } catch (e) {
    console.error('audit append failed', e);
  }
}

/** Legacy screens belong to the original gym: show only its rows (and old rows from before gyms existed). */
export async function listAuditLogs(limit = 500) {
  return db.select().from(auditLogs)
    .where(or(eq(auditLogs.gymId, 'default-gym'), isNull(auditLogs.gymId)))
    .orderBy(desc(auditLogs.createdAt)).limit(Math.min(limit, 2000));
}
