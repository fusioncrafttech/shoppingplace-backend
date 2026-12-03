import { z } from "zod";

const password = z.string().min(8, "Use a password of at least 8 characters.");

export const registerSchema = z.object({
  name: z.string().trim().min(2),
  email: z.string().trim().email(),
  password,
  phone: z.string().trim().optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const bankPayout = z.object({
  mode: z.literal("BANK"),
  accountName: z.string().trim().min(1),
  accountNumber: z.string().trim().min(4),
  ifsc: z.string().trim().min(4),
  bankName: z.string().trim().min(1),
});

const upiPayout = z.object({
  mode: z.literal("UPI"),
  upiId: z.string().trim().refine((value) => value.includes("@"), "Enter a UPI ID."),
});

export const activateSchema = z.object({
  token: z.string().trim().min(8),
  password,
  contact: z.string().trim().min(2),
  mobile: z.string().trim().min(8),
  email: z.string().trim().email(),
  acceptTerms: z.literal(true),
  payout: z.discriminatedUnion("mode", [bankPayout, upiPayout]),
});
