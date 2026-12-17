/**
 * Gym POC service — members (front-desk admission), monthly fee payments,
 * revenue, trainers and WhatsApp fee reminders.
 * Raw SQL on purpose: keeps this module independent of the large ops.service.ts.
 */
import { sql, type SQL } from 'drizzle-orm';
import { db } from '../config/database.js';
import { errors } from '../utils/errors.js';
import { ids } from '../utils/id.js';
import { hashPassword } from '../utils/password.js';
import { insertLifecycleRow } from '../utils/lifecycle.js';
import { getConfigInt, getConfigValue } from './config.service.js';
import { appendAudit } from './audit.service.js';
import { getPhoto } from './photo.service.js';
import { normalizePhone } from '../utils/pk.js';
import { DEFAULT_GYM_ID } from '../utils/tenant.js';

const TIMEZONE = 'Asia/Karachi';

type Row = Record<string, unknown>;

/** Who is acting, and in which gym. The gym always comes from the signed-in user, never from the request. */
export type Actor = { id: string; label: string; gymId: string };

export async function query(q: SQL): Promise<Row[]> {
  const result = (await db.execute(q)) as unknown as [Row[] | unknown, unknown];
  const first = result[0];
  return Array.isArray(first) ? (first as Row[]) : [];
}

/** The original gym keeps its settings name and old code styles; other gyms use their own name and code. */
async function getGymName(gymId: string): Promise<string> {
  if (gymId === DEFAULT_GYM_ID) return getConfigValue('gym_name', 'Gym');
  const [row] = await query(sql`SELECT name FROM gyms WHERE id = ${gymId} LIMIT 1`);
  return String(row?.name ?? 'Gym');
}

/** Member and trainer codes are unique across all gyms, so other gyms prefix them with their gym code. */
export async function codePrefix(gymId: string): Promise<{ member: string; trainer: string }> {
  if (gymId === DEFAULT_GYM_ID) return { member: 'GYM', trainer: 'TRN' };
  const [row] = await query(sql`SELECT code FROM gyms WHERE id = ${gymId} LIMIT 1`);
  const code = String(row?.code ?? '');
  if (!code) throw errors.notFound('Gym');
  return { member: code, trainer: `${code}-T` };
}

// ── Date helpers (all dates are plain YYYY-MM-DD strings) ────────────────────

export function todayYmd(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date());
}

export function addMonthsYmd(ymd: string, months: number): string {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

function formatDateLong(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
}

/** 0300-1234567 / 03001234567 / +923001234567 → 923001234567 (wa.me format). */
export function toWhatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('92')) return digits;
  if (digits.startsWith('0')) return `92${digits.slice(1)}`;
  return digits;
}

export type FeeStatus = 'paid' | 'due_soon' | 'overdue' | 'inactive';

function feeStatus(daysToDue: number | null, memberStatus: string, reminderDays: number): FeeStatus {
  if (memberStatus !== 'active') return 'inactive';
  if (daysToDue === null) return 'paid';
  if (daysToDue < 0) return 'overdue';
  if (daysToDue <= reminderDays) return 'due_soon';
  return 'paid';
}

// ── Members ──────────────────────────────────────────────────────────────────

const MEMBER_SELECT = sql`/* tenant-ok: every caller adds u.gym_id */
  u.id AS id, m.member_code AS memberCode, u.full_name AS fullName, m.father_name AS fatherName,
  u.phone AS phone, u.email AS email, u.nic_number AS cnic, m.address AS address,
  DATE_FORMAT(m.join_date, '%Y-%m-%d') AS joinDate, m.member_status AS status,
  m.monthly_fee AS monthlyFee, DATE_FORMAT(m.next_due_date, '%Y-%m-%d') AS nextDueDate,
  m.assigned_trainer AS trainerId, t.full_name AS trainerName
  FROM members m
  JOIN users u ON u.id = m.user_id
  JOIN entity_lifecycle lc ON lc.id = u.lifecycle_id AND lc.deleted_at IS NULL
  LEFT JOIN users t ON t.id = m.assigned_trainer`;

function mapMember(r: Row, today: string, reminderDays: number) {
  const nextDueDate = (r.nextDueDate as string | null) ?? null;
  const daysToDue = nextDueDate
    ? Math.round((Date.parse(nextDueDate) - Date.parse(today)) / 86_400_000)
    : null;
  const status = String(r.status ?? 'active');
  return {
    id: String(r.id),
    memberCode: String(r.memberCode ?? ''),
    fullName: String(r.fullName),
    fatherName: (r.fatherName as string | null) ?? null,
    phone: (r.phone as string | null) ?? null,
    email: String(r.email ?? '').endsWith('@gym.local') ? null : (r.email as string | null),
    cnic: (r.cnic as string | null) ?? null,
    address: (r.address as string | null) ?? null,
    joinDate: (r.joinDate as string | null) ?? null,
    status,
    monthlyFee: Number(r.monthlyFee ?? 0),
    nextDueDate,
    daysToDue,
    feeStatus: feeStatus(daysToDue, status, reminderDays),
    trainerId: (r.trainerId as string | null) ?? null,
    trainerName: (r.trainerName as string | null) ?? null,
  };
}

