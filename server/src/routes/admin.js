import { Router } from "express";
import mongoose from "mongoose";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { Conversation } from "../models/Conversation.js";
import { Message } from "../models/Message.js";
import { ModelCallLog } from "../models/ModelCallLog.js";
import { getEnv } from "../config/env.js";
import { runIdleSentimentSweep } from "../services/sentimentService.js";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function toIstDate(date) {
  return new Date(new Date(date).getTime() + IST_OFFSET_MS);
}

function formatIstDateKey(date) {
  return toIstDate(date).toISOString().slice(0, 10);
}

function getPeriodBounds(period, startStr, endStr) {
  const now = new Date();
  let start = new Date(now);
  let end = new Date(now);

  if (period === "today") {
    start.setUTCHours(0, 0, 0, 0);
  } else if (period === "week") {
    start.setDate(start.getDate() - 6);
    start.setUTCHours(0, 0, 0, 0);
  } else if (period === "range" && startStr && endStr) {
    const parsedStart = new Date(`${startStr}T00:00:00.000Z`);
    const parsedEnd = new Date(`${endStr}T23:59:59.999Z`);
    if (!Number.isNaN(parsedStart.getTime()) && !Number.isNaN(parsedEnd.getTime())) {
      start = parsedStart;
      end = parsedEnd;
    }
  } else {
    // default month
    start.setDate(start.getDate() - 29);
    start.setUTCHours(0, 0, 0, 0);
  }

  const durationMs = Math.max(24 * 60 * 60 * 1000, end.getTime() - start.getTime());
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - durationMs);

  return { start, end, prevStart, prevEnd };
}

