import dotenv from "dotenv";

dotenv.config({ quiet: true });

export function getEnv() {
  const isProd = process.env.NODE_ENV === "production";
  return {
    nodeEnv: process.env.NODE_ENV || "development",
    isProd,
    port: Number(process.env.PORT || 5000),
    mongodbUri: process.env.MONGODB_URI || "",
    sessionSecret: process.env.SESSION_SECRET || (isProd ? "" : "dev-insecure-session-secret-change-me"),
    csrfSecret: process.env.CSRF_SECRET || (isProd ? "" : "dev-insecure-csrf-secret-change-me"),
    clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:3000",
    geminiApiKey: process.env.GEMINI_API_KEY || "",
    geminiModel: process.env.GEMINI_MODEL || "",
    geminiPrices: {
      inputPer1M: Number(process.env.GEMINI_INPUT_PRICE_PER_1M || 0),
      outputPer1M: Number(process.env.GEMINI_OUTPUT_PRICE_PER_1M || 0),
      cachedPer1M: Number(process.env.GEMINI_CACHED_PRICE_PER_1M || 0),
      thinkingPer1M: Number(process.env.GEMINI_THINKING_PRICE_PER_1M || 0),
    },
    dailyUserTokenCap: Number(process.env.DAILY_USER_TOKEN_CAP || 0),
    globalDailySpendCapUsd: Number(process.env.GLOBAL_DAILY_SPEND_CAP_USD || 0),
    alumnxMcpUrl: process.env.ALUMNX_MCP_URL || "",
  };
}
