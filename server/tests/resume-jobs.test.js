import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import jwt from "jsonwebtoken";
import { MAX_RESUME_BYTES, validateResumeFile } from "../src/services/resumeService.js";
import {
  assertAllowedMcpTool,
  deduplicateJobs,
  scoreJobsAgainstProfile,
} from "../src/services/mcpJobsService.js";
import { createConversationsRouter } from "../src/routes/conversations.js";
import { User } from "../src/models/User.js";
import { Conversation } from "../src/models/Conversation.js";
import { Message } from "../src/models/Message.js";
import { getEnv } from "../src/config/env.js";
import { SESSION_COOKIE_NAME } from "../src/middleware/auth.js";

test("validateResumeFile accepts valid PDF and DOCX signatures and rejects invalid ones", () => {
  const pdfBuf = Buffer.from("%PDF-1.4 sample content");
  assert.equal(
    validateResumeFile({ originalname: "resume.pdf", buffer: pdfBuf, size: pdfBuf.length }),
    "pdf"
  );

  const docxBuf = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
  assert.equal(
    validateResumeFile({ originalname: "resume.docx", buffer: docxBuf, size: docxBuf.length }),
    "docx"
  );

  assert.throws(
    () =>
      validateResumeFile({
        originalname: "old.doc",
        buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
        size: 8,
      }),
    /Legacy \.doc files are not supported/
  );

  assert.throws(
    () =>
      validateResumeFile({
        originalname: "renamed.pdf",
        buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
        size: 8,
      }),
    /Legacy \.doc files are not supported/
  );

  assert.throws(
    () =>
      validateResumeFile({
        originalname: "fake.pdf",
        buffer: Buffer.from("not a pdf"),
        size: 9,
      }),
    /File signature does not match/
  );

  assert.throws(
    () =>
      validateResumeFile({
        originalname: "huge.pdf",
        buffer: pdfBuf,
        size: MAX_RESUME_BYTES + 1,
      }),
    /exceeds the 4 MB limit/
  );
});

test("assertAllowedMcpTool allows search tools and blocks post_job", () => {
  assert.doesNotThrow(() => assertAllowedMcpTool("search_jobs_by_resume"));
  assert.doesNotThrow(() => assertAllowedMcpTool("search_jobs_by_keyword"));

  assert.throws(() => assertAllowedMcpTool("post_job"), /blocked by policy/);
  assert.throws(() => assertAllowedMcpTool("delete_job"), /blocked by policy/);
});

test("deduplicateJobs removes duplicates and scoreJobsAgainstProfile ranks matching skills higher", () => {
  const jobs = [
    {
      title: "AI Engineer",
      company: "Alumnx Partner",
      location: "Hyderabad",
      url: "https://alumnx.com/jobs/1",
      description: "Looking for Python, LangGraph, RAG, and MCP experience.",
    },
    {
      title: "AI Engineer",
      company: "Alumnx Partner",
      location: "Hyderabad",
      url: "https://alumnx.com/jobs/1/",
      description: "Duplicate URL with trailing slash.",
    },
    {
      title: "Accountant",
      company: "Finance Corp",
      location: "Remote",
      url: "https://alumnx.com/jobs/2",
      description: "Tally and GST filing.",
    },
  ];

  const deduped = deduplicateJobs(jobs);
  assert.equal(deduped.length, 2);

  const scored = scoreJobsAgainstProfile(deduped, {
    skills: ["Python", "LangGraph", "RAG", "MCP"],
    seniority: "Mid-level",
    experienceYears: 3,
  });

  assert.equal(scored[0].url, "https://alumnx.com/jobs/1");
  assert.ok(scored[0].fitScore > scored[1].fitScore);
});

test("POST /api/conversations/:id/resume requires consent and returns ranked job matches", async () => {
  const env = getEnv();
  const userId = "64b000000000000000000002";
  const convId = "64b000000000000000000020";
  const token = jwt.sign({ sub: userId, role: "user" }, env.sessionSecret, { expiresIn: "1h" });

  const originalUserFindById = User.findById;
  const originalConvFindOne = Conversation.findOne;
  const originalMsgCreate = Message.create;

  try {
    // 1. Without consent -> 403
    User.findById = () => ({
      lean: async () => ({
        _id: userId,
        name: "User B",
        email: "b@example.com",
        role: "user",
        resumeConsentAt: null,
      }),
    });

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    const loggedStages = [];

    app.use(
      "/api/conversations",
      createConversationsRouter({
        costService: {
          checkTokenAndSpendCaps: async () => ({ allowed: true }),
          recordModelCall: async (entry) => {
            loggedStages.push(entry.stage);
          },
        },
        resumeService: {
          validateResumeFile: () => "pdf",
          extractResumeText: async () => "Experienced Python and RAG engineer with 3 years experience.",
        },
        geminiService: {
          extractResumeProfile: async () => ({
            profile: {
              skills: ["Python", "RAG"],
              experienceYears: 3,
              experienceSummary: "Built RAG systems",
              seniority: "Mid-level",
              qualifications: ["B.Tech"],
            },
            model: "gemini-test",
            latencyMs: 80,
            usage: { inputTokens: 50, outputTokens: 20, cachedTokens: 0, thinkingTokens: 0, estimatedCostUsd: 0.0001 },
          }),
          explainJobMatches: async ({ scoredJobs }) => ({
            explanations: scoredJobs.map((j) => ({
              url: j.url,
              explanation: "Strong Python and RAG overlap.",
              mainGap: "Production MCP deployment.",
            })),
            model: "gemini-test",
            latencyMs: 90,
            usage: { inputTokens: 60, outputTokens: 30, cachedTokens: 0, thinkingTokens: 0, estimatedCostUsd: 0.0002 },
          }),
        },
        mcpJobsService: {
          searchJobsViaMcp: async () => [
            {
              title: "AI Engineer",
              company: "Alumnx Labs",
              location: "Hyderabad",
              url: "https://alumnx.com/jobs/ai-eng",
              fitScore: 88,
            },
          ],
        },
      })
    );

    const noConsentRes = await request(app)
      .post(`/api/conversations/${convId}/resume`)
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${token}`])
      .attach("resume", Buffer.from("%PDF-1.4 sample"), "resume.pdf");
    assert.equal(noConsentRes.status, 403);

    // 2. With consent -> 201 and jobMatches
    User.findById = () => ({
      lean: async () => ({
        _id: userId,
        name: "User B",
        email: "b@example.com",
        role: "user",
        resumeConsentAt: new Date(),
      }),
    });
    Conversation.findOne = async () => ({
      _id: convId,
      userId,
      title: "New conversation",
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalCachedTokens: 0,
      totalThinkingTokens: 0,
      totalCostUsd: 0,
      save: async () => {},
    });
    Message.create = async (doc) => ({ _id: "64b000000000000000000201", ...doc, createdAt: new Date() });

    const okRes = await request(app)
      .post(`/api/conversations/${convId}/resume`)
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${token}`])
      .attach("resume", Buffer.from("%PDF-1.4 sample"), "resume.pdf");

    assert.equal(okRes.status, 201);
    assert.equal(okRes.body.assistantMessage.jobMatches.length, 1);
    assert.equal(okRes.body.assistantMessage.jobMatches[0].url, "https://alumnx.com/jobs/ai-eng");
    assert.deepEqual(loggedStages, ["resume_extraction", "ranking"]);
  } finally {
    User.findById = originalUserFindById;
    Conversation.findOne = originalConvFindOne;
    Message.create = originalMsgCreate;
  }
});
