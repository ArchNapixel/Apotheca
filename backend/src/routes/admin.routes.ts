import { Router } from "express";
import { requireAuth, requireSuperAdmin } from "../middleware/auth.middleware.js";
import * as adminService from "../services/admin.service.js";
import {
  createAdminUserSchema,
  createPharmacySchema,
  manualPaymentSchema,
  planSchema,
  reviewPaymentSchema,
  updateAdminUserSchema,
  updatePharmacySchema,
  updatePlanSchema,
} from "../validation/admin.js";
import { extractFieldErrors } from "../validation/auth.js";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(id: string | string[] | undefined): string {
  const val = Array.isArray(id) ? id[0] : id;
  if (!val || !UUID_RE.test(val)) {
    throw new adminService.HttpError(400, "Invalid resource ID.");
  }
  return val;
}

export const adminRouter = Router();
adminRouter.use(requireAuth, requireSuperAdmin);

// Dashboard
adminRouter.get("/dashboard", async (_req, res, next) => {
  try {
    res.json(await adminService.getAdminDashboard());
  } catch (err) {
    next(err);
  }
});

// Pharmacies
adminRouter.get("/pharmacies", async (_req, res, next) => {
  try {
    res.json(await adminService.listPharmacies());
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/pharmacies", async (req, res, next) => {
  try {
    const parsed = createPharmacySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Please fix the highlighted fields.",
        fieldErrors: extractFieldErrors(parsed.error),
      });
      return;
    }
    const pharmacy = await adminService.createPharmacy(parsed.data);
    res.status(201).json({ pharmacy });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch("/pharmacies/:id", async (req, res, next) => {
  try {
    const id = assertUuid(req.params.id);
    const parsed = updatePharmacySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Please fix the highlighted fields.",
        fieldErrors: extractFieldErrors(parsed.error),
      });
      return;
    }
    await adminService.updatePharmacy(id, parsed.data);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete("/pharmacies/:id", async (req, res, next) => {
  try {
    const id = assertUuid(req.params.id);
    await adminService.deletePharmacy(id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Users
adminRouter.get("/users", async (_req, res, next) => {
  try {
    res.json(await adminService.listUsers());
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/users", async (req, res, next) => {
  try {
    const parsed = createAdminUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Please fix the highlighted fields.",
        fieldErrors: extractFieldErrors(parsed.error),
      });
      return;
    }
    const origin =
      req.headers.origin || process.env.FRONTEND_ORIGIN || "http://localhost:3001";
    const user = await adminService.createUser(parsed.data, origin);
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch("/users/:id", async (req, res, next) => {
  try {
    const id = assertUuid(req.params.id);
    const parsed = updateAdminUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Please fix the highlighted fields.",
        fieldErrors: extractFieldErrors(parsed.error),
      });
      return;
    }
    const user = await adminService.updateUser(id, parsed.data);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete("/users/:id", async (req, res, next) => {
  try {
    const id = assertUuid(req.params.id);
    await adminService.deleteUser(id, req.user!.email);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Payments
adminRouter.get("/payments", async (_req, res, next) => {
  try {
    res.json(await adminService.listPayments());
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/payments", async (req, res, next) => {
  try {
    const parsed = manualPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Please fix the highlighted fields.",
        fieldErrors: extractFieldErrors(parsed.error),
      });
      return;
    }
    const payment = await adminService.recordManualPayment(
      parsed.data,
      req.user!.email
    );
    res.status(201).json({ payment });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch("/payments/:id", async (req, res, next) => {
  try {
    const id = assertUuid(req.params.id);
    const parsed = reviewPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Please provide a valid decision.",
        fieldErrors: extractFieldErrors(parsed.error),
      });
      return;
    }
    await adminService.reviewPayment(id, parsed.data, req.user!.email);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Plans
adminRouter.get("/plans", async (_req, res, next) => {
  try {
    res.json(await adminService.listPlans());
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/plans", async (req, res, next) => {
  try {
    const parsed = planSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Please fix the highlighted fields.",
        fieldErrors: extractFieldErrors(parsed.error),
      });
      return;
    }
    const plan = await adminService.createPlan(parsed.data);
    res.status(201).json({ plan });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch("/plans/:id", async (req, res, next) => {
  try {
    const id = assertUuid(req.params.id);
    const parsed = updatePlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Please fix the highlighted fields.",
        fieldErrors: extractFieldErrors(parsed.error),
      });
      return;
    }
    const plan = await adminService.updatePlan(id, parsed.data);
    res.json({ plan });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete("/plans/:id", async (req, res, next) => {
  try {
    const id = assertUuid(req.params.id);
    await adminService.deletePlan(id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
