import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import { getEnv } from "./config/env.js";
import { sanitizeInput } from "./middleware/sanitize.js";
import { verifyCsrf } from "./middleware/csrf.js";
import authRoutes from "./routes/auth.js";
import { createConversationsRouter } from "./routes/conversations.js";
import { createAdminRouter } from "./routes/admin.js";
import { createAdminKbRouter } from "./routes/adminKb.js";
import { createAccountRouter } from "./routes/account.js";
import { logger } from "./utils/logger.js";

export function createApp() {
  const env = getEnv();
  const app = express();

  app.set("trust proxy", 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:"],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
    })
  );

  app.use(
    cors({
      origin: env.clientOrigin,
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));
  app.use(sanitizeInput);

  app.get("/api/health", (_req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    return res.status(dbReady ? 200 : 503).json({
      status: dbReady ? "ok" : "degraded",
      database: dbReady ? "connected" : "disconnected",
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api", verifyCsrf);
  app.use("/api/auth", authRoutes);
  app.use("/api/account", createAccountRouter());
  app.use("/api/conversations", createConversationsRouter());
  app.use("/api/admin/kb", createAdminKbRouter());
  app.use("/api/admin", createAdminRouter());

  app.use("/api", (_req, res) => {
    return res.status(404).json({ error: "API route not found." });
  });

  app.use((err, _req, res, _next) => {
    logger.error("Unhandled server error", {
      name: err?.name || "Error",
      message: err?.message || "Unknown error",
    });
    return res.status(500).json({ error: "Internal server error." });
  });

  return app;
}
