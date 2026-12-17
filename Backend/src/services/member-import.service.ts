/**
 * Members as an Excel file (.xlsx): download the whole list, or add many members at once.
 *
 * Import works in two steps with the same endpoint. A preview reads and checks the file and
 * saves nothing. The real import repeats the same checks and saves every good row in one
 * transaction. Rows with problems are skipped, never half-saved.
 *
 * Imported members get one shared random password hash whose password nobody knows, so they
 * have no portal login until the admin sets one. (Hashing a password per row would take a
 * minute for a normal register.)
 */
import ExcelJS from 'exceljs';
import { z } from 'zod';
import { sql } from 'drizzle-orm';
import { db } from '../config/database.js';
import { entityLifecycle, members, users } from '../db/schema.js';
import { errors } from '../utils/errors.js';
import { ids } from '../utils/id.js';
import { hashPassword } from '../utils/password.js';
import { isPakMobile, normalizeCnic, normalizePhone } from '../utils/pk.js';
import { appendAudit } from './audit.service.js';
import { codePrefix, listMembers, listTrainers, query, todayYmd, type Actor } from './gym.service.js';

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const MAX_ROWS = 1000;
const MAX_PROBLEMS_SHOWN = 200;
const CHUNK = 100;

type FieldKey =
  | 'fullName' | 'fatherName' | 'phone' | 'cnic' | 'email' | 'address'
  | 'joinDate' | 'monthlyFee' | 'nextDueDate' | 'trainer';

type Field = { key: FieldKey; header: string; required: boolean; aliases: string[]; hint: string; width: number };

/** Header names are matched without case, spaces or punctuation, so "Monthly fee (Rs)" and "monthly_fee" both work. */
const FIELDS: Field[] = [
  { key: 'fullName', header: 'Name *', required: true, aliases: ['name', 'fullname', 'membername'], hint: 'Full name of the member', width: 24 },
  { key: 'fatherName', header: 'Father name', required: false, aliases: ['fathername', 'father', 'fathersname'], hint: 'Optional', width: 22 },
  { key: 'phone', header: 'Phone *', required: true, aliases: ['phone', 'mobile', 'mobilenumber', 'phonenumber', 'contact', 'cell', 'cellnumber'], hint: 'Mobile number, like 0300-1234567. Must be different for every member.', width: 16 },
  { key: 'cnic', header: 'CNIC', required: false, aliases: ['cnic', 'nic', 'cnicnumber'], hint: 'Optional, like 35202-1234567-1', width: 18 },
  { key: 'email', header: 'Email', required: false, aliases: ['email', 'emailaddress'], hint: 'Optional', width: 26 },
  { key: 'address', header: 'Address', required: false, aliases: ['address'], hint: 'Optional', width: 30 },
  { key: 'joinDate', header: 'Joining date', required: false, aliases: ['joiningdate', 'joindate', 'joined', 'dateofjoining', 'admissiondate'], hint: 'Day/month/year, like 03/12/2025. Empty means today.', width: 14 },
  { key: 'monthlyFee', header: 'Monthly fee *', required: true, aliases: ['monthlyfee', 'monthlyfeers', 'fee', 'feers', 'monthlycharges'], hint: 'Rupees per month, like 3000', width: 14 },
  { key: 'nextDueDate', header: 'Next due date', required: false, aliases: ['nextduedate', 'duedate', 'nextdue', 'feedue', 'nextfeedate'], hint: 'When the next fee is due. Past dates show as Overdue. Empty means due on the joining date.', width: 14 },
  { key: 'trainer', header: 'Trainer', required: false, aliases: ['trainer', 'trainername', 'trainercode'], hint: 'Trainer name or code exactly as in the Trainers page. Optional.', width: 20 },
];

const normalizeHeader = (h: string): string => h.toLowerCase().replace(/[^a-z0-9]/g, '');

type RawRow = { row: number; cells: Record<FieldKey, string> };

export type ImportProblem = { row: number; name: string; reason: string };
export type ImportSample = { row: number; name: string; phone: string; monthlyFee: number; nextDueDate: string };
export type ImportResult = {
  committed: boolean;
  totalRows: number;
  ready: number;
  skipped: number;
  imported: number;
  problems: ImportProblem[];
  /** True when more rows were skipped than `problems` lists. */
  problemsTruncated: boolean;
  sample: ImportSample[];
};

type ParsedRow = {
  row: number;
  fullName: string;
  fatherName: string | null;
  phone: string;
  cnic: string | null;
  email: string | null;
  address: string | null;
  joinDate: string;
  monthlyFee: number;
  nextDueDate: string;
  trainerId: string | null;
};