export async function listMembers(gymId: string, opts: { search?: string; feeStatus?: string; trainerId?: string }) {
  const today = todayYmd();
  const reminderDays = await getConfigInt('reminder_days_before', 2);
  const search = opts.search?.trim();
  const like = search ? `%${search}%` : null;
  const rows = await query(sql`
    SELECT ${MEMBER_SELECT}
    WHERE u.role = 'member' AND u.gym_id = ${gymId}
      ${like ? sql`AND (u.full_name LIKE ${like} OR u.phone LIKE ${like} OR m.member_code LIKE ${like} OR u.nic_number LIKE ${like})` : sql``}
      ${opts.trainerId ? sql`AND m.assigned_trainer = ${opts.trainerId}` : sql``}
    ORDER BY m.member_code DESC`);
  const mapped = rows.map(r => mapMember(r, today, reminderDays));
  return opts.feeStatus ? mapped.filter(m => m.feeStatus === opts.feeStatus) : mapped;
}

export async function getMember(gymId: string, memberId: string) {
  const today = todayYmd();
  const reminderDays = await getConfigInt('reminder_days_before', 2);
  const rows = await query(sql`SELECT ${MEMBER_SELECT} WHERE u.id = ${memberId} AND u.role = 'member' AND u.gym_id = ${gymId} LIMIT 1`);
  const row = rows[0];
  if (!row) throw errors.notFound('Member');
  const payments = await listPayments(gymId, { memberId });
  return { ...mapMember(row, today, reminderDays), photo: await getPhoto(memberId), payments, gymName: await getGymName(gymId) };
}

export type CreateMemberInput = {
  fullName: string;
  fatherName?: string;
  phone: string;
  cnic?: string;
  address?: string;
  email?: string;
  joinDate?: string;
  monthlyFee: number;
  trainerId?: string | null;
  password?: string;
  firstPayment?: { amount: number; months: number; method: PaymentMethod } | null;
};

export type PaymentMethod = 'cash' | 'jazzcash' | 'easypaisa' | 'bank' | 'card';

async function nextMemberCode(gymId: string): Promise<string> {
  const prefix = (await codePrefix(gymId)).member;
  const [row] = await query(sql`
    SELECT COALESCE(MAX(CAST(SUBSTRING(m.member_code, ${prefix.length + 2}) AS UNSIGNED)), 0) + 1 AS n
    FROM members m JOIN users u ON u.id = m.user_id
    WHERE u.gym_id = ${gymId} AND m.member_code LIKE ${`${prefix}-%`}`);
  return `${prefix}-${String(Number(row?.n ?? 1)).padStart(4, '0')}`;
}

async function nextReceiptNo(gymId: string): Promise<string> {
  const [row] = await query(sql`SELECT COUNT(*) + 1 AS n FROM fee_payments p JOIN users u ON u.id = p.member_id WHERE u.gym_id = ${gymId}`);
  const stamp = todayYmd().replace(/-/g, '');
  return `RCP-${stamp}-${String(Number(row?.n ?? 1)).padStart(4, '0')}-${ids.qrSecret().slice(0, 3).toUpperCase()}`;
}

export async function createMember(input: CreateMemberInput, actor: Actor) {
  const phone = normalizePhone(input.phone);
  const [dupPhone] = await query(sql`SELECT id FROM users WHERE phone = ${phone} AND gym_id = ${actor.gymId} LIMIT 1`);
  if (dupPhone) throw errors.conflict('A member with this phone number already exists');
  if (input.cnic) {
    const [dupCnic] = await query(sql`SELECT id FROM users WHERE nic_number = ${input.cnic} AND gym_id = ${actor.gymId} LIMIT 1`);
    if (dupCnic) throw errors.conflict('A member with this CNIC already exists');
  }
  if (input.email) {
    const [dupEmail] = await query(sql`SELECT id FROM users WHERE email = ${input.email.toLowerCase()} AND gym_id = ${actor.gymId} LIMIT 1`);
    if (dupEmail) throw errors.conflict('Another person at this gym already uses this email');
  }
  if (input.trainerId) await assertTrainer(actor.gymId, input.trainerId);

  const joinDate = input.joinDate || todayYmd();
  // Without an explicit password the account gets a random one; staff set it later if the member wants portal access.
  const password = input.password || ids.qrSecret();
  const passwordHash = await hashPassword(password);
  const userId = ids.uuid();
  const paid = input.firstPayment && input.firstPayment.amount > 0 ? input.firstPayment : null;

  let code = '';
  for (let attempt = 1; ; attempt++) {
    code = await nextMemberCode(actor.gymId);
    const email = input.email?.trim().toLowerCase() || `${code.toLowerCase()}@gym.local`;
    const userLc = await insertLifecycleRow();
    const memberLc = await insertLifecycleRow();
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`
          INSERT INTO users (id, lifecycle_id, gym_id, full_name, email, phone, nic_number, role, password_hash, email_verified, qr_secret)
          VALUES (${userId}, ${userLc}, ${actor.gymId}, ${input.fullName.trim()}, ${email}, ${phone}, ${input.cnic ?? null}, 'member',
                  ${passwordHash}, 1, ${ids.qrSecret()})`);
        await tx.execute(sql`
          INSERT INTO members (user_id, lifecycle_id, member_code, join_date, member_status, assigned_trainer,
                               father_name, address, monthly_fee, next_due_date, is_onboarded, onboarded_at)
          VALUES (${userId}, ${memberLc}, ${code}, ${joinDate}, 'active', ${input.trainerId ?? null},
                  ${input.fatherName?.trim() || null}, ${input.address?.trim() || null}, ${input.monthlyFee}, ${joinDate}, 1, NOW())`);
      });
      break;
    } catch (err) {
      // Two admissions at the same instant can race for the same member code: retry with the next one.
      const e = err as { message?: string; cause?: { code?: string; message?: string } };
      const text = `${e.message ?? ''} ${e.cause?.message ?? ''}`;
      const codeCollision = text.includes('uq_member_code') || text.includes('member_code');
      // The placeholder email (gym-0001@gym.local) is derived from the code, so it can collide too.
      const placeholderEmailCollision = !input.email && text.includes('uq_users_gym_email');
      const dup = e.cause?.code === 'ER_DUP_ENTRY' && (codeCollision || placeholderEmailCollision);
      if (!dup || attempt >= 8) throw err;
      await new Promise((resolve) => setTimeout(resolve, 20 + Math.random() * 80));
    }
  }

  if (paid) {
    await recordPayment(userId, { ...paid, paidOn: joinDate, periodFrom: joinDate, note: 'Admission fee' }, actor);
  }
  await appendAudit({
    gymId: actor.gymId, actorId: actor.id, actorLabel: actor.label, action: 'Member admitted', category: 'member',
    entityType: 'member', entityId: userId, detail: `${code} ${input.fullName}`,
  });
  return getMember(actor.gymId, userId);
}

