import { Router } from "express";
import { clearSessionCookie, requireAuth } from "../middleware/auth.js";
import { Conversation } from "../models/Conversation.js";
import { Message } from "../models/Message.js";
import { ModelCallLog } from "../models/ModelCallLog.js";
import { User } from "../models/User.js";

export function createAccountRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get("/export", async (req, res, next) => {
    try {
      const [conversations, messages] = await Promise.all([
        Conversation.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean(),
        Message.find({ userId: req.user._id }).sort({ createdAt: 1 }).lean(),
      ]);

      const payload = {
        exportedAt: new Date().toISOString(),
        user: {
          id: req.user._id.toString(),
          name: req.user.name,
          email: req.user.email,
          role: req.user.role,
          termsAcceptedAt: req.user.termsAcceptedAt,
          privacyAcceptedAt: req.user.privacyAcceptedAt,
          resumeConsentAt: req.user.resumeConsentAt || null,
          createdAt: req.user.createdAt,
        },
        conversations,
        messages,
      };

      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="alumnx-account-export.json"');
      return res.send(JSON.stringify(payload, null, 2));
    } catch (err) {
      return next(err);
    }
  });

  router.delete("/conversations", async (req, res, next) => {
    try {
      await Promise.all([
        Message.deleteMany({ userId: req.user._id }),
        Conversation.deleteMany({ userId: req.user._id }),
      ]);
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  router.delete("/", async (req, res, next) => {
    try {
      await Promise.all([
        Message.deleteMany({ userId: req.user._id }),
        Conversation.deleteMany({ userId: req.user._id }),
        ModelCallLog.deleteMany({ userId: req.user._id }),
        User.findByIdAndDelete(req.user._id),
      ]);
      clearSessionCookie(res);
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
