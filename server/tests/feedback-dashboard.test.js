import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import jwt from "jsonwebtoken";
import { computePercentageChange, createAdminRouter } from "../src/routes/admin.js";
import { createConversationsRouter } from "../src/routes/conversations.js";
import { runIdleSentimentSweep } from "../src/services/sentimentService.js";
import { User } from "../src/models/User.js";
import { Conversation } from "../src/models/Conversation.js";
import { Message } from "../src/models/Message.js";
import { ModelCallLog } from "../src/models/ModelCallLog.js";
import { getEnv } from "../src/config/env.js";
import { SESSION_COOKIE_NAME } from "../src/middleware/auth.js";

test("computePercentageChange returns null when previous period has no data", () => {
  assert.equal(computePercentageChange(50, 0), null);
  assert.equal(computePercentageChange(50, null), null);
  assert.equal(computePercentageChange(150, 100), 50);
  assert.equal(computePercentageChange(75, 100), -25);
});

test("PATCH feedback updates message and conversation humanSentiment and allows changes", async () => {
  const env = getEnv();
  const userId = "64b000000000000000000003";
  const convId = "64b000000000000000000030";
  const msgId = "64b000000000000000000301";
  const token = jwt.sign({ sub: userId, role: "user" }, env.sessionSecret, { expiresIn: "1h" });

  const originalUserFindById = User.findById;
  const originalConvFindOne = Conversation.findOne;
  const originalMsgFindOne = Message.findOne;

  try {
    User.findById = () => ({
      lean: async () => ({ _id: userId, name: "User C", email: "c@example.com", role: "user" }),
    });

    const convDoc = {
      _id: convId,
      userId,
      humanSentiment: null,
      aiSentiment: "neutral",
      save: async () => {},
    };
    const msgDoc = {
      _id: msgId,
      conversationId: convId,
      userId,
      role: "assistant",
      feedback: null,
      feedbackAt: null,
      save: async () => {},
    };

    Conversation.findOne = async () => convDoc;
    Message.findOne = async () => msgDoc;

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use("/api/conversations", createConversationsRouter());

    const badRes = await request(app)
      .patch(`/api/conversations/${convId}/messages/${msgId}/feedback`)
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${token}`])
      .send({ feedback: "awesome" });
    assert.equal(badRes.status, 400);

    const res1 = await request(app)
      .patch(`/api/conversations/${convId}/messages/${msgId}/feedback`)
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${token}`])
      .send({ feedback: "not_happy" });
    assert.equal(res1.status, 200);
    assert.equal(msgDoc.feedback, "not_happy");
    assert.equal(convDoc.humanSentiment, "not_happy");
    assert.equal(convDoc.aiSentiment, "neutral");

    const res2 = await request(app)
      .patch(`/api/conversations/${convId}/messages/${msgId}/feedback`)
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${token}`])
      .send({ feedback: "happy" });
    assert.equal(res2.status, 200);
    assert.equal(msgDoc.feedback, "happy");
    assert.equal(convDoc.humanSentiment, "happy");
  } finally {
    User.findById = originalUserFindById;
    Conversation.findOne = originalConvFindOne;
    Message.findOne = originalMsgFindOne;
  }
});

test("runIdleSentimentSweep infers sentiment once and skips unless new messages arrive", async () => {
  const originalConvFind = Conversation.find;
  const originalMsgFind = Message.find;

  try {
    const convDoc = {
      _id: "64b000000000000000000040",
      userId: "64b000000000000000000004",
      humanSentiment: null,
      aiSentiment: null,
      aiSentimentMessageCount: 0,
      lastMessageAt: new Date(Date.now() - 10 * 60 * 1000),
      save: async () => {},
    };

    Conversation.find = () => ({
      sort: () => ({
        limit: async () => [convDoc],
      }),
    });
    Message.find = () => ({
      sort: () => ({
        lean: async () => [
          { role: "user", content: "Hi" },
          { role: "assistant", content: "Hello! How can I help?" },
        ],
      }),
    });

    let geminiCalls = 0;
    const loggedStages = [];

    const first = await runIdleSentimentSweep({
      geminiSvc: {
        inferConversationSentiment: async () => {
          geminiCalls += 1;
          return {
            sentiment: "happy",
            model: "gemini-test",
            latencyMs: 40,
            usage: { inputTokens: 20, outputTokens: 5, cachedTokens: 0, thinkingTokens: 0, estimatedCostUsd: 0.0001 },
          };
        },
      },
      costSvc: {
        recordModelCall: async (entry) => loggedStages.push(entry.stage),
      },
    });

    assert.equal(first.updatedCount, 1);
    assert.equal(convDoc.aiSentiment, "happy");
    assert.equal(convDoc.aiSentimentMessageCount, 2);
    assert.deepEqual(loggedStages, ["sentiment"]);

    // Second sweep with same 2 messages -> must NOT rerun
    const second = await runIdleSentimentSweep({
      geminiSvc: {
        inferConversationSentiment: async () => {
          geminiCalls += 1;
          return { sentiment: "neutral", model: "gemini-test", latencyMs: 10, usage: {} };
        },
      },
      costSvc: { recordModelCall: async () => {} },
    });

    assert.equal(second.updatedCount, 0);
    assert.equal(geminiCalls, 1);
  } finally {
    Conversation.find = originalConvFind;
    Message.find = originalMsgFind;
  }
});

test("GET /api/admin/overview blocks non-admin (403) and returns separate human/AI sentiment for admin", async () => {
  const env = getEnv();
  const originalUserFindById = User.findById;
  const originalLogFind = ModelCallLog.find;
  const originalConvFind = Conversation.find;
  const originalMsgFind = Message.find;
  const originalMsgAgg = Message.aggregate;

  try {
    const userToken = jwt.sign({ sub: "u1", role: "user" }, env.sessionSecret, { expiresIn: "1h" });
    User.findById = () => ({
      lean: async () => ({ _id: "u1", name: "User", email: "u@example.com", role: "user" }),
    });

    const app = express();
    app.use(cookieParser());
    app.use("/api/admin", createAdminRouter({ runIdleSentimentSweep: async () => ({ updatedCount: 0 }) }));

    const forbiddenRes = await request(app)
      .get("/api/admin/overview")
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${userToken}`]);
    assert.equal(forbiddenRes.status, 403);

    const adminToken = jwt.sign({ sub: "a1", role: "admin" }, env.sessionSecret, { expiresIn: "1h" });
    User.findById = () => ({
      lean: async () => ({ _id: "a1", name: "Admin", email: "a@example.com", role: "admin" }),
    });

    ModelCallLog.find = () => ({
      lean: async () => [
        { stage: "answer", estimatedCostUsd: 0.002, createdAt: new Date() },
      ],
    });
    Conversation.find = () => ({
      lean: async () => [
        {
          _id: "c1",
          title: "Chat 1",
          totalInputTokens: 100,
          totalOutputTokens: 50,
          totalCachedTokens: 0,
          totalThinkingTokens: 0,
          totalCostUsd: 0.002,
          humanSentiment: "happy",
          aiSentiment: null,
          lastMessageAt: new Date(),
        },
        {
          _id: "c2",
          title: "Chat 2",
          totalInputTokens: 80,
          totalOutputTokens: 40,
          totalCachedTokens: 0,
          totalThinkingTokens: 0,
          totalCostUsd: 0.001,
          humanSentiment: null,
          aiSentiment: "neutral",
          lastMessageAt: new Date(),
        },
      ],
    });
    Message.find = () => ({
      select: () => ({
        lean: async () => [],
      }),
    });
    Message.aggregate = async () => [{ _id: "Fees & Plans", count: 3 }];

    const okRes = await request(app)
      .get("/api/admin/overview?period=month")
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${adminToken}`]);

    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.feedbackPerDay.humanTotal, 1);
    assert.equal(okRes.body.feedbackPerDay.aiTotal, 1);
    assert.equal(okRes.body.sentimentBreakdown.human.happy, 1);
    assert.equal(okRes.body.sentimentBreakdown.ai.neutral, 1);
    assert.equal(okRes.body.topConversations.overallTotalTokens, 270);
  } finally {
    User.findById = originalUserFindById;
    ModelCallLog.find = originalLogFind;
    Conversation.find = originalConvFind;
    Message.find = originalMsgFind;
    Message.aggregate = originalMsgAgg;
  }
});
