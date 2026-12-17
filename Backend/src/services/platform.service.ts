/**
 * Platform service — our team's side of the product (super admin).
 * Gyms, their admins, and the one-session access keys that gate admin login.
 */
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { customAlphabet } from 'nanoid';
import { and, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import { db } from '../config/database.js';
import { adminAccessKeys, gyms, platformAdmins, users } from '../db/schema.js';
import { env } from '../config/env.js';
import { ids } from '../utils/id.js';
import { DEFAULT_GYM_ID } from '../utils/tenant.js';
import { errors } from '../utils/errors.js';
import { insertLifecycleRow } from '../utils/lifecycle.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { normalizePhone } from '../utils/pk.js';
import { blockGym, blockKey, unblockGym } from '../utils/tenant-block.js';
import { deleteAllUserTokens } from '../utils/redis.js';
import { appendAudit } from './audit.service.js';
import { addMonthsYmd, todayYmd } from './gym.service.js';
import type { CreateGymInput, UpdateGymInput } from '../validators/platform.validator.js';

export { DEFAULT_GYM_ID };
/** An issued key that is never used stops working after this long. */
export const KEY_UNUSED_DAYS = 7;
/** Free trial length. Also how long a key lasts when its gym has no paid-until date. */
export const TRIAL_DAYS = 15;

export type GymPlan = 'trial' | '3_months' | '6_months';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Last paid day for a plan that starts on `startYmd` (default today, Pakistan time). A trial counts today as day 1. */
export function planEndYmd(plan: GymPlan, startYmd: string = todayYmd()): string {
  if (plan === '3_months') return addMonthsYmd(startYmd, 3);
  if (plan === '6_months') return addMonthsYmd(startYmd, 6);
  return new Date(new Date(`${startYmd}T00:00:00Z`).getTime() + (TRIAL_DAYS - 1) * DAY_MS).toISOString().slice(0, 10);
}

/** A key lives until the end of the gym's paid day, or TRIAL_DAYS after it started when no date is set. */
async function keyEndFor(gymId: string, startedAt: Date): Promise<Date> {
  const [gym] = await db.select({ paidUntil: gyms.paidUntil }).from(gyms).where(eq(gyms.id, gymId)).limit(1);
  if (gym?.paidUntil) return new Date(new Date(gym.paidUntil).getTime() + DAY_MS);
  return new Date(startedAt.getTime() + TRIAL_DAYS * DAY_MS);
}

/** Renewing or changing the plan moves the end of every key already in use. */
async function refreshKeyEnds(gymId: string): Promise<void> {
  const live = await db.select({ id: adminAccessKeys.id, activatedAt: adminAccessKeys.activatedAt })
    .from(adminAccessKeys)
    .where(and(eq(adminAccessKeys.gymId, gymId), eq(adminAccessKeys.status, 'active')));
  await Promise.all(live.map(async (k) => {
    const end = await keyEndFor(gymId, k.activatedAt ? new Date(k.activatedAt) : new Date());
    await db.update(adminAccessKeys).set({ sessionExpiresAt: end }).where(eq(adminAccessKeys.id, k.id));
  }));
}
const keyAlphabet = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 20);
const codeAlphabet = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 6);
const passwordAlphabet = customAlphabet('abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', 12);

function toDate(v: string | null | undefined): Date | null {
  return v ? new Date(`${v}T00:00:00`) : null;
}

// ── Keys ──────────────────────────────────────────────────────────────────────

/** Strip spaces/dashes and upper-case, so "abcd-efgh ..." and "ABCDEFGH..." match. */
export function normalizeKey(raw: string): string {
  return raw.replace(/[\s-]/g, '').toUpperCase();
}

export function hashKey(raw: string): string {
  return crypto.createHash('sha256').update(normalizeKey(raw)).digest('hex');
}

function formatKey(plain: string): string {
  return plain.match(/.{1,5}/g)!.join('-');
}

