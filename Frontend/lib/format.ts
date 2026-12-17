/** Locale helpers: PKR currency, Karachi dates (e.g. "03 Dec 2026"). */
/** Rs 3,500, and -Rs 73,000 for a loss (the sign goes before the currency). */
export const formatPKR = (n: number): string => {
  const rounded = Math.round(n);
  return `${rounded < 0 ? '-' : ''}Rs ${Math.abs(rounded).toLocaleString('en-PK')}`;
};

export function formatDate(ymd: string | null | undefined): string {
  if (!ymd) return '—';
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
}

export function todayYmd(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
}

export function feeStatusLabel(status: string, daysToDue: number | null): string {
  if (status === 'overdue') return `Overdue ${Math.abs(daysToDue ?? 0)}d`;
  if (status === 'due_soon') return daysToDue === 0 ? 'Due today' : `Due in ${daysToDue}d`;
  if (status === 'inactive') return 'Inactive';
  return 'Paid';
}

export const feeStatusVariant = (status: string): 'success' | 'warning' | 'error' | 'default' =>
  status === 'overdue' ? 'error' : status === 'due_soon' ? 'warning' : status === 'inactive' ? 'default' : 'success';

/** 03001234567 → 0300-1234567 */
export function formatPhone(p: string | null | undefined): string {
  if (!p) return '—';
  const d = p.replace(/\D/g, '');
  return d.length === 11 ? `${d.slice(0, 4)}-${d.slice(4)}` : p;
}

/** Download rows as a CSV file (opens in Excel). */
export function downloadCsv(filename: string, header: string[], rows: (string | number | null)[][]): void {
  const esc = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const body = [header, ...rows].map(r => r.map(esc).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${body}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

/** Saves a file that was fetched as a Blob (for example an .xlsx from the server). */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
