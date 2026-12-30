import crypto from "node:crypto";
import { getEnv } from "../config/env.js";

export const CSRF_COOKIE_NAME = "alumnx_csrf";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function signNonce(nonce, secret) {
  return crypto.createHmac("sha256", secret).update(nonce).digest("hex");
}

export function issueCsrfToken(req, res) {
  const env = getEnv();
  const nonce = crypto.randomBytes(24).toString("hex");
  const signature = signNonce(nonce, env.csrfSecret);
  const token = `${nonce}.${signature}`;

  res.cookie(CSRF_COOKIE_NAME, nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
    path: "/",
    maxAge: 2 * 60 * 60 * 1000,
  });

  return res.json({ csrfToken: token });
}

export function verifyCsrf(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const env = getEnv();
  const headerToken = req.get("x-csrf-token");
  const cookieNonce = req.cookies?.[CSRF_COOKIE_NAME];

  if (!headerToken || !cookieNonce || typeof headerToken !== "string") {
    return res.status(403).json({ error: "Invalid or missing CSRF token." });
  }

  const parts = headerToken.split(".");
  if (parts.length !== 2) {
    return res.status(403).json({ error: "Invalid CSRF token format." });
  }

  const [nonce, providedSig] = parts;
  if (nonce !== cookieNonce) {
    return res.status(403).json({ error: "CSRF token mismatch." });
  }

  const expectedSig = signNonce(nonce, env.csrfSecret);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return res.status(403).json({ error: "Invalid CSRF signature." });
  }

  return next();
}