/** Creates a fresh key for an admin and ends any key they still hold. The plain key is returned once. */
async function issueKey(gymId: string, adminUserId: string, issuedBy: string): Promise<{ plainKey: string; useBy: Date }> {
  const plain = keyAlphabet();
  const useBy = new Date(Date.now() + KEY_UNUSED_DAYS * DAY_MS);
  await db.transaction(async (tx) => {
    await tx.update(adminAccessKeys)
      .set({ status: 'revoked', endedAt: new Date() })
      .where(and(eq(adminAccessKeys.userId, adminUserId), inArray(adminAccessKeys.status, ['issued', 'active'])));
    await tx.insert(adminAccessKeys).values({
      id: ids.uuid(),
      gymId,
      userId: adminUserId,
      keyHash: hashKey(plain),
      issuedBy,
      useBy,
    });
  });
  return { plainKey: formatKey(plain), useBy };
}

async function endActiveKeys(adminUserId: string, status: 'expired' | 'revoked'): Promise<void> {
  const active = await db.select({ id: adminAccessKeys.id })
    .from(adminAccessKeys)
    .where(and(eq(adminAccessKeys.userId, adminUserId), inArray(adminAccessKeys.status, ['issued', 'active'])));
  if (active.length === 0) return;
  await db.update(adminAccessKeys)
    .set({ status, endedAt: new Date() })
    .where(inArray(adminAccessKeys.id, active.map((k) => k.id)));
  await Promise.all(active.map((k) => blockKey(k.id)));
}

/**
 * Called when an admin signs out. Until the admin has replaced the temporary password the key
 * ends here. After that it stays valid for the rest of the plan, so the admin can sign back in.
 */
export async function expireKeysOnLogout(adminUserId: string): Promise<void> {
  const [admin] = await db.select({ role: users.role, mustChange: users.mustChangePassword })
    .from(users).where(eq(users.id, adminUserId)).limit(1);
  if (!admin || admin.role !== 'admin') return;
  if (admin.mustChange) await endActiveKeys(adminUserId, 'expired');
}

/**
 * Admin login gate. A new key works once to start; it then stays active until its end
 * (the gym's paid-until date, or 15 days without one) and can be used to sign in again,
 * unless the admin signed out before setting their own password. Returns the key id to bind the session to.
 */
export async function consumeAdminKey(adminUserId: string, gymId: string, rawKey: string | undefined): Promise<string> {
  if (!rawKey || normalizeKey(rawKey).length === 0) {
    throw errors.unauthorized('Access key required. Contact support to get one.');
  }
  const [key] = await db.select().from(adminAccessKeys)
    .where(and(eq(adminAccessKeys.keyHash, hashKey(rawKey)), eq(adminAccessKeys.userId, adminUserId), eq(adminAccessKeys.gymId, gymId)))
    .limit(1);
  const invalid = () => errors.unauthorized('Invalid or expired access key. Contact support for a new one.');
  if (!key) throw invalid();
  const now = new Date();

  if (key.status === 'active') {
    // A key kept after sign-out: good until its end date.
    if (!key.sessionExpiresAt || new Date(key.sessionExpiresAt) <= now) {
      await db.update(adminAccessKeys).set({ status: 'expired', endedAt: now }).where(eq(adminAccessKeys.id, key.id));
      throw invalid();
    }
    // Single-session rule: a new login ends this admin's earlier sessions.
    await deleteAllUserTokens(adminUserId).catch(() => {});
    return key.id;
  }

  if (key.status !== 'issued') throw invalid();
  if (new Date(key.useBy) <= now) {
    await db.update(adminAccessKeys).set({ status: 'expired', endedAt: now }).where(eq(adminAccessKeys.id, key.id));
    throw invalid();
  }

  // Single-session rule: earlier sessions for this admin end when a new one starts.
  const [res] = await db.update(adminAccessKeys)
    .set({ status: 'active', activatedAt: now, sessionExpiresAt: await keyEndFor(gymId, now) })
    .where(and(eq(adminAccessKeys.id, key.id), eq(adminAccessKeys.status, 'issued')));
  if ((res as { affectedRows?: number }).affectedRows !== 1) throw invalid();

  const earlier = await db.select({ id: adminAccessKeys.id }).from(adminAccessKeys)
    .where(and(eq(adminAccessKeys.userId, adminUserId), eq(adminAccessKeys.status, 'active'), ne(adminAccessKeys.id, key.id)));
  if (earlier.length > 0) {
    await db.update(adminAccessKeys).set({ status: 'expired', endedAt: now })
      .where(inArray(adminAccessKeys.id, earlier.map((k) => k.id)));
    await Promise.all(earlier.map((k) => blockKey(k.id)));
    await deleteAllUserTokens(adminUserId).catch(() => {});
  }
  return key.id;
}

