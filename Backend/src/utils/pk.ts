/** Pakistan-specific input normalisation (phone, CNIC). */

/** +92 300 1234567 / 0092-300-1234567 / 0300-1234567 → 03001234567 */
export function normalizePhone(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('0092')) d = d.slice(4);
  else if (d.startsWith('92') && d.length === 12) d = d.slice(2);
  if (d.length === 10 && d.startsWith('3')) d = `0${d}`;
  return d;
}

export const isPakMobile = (normalized: string): boolean => /^03\d{9}$/.test(normalized);

/** 3520212345671 / 35202-1234567-1 → 35202-1234567-1 */
export function normalizeCnic(raw: string): string {
  const d = raw.replace(/\D/g, '');
  return d.length === 13 ? `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12)}` : raw.trim();
}
