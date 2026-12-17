/**
 * Fails when SQL in the gym module reads, updates or deletes a gym-owned table without a gym filter.
 *   npm run check:tenant
 * A statement that is safe for another reason carries the marker `tenant-ok: <why>` in an SQL comment.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['src/services/gym.service.ts', 'src/services/photo.service.ts', 'src/services/member-import.service.ts'];
const TABLES = ['members', 'trainers', 'fee_payments', 'gym_attendance', 'reminder_logs', 'expenses', 'users'];
const RISKY = new RegExp(`\\b(FROM|JOIN|UPDATE|DELETE\\s+FROM)\\s+(${TABLES.join('|')})\\b`, 'i');

/** Returns every top-level template literal that starts with `sql` (nested ones are part of their parent). */
function sqlLiterals(src: string): { text: string; line: number }[] {
  const out: { text: string; line: number }[] = [];
  let i = 0;
  while (i < src.length) {
    const start = src.indexOf('sql`', i);
    if (start === -1) break;
    let j = start + 4;
    let depth = 0;
    for (; j < src.length; j++) {
      const c = src[j];
      if (c === '\\') { j++; continue; }
      if (depth === 0 && c === '`') break;
      if (c === '$' && src[j + 1] === '{') { depth++; j++; continue; }
      if (depth > 0 && c === '}') depth--;
      if (depth > 0 && c === '`') {
        // nested template inside ${ } : skip to its end
        j++;
        while (j < src.length && src[j] !== '`') { if (src[j] === '\\') j++; j++; }
      }
    }
    out.push({ text: src.slice(start + 4, j), line: src.slice(0, start).split('\n').length });
    i = j + 1;
  }
  return out;
}

let bad = 0;
for (const file of FILES) {
  const src = readFileSync(join(root, file), 'utf8');
  for (const { text, line } of sqlLiterals(src)) {
    if (!RISKY.test(text)) continue;
    if (/\bINSERT\s+INTO\b/i.test(text) && !/\b(SELECT|UPDATE|DELETE)\b/i.test(text.replace(/INSERT\s+INTO/gi, ''))) continue;
    if (/gym_id|gymId/.test(text) || /tenant-ok/.test(text)) continue;
    bad++;
    console.error(`${file}:${line}  no gym filter: ${text.trim().replace(/\s+/g, ' ').slice(0, 110)}`);
  }
}
if (bad) {
  console.error(`\n${bad} query(ies) without a gym filter.`);
  process.exit(1);
}
console.log('Tenant scope check passed.');