export function computePercentageChange(current, previous) {
  if (!previous || previous <= 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export function createAdminRouter(deps = {}) {
  const sweepFn = deps.runIdleSentimentSweep || runIdleSentimentSweep;
  const router = Router();

  router.use(requireAuth, requireAdmin);

  router.get("/ping", (_req, res) => res.json({ ok: true }));

  router.get("/overview", async (req, res, next) => {
    try {
      await sweepFn().catch(() => {});

      const period = String(req.query.period || "month");
      const categoryPeriod = String(req.query.categoryPeriod || "month");
      const startParam = req.query.start ? String(req.query.start) : "";
      const endParam = req.query.end ? String(req.query.end) : "";

      const { start, end, prevStart, prevEnd } = getPeriodBounds(period, startParam, endParam);
      const catBounds =
        categoryPeriod === "all"
          ? null
          : getPeriodBounds(categoryPeriod, startParam, endParam);

      const [
        currentLogs,
        prevLogs,
        allConversations,
        recentMessages,
        notHappyMessages,
        categoryAgg,
      ] = await Promise.all([
        ModelCallLog.find({ createdAt: { $gte: start, $lte: end } }).lean(),
        ModelCallLog.find({ createdAt: { $gte: prevStart, $lte: prevEnd } }).lean(),
        Conversation.find({}).lean(),
        Message.find({ createdAt: { $gte: new Date(Date.now() - 30 * 86400000) } })
          .select("createdAt role feedback feedbackAt")
          .lean(),
        Message.find({ feedback: "not_happy", feedbackAt: { $ne: null } })
          .select("feedbackAt")
          .lean(),
        Message.aggregate([
          {
            $match: {
              role: "assistant",
              category: { $ne: null },
              ...(catBounds ? { createdAt: { $gte: catBounds.start, $lte: catBounds.end } } : {}),
            },
          },
          { $group: { _id: "$category", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ]),
      ]);

      // 1. Cost & Queries
      const totalCostUsd = Number(
        currentLogs.reduce((sum, l) => sum + (l.estimatedCostUsd || 0), 0).toFixed(6)
      );
      const totalQueries = currentLogs.filter((l) => l.stage === "answer").length;

      const prevCostUsd = prevLogs.reduce((sum, l) => sum + (l.estimatedCostUsd || 0), 0);
      const prevQueries = prevLogs.filter((l) => l.stage === "answer").length;

      const bucketMap = new Map();
      for (const log of currentLogs) {
        const key =
          period === "today"
            ? `${String(toIstDate(log.createdAt).getUTCHours()).padStart(2, "0")}:00`
            : formatIstDateKey(log.createdAt);
        const entry = bucketMap.get(key) || { label: key, costUsd: 0, queries: 0 };
        entry.costUsd = Number((entry.costUsd + (log.estimatedCostUsd || 0)).toFixed(6));
        if (log.stage === "answer") entry.queries += 1;
        bucketMap.set(key, entry);
      }
      const series = Array.from(bucketMap.values()).sort((a, b) => a.label.localeCompare(b.label));

      // 2. Calendar Not Happy days + range cost
      const notHappyDays = Array.from(
        new Set(notHappyMessages.map((m) => formatIstDateKey(m.feedbackAt)))
      );

      // 3. Feedback per day (Mon-Sun) - Human Provided vs AI Evaluated
      const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      const feedbackByDay = weekdays.map((day) => ({ day, humanCount: 0, aiCount: 0 }));
      let humanTotal = 0;
      let aiTotal = 0;

      for (const conv of allConversations) {
        const ist = toIstDate(conv.lastMessageAt || conv.updatedAt || conv.createdAt);
        const jsDay = ist.getUTCDay(); // 0=Sun..6=Sat
        const idx = jsDay === 0 ? 6 : jsDay - 1;
        if (conv.humanSentiment) {
          humanTotal += 1;
          feedbackByDay[idx].humanCount += 1;
        }
        if (conv.aiSentiment) {
          aiTotal += 1;
          feedbackByDay[idx].aiCount += 1;
        }
      }

      // 4. Sentiment Breakdown (Human vs AI strictly separate)
      const humanCounts = { happy: 0, neutral: 0, not_happy: 0, total: 0 };
      const aiCounts = { happy: 0, neutral: 0, not_happy: 0, total: 0 };
      for (const conv of allConversations) {
        if (conv.humanSentiment && humanCounts[conv.humanSentiment] !== undefined) {
          humanCounts[conv.humanSentiment] += 1;
          humanCounts.total += 1;
        }
        if (conv.aiSentiment && aiCounts[conv.aiSentiment] !== undefined) {
          aiCounts[conv.aiSentiment] += 1;
          aiCounts.total += 1;
        }
      }

      // 5. Activity by Weekday & Hour (IST) 7x24 matrix
      const istMatrix = Array.from({ length: 7 }, () => Array(24).fill(0));
      for (const msg of recentMessages) {
        const ist = toIstDate(msg.createdAt);
        const jsDay = ist.getUTCDay();
        const row = jsDay === 0 ? 6 : jsDay - 1;
        const col = ist.getUTCHours();
        istMatrix[row][col] += 1;
      }

      // 6. Top Conversations by Tokens
      const rankedConvs = allConversations
        .map((c) => {
          const totalTokens =
            (c.totalInputTokens || 0) +
            (c.totalOutputTokens || 0) +
            (c.totalCachedTokens || 0) +
            (c.totalThinkingTokens || 0);
          return {
            _id: c._id,
            title: c.title || "Untitled conversation",
            totalTokens,
            totalCostUsd: c.totalCostUsd || 0,
            lastMessageAt: c.lastMessageAt,
          };
        })
        .sort((a, b) => b.totalTokens - a.totalTokens);

      const overallTotalTokens = rankedConvs.reduce((s, c) => s + c.totalTokens, 0);

      return res.json({
        costAndQueries: {
          totalCostUsd,
          totalQueries,
          costChangePct: computePercentageChange(totalCostUsd, prevCostUsd),
          queriesChangePct: computePercentageChange(totalQueries, prevQueries),
          series,
        },
        calendar: {
          notHappyDays,
          rangeCostUsd: totalCostUsd,
        },
        feedbackPerDay: {
          humanTotal,
          aiTotal,
          days: feedbackByDay,
        },
        categories: categoryAgg.map((c) => ({ category: c._id, count: c.count })),
        sentimentBreakdown: {
          human: humanCounts,
          ai: aiCounts,
        },
        istActivityMatrix: istMatrix,
        topConversations: {
          overallTotalTokens,
          items: rankedConvs.slice(0, 5),
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get("/conversations", async (req, res, next) => {
    try {
      const q = String(req.query.q || "").trim();
      const filter = q ? { title: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } } : {};

      const conversations = await Conversation.find(filter)
        .populate("userId", "name role")
        .sort({ lastMessageAt: -1 })
        .limit(100)
        .lean();

      return res.json({ conversations });
    } catch (err) {
      return next(err);
    }
  });

  router.get("/conversations/:id", async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ error: "Invalid conversation ID." });
      }

      const conversation = await Conversation.findById(req.params.id)
        .populate("userId", "name role")
        .lean();
      if (!conversation) {
        return res.status(404).json({ error: "Conversation not found." });
      }

      const [messages, modelCalls] = await Promise.all([
        Message.find({ conversationId: conversation._id }).sort({ createdAt: 1 }).lean(),
        ModelCallLog.find({ conversationId: conversation._id }).sort({ createdAt: 1 }).lean(),
      ]);

      return res.json({ conversation, messages, modelCalls });
    } catch (err) {
      return next(err);
    }
  });

  router.get("/costs", async (req, res, next) => {
    try {
      const env = getEnv();
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);

      const [stageBreakdown, todayAgg, recentLogs] = await Promise.all([
        ModelCallLog.aggregate([
          {
            $group: {
              _id: "$stage",
              calls: { $sum: 1 },
              totalCostUsd: { $sum: "$estimatedCostUsd" },
              inputTokens: { $sum: "$inputTokens" },
              outputTokens: { $sum: "$outputTokens" },
              cachedTokens: { $sum: "$cachedTokens" },
              thinkingTokens: { $sum: "$thinkingTokens" },
            },
          },
          { $sort: { totalCostUsd: -1 } },
        ]),
        ModelCallLog.aggregate([
          { $match: { createdAt: { $gte: startOfDay } } },
          { $group: { _id: null, todaySpendUsd: { $sum: "$estimatedCostUsd" } } },
        ]),
        ModelCallLog.find({}).sort({ createdAt: -1 }).limit(100).lean(),
      ]);

      return res.json({
        todaySpendUsd: Number((todayAgg[0]?.todaySpendUsd || 0).toFixed(6)),
        globalDailySpendCapUsd: env.globalDailySpendCapUsd,
        stageBreakdown,
        recentLogs,
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
