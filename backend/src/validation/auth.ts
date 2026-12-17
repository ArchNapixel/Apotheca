import { z } from "zod";

export const AUTH_LIMITS = {
  emailMax: 100,
  passwordMin: 8,
  passwordMax: 64,
  pharmacyNameMin: 2,
  pharmacyNameMax: 80,
  fullNameMin: 2,
  fullNameMax: 60,
  addressMax: 250,
  phoneInputMax: 16,
} as const;

// Strip ASCII control characters and invisible zero-width/bidi characters
const CONTROL_AND_INVISIBLE_RE =
  /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;

export function cleanText(value: string): string {
  return value.replace(CONTROL_AND_INVISIBLE_RE, "").trim();
}

// Person name: Unicode letters (including ñ and accents), spaces, dot, hyphen, apostrophe — NO digits
const PERSON_NAME_RE = /^[\p{L}][\p{L}\s.'-]*$/u;

// Pharmacy / business name: Unicode letters, digits, spaces, and common business punctuation
const PHARMACY_NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N}\s&.,'()/-]*$/u;

// Password policy: at least 1 letter and 1 digit (never trimmed)
const HAS_LETTER_RE = /[A-Za-z]/;
const HAS_DIGIT_RE = /\d/;

/**
 * Normalizes Philippine mobile numbers to +639XXXXXXXXX.
 * Accepts: 09XXXXXXXXX, 9XXXXXXXXX, +639XXXXXXXXX, 639XXXXXXXXX (spaces/hyphens allowed).
 * Returns null if invalid.
 */
export function normalizePhMobile(raw: string): string | null {
  const cleaned = cleanText(raw).replace(/[\s()-]/g, "");
  if (/^\+639\d{9}$/.test(cleaned)) return cleaned;
  if (/^639\d{9}$/.test(cleaned)) return `+${cleaned}`;
  if (/^09\d{9}$/.test(cleaned)) return `+63${cleaned.slice(1)}`;
  if (/^9\d{9}$/.test(cleaned)) return `+63${cleaned}`;
  return null;
}

export const emailSchema = z
  .string({ required_error: "Email address is required." })
  .transform((v) => cleanText(v).toLowerCase())
  .pipe(
    z
      .string()
      .min(1, "Email address is required.")
      .max(
        AUTH_LIMITS.emailMax,
        `Email address must be at most ${AUTH_LIMITS.emailMax} characters.`
      )
      .email("Please enter a valid email address.")
  );

export const signInPasswordSchema = z
  .string({ required_error: "Password is required." })
  .min(1, "Password is required.")
  .max(
    AUTH_LIMITS.passwordMax,
    `Password must be at most ${AUTH_LIMITS.passwordMax} characters.`
  );

export const signUpPasswordSchema = z
  .string({ required_error: "Password is required." })
  .min(
    AUTH_LIMITS.passwordMin,
    `Password must be at least ${AUTH_LIMITS.passwordMin} characters.`
  )
  .max(
    AUTH_LIMITS.passwordMax,
    `Password must be at most ${AUTH_LIMITS.passwordMax} characters.`
  )
  .refine(
    (v) => HAS_LETTER_RE.test(v) && HAS_DIGIT_RE.test(v),
    "Password must include at least 1 letter and 1 number."
  );

export const pharmacyNameSchema = z
  .string({ required_error: "Pharmacy name is required." })
  .transform(cleanText)
  .pipe(
    z
      .string()
      .min(
        AUTH_LIMITS.pharmacyNameMin,
        `Pharmacy name must be at least ${AUTH_LIMITS.pharmacyNameMin} characters.`
      )
      .max(
        AUTH_LIMITS.pharmacyNameMax,
        `Pharmacy name must be at most ${AUTH_LIMITS.pharmacyNameMax} characters.`
      )
      .regex(
        PHARMACY_NAME_RE,
        "Pharmacy name contains unsupported characters."
      )
  );

export const fullNameSchema = z
  .string({ required_error: "Owner full name is required." })
  .transform(cleanText)
  .pipe(
    z
      .string()
      .min(
        AUTH_LIMITS.fullNameMin,
        `Full name must be at least ${AUTH_LIMITS.fullNameMin} characters.`
      )
      .max(
        AUTH_LIMITS.fullNameMax,
        `Full name must be at most ${AUTH_LIMITS.fullNameMax} characters.`
      )
      .regex(
        PERSON_NAME_RE,
        "Full name may only contain letters, spaces, periods, hyphens, and apostrophes."
      )
  );

export const phMobileSchema = z
  .string({ required_error: "Philippine mobile number is required." })
  .transform((v) => cleanText(v))
  .refine((v) => v.length > 0, "Philippine mobile number is required.")
  .transform((v, ctx) => {
    const normalized = normalizePhMobile(v);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Enter a valid PH mobile number (e.g., 0917-123-4567 or +639171234567).",
      });
      return z.NEVER;
    }
    return normalized;
  });

export const addressSchema = z
  .string()
  .transform(cleanText)
  .pipe(
    z
      .string()
      .max(
        AUTH_LIMITS.addressMax,
        `Address must be at most ${AUTH_LIMITS.addressMax} characters.`
      )
  );

export const signInSchema = z.object({
  email: emailSchema,
  password: signInPasswordSchema,
});

export const signUpSchema = z
  .object({
    pharmacyName: pharmacyNameSchema,
    fullName: fullNameSchema,
    phone: phMobileSchema,
    email: emailSchema,
    password: signUpPasswordSchema,
    confirmPassword: z
      .string({ required_error: "Please confirm your password." })
      .min(1, "Please confirm your password.")
      .max(
        AUTH_LIMITS.passwordMax,
        `Password must be at most ${AUTH_LIMITS.passwordMax} characters.`
      ),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

// Used by POST /api/auth/post-login:
// - Empty/omitted body on standard sign-in -> valid (no provisioning)
// - When pharmacyName or phone is sent on sign-up -> both are strictly validated
export const postLoginSchema = z
  .object({
    pharmacyName: pharmacyNameSchema.optional(),
    phone: phMobileSchema.optional(),
    address: addressSchema.optional(),
  })
  .strict()
  .refine(
    (data) => {
      const hasName = data.pharmacyName !== undefined;
      const hasPhone = data.phone !== undefined;
      return hasName === hasPhone;
    },
    {
      path: ["phone"],
      message: "Both pharmacy name and PH mobile number are required during registration.",
    }
  );

export type FieldErrors = Record<string, string>;

export function extractFieldErrors(error: z.ZodError): FieldErrors {
  const map: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!map[key]) {
      map[key] = issue.message;
    }
  }
  return map;
}
