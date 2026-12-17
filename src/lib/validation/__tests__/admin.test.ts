import { describe, it, expect } from "vitest";
import {
  createAdminUserSchema,
  createPharmacySchema,
  manualPaymentSchema,
  planSchema,
  reviewPaymentSchema,
} from "../admin";

const VALID_UUID = "11111111-1111-4111-8111-111111111111";

describe("Super Admin Input Hardening — Stress Tests", () => {
  it("validates createPharmacySchema and normalizes PH mobile", () => {
    const res = createPharmacySchema.safeParse({
      name: "Bajada Health Pharmacy",
      address: "J.P. Laurel Ave, Bajada",
      city: "Davao City",
      phone: "0917-888-1234",
      ownerName: "Ma. Peña-Cruz",
      ownerEmail: "elena@bajada.ph",
      planId: VALID_UUID,
      status: "trial",
      currentPeriodEnd: "2027-01-31",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.phone).toBe("+639178881234");
    }
  });

  it("rejects bad UUID, bad date, bad mobile, and >80 char pharmacy name", () => {
    expect(
      createPharmacySchema.safeParse({
        name: "A".repeat(81),
        address: "Davao",
        city: "Davao City",
        phone: "09171234567",
        ownerName: "Maria Santos",
        ownerEmail: "m@x.ph",
        planId: "not-a-uuid",
        status: "trial",
        currentPeriodEnd: "01/31/2027",
      }).success
    ).toBe(false);
  });

  it("validates createAdminUserSchema and rejects weak password or invalid role", () => {
    expect(
      createAdminUserSchema.safeParse({
        fullName: "Ana Reyes",
        email: "ana@pharmacy.ph",
        password: "Password1",
        pharmacyId: VALID_UUID,
        role: "cashier",
      }).success
    ).toBe(true);

    expect(
      createAdminUserSchema.safeParse({
        fullName: "Ana Reyes",
        email: "ana@pharmacy.ph",
        password: "onlyletters",
        pharmacyId: VALID_UUID,
        role: "super_admin",
      }).success
    ).toBe(false);
  });

  it("requires rejection reason on reviewPaymentSchema when rejecting", () => {
    expect(reviewPaymentSchema.safeParse({ decision: "approved" }).success).toBe(
      true
    );
    expect(
      reviewPaymentSchema.safeParse({ decision: "rejected", notes: "" }).success
    ).toBe(false);
    expect(
      reviewPaymentSchema.safeParse({
        decision: "rejected",
        notes: "GCash ref not found",
      }).success
    ).toBe(true);
  });

  it("validates manualPaymentSchema bounds and rejects negative/zero money", () => {
    expect(
      manualPaymentSchema.safeParse({
        pharmacyId: VALID_UUID,
        amount: 999,
        paymentMethod: "gcash",
        referenceNumber: "GC-12345678",
        monthsCovered: 1,
      }).success
    ).toBe(true);

    expect(
      manualPaymentSchema.safeParse({
        pharmacyId: VALID_UUID,
        amount: -100,
        paymentMethod: "gcash",
        referenceNumber: "GC-12345678",
        monthsCovered: 0,
      }).success
    ).toBe(false);
  });

  it("validates planSchema bounds", () => {
    expect(
      planSchema.safeParse({
        name: "Growth",
        monthlyPrice: 1799,
        maxStaff: 10,
        maxBranches: 2,
        features: ["Multi-branch", "Advanced Reports"],
        isActive: true,
      }).success
    ).toBe(true);

    expect(
      planSchema.safeParse({
        name: "X",
        monthlyPrice: -50,
        maxStaff: 0,
        maxBranches: 0,
      }).success
    ).toBe(false);
  });
});