export type UpdateMemberInput = Partial<Omit<CreateMemberInput, 'firstPayment' | 'password' | 'joinDate'>> & {
  status?: 'active' | 'inactive' | 'suspended';
  nextDueDate?: string;
  joinDate?: string;
};

export async function updateMember(memberId: string, input: UpdateMemberInput, actor: Actor) {
  const [existing] = await query(sql`
    SELECT member_status AS status, monthly_fee AS monthlyFee, DATE_FORMAT(next_due_date, '%Y-%m-%d') AS nextDueDate,
           DATE_FORMAT(join_date, '%Y-%m-%d') AS joinDate, m.member_code AS memberCode
    FROM members m JOIN users u ON u.id = m.user_id
    WHERE m.user_id = ${memberId} AND u.gym_id = ${actor.gymId} LIMIT 1`);
  if (!existing) throw errors.notFound('Member');
  if (input.phone) {
    input.phone = normalizePhone(input.phone);
    const [dup] = await query(sql`SELECT id FROM users WHERE phone = ${input.phone} AND gym_id = ${actor.gymId} AND id <> ${memberId} LIMIT 1`);
    if (dup) throw errors.conflict('Another member already uses this phone number');
  }
  if (input.cnic) {
    const [dup] = await query(sql`SELECT id FROM users WHERE nic_number = ${input.cnic} AND gym_id = ${actor.gymId} AND id <> ${memberId} LIMIT 1`);
    if (dup) throw errors.conflict('Another member already uses this CNIC');
  }
  // An empty email clears it: the account falls back to the placeholder login address.
  const newEmail = input.email === undefined ? undefined
    : input.email.trim().toLowerCase() || `${String(existing.memberCode).toLowerCase()}@gym.local`;
  if (newEmail) {
    const [dup] = await query(sql`SELECT id FROM users WHERE email = ${newEmail} AND gym_id = ${actor.gymId} AND id <> ${memberId} LIMIT 1`);
    if (dup) throw errors.conflict('Another person at this gym already uses this email');
  }
  if (input.trainerId) await assertTrainer(actor.gymId, input.trainerId);
  if (input.joinDate && input.joinDate > todayYmd()) throw errors.badRequest('Joining date cannot be in the future');

  const userSets: SQL[] = [];
  if (input.fullName !== undefined) userSets.push(sql`full_name = ${input.fullName.trim()}`);
  if (input.phone !== undefined) userSets.push(sql`phone = ${input.phone}`);
  if (input.cnic !== undefined) userSets.push(sql`nic_number = ${input.cnic || null}`);
  if (newEmail) userSets.push(sql`email = ${newEmail}`);
  if (userSets.length) await db.execute(sql`UPDATE users SET ${sql.join(userSets, sql`, `)} WHERE id = ${memberId} AND gym_id = ${actor.gymId}`);

  const memberSets: SQL[] = [];
  if (input.fatherName !== undefined) memberSets.push(sql`father_name = ${input.fatherName.trim() || null}`);
  if (input.address !== undefined) memberSets.push(sql`address = ${input.address.trim() || null}`);
  if (input.monthlyFee !== undefined) memberSets.push(sql`monthly_fee = ${input.monthlyFee}`);
  if (input.trainerId !== undefined) memberSets.push(sql`assigned_trainer = ${input.trainerId || null}`);
  if (input.status !== undefined) memberSets.push(sql`member_status = ${input.status}`);
  if (input.nextDueDate !== undefined) memberSets.push(sql`next_due_date = ${input.nextDueDate}`);
  if (input.joinDate !== undefined) memberSets.push(sql`join_date = ${input.joinDate}`);
  if (memberSets.length) await db.execute(sql`UPDATE members SET ${sql.join(memberSets, sql`, `)} WHERE user_id = ${memberId} /* tenant-ok: member checked in this gym above */`);

  const changes = (['status', 'monthlyFee', 'nextDueDate', 'joinDate'] as const)
    .filter(key => input[key] !== undefined && String(input[key]) !== String(existing[key]))
    .map(key => `${key}: ${String(existing[key])} -> ${String(input[key])}`);
  await appendAudit({
    gymId: actor.gymId, actorId: actor.id, actorLabel: actor.label, action: 'Member updated', category: 'member',
    entityType: 'member', entityId: memberId, detail: changes.join('; ') || undefined,
  });
  return getMember(actor.gymId, memberId);
}

// ── Payments & revenue ───────────────────────────────────────────────────────