// ── Reading the file ─────────────────────────────────────────────────────────

const pad = (n: number): string => String(n).padStart(2, '0');
const ymdOfUtc = (d: Date): string => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

function cellText(v: ExcelJS.CellValue | undefined): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return ymdOfUtc(v);
  if (typeof v === 'object') {
    if ('result' in v) return cellText(v.result as ExcelJS.CellValue);
    if ('richText' in v) return v.richText.map((part) => part.text).join('').trim();
    if ('text' in v) return String(v.text).trim();
    return '';
  }
  return String(v).trim();
}

/** Excel stores dates as day counts from 30 Dec 1899. A plain number in a date column is one of these. */
function ymdFromSerial(n: number): string {
  return ymdOfUtc(new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86_400_000));
}

function isRealDate(y: number, m: number, d: number): boolean {
  const date = new Date(Date.UTC(y, m - 1, d));
  return y >= 1980 && y <= 2100 && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Accepts 2025-12-03, 03/12/2025, 3-12-25 (day first, as written in Pakistan) and Excel date cells. */
function parseDate(text: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const [y, m, d] = text.split('-').map(Number) as [number, number, number];
    return isRealDate(y, m, d) ? text : null;
  }
  const dmy = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/.exec(text);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    const y = dmy[3]!.length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
    return isRealDate(y, m, d) ? `${y}-${pad(m)}-${pad(d)}` : null;
  }
  if (/^\d{5}(\.\d+)?$/.test(text)) {
    const ymd = ymdFromSerial(Number(text));
    const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
    return isRealDate(y, m, d) ? ymd : null;
  }
  return null;
}

async function readRows(buffer: Buffer): Promise<RawRow[]> {
  // .xlsx files are zip archives, which always start with "PK".
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw errors.badRequest('This is not an .xlsx file. In Excel choose Save As, then "Excel Workbook (.xlsx)".');
  }
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  } catch {
    throw errors.badRequest('The file could not be read. Check that it is a normal Excel (.xlsx) file and not damaged.');
  }

  const sheet = workbook.getWorksheet('Members') ?? workbook.worksheets[0];
  if (!sheet) throw errors.badRequest('The file has no sheet.');

  // The header is the first row (within the top 10) that has both a name and a phone column.
  let headerRow = 0;
  const columnOf = new Map<FieldKey, number>();
  for (let r = 1; r <= Math.min(10, sheet.rowCount) && !headerRow; r++) {
    const found = new Map<FieldKey, number>();
    sheet.getRow(r).eachCell({ includeEmpty: false }, (cell, col) => {
      const name = normalizeHeader(cellText(cell.value));
      const field = FIELDS.find((f) => f.aliases.includes(name));
      if (field && !found.has(field.key)) found.set(field.key, col);
    });
    if (found.has('fullName') && found.has('phone')) {
      headerRow = r;
      found.forEach((col, key) => columnOf.set(key, col));
    }
  }
  if (!headerRow) {
    throw errors.badRequest('Could not find the column names. The first row must have at least: Name, Phone and Monthly fee. Download the template to see the layout.');
  }
  const missing = FIELDS.filter((f) => f.required && !columnOf.has(f.key)).map((f) => f.header.replace(' *', ''));
  if (missing.length) throw errors.badRequest(`Missing column: ${missing.join(', ')}.`);

  const rows: RawRow[] = [];
  for (let r = headerRow + 1; r <= sheet.rowCount; r++) {
    const excelRow = sheet.getRow(r);
    const cells = {} as Record<FieldKey, string>;
    let any = false;
    for (const f of FIELDS) {
      const col = columnOf.get(f.key);
      cells[f.key] = col ? cellText(excelRow.getCell(col).value) : '';
      if (cells[f.key]) any = true;
    }
    if (!any) continue;
    rows.push({ row: r, cells });
    if (rows.length > MAX_ROWS) {
      throw errors.badRequest(`Too many rows. Import at most ${MAX_ROWS} members at a time and split the rest into another file.`);
    }
  }
  if (rows.length === 0) throw errors.badRequest('The file has the column names but no members under them.');
  return rows;
}

// ── Checking rows ────────────────────────────────────────────────────────────

const emailRule = z.string().email().max(255);

type Lookups = {
  trainerByKey: Map<string, string>;
  ambiguousTrainers: Set<string>;
  phoneOwner: Map<string, string>;
  cnicOwner: Map<string, string>;
  emailOwner: Map<string, string>;
};

