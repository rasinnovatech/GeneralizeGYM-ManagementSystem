/**
 * ID card photos. Stored as small JPEG data URLs in the database so they work on
 * serverless hosting without object storage. The browser resizes before upload.
 */
import { and, eq } from 'drizzle-orm';
import { db } from '../config/database.js';
import { userPhotos, users } from '../db/schema.js';
import { errors } from '../utils/errors.js';
import { appendAudit } from './audit.service.js';

type Actor = { id: string; label: string; gymId: string };

export async function getPhoto(userId: string): Promise<string | null> {
  const [row] = await db.select({ data: userPhotos.data }).from(userPhotos).where(eq(userPhotos.userId, userId)).limit(1);
  return row?.data ?? null;
}

/** A member or trainer may set their own photo exactly once. */
export async function addOwnPhoto(userId: string, data: string, actor: Actor): Promise<void> {
  try {
    // The primary key makes "only once" hold even for two simultaneous uploads.
    await db.insert(userPhotos).values({ userId, data });
  } catch (err) {
    if ((err as { cause?: { code?: string } }).cause?.code === 'ER_DUP_ENTRY') {
      throw errors.conflict('Your photo is already set. Ask the gym admin to change it.');
    }
    throw err;
  }
  await audit(actor, userId, 'ID photo added');
}

/** Admin only (enforced by the route): add or replace anyone's card photo. */
export async function setPhoto(userId: string, data: string, actor: Actor): Promise<void> {
  const [person] = await db.select({ role: users.role }).from(users)
    .where(and(eq(users.id, userId), eq(users.gymId, actor.gymId))).limit(1);
  if (!person || (person.role !== 'member' && person.role !== 'trainer')) throw errors.notFound('Member or trainer');
  await db.insert(userPhotos).values({ userId, data }).onDuplicateKeyUpdate({ set: { data } });
  await audit(actor, userId, 'ID photo set by admin');
}

function audit(actor: Actor, userId: string, action: string) {
  return appendAudit({
    gymId: actor.gymId, actorId: actor.id, actorLabel: actor.label, action, category: 'member', entityType: 'user', entityId: userId,
  });
}