export async function recordPayment(
  memberId: string,
  input: { amount: number; months: number; method: PaymentMethod; paidOn?: string; periodFrom?: string; note?: string },
  actor: Actor,
) {
  const paidOn = input.paidOn || todayYmd();
  if (paidOn > todayYmd()) throw errors.badRequest('Payment date cannot be in the future');
  const receiptNo = await nextReceiptNo(actor.gymId);
  const paymentId = ids.uuid();

  const period = await db.transaction(async (tx) => {
    // Row lock: two clicks or two desks cannot extend the same due date at once.
    const [rows] = (await tx.execute(sql`
      SELECT DATE_FORMAT(next_due_date, '%Y-%m-%d') AS nextDueDate, DATE_FORMAT(join_date, '%Y-%m-%d') AS joinDate,
             member_status AS status
      FROM members m JOIN users u ON u.id = m.user_id
      WHERE m.user_id = ${memberId} AND u.gym_id = ${actor.gymId} FOR UPDATE`)) as unknown as [Row[], unknown];
    const member = rows[0];
    if (!member) throw errors.notFound('Member');

    const [repeats] = (await tx.execute(sql`
      SELECT id FROM fee_payments /* tenant-ok: member locked in this gym above */
      WHERE member_id = ${memberId} AND amount = ${input.amount} AND months = ${input.months}
        AND method = ${input.method} AND paid_on = ${paidOn}
        AND created_at > NOW() - INTERVAL 30 SECOND
      LIMIT 1 FOR UPDATE`)) as unknown as [Row[], unknown];
    if (repeats.length) throw errors.conflict('This payment was just recorded. Check the payment list before trying again.');

    // Normally the cycle continues from the current due date (due on the 20th stays the 20th).
    // If the member had lapsed, or paid so late that the period would already be over, the new period starts today.
    let periodFrom = input.periodFrom || (member.nextDueDate as string | null) || (member.joinDate as string | null) || paidOn;
    if (!input.periodFrom && (member.status !== 'active' || addMonthsYmd(periodFrom, input.months) <= paidOn)) {
      periodFrom = paidOn;
    }
    const periodTo = addMonthsYmd(periodFrom, input.months);

    await tx.execute(sql`
      INSERT INTO fee_payments (id, member_id, amount, months, method, paid_on, period_from, period_to, receipt_no, note, received_by)
      VALUES (${paymentId}, ${memberId}, ${input.amount}, ${input.months}, ${input.method}, ${paidOn},
              ${periodFrom}, ${periodTo}, ${receiptNo}, ${input.note ?? null}, ${actor.id})`);
    // A payment reactivates a lapsed member but never lifts a suspension.
    await tx.execute(sql`
      UPDATE members /* tenant-ok: member locked in this gym above */ SET next_due_date = ${periodTo},
             member_status = IF(member_status = 'suspended', 'suspended', 'active')
      WHERE user_id = ${memberId}`);
    return { periodFrom, periodTo };
  });

  await appendAudit({
    gymId: actor.gymId, actorId: actor.id, actorLabel: actor.label, action: 'Fee payment recorded', category: 'payment',
    entityType: 'member', entityId: memberId,
    detail: `${receiptNo} Rs ${input.amount} (${input.months} mo, ${input.method}) due ${period.periodTo}`,
  });
  return { id: paymentId, receiptNo, ...period };
}

export async function listPayments(gymId: string, opts: { memberId?: string; limit?: number }) {
  const rows = await query(sql`
    SELECT p.id, p.receipt_no AS receiptNo, p.amount, p.months, p.method,
           DATE_FORMAT(p.paid_on, '%Y-%m-%d') AS paidOn,
           DATE_FORMAT(p.period_from, '%Y-%m-%d') AS periodFrom,
           DATE_FORMAT(p.period_to, '%Y-%m-%d') AS periodTo,
           p.note, u.id AS memberId, u.full_name AS memberName, m.member_code AS memberCode
    FROM fee_payments p
    JOIN users u ON u.id = p.member_id
    JOIN members m ON m.user_id = p.member_id
    WHERE u.gym_id = ${gymId}
    ${opts.memberId ? sql`AND p.member_id = ${opts.memberId}` : sql``}
    ORDER BY p.paid_on DESC, p.created_at DESC
    LIMIT ${Math.min(opts.limit ?? 500, 2000)}`);
  return rows.map(r => ({
    id: String(r.id),
    receiptNo: String(r.receiptNo),
    amount: Number(r.amount),
    months: Number(r.months),
    method: String(r.method),
    paidOn: String(r.paidOn),
    periodFrom: (r.periodFrom as string | null) ?? null,
    periodTo: (r.periodTo as string | null) ?? null,
    note: (r.note as string | null) ?? null,
    memberId: String(r.memberId),
    memberName: String(r.memberName),
    memberCode: String(r.memberCode ?? ''),
  }));
}

