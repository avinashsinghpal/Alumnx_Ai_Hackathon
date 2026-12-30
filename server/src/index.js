import { createApp } from "./app.js";
import { getEnv } from "./config/env.js";
import { connectDb } from "./db/connect.js";
import { logger } from "./utils/logger.js";

async function start() {
  const env = getEnv();
  if (env.isProd && (!env.sessionSecret || !env.csrfSecret)) {
    throw new Error("SESSION_SECRET and CSRF_SECRET must be set in production.");
  }

  await connectDb(env.mongodbUri);
  const app = createApp();

  app.listen(env.port, () => {
    logger.info("Server listening", { port: env.port, env: env.nodeEnv });
  });
}

start().catch((err) => {
  logger.error("Failed to start server", { message: err?.message });
  process.exit(1);
});