async function loadLookups(gymId: string): Promise<Lookups> {
  const trainerByKey = new Map<string, string>();
  const ambiguousTrainers = new Set<string>();
  for (const t of await listTrainers(gymId)) {
    for (const key of [t.code, t.fullName].map((k) => k.trim().toLowerCase()).filter(Boolean)) {
      if (trainerByKey.has(key) && trainerByKey.get(key) !== t.id) ambiguousTrainers.add(key);
      trainerByKey.set(key, t.id);
    }
  }

  const phoneOwner = new Map<string, string>();
  const cnicOwner = new Map<string, string>();
  const emailOwner = new Map<string, string>();
  const people = await query(sql`
    SELECT u.full_name AS name, u.phone AS phone, u.nic_number AS cnic, u.email AS email
    FROM users u WHERE u.gym_id = ${gymId}`);
  for (const p of people) {
    const name = String(p.name);
    if (p.phone) phoneOwner.set(String(p.phone), name);
    if (p.cnic) cnicOwner.set(String(p.cnic), name);
    if (p.email && !String(p.email).endsWith('@gym.local')) emailOwner.set(String(p.email).toLowerCase(), name);
  }
  return { trainerByKey, ambiguousTrainers, phoneOwner, cnicOwner, emailOwner };
}

/** Returns the parsed row, or the reason it has to be skipped. */
function checkRow(raw: RawRow, lookups: Lookups, today: string, seen: { phone: Map<string, number>; cnic: Map<string, number>; email: Map<string, number> }): ParsedRow | string {
  const c = raw.cells;

  const fullName = c.fullName.replace(/\s+/g, ' ').trim();
  if (fullName.length < 2) return 'Name is missing';
  if (fullName.length > 100) return 'Name is too long (100 letters at most)';

  if (!c.phone) return 'Phone is missing';
  const phone = normalizePhone(c.phone);
  if (!isPakMobile(phone)) return `Phone "${c.phone}" is not a mobile number (use 03XX-XXXXXXX)`;
  if (lookups.phoneOwner.has(phone)) return `Phone already used by ${lookups.phoneOwner.get(phone)}`;
  const phoneRow = seen.phone.get(phone);
  if (phoneRow) return `Same phone as row ${phoneRow} in this file`;

  let cnic: string | null = null;
  if (c.cnic) {
    if (!/^\d{5}-?\d{7}-?\d$/.test(c.cnic.trim())) return `CNIC "${c.cnic}" must be 13 digits (like 35202-1234567-1)`;
    cnic = normalizeCnic(c.cnic);
    if (lookups.cnicOwner.has(cnic)) return `CNIC already used by ${lookups.cnicOwner.get(cnic)}`;
    const cnicRow = seen.cnic.get(cnic);
    if (cnicRow) return `Same CNIC as row ${cnicRow} in this file`;
  }

  let email: string | null = null;
  if (c.email) {
    email = c.email.trim().toLowerCase();
    if (!emailRule.safeParse(email).success) return `Email "${c.email}" is not valid`;
    if (lookups.emailOwner.has(email)) return `Email already used by ${lookups.emailOwner.get(email)}`;
    const emailRow = seen.email.get(email);
    if (emailRow) return `Same email as row ${emailRow} in this file`;
  }

  const feeText = c.monthlyFee.replace(/[^\d.]/g, '');
  if (!feeText) return 'Monthly fee is missing';
  const monthlyFee = Number(feeText);
  if (!Number.isFinite(monthlyFee) || monthlyFee < 0 || monthlyFee > 10_000_000) return `Monthly fee "${c.monthlyFee}" is not a valid amount`;

  let joinDate = today;
  if (c.joinDate) {
    const parsed = parseDate(c.joinDate);
    if (!parsed) return `Joining date "${c.joinDate}" is not a date (use day/month/year)`;
    if (parsed > today) return 'Joining date is in the future';
    joinDate = parsed;
  }

  let nextDueDate = joinDate;
  if (c.nextDueDate) {
    const parsed = parseDate(c.nextDueDate);
    if (!parsed) return `Next due date "${c.nextDueDate}" is not a date (use day/month/year)`;
    nextDueDate = parsed;
  }

  let trainerId: string | null = null;
  if (c.trainer) {
    const key = c.trainer.trim().toLowerCase();
    if (lookups.ambiguousTrainers.has(key)) return `More than one trainer is called "${c.trainer}". Use the trainer code`;
    trainerId = lookups.trainerByKey.get(key) ?? null;
    if (!trainerId) return `Trainer "${c.trainer}" was not found. Add the trainer first or leave it empty`;
  }

  const fatherName = c.fatherName.trim() || null;
  if (fatherName && fatherName.length > 100) return 'Father name is too long (100 letters at most)';
  const address = c.address.trim() || null;
  if (address && address.length > 255) return 'Address is too long (255 letters at most)';

  seen.phone.set(phone, raw.row);
  if (cnic) seen.cnic.set(cnic, raw.row);
  if (email) seen.email.set(email, raw.row);
  return { row: raw.row, fullName, fatherName, phone, cnic, email, address, joinDate, monthlyFee, nextDueDate, trainerId };
}

