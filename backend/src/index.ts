import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { authRouter } from "./routes/auth.routes.js";
import { adminRouter } from "./routes/admin.routes.js";
import { HttpError } from "./services/admin.service.js";

const app = express();
const PORT = Number(process.env.PORT ?? 4000);
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN ?? "http://localhost:3001";

app.use(helmet());
app.use(
  cors({
    origin: FRONTEND_ORIGIN,
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "apotheca-backend" });
});

app.use("/api/auth", authRouter);
app.use("/api/admin", adminRouter);

// Centralized error handler
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({
        error: err.message,
        ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
      });
      return;
    }
    if (err instanceof SyntaxError && "status" in err) {
      res.status(400).json({ error: "Invalid JSON request body." });
      return;
    }
    console.error("[backend error]", err);
    res.status(500).json({ error: "Internal server error." });
  }
);

app.listen(PORT, () => {
  console.log(`Apotheca Express API running on http://localhost:${PORT}`);
});
