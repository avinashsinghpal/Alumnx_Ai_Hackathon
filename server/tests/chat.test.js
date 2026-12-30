import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import jwt from "jsonwebtoken";
import { calculateCostUsd, extractUsageMetadata } from "../src/services/costService.js";
import { readOfficialKbMarkdown } from "../src/services/kbService.js";
import { QUESTION_CATEGORIES } from "../src/services/geminiService.js";
import { createConversationsRouter } from "../src/routes/conversations.js";
import { User } from "../src/models/User.js";
import { Conversation } from "../src/models/Conversation.js";
import { Message } from "../src/models/Message.js";
import { getEnv } from "../src/config/env.js";
import { SESSION_COOKIE_NAME } from "../src/middleware/auth.js";

test("calculateCostUsd computes token costs from env prices", () => {
  const prices = {
    inputPer1M: 0.1,
    outputPer1M: 0.4,
    cachedPer1M: 0.025,
    thinkingPer1M: 0.4,
  };
  const cost = calculateCostUsd(
    {
      inputTokens: 1_000_000,
      outputTokens: 500_000,
      cachedTokens: 200_000,
      thinkingTokens: 100_000,
    },
    prices
  );
  assert.equal(cost, 0.345);
});

test("extractUsageMetadata normalizes missing fields to 0", () => {
  const usage = extractUsageMetadata(
    { promptTokenCount: 100, candidatesTokenCount: 50 },
    { inputPer1M: 1, outputPer1M: 2, cachedPer1M: 0, thinkingPer1M: 0 }
  );
  assert.equal(usage.inputTokens, 100);
  assert.equal(usage.outputTokens, 50);
  assert.equal(usage.cachedTokens, 0);
  assert.equal(usage.thinkingTokens, 0);
  assert.equal(usage.estimatedCostUsd, 0.0002);
});

test("readOfficialKbMarkdown loads official kb/alumnx.md", () => {
  const md = readOfficialKbMarkdown();
  assert.ok(md.includes("Alumnx AI Labs"));
  assert.ok(md.includes("support@alumnx.com"));
  assert.ok(md.includes("AI FDE Accelerator"));
});

test("QUESTION_CATEGORIES contains fixed categories", () => {
  assert.ok(QUESTION_CATEGORIES.includes("Programs & Curriculum"));
  assert.ok(QUESTION_CATEGORIES.includes("Out of Scope"));
});

test("Conversations routes enforce user isolation and token caps and stream SSE", async () => {
  const env = getEnv();
  const userId = "64b000000000000000000001";
  const convId = "64b000000000000000000010";
  const token = jwt.sign({ sub: userId, role: "user" }, env.sessionSecret, { expiresIn: "1h" });

  const recordedCalls = [];
  const app = express();
  app.use(cookieParser());
  app.use(express.json());

  const originalUserFindById = User.findById;
  const originalConvFindOne = Conversation.findOne;
  const originalMsgCreate = Message.create;
  const originalMsgFind = Message.find;

  try {
    User.findById = () => ({
      lean: async () => ({ _id: userId, name: "User A", email: "a@example.com", role: "user" }),
    });

    // 1. User isolation: conversation owned by someone else -> findOne returns null -> 404
    Conversation.findOne = () => ({
      lean: async () => null,
    });
    const isolatedApp = express();
    isolatedApp.use(cookieParser());
    isolatedApp.use(express.json());
    isolatedApp.use("/api/conversations", createConversationsRouter());

    const notFoundRes = await request(isolatedApp)
      .get(`/api/conversations/${convId}`)
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${token}`]);
    assert.equal(notFoundRes.status, 404);

    // 2. Token cap exceeded -> 429
    const fakeConv = {
      _id: convId,
      userId,
      title: "New conversation",
      summary: "",
      summaryUpToMessageCount: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalCachedTokens: 0,
      totalThinkingTokens: 0,
      totalCostUsd: 0,
      save: async () => {},
    };
    Conversation.findOne = async () => fakeConv;

    const cappedRouter = createConversationsRouter({
      costService: {
        checkTokenAndSpendCaps: async () => ({ allowed: false, reason: "Daily token limit reached." }),
        recordModelCall: async () => {},
      },
    });
    const cappedApp = express();
    cappedApp.use(cookieParser());
    cappedApp.use(express.json());
    cappedApp.use("/api/conversations", cappedRouter);

    const capRes = await request(cappedApp)
      .post(`/api/conversations/${convId}/messages`)
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${token}`])
      .send({ content: "Tell me about Alumnx" });
    assert.equal(capRes.status, 429);

    // 3. Streaming SSE flow logs routing + answer
    Message.create = async (doc) => ({
      _id: doc.role === "user" ? "64b000000000000000000101" : "64b000000000000000000102",
      ...doc,
      createdAt: new Date(),
    });
    Message.find = () => ({
      sort: () => ({
        lean: async () => [],
      }),
    });

    app.use(
      "/api/conversations",
      createConversationsRouter({
        kbService: {
          getPublishedKnowledgeBase: async () => ({ rawMarkdown: "Alumnx KB content" }),
        },
        costService: {
          checkTokenAndSpendCaps: async () => ({ allowed: true }),
          recordModelCall: async (entry) => {
            recordedCalls.push(entry);
          },
        },
        geminiService: {
          routeQuestion: async () => ({
            category: "Programs & Curriculum",
            model: "gemini-test",
            latencyMs: 50,
            usage: { inputTokens: 10, outputTokens: 5, cachedTokens: 0, thinkingTokens: 0, estimatedCostUsd: 0.0001 },
          }),
          streamAnswer: async ({ onChunk }) => {
            onChunk("Hello ");
            onChunk("from Alumnx.");
            return {
              fullText: "Hello from Alumnx.",
              model: "gemini-test",
              latencyMs: 120,
              usage: { inputTokens: 100, outputTokens: 20, cachedTokens: 0, thinkingTokens: 0, estimatedCostUsd: 0.0005 },
            };
          },
          summarizeHistory: async () => ({ summary: "", model: "gemini-test", latencyMs: 0, usage: {} }),
        },
      })
    );

    const streamRes = await request(app)
      .post(`/api/conversations/${convId}/messages`)
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${token}`])
      .send({ content: "What is AI FDE Accelerator?" });

    assert.equal(streamRes.status, 200);
    assert.ok(streamRes.headers["content-type"].includes("text/event-stream"));
    assert.ok(streamRes.text.includes("event: chunk"));
    assert.ok(streamRes.text.includes("Hello "));
    assert.ok(streamRes.text.includes("event: done"));
    assert.equal(recordedCalls.length, 2);
    assert.equal(recordedCalls[0].stage, "routing");
    assert.equal(recordedCalls[1].stage, "answer");
  } finally {
    User.findById = originalUserFindById;
    Conversation.findOne = originalConvFindOne;
    Message.create = originalMsgCreate;
    Message.find = originalMsgFind;
  }
});