export async function getDashboard(gymId: string) {
  const today = todayYmd();
  const monthStart = `${today.slice(0, 7)}-01`;
  const reminderDays = await getConfigInt('reminder_days_before', 2);

  const [members] = await query(sql`
    SELECT COUNT(*) AS total,
           SUM(m.member_status = 'active') AS active,
           SUM(m.member_status = 'active' AND m.next_due_date < ${today}) AS overdue,
           SUM(m.member_status <> 'active') AS inactive,
           SUM(m.member_status = 'active' AND m.next_due_date >= ${today}
               AND DATEDIFF(m.next_due_date, ${today}) <= ${reminderDays}) AS dueSoon,
           SUM(m.join_date >= ${monthStart}) AS newThisMonth
    FROM members m JOIN users u ON u.id = m.user_id
    JOIN entity_lifecycle lc ON lc.id = u.lifecycle_id AND lc.deleted_at IS NULL
    WHERE u.gym_id = ${gymId}`);
  const [trainers] = await query(sql`
    SELECT COUNT(*) AS total FROM trainers t JOIN users u ON u.id = t.user_id
    JOIN entity_lifecycle lc ON lc.id = u.lifecycle_id AND lc.deleted_at IS NULL WHERE u.is_active = 1 AND u.gym_id = ${gymId}`);
  const [revenue] = await query(sql`
    SELECT COALESCE(SUM(amount), 0) AS total,
           COALESCE(SUM(CASE WHEN paid_on >= ${monthStart} THEN amount ELSE 0 END), 0) AS thisMonth,
           COALESCE(SUM(CASE WHEN paid_on = ${today} THEN amount ELSE 0 END), 0) AS today
    FROM fee_payments p JOIN users u ON u.id = p.member_id WHERE u.gym_id = ${gymId}`);
  const [visits] = await query(sql`SELECT COUNT(*) AS n FROM gym_attendance a JOIN users u ON u.id = a.member_id WHERE a.visit_date = ${today} AND u.gym_id = ${gymId}`);
  const [spend] = await query(sql`
    SELECT COALESCE(SUM(amount), 0) AS total,
           COALESCE(SUM(CASE WHEN spent_on >= ${monthStart} THEN amount ELSE 0 END), 0) AS thisMonth
    FROM expenses WHERE gym_id = ${gymId}`);
  const [pending] = await query(sql`
    SELECT COALESCE(SUM(m.monthly_fee), 0) AS amount
    FROM members m JOIN users u ON u.id = m.user_id
    WHERE u.gym_id = ${gymId} AND m.member_status = 'active' AND m.next_due_date < ${today}`);
  const monthly = await query(sql`
    SELECT DATE_FORMAT(paid_on, '%Y-%m') AS month, SUM(amount) AS total
    FROM fee_payments p JOIN users u ON u.id = p.member_id
    WHERE u.gym_id = ${gymId} AND p.paid_on >= ${addMonthsYmd(monthStart, -5)}
    GROUP BY DATE_FORMAT(paid_on, '%Y-%m') ORDER BY month`);

  const monthTotals = new Map(monthly.map(r => [String(r.month), Number(r.total)]));
  const revenueByMonth = Array.from({ length: 6 }, (_, i) => {
    const key = addMonthsYmd(monthStart, i - 5).slice(0, 7);
    return { month: key, total: monthTotals.get(key) ?? 0 };
  });

  return {
    members: {
      total: Number(members?.total ?? 0),
      active: Number(members?.active ?? 0),
      dueSoon: Number(members?.dueSoon ?? 0),
      overdue: Number(members?.overdue ?? 0),
      inactive: Number(members?.inactive ?? 0),
      newThisMonth: Number(members?.newThisMonth ?? 0),
    },
    trainers: Number(trainers?.total ?? 0),
    visitsToday: Number(visits?.n ?? 0),
    expenses: {
      total: Number(spend?.total ?? 0),
      thisMonth: Number(spend?.thisMonth ?? 0),
      profitThisMonth: Number(revenue?.thisMonth ?? 0) - Number(spend?.thisMonth ?? 0),
    },
    revenue: {
      total: Number(revenue?.total ?? 0),
      thisMonth: Number(revenue?.thisMonth ?? 0),
      today: Number(revenue?.today ?? 0),
      pendingDues: Number(pending?.amount ?? 0),
    },
    revenueByMonth,
    recentPayments: await listPayments(gymId, { limit: 8 }),
  };
}

// ── Trainers ─────────────────────────────────────────────────────────────────

async function assertTrainer(gymId: string, trainerId: string) {
  const [t] = await query(sql`SELECT t.user_id FROM trainers t JOIN users u ON u.id = t.user_id WHERE t.user_id = ${trainerId} AND u.gym_id = ${gymId} LIMIT 1`);
  if (!t) throw errors.badRequest('Selected trainer does not exist');
}

export async function listTrainers(gymId: string) {
  const rows = await query(sql`
    SELECT u.id, t.employee_code AS code, u.full_name AS fullName, u.phone, u.email, u.is_active AS isActive,
           t.specialization, t.base_salary AS salary, DATE_FORMAT(t.hire_date, '%Y-%m-%d') AS hireDate,
           (SELECT COUNT(*) FROM members m WHERE m.assigned_trainer = u.id AND m.member_status = 'active') AS memberCount
    FROM trainers t JOIN users u ON u.id = t.user_id
    JOIN entity_lifecycle lc ON lc.id = u.lifecycle_id AND lc.deleted_at IS NULL
    WHERE u.gym_id = ${gymId}
    ORDER BY u.full_name`);
  return rows.map(r => ({
    id: String(r.id),
    code: String(r.code ?? ''),
    fullName: String(r.fullName),
    phone: (r.phone as string | null) ?? null,
    email: String(r.email ?? '').endsWith('@gym.local') ? null : (r.email as string | null),
    isActive: Boolean(r.isActive),
    specialization: (r.specialization as string | null) ?? null,
    salary: r.salary === null || r.salary === undefined ? null : Number(r.salary),
    hireDate: (r.hireDate as string | null) ?? null,
    memberCount: Number(r.memberCount ?? 0),
  }));
}