// ── Import ───────────────────────────────────────────────────────────────────

const asDate = (ymd: string): Date => new Date(`${ymd}T00:00:00Z`);

type Row = Record<string, unknown>;

export async function importMembers(actor: Actor, file: Buffer, commit: boolean): Promise<ImportResult> {
  const raw = await readRows(file);
  const lookups = await loadLookups(actor.gymId);
  const today = todayYmd();
  const seen = { phone: new Map<string, number>(), cnic: new Map<string, number>(), email: new Map<string, number>() };

  const ready: ParsedRow[] = [];
  const problems: ImportProblem[] = [];
  for (const r of raw) {
    const result = checkRow(r, lookups, today, seen);
    if (typeof result === 'string') problems.push({ row: r.row, name: r.cells.fullName || '(no name)', reason: result });
    else ready.push(result);
  }

  const summary: ImportResult = {
    committed: false,
    totalRows: raw.length,
    ready: ready.length,
    skipped: problems.length,
    imported: 0,
    problems: problems.slice(0, MAX_PROBLEMS_SHOWN),
    problemsTruncated: problems.length > MAX_PROBLEMS_SHOWN,
    sample: ready.slice(0, 5).map((m) => ({ row: m.row, name: m.fullName, phone: m.phone, monthlyFee: m.monthlyFee, nextDueDate: m.nextDueDate })),
  };
  if (!commit || ready.length === 0) return summary;

  const prefix = (await codePrefix(actor.gymId)).member;
  // Nobody knows this password: imported members cannot sign in until the admin sets one.
  const passwordHash = await hashPassword(`${ids.qrSecret()}${ids.qrSecret()}`);

  try {
    await db.transaction(async (tx) => {
      const [first] = (await tx.execute(sql`
        SELECT COALESCE(MAX(CAST(SUBSTRING(m.member_code, ${prefix.length + 2}) AS UNSIGNED)), 0) + 1 AS n
        FROM members m JOIN users u ON u.id = m.user_id
        WHERE u.gym_id = ${actor.gymId} AND m.member_code LIKE ${`${prefix}-%`}`)) as unknown as [Row[]];
      const start = Number(first?.[0]?.n ?? 1);

      const planned = ready.map((m, i) => ({
        m, userId: ids.uuid(), userLc: ids.uuid(), memberLc: ids.uuid(),
        code: `${prefix}-${String(start + i).padStart(4, '0')}`,
      }));

      for (let i = 0; i < planned.length; i += CHUNK) {
        const chunk = planned.slice(i, i + CHUNK);
        await tx.insert(entityLifecycle).values(chunk.flatMap((p) => [{ id: p.userLc }, { id: p.memberLc }]));
        await tx.insert(users).values(chunk.map((p) => ({
          id: p.userId,
          lifecycleId: p.userLc,
          gymId: actor.gymId,
          fullName: p.m.fullName,
          email: p.m.email ?? `${p.code.toLowerCase()}@gym.local`,
          phone: p.m.phone,
          nicNumber: p.m.cnic,
          role: 'member' as const,
          passwordHash,
          emailVerified: true,
          qrSecret: ids.qrSecret(),
        })));
        await tx.insert(members).values(chunk.map((p) => ({
          userId: p.userId,
          lifecycleId: p.memberLc,
          memberCode: p.code,
          joinDate: asDate(p.m.joinDate),
          memberStatus: 'active' as const,
          assignedTrainerId: p.m.trainerId,
          fatherName: p.m.fatherName,
          address: p.m.address,
          monthlyFee: String(p.m.monthlyFee),
          nextDueDate: asDate(p.m.nextDueDate),
          isOnboarded: true,
          onboardedAt: new Date(),
        })));
      }
    });
  } catch (err) {
    const e = err as { message?: string; cause?: { code?: string } };
    if (e.cause?.code === 'ER_DUP_ENTRY' || /Duplicate entry/i.test(e.message ?? '')) {
      throw errors.conflict('Someone was admitted at the same moment, or the file changed. Nothing was saved. Please run the import again.');
    }
    throw err;
  }

  await appendAudit({
    gymId: actor.gymId, actorId: actor.id, actorLabel: actor.label, action: 'Members imported', category: 'member',
    entityType: 'member', detail: `${ready.length} imported, ${problems.length} skipped (${raw.length} rows in file)`,
  });
  return { ...summary, committed: true, imported: ready.length };
}

