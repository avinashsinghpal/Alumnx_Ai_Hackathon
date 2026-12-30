import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";
import { User } from "../src/models/User.js";
import { getEnv } from "../src/config/env.js";
import { SESSION_COOKIE_NAME } from "../src/middleware/auth.js";
import { sanitizeInput } from "../src/middleware/sanitize.js";

test("GET /api/health returns 503 when database is disconnected", async () => {
  const app = createApp();
  const res = await request(app).get("/api/health");
  assert.equal(res.status, 503);
  assert.equal(res.body.status, "degraded");
  assert.equal(res.body.database, "disconnected");
});

test("POST /api/auth/register without CSRF token is rejected with 403", async () => {
  const app = createApp();
  const res = await request(app).post("/api/auth/register").send({
    name: "Test User",
    email: "test@example.com",
    password: "password123",
    acceptTerms: true,
    acceptPrivacy: true,
  });
  assert.equal(res.status, 403);
});

test("GET /api/auth/csrf issues CSRF cookie and token, and invalid body returns 400", async () => {
  const app = createApp();
  const agent = request.agent(app);
  const csrfRes = await agent.get("/api/auth/csrf");
  assert.equal(csrfRes.status, 200);
  assert.ok(csrfRes.body.csrfToken);

  const regRes = await agent
    .post("/api/auth/register")
    .set("x-csrf-token", csrfRes.body.csrfToken)
    .send({
      name: "Test User",
      email: "bad-email",
      password: "short",
      acceptTerms: false,
      acceptPrivacy: false,
    });
  assert.equal(regRes.status, 400);
});

test("GET /api/admin/ping blocks unauthenticated (401) and non-admin (403) and allows admin (200)", async () => {
  const app = createApp();
  const env = getEnv();

  const unauthRes = await request(app).get("/api/admin/ping");
  assert.equal(unauthRes.status, 401);

  const originalFindById = User.findById;
  try {
    const userToken = jwt.sign({ sub: "user-123", role: "user" }, env.sessionSecret, {
      expiresIn: "1h",
    });
    User.findById = () => ({
      lean: async () => ({
        _id: "user-123",
        name: "Normal User",
        email: "user@example.com",
        role: "user",
      }),
    });

    const userRes = await request(app)
      .get("/api/admin/ping")
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${userToken}`]);
    assert.equal(userRes.status, 403);

    const adminToken = jwt.sign({ sub: "admin-123", role: "admin" }, env.sessionSecret, {
      expiresIn: "1h",
    });
    User.findById = () => ({
      lean: async () => ({
        _id: "admin-123",
        name: "Admin User",
        email: "admin@example.com",
        role: "admin",
      }),
    });

    const adminRes = await request(app)
      .get("/api/admin/ping")
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${adminToken}`]);
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.ok, true);
  } finally {
    User.findById = originalFindById;
  }
});

test("sanitizeInput strips MongoDB operator keys", () => {
  const req = {
    body: {
      email: "user@example.com",
      $where: "1==1",
      nested: { $gt: "", "a.b": 1, safe: "ok" },
    },
    query: { $ne: "1", page: "1" },
    params: { id: "123" },
  };
  sanitizeInput(req, {}, () => {});
  assert.equal("$where" in req.body, false);
  assert.equal("$gt" in req.body.nested, false);
  assert.equal("a.b" in req.body.nested, false);
  assert.equal(req.body.nested.safe, "ok");
  assert.equal("$ne" in req.query, false);
  assert.equal(req.query.page, "1");
});