export async function createTrainer(
  input: { fullName: string; phone: string; email?: string; specialization?: string; salary?: number; password?: string },
  actor: Actor,
) {
  const trainerPhone = normalizePhone(input.phone);
  const [dup] = await query(sql`SELECT id FROM users WHERE phone = ${trainerPhone} AND gym_id = ${actor.gymId} LIMIT 1`);
  if (dup) throw errors.conflict('A user with this phone number already exists');
  const [{ n } = { n: 1 }] = await query(sql`SELECT COUNT(*) + 1 AS n FROM trainers t JOIN users u ON u.id = t.user_id WHERE u.gym_id = ${actor.gymId}`);
  const code = `${(await codePrefix(actor.gymId)).trainer}-${String(Number(n)).padStart(3, '0')}`;
  const email = input.email?.trim().toLowerCase() || `${code.toLowerCase()}@gym.local`;
  const [dupEmail] = await query(sql`SELECT id FROM users WHERE email = ${email} AND gym_id = ${actor.gymId} LIMIT 1`);
  if (dupEmail) throw errors.conflict('Another person at this gym already uses this email');

  const userId = ids.uuid();
  const userLc = await insertLifecycleRow();
  const trainerLc = await insertLifecycleRow();
  const passwordHash = await hashPassword(input.password || ids.qrSecret());
  await db.transaction(async (tx) => {
    await tx.execute(sql`
      INSERT INTO users (id, lifecycle_id, gym_id, full_name, email, phone, role, password_hash, email_verified, employee_code, hire_date)
      VALUES (${userId}, ${userLc}, ${actor.gymId}, ${input.fullName.trim()}, ${email}, ${trainerPhone}, 'trainer', ${passwordHash}, 1, ${code}, ${todayYmd()})`);
    await tx.execute(sql`
      INSERT INTO trainers (user_id, lifecycle_id, employee_code, hire_date, specialization, base_salary)
      VALUES (${userId}, ${trainerLc}, ${code}, ${todayYmd()}, ${input.specialization ?? null}, ${input.salary ?? null})`);
  });
  await appendAudit({
    gymId: actor.gymId, actorId: actor.id, actorLabel: actor.label, action: 'Trainer added', category: 'trainer',
    entityType: 'trainer', entityId: userId, detail: input.fullName,
  });
  return (await listTrainers(actor.gymId)).find(t => t.id === userId);
}

export async function getTrainer(gymId: string, trainerId: string) {
  const trainer = (await listTrainers(gymId)).find(t => t.id === trainerId);
  if (!trainer) throw errors.notFound('Trainer');
  return { ...trainer, photo: await getPhoto(trainerId), gymName: await getGymName(gymId) };
}

export async function updateTrainer(
  trainerId: string,
  input: { fullName?: string; phone?: string; email?: string; hireDate?: string; specialization?: string; salary?: number },
  actor: Actor,
) {
  const before = await getTrainer(actor.gymId, trainerId);
  if (input.phone) {
    const [dup] = await query(sql`SELECT id FROM users WHERE phone = ${input.phone} AND gym_id = ${actor.gymId} AND id <> ${trainerId} LIMIT 1`);
    if (dup) throw errors.conflict('Another user already uses this phone number');
  }
  if (input.email) {
    const [dup] = await query(sql`SELECT id FROM users WHERE email = ${input.email.toLowerCase()} AND gym_id = ${actor.gymId} AND id <> ${trainerId} LIMIT 1`);
    if (dup) throw errors.conflict('Another person at this gym already uses this email');
  }
  if (input.hireDate && input.hireDate > todayYmd()) throw errors.badRequest('Joining date cannot be in the future');
  await db.transaction(async (tx) => {
    await tx.execute(sql`
      UPDATE users SET full_name = ${input.fullName ?? before.fullName}, phone = ${input.phone ?? before.phone}
      WHERE id = ${trainerId} AND gym_id = ${actor.gymId}`);
    await tx.execute(sql`
      UPDATE trainers /* tenant-ok: trainer checked in this gym above */ SET specialization = ${input.specialization ?? before.specialization},
             base_salary = ${input.salary ?? before.salary}, hire_date = ${input.hireDate ?? before.hireDate}
      WHERE user_id = ${trainerId}`);
    if (input.email) await tx.execute(sql`UPDATE users SET email = ${input.email.toLowerCase()} WHERE id = ${trainerId} AND gym_id = ${actor.gymId}`);
  });
  const salaryChange = input.salary !== undefined && input.salary !== before.salary
    ? `salary: ${before.salary} -> ${input.salary}`
    : undefined;
  await appendAudit({
    gymId: actor.gymId, actorId: actor.id, actorLabel: actor.label, action: 'Trainer updated', category: 'trainer',
    entityType: 'trainer', entityId: trainerId, detail: salaryChange,
  });
  return getTrainer(actor.gymId, trainerId);
}

// ── WhatsApp reminders ───────────────────────────────────────────────────────

export function buildReminderMessage(gymName: string, m: { fullName: string; memberCode: string; monthlyFee: number; nextDueDate: string; daysToDue: number }) {
  const due = formatDateLong(m.nextDueDate);
  const fee = `Rs ${m.monthlyFee.toLocaleString('en-PK')}`;
  const lead = `Assalam o Alaikum ${m.fullName},`;
  if (m.daysToDue < 0) {
    return `${lead}\nYour monthly fee of ${fee} at ${gymName} was due on ${due} and is still unpaid. Please pay it at the front desk as soon as possible.\nMember ID: ${m.memberCode}\nThank you.`;
  }
  const when = m.daysToDue === 0 ? 'today' : `on ${due} (in ${m.daysToDue} day${m.daysToDue === 1 ? '' : 's'})`;
  return `${lead}\nThis is a reminder from ${gymName}: your monthly fee of ${fee} is due ${when}. Please pay on or before the due date.\nMember ID: ${m.memberCode}\nThank you.`;
}