/** Used on refresh: the session must still be backed by a live key. */
export async function assertKeySessionValid(keyId: string | undefined, adminUserId: string): Promise<void> {
  const fail = () => errors.unauthorized('Session ended. Please log in again with a new access key.');
  if (!keyId) throw fail();
  const [key] = await db.select().from(adminAccessKeys)
    .where(and(eq(adminAccessKeys.id, keyId), eq(adminAccessKeys.userId, adminUserId))).limit(1);
  if (!key || key.status !== 'active') throw fail();
  if (!key.sessionExpiresAt || new Date(key.sessionExpiresAt) <= new Date()) {
    await db.update(adminAccessKeys).set({ status: 'expired', endedAt: new Date() }).where(eq(adminAccessKeys.id, key.id));
    throw fail();
  }
}

/** A gym that is suspended, deleted or past its paid-until date blocks all of its people. */
export async function assertGymUsable(gymId: string): Promise<void> {
  const [gym] = await db.select({ status: gyms.status, paidUntil: gyms.paidUntil }).from(gyms).where(eq(gyms.id, gymId)).limit(1);
  if (!gym || gym.status !== 'active') {
    throw errors.forbidden('This gym account is inactive. Please contact support.');
  }
  // paid_until is a calendar date; the gym keeps working through the end of that day.
  if (gym.paidUntil && new Date(gym.paidUntil).getTime() + DAY_MS < Date.now()) {
    throw errors.forbidden('This gym subscription has expired. Please contact support.');
  }
}

// ── Super admin login ─────────────────────────────────────────────────────────

const PLATFORM_COOKIE_HOURS = 8;
const platformSecret = () => `${env.JWT_ACCESS_SECRET}:platform`;

export interface PlatformUser { id: string; email: string; fullName: string }

export async function platformLogin(email: string, password: string): Promise<{ token: string; user: PlatformUser }> {
  const [admin] = await db.select().from(platformAdmins).where(eq(platformAdmins.email, email.toLowerCase().trim())).limit(1);
  const bad = () => errors.unauthorized('Invalid email or password');
  if (!admin || !admin.isActive) throw bad();
  if (admin.lockedUntil && new Date(admin.lockedUntil) > new Date()) {
    throw errors.unauthorized('Account locked. Try again later.');
  }
  if (!(await verifyPassword(password, admin.passwordHash))) {
    const attempts = admin.failedAttempts + 1;
    await db.update(platformAdmins)
      .set(attempts >= 5
        ? { failedAttempts: 0, lockedUntil: new Date(Date.now() + 15 * 60_000) }
        : { failedAttempts: attempts })
      .where(eq(platformAdmins.id, admin.id));
    throw bad();
  }
  await db.update(platformAdmins).set({ failedAttempts: 0, lockedUntil: null }).where(eq(platformAdmins.id, admin.id));
  const user = { id: admin.id, email: admin.email, fullName: admin.fullName };
  const token = jwt.sign({ ...user, typ: 'platform' }, platformSecret(), { expiresIn: `${PLATFORM_COOKIE_HOURS}h` });
  return { token, user };
}

export const PLATFORM_COOKIE_MAX_AGE_MS = PLATFORM_COOKIE_HOURS * 60 * 60 * 1000;

export function verifyPlatformToken(token: string): PlatformUser {
  const decoded = jwt.verify(token, platformSecret()) as Partial<PlatformUser> & { typ?: string };
  if (decoded.typ !== 'platform' || !decoded.id || !decoded.email || !decoded.fullName) {
    throw errors.unauthorized('Invalid token');
  }
  return { id: decoded.id, email: decoded.email, fullName: decoded.fullName };
}

