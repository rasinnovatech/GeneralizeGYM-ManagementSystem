/**
 * Recover a locked-out owner. Needs direct database access, which is the proof of ownership.
 *   npm run admin:reset                     lists admin accounts
 *   NEW_ADMIN_PASSWORD=... ADMIN_EMAIL=...  sets a new password and unlocks that admin
 */
import 'dotenv/config';
import { and, eq } from 'drizzle-orm';
import { db } from '../src/config/database.js';
import { users } from '../src/db/schema.js';
import { appendAudit } from '../src/services/audit.service.js';
import { hashPassword, validatePassword } from '../src/utils/password.js';
import { assertSafeDbTarget } from './guard-remote-db.js';

async function main() {
  assertSafeDbTarget();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.NEW_ADMIN_PASSWORD;

  if (!email || !password) {
    const admins = await db
      .select({ email: users.email, name: users.fullName, active: users.isActive })
      .from(users)
      .where(eq(users.role, 'admin'));
    console.table(admins);
    console.log('Set ADMIN_EMAIL and NEW_ADMIN_PASSWORD, then run again.');
    return;
  }

  const check = validatePassword(password);
  if (!check.valid) throw new Error(check.errors.join('. '));

  const [admin] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, email), eq(users.role, 'admin')))
    .limit(1);
  if (!admin) throw new Error(`No admin account with email ${email}`);

  await db
    .update(users)
    .set({ passwordHash: await hashPassword(password), failedAttempts: 0, lockedUntil: null, isActive: true })
    .where(eq(users.id, admin.id));
  await appendAudit({
    actorLabel: 'recovery script', action: 'Admin password reset', category: 'security',
    entityType: 'user', entityId: admin.id,
  });
  console.log(`Password updated for ${email}.`);
}

main()
  .then(() => process.exit(0))
  .catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