export async function listReminders(gymId: string) {
  const reminderDays = await getConfigInt('reminder_days_before', 2);
  const gymName = await getGymName(gymId);
  const members = await listMembers(gymId, {});
  const today = todayYmd();
  const logs = await query(sql`
    SELECT r.member_id AS memberId, DATE_FORMAT(r.due_date, '%Y-%m-%d') AS dueDate,
           MAX(r.created_at) AS sentAt, COUNT(*) AS times
    FROM reminder_logs r JOIN users u ON u.id = r.member_id
    WHERE u.gym_id = ${gymId}
    GROUP BY r.member_id, r.due_date`);
  const logMap = new Map(logs.map(l => [`${l.memberId}|${l.dueDate}`, l]));

  return {
    reminderDays,
    today,
    items: members
      .filter(m => m.status === 'active' && m.nextDueDate && m.daysToDue !== null && m.daysToDue <= reminderDays)
      .sort((a, b) => (a.daysToDue ?? 0) - (b.daysToDue ?? 0))
      .map(m => {
        const message = buildReminderMessage(gymName, {
          fullName: m.fullName, memberCode: m.memberCode, monthlyFee: m.monthlyFee,
          nextDueDate: m.nextDueDate as string, daysToDue: m.daysToDue as number,
        });
        const log = logMap.get(`${m.id}|${m.nextDueDate}`);
        return {
          memberId: m.id,
          memberCode: m.memberCode,
          fullName: m.fullName,
          phone: m.phone,
          monthlyFee: m.monthlyFee,
          nextDueDate: m.nextDueDate as string,
          daysToDue: m.daysToDue as number,
          feeStatus: m.feeStatus,
          message,
          whatsappUrl: m.phone ? `https://wa.me/${toWhatsappNumber(m.phone)}?text=${encodeURIComponent(message)}` : null,
          lastSentAt: log?.sentAt ? new Date(String(log.sentAt)).toISOString() : null,
          timesSent: Number(log?.times ?? 0),
        };
      }),
  };
}

export async function logReminder(memberId: string, actor: Actor) {
  const [m] = await query(sql`SELECT DATE_FORMAT(m.next_due_date, '%Y-%m-%d') AS due FROM members m JOIN users u ON u.id = m.user_id WHERE m.user_id = ${memberId} AND u.gym_id = ${actor.gymId} LIMIT 1`);
  if (!m?.due) throw errors.notFound('Member');
  await db.execute(sql`
    INSERT INTO reminder_logs (id, member_id, due_date, channel, sent_by)
    VALUES (${ids.uuid()}, ${memberId}, ${m.due as string}, 'whatsapp', ${actor.id})`);
  await appendAudit({
    gymId: actor.gymId, actorId: actor.id, actorLabel: actor.label, action: 'Fee reminder sent (WhatsApp)', category: 'member',
    entityType: 'member', entityId: memberId,
  });
}

// ── Member self-service ──────────────────────────────────────────────────────

export async function getMyCard(gymId: string, userId: string) {
  const [exists] = await query(sql`SELECT user_id FROM members /* tenant-ok: the member's own id; getMember below filters by gym */ WHERE user_id = ${userId} LIMIT 1`);
  if (!exists) throw errors.notFound('Member profile');
  const member = await getMember(gymId, userId);
  const gymName = await getGymName(gymId);
  return { ...member, gymName };
}

// ── Receipt ──────────────────────────────────────────────────────────────────

export async function getReceipt(gymId: string, paymentId: string) {
  const [r] = await query(sql`
    SELECT p.id, p.receipt_no AS receiptNo, p.amount, p.months, p.method,
           DATE_FORMAT(p.paid_on, '%Y-%m-%d') AS paidOn,
           DATE_FORMAT(p.period_from, '%Y-%m-%d') AS periodFrom,
           DATE_FORMAT(p.period_to, '%Y-%m-%d') AS periodTo, p.note,
           u.full_name AS memberName, u.phone, m.member_code AS memberCode, m.father_name AS fatherName,
           rb.full_name AS receivedBy
    FROM fee_payments p
    JOIN users u ON u.id = p.member_id
    JOIN members m ON m.user_id = p.member_id
    LEFT JOIN users rb ON rb.id = p.received_by
    WHERE p.id = ${paymentId} AND u.gym_id = ${gymId} LIMIT 1`);
  if (!r) throw errors.notFound('Receipt');
  return {
    id: String(r.id), receiptNo: String(r.receiptNo), amount: Number(r.amount), months: Number(r.months),
    method: String(r.method), paidOn: String(r.paidOn),
    periodFrom: (r.periodFrom as string | null) ?? null, periodTo: (r.periodTo as string | null) ?? null,
    note: (r.note as string | null) ?? null, memberName: String(r.memberName),
    memberCode: String(r.memberCode ?? ''), phone: (r.phone as string | null) ?? null,
    fatherName: (r.fatherName as string | null) ?? null, receivedBy: (r.receivedBy as string | null) ?? null,
    gymName: await getGymName(gymId),
  };
}

// ── Password reset (front desk) ──────────────────────────────────────────────

export async function resetMemberPassword(memberId: string, password: string, actor: Actor) {
  const [m] = await query(sql`SELECT m.user_id FROM members m JOIN users u ON u.id = m.user_id WHERE m.user_id = ${memberId} AND u.gym_id = ${actor.gymId} LIMIT 1`);
  if (!m) throw errors.notFound('Member');
  const hash = await hashPassword(password);
  await db.execute(sql`UPDATE users SET password_hash = ${hash}, failed_attempts = 0, locked_until = NULL WHERE id = ${memberId} AND gym_id = ${actor.gymId}`);
  await appendAudit({
    gymId: actor.gymId, actorId: actor.id, actorLabel: actor.label, action: 'Member password reset', category: 'security',
    entityType: 'member', entityId: memberId,
  });
}