// ── Gyms ──────────────────────────────────────────────────────────────────────

async function uniqueGymCode(): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = codeAlphabet();
    const [hit] = await db.select({ id: gyms.id }).from(gyms).where(eq(gyms.code, code)).limit(1);
    if (!hit) return code;
  }
  throw errors.conflict('Could not generate a unique gym code. Try again.');
}

export async function createGym(input: CreateGymInput, actor: PlatformUser) {
  const email = input.admin.email.toLowerCase().trim();
  // Members may share an email across gyms, but two gym admins may not.
  const [taken] = await db.select({ id: users.id }).from(users)
    .where(and(eq(users.email, email), eq(users.role, 'admin'))).limit(1);
  if (taken) throw errors.conflict('That admin email is already in use');
  // No date given means the free trial. A chosen plan counts from today; an exact date wins over both.
  const paidUntil = input.gym.paidUntil ?? planEndYmd(input.gym.plan ?? 'trial');

  const gymId = ids.uuid();
  const adminId = ids.uuid();
  const code = await uniqueGymCode();
  const tempPassword = passwordAlphabet() + 'a1A';
  const passwordHash = await hashPassword(tempPassword);

  await db.transaction(async (tx) => {
    await tx.insert(gyms).values({
      id: gymId,
      code,
      name: input.gym.name,
      ownerName: input.admin.fullName,
      phone: input.gym.phone ? normalizePhone(input.gym.phone) : null,
      email: input.gym.email ?? null,
      city: input.gym.city ?? null,
      address: input.gym.address ?? null,
      paidUntil: toDate(paidUntil),
    });
    const lifecycleId = await insertLifecycleRow(tx);
    await tx.insert(users).values({
      id: adminId,
      lifecycleId,
      gymId,
      email,
      passwordHash,
      fullName: input.admin.fullName,
      phone: input.admin.phone ? normalizePhone(input.admin.phone) : null,
      nicNumber: input.admin.nicNumber ?? null,
      role: 'admin',
      isActive: true,
      emailVerified: true,
      mustChangePassword: true,
    });
  });

  const { plainKey, useBy } = await issueKey(gymId, adminId, actor.id);
  await appendAudit({
    actorLabel: `platform:${actor.email}`, action: 'gym.create', category: 'system',
    gymId, entityType: 'gym', entityId: gymId, detail: `${input.gym.name} (${code}), admin ${email}`,
  });
  return {
    gym: { id: gymId, code, name: input.gym.name },
    admin: { id: adminId, email, fullName: input.admin.fullName },
    paidUntil,
    credentials: { temporaryPassword: tempPassword, accessKey: plainKey, keyUsableUntil: useBy },
  };
}

export async function listGyms() {
  const rows = await db
    .select({
      id: gyms.id, code: gyms.code, name: gyms.name, ownerName: gyms.ownerName, phone: gyms.phone,
      email: gyms.email, city: gyms.city, status: gyms.status, paidUntil: gyms.paidUntil, createdAt: gyms.createdAt,
      memberCount: sql<number>`(SELECT COUNT(*) FROM users u WHERE u.gym_id = ${gyms.id} AND u.role = 'member')`,
    })
    .from(gyms)
    .where(ne(gyms.status, 'deleted'))
    .orderBy(desc(gyms.createdAt));
  const keys = await db.select({
    gymId: adminAccessKeys.gymId, status: adminAccessKeys.status, useBy: adminAccessKeys.useBy,
    sessionExpiresAt: adminAccessKeys.sessionExpiresAt, issuedAt: adminAccessKeys.issuedAt,
  }).from(adminAccessKeys).where(inArray(adminAccessKeys.status, ['issued', 'active']));
  return rows.map((g) => {
    const mine = keys.filter((k) => k.gymId === g.id);
    const active = mine.find((k) => k.status === 'active');
    const issued = mine.find((k) => k.status === 'issued');
    return {
      ...g,
      memberCount: Number(g.memberCount),
      keyState: active ? 'in_session' : issued ? 'waiting_for_login' : 'none',
      sessionExpiresAt: active?.sessionExpiresAt ?? null,
    };
  });
}

