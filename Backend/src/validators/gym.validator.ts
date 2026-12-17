import { z } from 'zod';
import { normalizePhone, normalizeCnic, isPakMobile } from '../utils/pk.js';

const phone = z.string().trim().transform(normalizePhone)
  .refine(isPakMobile, 'Enter a valid mobile number (03XX-XXXXXXX)');
const cnic = z.string().trim().regex(/^\d{5}-?\d{7}-?\d$/, 'CNIC must be 13 digits (e.g. 35202-1234567-1)').transform(normalizeCnic);
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const method = z.enum(['cash', 'jazzcash', 'easypaisa', 'bank', 'card']);
const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(''));

export const createMemberSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  fatherName: optionalText(100),
  phone,
  cnic: cnic.optional().or(z.literal('')).transform(v => v || undefined),
  address: optionalText(255),
  email: z.string().trim().email().optional().or(z.literal('')).transform(v => v || undefined),
  joinDate: ymd.optional(),
  monthlyFee: z.coerce.number().min(0).max(10_000_000),
  trainerId: z.string().uuid().nullable().optional().or(z.literal('')).transform(v => v || null),
  password: z.string().min(6).max(100).optional().or(z.literal('')).transform(v => v || undefined),
  firstPayment: z.object({
    amount: z.coerce.number().positive().max(10_000_000),
    months: z.coerce.number().int().min(1).max(24).default(1),
    method: method.default('cash'),
  }).nullable().optional(),
});

export const updateMemberSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  fatherName: optionalText(100),
  phone: phone.optional(),
  cnic: cnic.optional().or(z.literal('')),
  address: optionalText(255),
  // An empty string is kept on purpose: it means "remove the email".
  email: z.string().trim().email().optional().or(z.literal('')),
  monthlyFee: z.coerce.number().min(0).max(10_000_000).optional(),
  trainerId: z.string().uuid().nullable().optional().or(z.literal('')).transform(v => v || null),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
  nextDueDate: ymd.optional(),
  joinDate: ymd.optional(),
});

export const recordPaymentSchema = z.object({
  amount: z.coerce.number().positive().max(10_000_000),
  months: z.coerce.number().int().min(1).max(24).default(1),
  method: method.default('cash'),
  paidOn: ymd.optional(),
  note: z.string().trim().max(255).optional(),
});

export const createTrainerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone,
  email: z.string().trim().email().optional().or(z.literal('')).transform(v => v || undefined),
  specialization: z.string().trim().max(100).optional(),
  salary: z.coerce.number().min(0).max(10_000_000).optional(),
  password: z.string().min(6).max(100).optional().or(z.literal('')).transform(v => v || undefined),
});

export const resetPasswordSchema = z.object({
  password: z.string().min(6, 'At least 6 characters').max(100),
});

export const checkInSchema = z.object({
  code: z.string().trim().min(3).max(60),
});

export const createExpenseSchema = z.object({
  category: z.enum(['salary', 'rent', 'utilities', 'equipment', 'maintenance', 'other']).default('other'),
  amount: z.coerce.number().positive().max(100_000_000),
  spentOn: ymd.optional(),
  note: z.string().trim().max(255).optional(),
});

export const photoSchema = z.object({
  photo: z.string()
    .max(150_000, 'Photo is too large')
    // "/9j/" is the base64 form of the JPEG file signature.
    .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/, 'Photo must be a JPEG image'),
});

export const updateTrainerSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: phone.optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  hireDate: ymd.optional(),
  specialization: z.string().trim().max(100).optional(),
  salary: z.coerce.number().min(0).max(10_000_000).optional(),
});
