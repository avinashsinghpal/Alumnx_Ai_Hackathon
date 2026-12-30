import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { chatLimiter } from "../middleware/rateLimit.js";
import { Conversation } from "../models/Conversation.js";
import { Message } from "../models/Message.js";
import { getPublishedKnowledgeBase } from "../services/kbService.js";
import {
  checkTokenAndSpendCaps,
  recordModelCall,
} from "../services/costService.js";
import {
  routeQuestion,
  streamAnswer,
  summarizeHistory,
} from "../services/geminiService.js";
import { logger } from "../utils/logger.js";

const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
});

const sendMessageSchema = z.object({
  content: z.string().trim().min(1, "Message cannot be empty.").max(4000, "Message is too long."),
});

const RECENT_WINDOW = 8;
const SUMMARY_THRESHOLD = 12;

export function createConversationsRouter(deps = {}) {
  const kbSvc = deps.kbService || { getPublishedKnowledgeBase };
  const costSvc = deps.costService || { checkTokenAndSpendCaps, recordModelCall };
  const geminiSvc = deps.geminiService || { routeQuestion, streamAnswer, summarizeHistory };

  const router = Router();
  router.use(requireAuth);

  router.get("/", async (req, res, next) => {
    try {
      const conversations = await Conversation.find({ userId: req.user._id })
        .sort({ lastMessageAt: -1 })
        .limit(100)
        .lean();
      return res.json({ conversations });
    } catch (err) {
      return next(err);
    }
  });

  router.post("/", async (req, res, next) => {
    try {
      const parsed = createConversationSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid conversation payload." });
      }
      const conversation = await Conversation.create({
        userId: req.user._id,
        title: parsed.data.title || "New conversation",
      });
      return res.status(201).json({ conversation });
    } catch (err) {
      return next(err);
    }
  });

  router.get("/:id", async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ error: "Invalid conversation ID." });
      }
      const conversation = await Conversation.findOne({
        _id: req.params.id,
        userId: req.user._id,
      }).lean();

      if (!conversation) {
        return res.status(404).json({ error: "Conversation not found." });
      }

      const messages = await Message.find({
        conversationId: conversation._id,
        userId: req.user._id,
      })
        .sort({ createdAt: 1 })
        .lean();

      return res.json({ conversation, messages });
    } catch (err) {
      return next(err);
    }
  });

  router.delete("/:id", async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ error: "Invalid conversation ID." });
      }
      const conversation = await Conversation.findOneAndDelete({
        _id: req.params.id,
        userId: req.user._id,
      });
      if (!conversation) {
        return res.status(404).json({ error: "Conversation not found." });
      }
      await Message.deleteMany({ conversationId: conversation._id, userId: req.user._id });
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  router.post("/:id/messages", chatLimiter, async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ error: "Invalid conversation ID." });
      }

      const parsed = sendMessageSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || "Invalid message.",
        });
      }

      const conversation = await Conversation.findOne({
        _id: req.params.id,
        userId: req.user._id,
      });
      if (!conversation) {
        return res.status(404).json({ error: "Conversation not found." });
      }

      const capCheck = await costSvc.checkTokenAndSpendCaps(req.user._id);
      if (!capCheck.allowed) {
        return res.status(429).json({ error: capCheck.reason });
      }

      const userContent = parsed.data.content;
      const userMessage = await Message.create({
        conversationId: conversation._id,
        userId: req.user._id,
        role: "user",
        content: userContent,
      });

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      if (typeof res.flushHeaders === "function") {
        res.flushHeaders();
      }

      const sendEvent = (event, payload) => {
        res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
      };

      try {
        sendEvent("user_message", { message: userMessage });

        const routeResult = await geminiSvc.routeQuestion({
          userMessage: userContent,
          recentSummary: conversation.summary,
        });

        await costSvc.recordModelCall({
          userId: req.user._id,
          conversationId: conversation._id,
          messageId: userMessage._id,
          stage: "routing",
          model: routeResult.model,
          usage: routeResult.usage,
          latencyMs: routeResult.latencyMs,
        });

        const allMessages = await Message.find({
          conversationId: conversation._id,
          userId: req.user._id,
        })
          .sort({ createdAt: 1 })
          .lean();

        const priorMessages = allMessages.filter(
          (m) => m._id.toString() !== userMessage._id.toString()
        );

        let totalSummaryTokens = { input: 0, output: 0, cached: 0, thinking: 0, cost: 0 };
        if (
          priorMessages.length >= SUMMARY_THRESHOLD &&
          priorMessages.length - (conversation.summaryUpToMessageCount || 0) >= RECENT_WINDOW
        ) {
          const cutoff = priorMessages.length - RECENT_WINDOW;
          const toSummarize = priorMessages.slice(conversation.summaryUpToMessageCount || 0, cutoff);
          if (toSummarize.length > 0) {
            const sumResult = await geminiSvc.summarizeHistory({
              existingSummary: conversation.summary,
              messagesToSummarize: toSummarize,
            });
            conversation.summary = sumResult.summary;
            conversation.summaryUpToMessageCount = cutoff;
            await costSvc.recordModelCall({
              userId: req.user._id,
              conversationId: conversation._id,
              stage: "summary",
              model: sumResult.model,
              usage: sumResult.usage,
              latencyMs: sumResult.latencyMs,
            });
            totalSummaryTokens = {
              input: sumResult.usage.inputTokens,
              output: sumResult.usage.outputTokens,
              cached: sumResult.usage.cachedTokens,
              thinking: sumResult.usage.thinkingTokens,
              cost: sumResult.usage.estimatedCostUsd,
            };
          }
        }

        const recentMessages = priorMessages.slice(-RECENT_WINDOW);
        const kb = await kbSvc.getPublishedKnowledgeBase();

        const answerResult = await geminiSvc.streamAnswer({
          kbMarkdown: kb.rawMarkdown,
          summary: conversation.summary,
          recentMessages,
          userMessage: userContent,
          onChunk: (text) => {
            sendEvent("chunk", { text });
          },
        });

        const assistantMessage = await Message.create({
          conversationId: conversation._id,
          userId: req.user._id,
          role: "assistant",
          content: answerResult.fullText,
          category: routeResult.category,
          usage: {
            ...answerResult.usage,
            latencyMs: answerResult.latencyMs,
          },
        });

        await costSvc.recordModelCall({
          userId: req.user._id,
          conversationId: conversation._id,
          messageId: assistantMessage._id,
          stage: "answer",
          model: answerResult.model,
          usage: answerResult.usage,
          latencyMs: answerResult.latencyMs,
        });

        conversation.totalInputTokens +=
          (routeResult.usage.inputTokens || 0) +
          (answerResult.usage.inputTokens || 0) +
          totalSummaryTokens.input;
        conversation.totalOutputTokens +=
          (routeResult.usage.outputTokens || 0) +
          (answerResult.usage.outputTokens || 0) +
          totalSummaryTokens.output;
        conversation.totalCachedTokens +=
          (routeResult.usage.cachedTokens || 0) +
          (answerResult.usage.cachedTokens || 0) +
          totalSummaryTokens.cached;
        conversation.totalThinkingTokens +=
          (routeResult.usage.thinkingTokens || 0) +
          (answerResult.usage.thinkingTokens || 0) +
          totalSummaryTokens.thinking;
        conversation.totalCostUsd = Number(
          (
            (conversation.totalCostUsd || 0) +
            (routeResult.usage.estimatedCostUsd || 0) +
            (answerResult.usage.estimatedCostUsd || 0) +
            totalSummaryTokens.cost
          ).toFixed(8)
        );
        conversation.lastMessageAt = new Date();
        if (conversation.title === "New conversation") {
          conversation.title = userContent.slice(0, 60);
        }
        await conversation.save();

        sendEvent("done", {
          message: assistantMessage,
          conversation: {
            _id: conversation._id,
            title: conversation.title,
            totalInputTokens: conversation.totalInputTokens,
            totalOutputTokens: conversation.totalOutputTokens,
            totalCachedTokens: conversation.totalCachedTokens,
            totalThinkingTokens: conversation.totalThinkingTokens,
            totalCostUsd: conversation.totalCostUsd,
            lastMessageAt: conversation.lastMessageAt,
          },
        });
        return res.end();
      } catch (err) {
        logger.error("Chat streaming failed", {
          conversationId: conversation._id.toString(),
          message: err?.message,
        });
        sendEvent("error", {
          error:
            err?.statusCode === 503
              ? "The AI service is temporarily unavailable. Please try again shortly."
              : "Unable to generate a response right now. Please try again.",
        });
        return res.end();
      }
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
