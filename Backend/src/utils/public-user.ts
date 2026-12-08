const SECRET_FIELDS = [
  'passwordHash', 'emailVerifyToken', 'resetToken', 'resetExpires',
  'qrSecret', 'failedAttempts', 'lockedUntil',
] as const;

type SecretField = (typeof SECRET_FIELDS)[number];

/** Strip credentials and security state before a user row leaves the API. */
export function toPublicUser<T extends object>(row: T): Omit<T, SecretField> {
  const copy: Record<string, unknown> = { ...(row as Record<string, unknown>) };
  for (const field of SECRET_FIELDS) delete copy[field];
  return copy as Omit<T, SecretField>;
}
