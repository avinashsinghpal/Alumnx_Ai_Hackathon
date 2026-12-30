import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createAdminKbRouter } from "../src/routes/adminKb.js";
import { User } from "../src/models/User.js";
import { KnowledgeBaseVersion } from "../src/models/KnowledgeBaseVersion.js";
import { getEnv } from "../src/config/env.js";
import { SESSION_COOKIE_NAME } from "../src/middleware/auth.js";

test("Admin KB routes block non-admin (403) and support draft, publish, and rollback", async () => {
  const env = getEnv();
  const originalUserFindById = User.findById;
  const originalKbFindOne = KnowledgeBaseVersion.findOne;
  const originalKbCreate = KnowledgeBaseVersion.create;
  const originalKbUpdateMany = KnowledgeBaseVersion.updateMany;

  try {
    const userToken = jwt.sign({ sub: "u1", role: "user" }, env.sessionSecret, { expiresIn: "1h" });
    User.findById = () => ({
      lean: async () => ({ _id: "u1", name: "User", email: "u@example.com", role: "user" }),
    });

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use("/api/admin/kb", createAdminKbRouter());

    const forbidden = await request(app)
      .post("/api/admin/kb/draft")
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${userToken}`])
      .send({
        sections: [{ id: "s1", title: "Title", content: "Content" }],
      });
    assert.equal(forbidden.status, 403);

    const adminToken = jwt.sign({ sub: "a1", role: "admin" }, env.sessionSecret, { expiresIn: "1h" });
    User.findById = () => ({
      lean: async () => ({ _id: "a1", name: "Admin", email: "a@example.com", role: "admin" }),
    });

    // Save draft when no draft exists
    let draftDoc = null;
    KnowledgeBaseVersion.findOne = (filter) => {
      if (filter?.status === "draft") {
        return {
          sort: async () => draftDoc,
        };
      }
      if (filter?.versionNumber === 1) {
        return {
          lean: async () => ({
            versionNumber: 1,
            sections: [{ id: "s1", title: "Official", content: "Alumnx v1", sourceType: "official" }],
            rawMarkdown: "## Official\n\nAlumnx v1",
            isOfficialSource: true,
          }),
        };
      }
      return {
        sort: () => ({
          lean: async () => ({ versionNumber: 1 }),
        }),
      };
    };

    KnowledgeBaseVersion.create = async (doc) => {
      const created = {
        ...doc,
        save: async () => {},
      };
      if (doc.status === "draft") draftDoc = created;
      return created;
    };

    const draftRes = await request(app)
      .post("/api/admin/kb/draft")
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${adminToken}`])
      .send({
        sections: [{ id: "s1", title: "New Section", content: "Draft body", sourceType: "manual" }],
        auditNote: "Draft update",
      });
    assert.equal(draftRes.status, 200);
    assert.equal(draftRes.body.draft.status, "draft");
    assert.equal(draftRes.body.draft.versionNumber, 2);

    // Publish draft
    let archivedOld = false;
    KnowledgeBaseVersion.updateMany = async () => {
      archivedOld = true;
    };
    const pubRes = await request(app)
      .post("/api/admin/kb/publish")
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${adminToken}`])
      .send({ auditNote: "Publish v2" });
    assert.equal(pubRes.status, 200);
    assert.equal(archivedOld, true);
    assert.equal(pubRes.body.published.status, "published");

    // Rollback to v1
    const rollbackRes = await request(app)
      .post("/api/admin/kb/rollback/1")
      .set("Cookie", [`${SESSION_COOKIE_NAME}=${adminToken}`]);
    assert.equal(rollbackRes.status, 200);
    assert.equal(rollbackRes.body.published.status, "published");
    assert.equal(rollbackRes.body.published.auditNote, "Rolled back to version 1");
  } finally {
    User.findById = originalUserFindById;
    KnowledgeBaseVersion.findOne = originalKbFindOne;
    KnowledgeBaseVersion.create = originalKbCreate;
    KnowledgeBaseVersion.updateMany = originalKbUpdateMany;
  }
});