// ── Download ─────────────────────────────────────────────────────────────────

const HEADER_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };

function styleHeader(row: ExcelJS.Row): void {
  row.font = { bold: true };
  row.fill = HEADER_FILL;
  row.alignment = { vertical: 'middle' };
}

const FEE_LABEL: Record<string, string> = { paid: 'Paid', due_soon: 'Due soon', overdue: 'Overdue', inactive: 'Inactive' };

/** Every member of the gym as a sheet that can also be fed back into the import. */
export async function exportMembersXlsx(actor: Actor): Promise<{ buffer: Buffer; filename: string }> {
  const list = await listMembers(actor.gymId, {});
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Members', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = [
    { header: 'Member ID', key: 'code', width: 16 },
    { header: 'Name *', key: 'name', width: 24 },
    { header: 'Father name', key: 'father', width: 22 },
    { header: 'Phone *', key: 'phone', width: 16, style: { numFmt: '@' } },
    { header: 'CNIC', key: 'cnic', width: 18, style: { numFmt: '@' } },
    { header: 'Email', key: 'email', width: 26 },
    { header: 'Address', key: 'address', width: 30 },
    { header: 'Joining date', key: 'joined', width: 14, style: { numFmt: 'dd mmm yyyy' } },
    { header: 'Monthly fee *', key: 'fee', width: 14, style: { numFmt: '#,##0' } },
    { header: 'Next due date', key: 'due', width: 14, style: { numFmt: 'dd mmm yyyy' } },
    { header: 'Trainer', key: 'trainer', width: 20 },
    { header: 'Fee status', key: 'feeStatus', width: 12 },
    { header: 'Account', key: 'status', width: 12 },
  ];
  styleHeader(sheet.getRow(1));
  for (const m of list) {
    sheet.addRow({
      code: m.memberCode,
      name: m.fullName,
      father: m.fatherName ?? '',
      phone: m.phone ?? '',
      cnic: m.cnic ?? '',
      email: m.email ?? '',
      address: m.address ?? '',
      joined: m.joinDate ? asDate(m.joinDate) : null,
      fee: m.monthlyFee,
      due: m.nextDueDate ? asDate(m.nextDueDate) : null,
      trainer: m.trainerName ?? '',
      feeStatus: FEE_LABEL[m.feeStatus] ?? m.feeStatus,
      status: m.status.charAt(0).toUpperCase() + m.status.slice(1),
    });
  }
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columnCount } };

  await appendAudit({
    gymId: actor.gymId, actorId: actor.id, actorLabel: actor.label, action: 'Members exported', category: 'member',
    entityType: 'member', detail: `${list.length} members`,
  });
  return { buffer: Buffer.from(await workbook.xlsx.writeBuffer()), filename: `members-${todayYmd()}.xlsx` };
}

/** An empty sheet with the right column names, plus a page that explains each column. */
export async function buildImportTemplate(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Members', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = FIELDS.map((f) => ({
    header: f.header,
    key: f.key,
    width: f.width,
    // Text columns keep the leading zero of a phone number; date columns show as dates.
    style: { numFmt: f.key === 'phone' || f.key === 'cnic' ? '@' : f.key === 'joinDate' || f.key === 'nextDueDate' ? 'dd/mm/yyyy' : 'General' },
  }));
  styleHeader(sheet.getRow(1));

  const help = workbook.addWorksheet('How to fill');
  help.columns = [{ header: 'Column', width: 18 }, { header: 'Needed?', width: 12 }, { header: 'What to write', width: 90 }];
  styleHeader(help.getRow(1));
  for (const f of FIELDS) help.addRow([f.header.replace(' *', ''), f.required ? 'Required' : 'Optional', f.hint]);
  help.addRow([]);
  help.addRow(['Rules', '', `One member per row, up to ${MAX_ROWS} rows. Rows with a problem are skipped and listed before anything is saved.`]);
  help.addRow(['', '', 'No payment history is created. Set "Next due date" to the date the member must pay next.']);
  help.addRow(['', '', 'Imported members cannot sign in to the member portal until you set a password for them.']);

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
