/**
 * Instant-block flags in Redis. Access tokens live up to 15 minutes, so when a gym is
 * suspended or an admin key is revoked we flag it here and `authenticate` refuses at once.
 * The TTL only has to outlast the longest access token; the database check on refresh
 * keeps the block permanent after that.
 */
import redis from './redis.js';

const TTL_SECONDS = 60 * 60;
const gymKey = (id: string) => `gms:block:gym:${id}`;
const keyKey = (id: string) => `gms:block:key:${id}`;

export async function blockGym(gymId: string): Promise<void> {
  await redis.set(gymKey(gymId), '1', 'EX', TTL_SECONDS).catch((e: unknown) => console.error('blockGym failed', e));
}

export async function unblockGym(gymId: string): Promise<void> {
  await redis.del(gymKey(gymId)).catch((e: unknown) => console.error('unblockGym failed', e));
}

export async function blockKey(keyId: string): Promise<void> {
  await redis.set(keyKey(keyId), '1', 'EX', TTL_SECONDS).catch((e: unknown) => console.error('blockKey failed', e));
}

/** Fails open if Redis is down: refresh still enforces the rules from the database. */
export async function isBlocked(gymId: string | undefined, keyId: string | undefined): Promise<boolean> {
  try {
    const checks: Promise<string | null>[] = [];
    if (gymId) checks.push(redis.get(gymKey(gymId)));
    if (keyId) checks.push(redis.get(keyKey(keyId)));
    if (checks.length === 0) return false;
    return (await Promise.all(checks)).some((v) => v !== null);
  } catch (e) {
    console.error('isBlocked check failed (allowing)', e);
    return false;
  }
}
