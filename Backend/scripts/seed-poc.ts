/**
 * Fresh POC seed — one admin account + gym config. No demo members, plans or payments.
 * Run with: npm run db:fresh
 */
import dotenv from 'dotenv';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(scriptDir, '..', '.env') });
import { assertSafeDbTarget } from './guard-remote-db.js';
assertSafeDbTarget();

import { sql } from 'drizzle-orm';
import { db } from '../src/config/database.js';
import { ids } from '../src/utils/id.js';
import { hashPassword } from '../src/utils/password.js';
import { insertLifecycleRow } from '../src/utils/lifecycle.js';

const ADMIN_EMAIL = process.env.POC_ADMIN_EMAIL ?? 'admin@gym.local';
const ADMIN_PASSWORD = process.env.POC_ADMIN_PASSWORD ?? 'Admin@12345';
if (process.env.NODE_ENV === 'production' && !process.env.POC_ADMIN_PASSWORD) {
  console.error('Set POC_ADMIN_PASSWORD before creating the production admin.');
  process.exit(1);
}

async function main() {
  const lifecycleId = await insertLifecycleRow();
  await db.execute(sql`
    INSERT INTO users (id, lifecycle_id, full_name, email, role, password_hash, email_verified)
    VALUES (${ids.uuid()}, ${lifecycleId}, 'Gym Owner', ${ADMIN_EMAIL}, 'admin', ${await hashPassword(ADMIN_PASSWORD)}, 1)`);
  await db.execute(sql`UPDATE config SET value = 'Asia/Karachi' WHERE \`key\` = 'timezone'`);
  console.log(`✅ Fresh database ready. Admin login: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
  process.exit(0);
}

main().catch((e) => { console.error('❌ Seed failed:', e); process.exit(1); });
