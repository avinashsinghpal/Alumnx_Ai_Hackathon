const REDACTED_KEYS = new Set([
  "password",
  "passwordHash",
  "token",
  "secret",
  "sessionSecret",
  "csrfSecret",
  "geminiApiKey",
  "alumnxMcpUrl",
  "ALUMNX_MCP_URL",
  "GEMINI_API_KEY",
  "MONGODB_URI",
  "email",
  "resumeText",
  "authorization",
  "cookie",
]);

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== "object") return undefined;
  const clean = {};
  for (const [key, value] of Object.entries(meta)) {
    if (REDACTED_KEYS.has(key)) {
      clean[key] = "[REDACTED]";
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      clean[key] = sanitizeMeta(value);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

function writeLog(level, message, meta) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    message,
    ...(meta ? { meta: sanitizeMeta(meta) } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    process.stderr.write(line + "\n");
  } else {
    process.stdout.write(line + "\n");
  }
}

export const logger = {
  info: (message, meta) => writeLog("info", message, meta),
  warn: (message, meta) => writeLog("warn", message, meta),
  error: (message, meta) => writeLog("error", message, meta),
};
