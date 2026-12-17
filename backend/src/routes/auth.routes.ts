import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { getMeContext, handlePostLogin } from "../services/auth.service.js";
import { extractFieldErrors, postLoginSchema } from "../validation/auth.js";

export const authRouter = Router();

authRouter.get("/me", requireAuth, async (req, res, next) => {
  try {
    const data = await getMeContext(req.user!);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

authRouter.post("/post-login", requireAuth, async (req, res, next) => {
  try {
    const body = req.body ?? {};
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      res.status(400).json({ error: "Request body must be a JSON object." });
      return;
    }

    const parsed = postLoginSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Please fix the highlighted registration fields.",
        fieldErrors: extractFieldErrors(parsed.error),
      });
      return;
    }

    const result = await handlePostLogin(req.user!, parsed.data);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