async function requireGym(gymId: string) {
  const [gym] = await db.select().from(gyms).where(eq(gyms.id, gymId)).limit(1);
  if (!gym || gym.status === 'deleted') throw errors.notFound('Gym');
  return gym;
}

/** Ends every live session of a gym's people so a block takes hold at once. */
async function endGymSessions(gymId: string): Promise<void> {
  await blockGym(gymId);
  const people = await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.gymId, gymId));
  await Promise.all(people.map((p) => deleteAllUserTokens(p.id).catch(() => {})));
  await Promise.all(people.filter((p) => p.role === 'admin').map((p) => endActiveKeys(p.id, 'revoked')));
}

export async function updateGym(gymId: string, input: UpdateGymInput, actor: PlatformUser) {
  await requireGym(gymId);
  await db.update(gyms).set({
    ...(input.name !== undefined && { name: input.name }),
    ...(input.phone !== undefined && { phone: input.phone ? normalizePhone(input.phone) : null }),
    ...(input.email !== undefined && { email: input.email }),
    ...(input.city !== undefined && { city: input.city }),
    ...(input.address !== undefined && { address: input.address }),
    ...(input.paidUntil !== undefined && { paidUntil: toDate(input.paidUntil) }),
  }).where(eq(gyms.id, gymId));
  // A renewal (or a plan change) moves the end of any key already in use.
  if (input.paidUntil !== undefined) await refreshKeyEnds(gymId);
  await appendAudit({
    actorLabel: `platform:${actor.email}`, action: 'gym.update', category: 'system',
    gymId, entityType: 'gym', entityId: gymId, detail: Object.keys(input).join(','),
  });
}

export async function setGymStatus(gymId: string, status: 'active' | 'suspended', actor: PlatformUser) {
  await requireGym(gymId);
  await db.update(gyms).set({ status }).where(eq(gyms.id, gymId));
  if (status === 'suspended') await endGymSessions(gymId);
  else await unblockGym(gymId);
  await appendAudit({
    actorLabel: `platform:${actor.email}`, action: status === 'active' ? 'gym.reactivate' : 'gym.deactivate',
    category: 'system', gymId, entityType: 'gym', entityId: gymId,
  });
}

/** Soft delete: the gym disappears and everyone is blocked, but the rows stay until purged by hand. */
export async function deleteGym(gymId: string, actor: PlatformUser) {
  if (gymId === DEFAULT_GYM_ID) throw errors.forbidden('The default gym cannot be deleted');
  await requireGym(gymId);
  await db.update(gyms).set({ status: 'deleted', deletedAt: new Date() }).where(eq(gyms.id, gymId));
  await endGymSessions(gymId);
  await appendAudit({
    actorLabel: `platform:${actor.email}`, action: 'gym.delete', category: 'system', gymId, entityType: 'gym', entityId: gymId,
  });
}

/** Issues a replacement key. This is also how a deactivated or logged-out admin gets back in. */
export async function regenerateAdminKey(gymId: string, actor: PlatformUser) {
  const gym = await requireGym(gymId);
  if (gym.status !== 'active') throw errors.badRequest('Reactivate the gym before issuing a key');
  const [admin] = await db.select({ id: users.id, email: users.email }).from(users)
    .where(and(eq(users.gymId, gymId), eq(users.role, 'admin'))).orderBy(users.id).limit(1);
  if (!admin) throw errors.notFound('Gym admin');
  await endActiveKeys(admin.id, 'revoked');
  await deleteAllUserTokens(admin.id).catch(() => {});
  const { plainKey, useBy } = await issueKey(gymId, admin.id, actor.id);
  await appendAudit({
    actorLabel: `platform:${actor.email}`, action: 'gym.key.regenerate', category: 'security',
    gymId, entityType: 'gym', entityId: gymId, detail: admin.email,
  });
  return { adminEmail: admin.email, accessKey: plainKey, keyUsableUntil: useBy };
}
