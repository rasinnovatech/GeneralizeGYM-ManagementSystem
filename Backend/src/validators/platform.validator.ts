import { z } from 'zod';

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));

const paidUntil = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const platformLoginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(200),
});

export const createGymSchema = z.object({
  gym: z.object({
    name: z.string().trim().min(2).max(150),
    phone: optionalText(20),
    email: z.string().trim().email().max(255).optional().or(z.literal('').transform(() => undefined)),
    city: optionalText(80),
    address: optionalText(255),
    paidUntil: paidUntil.optional(),
    /** Starts today. Leave out for the 15-day free trial. */
    plan: z.enum(['trial', '3_months', '6_months']).optional(),
  }),
  admin: z.object({
    fullName: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(255),
    phone: optionalText(20),
    nicNumber: optionalText(20),
  }),
});

export const updateGymSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  phone: optionalText(20),
  email: z.string().trim().email().max(255).optional(),
  city: optionalText(80),
  address: optionalText(255),
  paidUntil: paidUntil.nullable().optional(),
});

export type CreateGymInput = z.infer<typeof createGymSchema>;
export type UpdateGymInput = z.infer<typeof updateGymSchema>;