// ── Auto-lapse: unpaid for > lapse_after_days → inactive ─────────────────────

export async function runLapseJob(): Promise<number> {
  const lapseDays = await getConfigInt('lapse_after_days', 60);
  const cutoff = addMonthsYmd(todayYmd(), 0);
  const d = new Date(`${cutoff}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - lapseDays);
  const limit = d.toISOString().slice(0, 10);
  const result = (await db.execute(sql`
    UPDATE members /* tenant-ok: system job for every gym */ SET member_status = 'inactive'
    WHERE member_status = 'active' AND next_due_date IS NOT NULL AND next_due_date < ${limit}`)) as unknown as [{ affectedRows?: number }];
  const changed = Number(result[0]?.affectedRows ?? 0);
  if (changed > 0) {
    await appendAudit({ actorLabel: 'system', action: `Auto-lapse: ${changed} member(s) set inactive`, category: 'system' });
  }
  return changed;
}

// ── Attendance (front-desk check-in) ─────────────────────────────────────────

export async function checkInMember(rawCode: string, actor: Actor) {
  const code = rawCode.split('|')[0]!.trim();
  const digits = normalizePhone(code);
  const [row] = await query(sql`
    SELECT u.id FROM members m JOIN users u ON u.id = m.user_id
    JOIN entity_lifecycle lc ON lc.id = u.lifecycle_id AND lc.deleted_at IS NULL
    WHERE (m.member_code = ${code.toUpperCase()} OR u.phone = ${digits}) AND u.gym_id = ${actor.gymId} LIMIT 1`);
  if (!row) throw errors.notFound('Member');
  const member = await getMember(actor.gymId, String(row.id));

  const today = todayYmd();
  if (member.status !== 'active') {
    return { allowed: false, reason: 'Membership is inactive. Fee must be paid to re-activate.', alreadyCheckedIn: false, member };
  }
  const [existing] = await query(sql`SELECT id FROM gym_attendance /* tenant-ok: member found in this gym above */ WHERE member_id = ${member.id} AND visit_date = ${today} LIMIT 1`);
  if (!existing) {
    await db.execute(sql`INSERT INTO gym_attendance (id, member_id, visit_date, recorded_by) VALUES (${ids.uuid()}, ${member.id}, ${today}, ${actor.id})`);
  }
  return {
    allowed: true,
    reason: member.feeStatus === 'overdue' ? `Fee overdue by ${Math.abs(member.daysToDue ?? 0)} day(s) — collect payment.` : null,
    alreadyCheckedIn: Boolean(existing),
    member,
  };
}

export async function listTodayAttendance(gymId: string) {
  const rows = await query(sql`
    SELECT u.id AS memberId, u.full_name AS fullName, m.member_code AS memberCode,
           DATE_FORMAT(a.checked_in_at, '%H:%i') AS time
    FROM gym_attendance a JOIN users u ON u.id = a.member_id JOIN members m ON m.user_id = a.member_id
    WHERE a.visit_date = ${todayYmd()} AND u.gym_id = ${gymId} ORDER BY a.checked_in_at DESC`);
  return rows.map(r => ({
    memberId: String(r.memberId), fullName: String(r.fullName),
    memberCode: String(r.memberCode ?? ''), time: String(r.time),
  }));
}

// ── Expenses ─────────────────────────────────────────────────────────────────

export type ExpenseCategory = 'salary' | 'rent' | 'utilities' | 'equipment' | 'maintenance' | 'other';

export async function listExpenses(gymId: string) {
  const rows = await query(sql`
    SELECT id, category, amount, DATE_FORMAT(spent_on, '%Y-%m-%d') AS spentOn, note
    FROM expenses WHERE gym_id = ${gymId} ORDER BY spent_on DESC, created_at DESC LIMIT 1000`);
  return rows.map(r => ({
    id: String(r.id), category: String(r.category), amount: Number(r.amount),
    spentOn: String(r.spentOn), note: (r.note as string | null) ?? null,
  }));
}

export async function createExpense(
  input: { category: ExpenseCategory; amount: number; spentOn?: string; note?: string },
  actor: Actor,
) {
  const spentOn = input.spentOn || todayYmd();
  if (spentOn > todayYmd()) throw errors.badRequest('Expense date cannot be in the future');
  const id = ids.uuid();
  await db.execute(sql`
    INSERT INTO expenses (id, gym_id, category, amount, spent_on, note, created_by)
    VALUES (${id}, ${actor.gymId}, ${input.category}, ${input.amount}, ${spentOn}, ${input.note ?? null}, ${actor.id})`);
  await appendAudit({
    gymId: actor.gymId, actorId: actor.id, actorLabel: actor.label, action: 'Expense recorded', category: 'payment',
    entityType: 'expense', entityId: id, detail: `${input.category} Rs ${input.amount}`,
  });
  return { id };
}

export async function deleteExpense(id: string, actor: Actor) {
  await db.execute(sql`DELETE FROM expenses WHERE id = ${id} AND gym_id = ${actor.gymId}`);
  await appendAudit({
    gymId: actor.gymId, actorId: actor.id, actorLabel: actor.label, action: 'Expense deleted', category: 'payment',
    entityType: 'expense', entityId: id,
  });
}
