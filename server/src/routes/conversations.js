import { Router } from "express";
import mongoose from "mongoose";
import multer from "multer";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { chatLimiter, uploadLimiter } from "../middleware/rateLimit.js";
import { Conversation } from "../models/Conversation.js";
import { Message } from "../models/Message.js";
import { getPublishedKnowledgeBase } from "../services/kbService.js";
import {
  checkTokenAndSpendCaps,
  recordModelCall,
} from "../services/costService.js";
import {
  explainJobMatches,
  extractResumeProfile,
  routeQuestion,
  streamAnswer,
  summarizeHistory,
} from "../services/geminiService.js";
import {
  extractResumeText,
  MAX_RESUME_BYTES,
  validateResumeFile,
} from "../services/resumeService.js";
import { searchJobsViaMcp } from "../services/mcpJobsService.js";
import { logger } from "../utils/logger.js";

const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
});

const sendMessageSchema = z.object({
  content: z.string().trim().min(1, "Message cannot be empty.").max(4000, "Message is too long."),
});

const feedbackSchema = z.object({
  feedback: z.enum(["happy", "neutral", "not_happy"]),
});

const RECENT_WINDOW = 8;
const SUMMARY_THRESHOLD = 12;

export function createConversationsRouter(deps = {}) {
  const kbSvc = deps.kbService || { getPublishedKnowledgeBase };
  const costSvc = deps.costService || { checkTokenAndSpendCaps, recordModelCall };
  const geminiSvc = deps.geminiService || {
    routeQuestion,
    streamAnswer,
    summarizeHistory,
    extractResumeProfile,
    explainJobMatches,
  };
  const resumeSvc = deps.resumeService || { validateResumeFile, extractResumeText };
  const mcpSvc = deps.mcpJobsService || { searchJobsViaMcp };

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_RESUME_BYTES },
  });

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

  router.post(
    "/:id/resume",
    uploadLimiter,
    (req, res, next) => {
      upload.single("resume")(req, res, (err) => {
        if (err) {
          if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({ error: "Resume file exceeds the 4 MB limit." });
          }
          return res.status(400).json({ error: err.message || "Invalid file upload." });
        }
        return next();
      });
    },
    async (req, res, next) => {
      try {
        if (!mongoose.isValidObjectId(req.params.id)) {
          return res.status(400).json({ error: "Invalid conversation ID." });
        }

        if (!req.user.resumeConsentAt) {
          return res.status(403).json({
            error: "Please accept resume processing consent before uploading a resume.",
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

        if (!req.file) {
          return res.status(400).json({ error: "Please attach a PDF or DOCX resume file." });
        }

        let fileType;
        try {
          fileType = resumeSvc.validateResumeFile({
            originalname: req.file.originalname,
            buffer: req.file.buffer,
            size: req.file.size,
          });
        } catch (validationErr) {
          return res.status(validationErr.statusCode || 400).json({ error: validationErr.message });
        }

        let resumeText;
        try {
          resumeText = await resumeSvc.extractResumeText({
            buffer: req.file.buffer,
            fileType,
          });
        } catch (parseErr) {
          return res.status(parseErr.statusCode || 400).json({ error: parseErr.message });
        }

        const safeFilename = (req.file.originalname || "resume").replace(/[^\w.\- ]+/g, "_").slice(0, 100);
        const userMessage = await Message.create({
          conversationId: conversation._id,
          userId: req.user._id,
          role: "user",
          content: `Uploaded resume: ${safeFilename}`,
          attachmentMeta: {
            filename: safeFilename,
            mimeType: req.file.mimetype,
            sizeBytes: req.file.size,
          },
        });

        const extraction = await geminiSvc.extractResumeProfile(resumeText);
        await costSvc.recordModelCall({
          userId: req.user._id,
          conversationId: conversation._id,
          messageId: userMessage._id,
          stage: "resume_extraction",
          model: extraction.model,
          usage: extraction.usage,
          latencyMs: extraction.latencyMs,
        });

        let scoredJobs = [];
        let mcpError = null;
        try {
          scoredJobs = await mcpSvc.searchJobsViaMcp(extraction.profile);
        } catch (err) {
          mcpError = err;
          logger.warn("MCP job search failed", {
            conversationId: conversation._id.toString(),
            message: err?.message,
          });
        }

        let explanationUsage = {
          inputTokens: 0,
          outputTokens: 0,
          cachedTokens: 0,
          thinkingTokens: 0,
          estimatedCostUsd: 0,
        };
        let explanationLatency = 0;
        let finalMatches = [];

        if (scoredJobs.length > 0) {
          const explanationResult = await geminiSvc.explainJobMatches({
            profile: extraction.profile,
            scoredJobs,
          });
          explanationUsage = explanationResult.usage;
          explanationLatency = explanationResult.latencyMs;

          await costSvc.recordModelCall({
            userId: req.user._id,
            conversationId: conversation._id,
            stage: "ranking",
            model: explanationResult.model,
            usage: explanationResult.usage,
            latencyMs: explanationResult.latencyMs,
          });

          const byUrl = new Map(
            (explanationResult.explanations || []).map((e) => [e.url, e])
          );
          finalMatches = scoredJobs.map((job) => {
            const exp = byUrl.get(job.url);
            return {
              title: job.title,
              company: job.company,
              location: job.location,
              url: job.url,
              fitScore: job.fitScore,
              explanation: exp?.explanation || "Matches your extracted skills and experience.",
              mainGap: exp?.mainGap || "Review full listing for specific requirements.",
            };
          });
        }

        const skillsLine =
          extraction.profile.skills.length > 0
            ? extraction.profile.skills.slice(0, 10).join(", ")
            : "None detected";

        let replyText;
        if (mcpError) {
          replyText = `I extracted your resume profile (**${extraction.profile.seniority}**, skills: ${skillsLine}), but the jobs portal is temporarily unavailable. Please try again shortly.`;
        } else if (finalMatches.length === 0) {
          replyText = `I extracted your resume profile (**${extraction.profile.seniority}**, skills: ${skillsLine}), but no matching jobs were returned by the portal right now.`;
        } else {
          replyText = `I analyzed your resume (**${extraction.profile.seniority}**, ${extraction.profile.experienceYears} yrs experience, skills: ${skillsLine}) and ranked the top ${finalMatches.length} matching jobs from the Alumnx portal:`;
        }

        const combinedUsage = {
          inputTokens: (extraction.usage.inputTokens || 0) + (explanationUsage.inputTokens || 0),
          outputTokens: (extraction.usage.outputTokens || 0) + (explanationUsage.outputTokens || 0),
          cachedTokens: (extraction.usage.cachedTokens || 0) + (explanationUsage.cachedTokens || 0),
          thinkingTokens:
            (extraction.usage.thinkingTokens || 0) + (explanationUsage.thinkingTokens || 0),
          estimatedCostUsd: Number(
            (
              (extraction.usage.estimatedCostUsd || 0) +
              (explanationUsage.estimatedCostUsd || 0)
            ).toFixed(8)
          ),
          latencyMs: (extraction.latencyMs || 0) + explanationLatency,
        };

        const assistantMessage = await Message.create({
          conversationId: conversation._id,
          userId: req.user._id,
          role: "assistant",
          content: replyText,
          category: "Resume & Jobs",
          jobMatches: finalMatches,
          usage: combinedUsage,
        });

        conversation.totalInputTokens += combinedUsage.inputTokens;
        conversation.totalOutputTokens += combinedUsage.outputTokens;
        conversation.totalCachedTokens += combinedUsage.cachedTokens;
        conversation.totalThinkingTokens += combinedUsage.thinkingTokens;
        conversation.totalCostUsd = Number(
          ((conversation.totalCostUsd || 0) + combinedUsage.estimatedCostUsd).toFixed(8)
        );
        conversation.lastMessageAt = new Date();
        if (conversation.title === "New conversation") {
          conversation.title = `Resume: ${safeFilename}`.slice(0, 60);
        }
        await conversation.save();

        return res.status(201).json({
          userMessage,
          assistantMessage,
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
      } catch (err) {
        return next(err);
      }
    }
  );

  router.patch("/:id/messages/:messageId/feedback", async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.messageId)) {
        return res.status(400).json({ error: "Invalid ID." });
      }

      const parsed = feedbackSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Feedback must be happy, neutral, or not_happy." });
      }

      const conversation = await Conversation.findOne({
        _id: req.params.id,
        userId: req.user._id,
      });
      if (!conversation) {
        return res.status(404).json({ error: "Conversation not found." });
      }

      const message = await Message.findOne({
        _id: req.params.messageId,
        conversationId: conversation._id,
        userId: req.user._id,
        role: "assistant",
      });
      if (!message) {
        return res.status(404).json({ error: "Assistant message not found." });
      }

      message.feedback = parsed.data.feedback;
      message.feedbackAt = new Date();
      await message.save();

      conversation.humanSentiment = parsed.data.feedback;
      await conversation.save();

      return res.json({ message, conversation });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
