/** Schema and seed scripts write and delete data: never touch a hosted database by accident. */
export function assertSafeDbTarget(): void {
  const host = process.env.DB_HOST ?? '';
  const isLocal = ['127.0.0.1', 'localhost', '::1', 'mysql', 'host.docker.internal'].includes(host);
  if (isLocal || process.env.ALLOW_REMOTE_DB === 'true') return;
  console.error(`Refusing to run against non-local database "${host}".`);
  console.error('If that is really intended, set ALLOW_REMOTE_DB=true for this one command.');
  process.exit(1);
}
