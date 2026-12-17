import { z } from "zod";
import {
  addressSchema,
  cleanText,
  emailSchema,
  fullNameSchema,
  phMobileSchema,
  pharmacyNameSchema,
  signUpPasswordSchema,
} from "./auth.js";

export const SUBSCRIPTION_STATUSES = [
  "trial",
  "active",
  "past_due",
  "suspended",
  "cancelled",
] as const;

export const PHARMACY_ROLES = ["owner", "pharmacist", "cashier"] as const;

export const PAYMENT_METHODS = ["gcash", "maya", "bank_transfer"] as const;

const DATE_YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

const optionalTinSchema = z
  .string()
  .transform(cleanText)
  .pipe(z.string().max(30, "TIN must be at most 30 characters."))
  .optional()
  .or(z.literal(""));

const optionalNotesSchema = z
  .string()
  .transform(cleanText)
  .pipe(z.string().max(300, "Notes must be at most 300 characters."))
  .optional()
  .or(z.literal(""));

// ============================================================
// 1. PHARMACY (TENANT) SCHEMAS
// ============================================================

export const createPharmacySchema = z.object({
  name: pharmacyNameSchema,
  address: addressSchema.refine((v) => v.length >= 2, "Address is required."),
  city: z
    .string()
    .transform(cleanText)
    .pipe(z.string().min(2, "City is required.").max(60, "City max 60 chars."))
    .default("Davao City"),
  phone: phMobileSchema,
  tin: optionalTinSchema,
  ownerName: fullNameSchema,
  ownerEmail: emailSchema,
  planId: z.string().uuid("Please select a valid subscription plan."),
  status: z.enum(SUBSCRIPTION_STATUSES).default("trial"),
  currentPeriodEnd: z
    .string()
    .regex(DATE_YMD_RE, "Use YYYY-MM-DD date format."),
});

export const updatePharmacySchema = z.object({
  name: pharmacyNameSchema.optional(),
  address: addressSchema
    .refine((v) => v.length >= 2, "Address must be at least 2 characters.")
    .optional(),
  city: z
    .string()
    .transform(cleanText)
    .pipe(z.string().min(2).max(60))
    .optional(),
  phone: phMobileSchema.optional(),
  tin: optionalTinSchema,
  ownerName: fullNameSchema.optional(),
  ownerEmail: emailSchema.optional(),
  planId: z.string().uuid("Invalid plan ID.").optional(),
  status: z.enum(SUBSCRIPTION_STATUSES).optional(),
  currentPeriodEnd: z
    .string()
    .regex(DATE_YMD_RE, "Use YYYY-MM-DD date format.")
    .optional(),
});

// ============================================================
// 2. USER / STAFF SCHEMAS
// ============================================================

export const createAdminUserSchema = z.object({
  fullName: fullNameSchema,
  email: emailSchema,
  password: signUpPasswordSchema,
  pharmacyId: z.string().uuid("Please select a valid pharmacy."),
  role: z.enum(PHARMACY_ROLES),
});

export const updateAdminUserSchema = z.object({
  fullName: fullNameSchema.optional(),
  pharmacyId: z.string().uuid("Please select a valid pharmacy.").optional(),
  role: z.enum(PHARMACY_ROLES).optional(),
  isActive: z.boolean().optional(),
});

// ============================================================
// 3. PAYMENT PROOF & MANUAL PAYMENT SCHEMAS
// ============================================================

export const reviewPaymentSchema = z
  .object({
    decision: z.enum(["approved", "rejected"]),
    notes: optionalNotesSchema,
  })
  .refine(
    (d) => d.decision === "approved" || (d.notes && d.notes.trim().length >= 3),
    {
      path: ["notes"],
      message: "Please provide a brief reason when rejecting a payment proof.",
    }
  );

export const manualPaymentSchema = z.object({
  pharmacyId: z.string().uuid("Please select a valid pharmacy."),
  amount: z.coerce
    .number()
    .finite("Enter a valid amount.")
    .min(1, "Amount must be at least ₱1.")
    .max(10_000_000, "Amount exceeds maximum allowed."),
  paymentMethod: z.enum(PAYMENT_METHODS),
  referenceNumber: z
    .string()
    .transform(cleanText)
    .pipe(
      z
        .string()
        .min(3, "Reference number is required.")
        .max(60, "Reference number max 60 chars.")
    ),
  monthsCovered: z.coerce
    .number()
    .int("Months must be a whole number.")
    .min(1, "Minimum 1 month.")
    .max(36, "Maximum 36 months."),
  notes: optionalNotesSchema,
});

// ============================================================
// 4. SUBSCRIPTION PLAN SCHEMAS
// ============================================================

export const planSchema = z.object({
  name: z
    .string()
    .transform(cleanText)
    .pipe(
      z
        .string()
        .min(2, "Plan name must be at least 2 characters.")
        .max(40, "Plan name must be at most 40 characters.")
    ),
  monthlyPrice: z.coerce
    .number()
    .finite("Enter a valid price.")
    .min(0, "Price cannot be negative.")
    .max(1_000_000, "Price exceeds maximum allowed."),
  maxStaff: z.coerce.number().int().min(1, "Min 1 staff.").max(500),
  maxBranches: z.coerce.number().int().min(1, "Min 1 branch.").max(100),
  features: z.array(z.string().transform(cleanText).pipe(z.string().min(1).max(80))).max(15).default([]),
  isActive: z.boolean().default(true),
});

export const updatePlanSchema = planSchema.partial();
