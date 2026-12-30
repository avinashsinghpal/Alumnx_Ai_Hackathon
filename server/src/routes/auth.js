import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { User } from "../models/User.js";
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  signSessionToken,
} from "../middleware/auth.js";
import { issueCsrfToken } from "../middleware/csrf.js";
import { authLimiter } from "../middleware/rateLimit.js";
import { logger } from "../utils/logger.js";

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Valid email is required").max(254).toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: "You must accept the Terms and Conditions." }),
  }),
  acceptPrivacy: z.literal(true, {
    errorMap: () => ({ message: "You must accept the Privacy Policy." }),
  }),
});

const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required").max(254).toLowerCase(),
  password: z.string().min(1, "Password is required").max(128),
});

function toPublicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    resumeConsentAt: user.resumeConsentAt || null,
    createdAt: user.createdAt,
  };
}

router.get("/csrf", issueCsrfToken);

router.post("/register", authLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid registration data.",
      });
    }

    const { name, email, password } = parsed.data;
    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const now = new Date();
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: "user",
      termsAcceptedAt: now,
      privacyAcceptedAt: now,
    });

    const token = signSessionToken(user);
    setSessionCookie(res, token);
    logger.info("User registered", { userId: user._id.toString() });

    return res.status(201).json({ user: toPublicUser(user) });
  } catch (err) {
    return next(err);
  }
});

router.post("/login", authLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid login credentials.",
      });
    }

    const { email, password } = parsed.data;
    const user = await User.findOne({ email }).select("+passwordHash");
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const token = signSessionToken(user);
    setSessionCookie(res, token);
    logger.info("User signed in", { userId: user._id.toString(), role: user.role });

    return res.json({ user: toPublicUser(user) });
  } catch (err) {
    return next(err);
  }
});

router.post("/logout", (req, res) => {
  clearSessionCookie(res);
  return res.json({ ok: true });
});

router.get("/me", requireAuth, (req, res) => {
  return res.json({ user: toPublicUser(req.user) });
});

router.post("/resume-consent", requireAuth, async (req, res, next) => {
  try {
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { resumeConsentAt: new Date() },
      { new: true }
    ).lean();
    return res.json({ user: toPublicUser(updated) });
  } catch (err) {
    return next(err);
  }
});

export default router;
