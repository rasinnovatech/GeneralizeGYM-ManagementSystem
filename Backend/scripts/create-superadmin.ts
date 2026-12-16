/**
 * Create or reset a platform (super admin) account. Needs direct database access.
 *   npm run superadmin:create                                   lists super admins
 *   SUPER_EMAIL=... SUPER_NAME=... SUPER_PASSWORD=... npm run superadmin:create
 */
import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { db } from '../src/config/database.js';
import { platformAdmins } from '../src/db/schema.js';
import { hashPassword, validatePassword } from '../src/utils/password.js';
import { ids } from '../src/utils/id.js';
import { assertSafeDbTarget } from './guard-remote-db.js';

async function main() {
  assertSafeDbTarget();
  const email = process.env.SUPER_EMAIL?.trim().toLowerCase();
  const password = process.env.SUPER_PASSWORD;
  const name = process.env.SUPER_NAME?.trim() || 'Platform Admin';

  if (!email || !password) {
    const rows = await db.select({ email: platformAdmins.email, name: platformAdmins.fullName, active: platformAdmins.isActive }).from(platformAdmins);
    console.table(rows);
    console.log('Set SUPER_EMAIL and SUPER_PASSWORD (and optionally SUPER_NAME), then run again.');
    return;
  }
  const check = validatePassword(password);
  if (!check.valid) throw new Error(check.errors.join('. '));
  if (password.length < 12) throw new Error('Super admin password must be at least 12 characters');

  const passwordHash = await hashPassword(password);
  const [existing] = await db.select({ id: platformAdmins.id }).from(platformAdmins).where(eq(platformAdmins.email, email)).limit(1);
  if (existing) {
    await db.update(platformAdmins)
      .set({ passwordHash, fullName: name, isActive: true, failedAttempts: 0, lockedUntil: null })
      .where(eq(platformAdmins.id, existing.id));
    console.log(`Updated super admin ${email}`);
  } else {
    await db.insert(platformAdmins).values({ id: ids.uuid(), email, fullName: name, passwordHash });
    console.log(`Created super admin ${email}`);
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e.message); process.exit(1); });
