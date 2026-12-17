import { describe, it, expect } from "vitest";
import {
  AUTH_LIMITS,
  emailSchema,
  forgotPasswordSchema,
  fullNameSchema,
  normalizePhMobile,
  phMobileSchema,
  pharmacyNameSchema,
  postLoginSchema,
  signInSchema,
  signUpPasswordSchema,
  signUpSchema,
} from "../auth";

describe("Auth Input Hardening — Stress Tests", () => {
  describe("Email validation", () => {
    it("trims, lowercases, and strips zero-width characters", () => {
      const res = emailSchema.safeParse("  \u200BMaria.Santos@Pharmacy.PH\t ");
      expect(res.success).toBe(true);
      if (res.success) expect(res.data).toBe("maria.santos@pharmacy.ph");
    });

    it("rejects empty, whitespace-only, malformed, and >100 char emails", () => {
      for (const bad of [
        "",
        "   ",
        "\t\n",
        "not-an-email",
        "a@b",
        `${"a".repeat(90)}@pharmacy.ph`, // 102 chars > 100
        "a".repeat(10000) + "@x.com",
      ]) {
        expect(emailSchema.safeParse(bad).success).toBe(false);
      }
    });

    it("accepts exact 100-char boundary email", () => {
      const domain = "@pharmacy.ph"; // 12 chars
      const exact = `${"a".repeat(AUTH_LIMITS.emailMax - domain.length)}${domain}`;
      expect(exact.length).toBe(100);
      expect(emailSchema.safeParse(exact).success).toBe(true);
    });
  });

  describe("Password validation (min 8, max 64, 1 letter + 1 number, never trimmed)", () => {
    it("accepts valid passwords including leading/trailing spaces preserved", () => {
      const res = signUpPasswordSchema.safeParse("  Pass1234  ");
      expect(res.success).toBe(true);
      if (res.success) expect(res.data).toBe("  Pass1234  ");
    });

    it("enforces exact boundaries (7 rejected, 8 accepted, 64 accepted, 65 rejected)", () => {
      expect(signUpPasswordSchema.safeParse("abc1234").success).toBe(false);
      expect(signUpPasswordSchema.safeParse("abc12345").success).toBe(true);
      expect(signUpPasswordSchema.safeParse(`a1${"x".repeat(62)}`).success).toBe(true);
      expect(signUpPasswordSchema.safeParse(`a1${"x".repeat(63)}`).success).toBe(false);
      expect(signUpPasswordSchema.safeParse(`a1${"x".repeat(10000)}`).success).toBe(false);
    });

    it("requires at least 1 letter AND 1 number", () => {
      expect(signUpPasswordSchema.safeParse("onlyletters").success).toBe(false);
      expect(signUpPasswordSchema.safeParse("1234567890").success).toBe(false);
      expect(signUpPasswordSchema.safeParse("!!!!!!!!!!").success).toBe(false);
      expect(signUpPasswordSchema.safeParse("pharmacy1").success).toBe(true);
    });

    it("rejects mismatched confirmPassword on signUpSchema", () => {
      const res = signUpSchema.safeParse({
        pharmacyName: "Davao Care Rx",
        fullName: "Ma. Peña-Cruz",
        phone: "0917-123-4567",
        email: "maria@davaocare.ph",
        password: "Password1",
        confirmPassword: "Password2",
      });
      expect(res.success).toBe(false);
    });
  });

  describe("PH Mobile normalization & validation (required)", () => {
    it("normalizes all valid PH mobile formats to +639XXXXXXXXX", () => {
      expect(normalizePhMobile("09171234567")).toBe("+639171234567");
      expect(normalizePhMobile("9171234567")).toBe("+639171234567");
      expect(normalizePhMobile("+639171234567")).toBe("+639171234567");
      expect(normalizePhMobile("639171234567")).toBe("+639171234567");
      expect(normalizePhMobile("0917-123-4567")).toBe("+639171234567");
      expect(normalizePhMobile("+63 917 123 4567")).toBe("+639171234567");
    });

    it("rejects empty, non-09 prefixes, short/long numbers, and letters", () => {
      for (const bad of [
        "",
        "   ",
        "08171234567",
        "0917123456", // 10 digits
        "091712345678", // 12 digits
        "0917-abc-4567",
        "+19171234567",
        "12345",
      ]) {
        expect(phMobileSchema.safeParse(bad).success).toBe(false);
      }
    });
  });

  describe("Person Name & Pharmacy Name (Unicode, boundaries, injection strings)", () => {
    it("accepts accented/ñ person names and rejects digits or symbols", () => {
      expect(fullNameSchema.safeParse("Ma. Peña-Cruz").success).toBe(true);
      expect(fullNameSchema.safeParse("O'Connor José").success).toBe(true);
      expect(fullNameSchema.safeParse("A").success).toBe(false);
      expect(fullNameSchema.safeParse("A".repeat(60)).success).toBe(true);
      expect(fullNameSchema.safeParse("A".repeat(61)).success).toBe(false);
      expect(fullNameSchema.safeParse("Juan123").success).toBe(false);
      expect(fullNameSchema.safeParse("<script>alert(1)</script>").success).toBe(false);
      expect(fullNameSchema.safeParse("' OR 1=1 --").success).toBe(false);
      expect(fullNameSchema.safeParse("😀😀😀").success).toBe(false);
    });

    it("enforces Pharmacy Name 2–80 chars and rejects injection-style markup", () => {
      expect(pharmacyNameSchema.safeParse("Lanang Care Pharmacy & Meds (24/7)").success).toBe(true);
      expect(pharmacyNameSchema.safeParse("A").success).toBe(false);
      expect(pharmacyNameSchema.safeParse("A".repeat(80)).success).toBe(true);
      expect(pharmacyNameSchema.safeParse("A".repeat(81)).success).toBe(false);
      expect(pharmacyNameSchema.safeParse("A".repeat(10000)).success).toBe(false);
      expect(pharmacyNameSchema.safeParse("<script>alert(1)</script>").success).toBe(false);
      expect(pharmacyNameSchema.safeParse("{{7*7}}").success).toBe(false);
    });
  });

  describe("POST /api/auth/post-login schema (wrong JSON types & injection)", () => {
    it("accepts empty object on standard sign-in", () => {
      expect(postLoginSchema.safeParse({}).success).toBe(true);
    });

    it("accepts valid registration payload and normalizes phone", () => {
      const res = postLoginSchema.safeParse({
        pharmacyName: "  Matina Meds Rx  ",
        phone: "0917-555-8899",
      });
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.pharmacyName).toBe("Matina Meds Rx");
        expect(res.data.phone).toBe("+639175558899");
      }
    });

    it("rejects partial registration (pharmacyName without phone), unknown fields, and wrong types", () => {
      expect(postLoginSchema.safeParse({ pharmacyName: "Matina Meds" }).success).toBe(false);
      expect(postLoginSchema.safeParse({ pharmacyName: ["arr"], phone: "09171234567" }).success).toBe(false);
      expect(postLoginSchema.safeParse({ pharmacyName: "Matina", phone: 9171234567 }).success).toBe(false);
      expect(postLoginSchema.safeParse({ pharmacyName: "Matina", phone: "09171234567", role: "super_admin" }).success).toBe(false);
      expect(postLoginSchema.safeParse({ address: "A".repeat(251) }).success).toBe(false);
    });
  });

  describe("Sign-In & Forgot Password schemas", () => {
    it("rejects empty sign-in and >64 char password", () => {
      expect(signInSchema.safeParse({ email: "", password: "" }).success).toBe(false);
      expect(signInSchema.safeParse({ email: "a@b.ph", password: "x".repeat(65) }).success).toBe(false);
      expect(forgotPasswordSchema.safeParse({ email: "   " }).success).toBe(false);
    });
  });
});
