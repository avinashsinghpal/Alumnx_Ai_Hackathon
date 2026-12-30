import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { uploadLimiter } from "../middleware/rateLimit.js";
import { KnowledgeBaseVersion } from "../models/KnowledgeBaseVersion.js";
import { getPublishedKnowledgeBase, readOfficialKbMarkdown } from "../services/kbService.js";

const MAX_KB_BYTES = 4 * 1024 * 1024;
const ALLOWED_KB_EXTS = new Set([".pdf", ".docx", ".txt", ".md"]);

const sectionSchema = z.object({
  id: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(160),
  content: z.string().trim().min(1).max(100000),
  sourceType: z.enum(["official", "manual", "upload"]).default("manual"),
});

const draftBodySchema = z.object({
  sections: z.array(sectionSchema).min(1, "At least one section is required."),
  auditNote: z.string().trim().max(300).optional(),
});

function buildMarkdownFromSections(sections) {
  return sections.map((s) => `## ${s.title}\n\n${s.content}`).join("\n\n");
}

async function extractKbFileText(file) {
  const ext = path.extname(file.originalname || "").toLowerCase();
  if (!ALLOWED_KB_EXTS.has(ext)) {
    const err = new Error("Only PDF, DOCX, TXT, and Markdown (.md) files are supported.");
    err.statusCode = 400;
    throw err;
  }

  if (ext === ".txt" || ext === ".md") {
    return file.buffer.toString("utf8").trim();
  }

  if (ext === ".pdf") {
    const parser = new PDFParse({ data: file.buffer });
    try {
      const result = await parser.getText();
      return (result?.text || "").trim();
    } finally {
      await parser.destroy().catch(() => {});
    }
  }

  const result = await mammoth.extractRawText({ buffer: file.buffer });
  return (result?.value || "").trim();
}

export function createAdminKbRouter() {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_KB_BYTES },
  });

  router.get("/", async (_req, res, next) => {
    try {
      const published = await getPublishedKnowledgeBase();
      const [draft, versions] = await Promise.all([
        KnowledgeBaseVersion.findOne({ status: "draft" }).sort({ versionNumber: -1 }).lean(),
        KnowledgeBaseVersion.find({})
          .populate("createdBy", "name")
          .populate("publishedBy", "name")
          .sort({ versionNumber: -1 })
          .limit(30)
          .lean(),
      ]);

      return res.json({
        published,
        draft,
        versions,
        contradictionWarning:
          "Always review new or edited content for contradictions with the official Alumnx knowledge base (kb/alumnx.md) before publishing.",
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post("/draft", async (req, res, next) => {
    try {
      const parsed = draftBodySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || "Invalid knowledge base draft.",
        });
      }

      const { sections, auditNote } = parsed.data;
      const rawMarkdown = buildMarkdownFromSections(sections);

      let draft = await KnowledgeBaseVersion.findOne({ status: "draft" }).sort({
        versionNumber: -1,
      });

      if (draft) {
        draft.sections = sections;
        draft.rawMarkdown = rawMarkdown;
        draft.isOfficialSource = false;
        draft.auditNote = auditNote || "Updated draft sections";
        draft.createdBy = req.user._id;
        await draft.save();
      } else {
        const latest = await KnowledgeBaseVersion.findOne({}).sort({ versionNumber: -1 }).lean();
        const nextVersion = (latest?.versionNumber || 0) + 1;
        draft = await KnowledgeBaseVersion.create({
          versionNumber: nextVersion,
          status: "draft",
          sections,
          rawMarkdown,
          isOfficialSource: false,
          createdBy: req.user._id,
          auditNote: auditNote || "Created draft",
        });
      }

      return res.json({ draft });
    } catch (err) {
      return next(err);
    }
  });

  router.post(
    "/upload",
    uploadLimiter,
    (req, res, next) => {
      upload.single("file")(req, res, (err) => {
        if (err) {
          return res.status(400).json({ error: err.message || "Invalid file upload." });
        }
        return next();
      });
    },
    async (req, res, next) => {
      try {
        if (!req.file) {
          return res.status(400).json({ error: "Please attach a PDF, DOCX, TXT, or MD file." });
        }

        let text;
        try {
          text = await extractKbFileText(req.file);
        } catch (extractErr) {
          return res
            .status(extractErr.statusCode || 400)
            .json({ error: extractErr.message || "Could not extract file text." });
        }

        if (!text || text.length < 20) {
          return res.status(400).json({ error: "Uploaded document contains too little text." });
        }

        const baseTitle = path.basename(req.file.originalname, path.extname(req.file.originalname));
        const newSection = {
          id: `upload-${Date.now()}`,
          title: baseTitle || "Uploaded Document",
          content: text,
          sourceType: "upload",
        };

        let draft = await KnowledgeBaseVersion.findOne({ status: "draft" }).sort({
          versionNumber: -1,
        });

        if (draft) {
          draft.sections = [...draft.sections, newSection];
          draft.rawMarkdown = buildMarkdownFromSections(draft.sections);
          draft.auditNote = `Uploaded ${req.file.originalname} to draft`;
          draft.createdBy = req.user._id;
          await draft.save();
        } else {
          const published = await getPublishedKnowledgeBase();
          const latest = await KnowledgeBaseVersion.findOne({}).sort({ versionNumber: -1 }).lean();
          const nextVersion = (latest?.versionNumber || 0) + 1;
          const sections = [...(published.sections || []), newSection];
          draft = await KnowledgeBaseVersion.create({
            versionNumber: nextVersion,
            status: "draft",
            sections,
            rawMarkdown: buildMarkdownFromSections(sections),
            isOfficialSource: false,
            createdBy: req.user._id,
            auditNote: `Uploaded ${req.file.originalname} to new draft`,
          });
        }

        return res.status(201).json({
          draft,
          warning:
            "Added to draft. Check the uploaded content for contradictions against kb/alumnx.md before publishing.",
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.post("/import-official", async (req, res, next) => {
    try {
      const rawMarkdown = readOfficialKbMarkdown();
      const sections = [
        {
          id: "official-alumnx-kb",
          title: "Official Alumnx Knowledge Base",
          content: rawMarkdown,
          sourceType: "official",
        },
      ];

      let draft = await KnowledgeBaseVersion.findOne({ status: "draft" }).sort({
        versionNumber: -1,
      });

      if (draft) {
        draft.sections = sections;
        draft.rawMarkdown = rawMarkdown;
        draft.isOfficialSource = true;
        draft.auditNote = "Imported official kb/alumnx.md into draft";
        draft.createdBy = req.user._id;
        await draft.save();
      } else {
        const latest = await KnowledgeBaseVersion.findOne({}).sort({ versionNumber: -1 }).lean();
        const nextVersion = (latest?.versionNumber || 0) + 1;
        draft = await KnowledgeBaseVersion.create({
          versionNumber: nextVersion,
          status: "draft",
          sections,
          rawMarkdown,
          isOfficialSource: true,
          createdBy: req.user._id,
          auditNote: "Imported official kb/alumnx.md into draft",
        });
      }

      return res.json({ draft });
    } catch (err) {
      return next(err);
    }
  });

  router.post("/publish", async (req, res, next) => {
    try {
      const draft = await KnowledgeBaseVersion.findOne({ status: "draft" }).sort({
        versionNumber: -1,
      });
      if (!draft) {
        return res.status(404).json({ error: "No draft available to publish." });
      }

      await KnowledgeBaseVersion.updateMany(
        { status: "published" },
        { $set: { status: "archived" } }
      );

      draft.status = "published";
      draft.publishedBy = req.user._id;
      draft.publishedAt = new Date();
      if (req.body?.auditNote) {
        draft.auditNote = String(req.body.auditNote).slice(0, 300);
      }
      await draft.save();

      return res.json({ published: draft });
    } catch (err) {
      return next(err);
    }
  });

  router.post("/rollback/:versionNumber", async (req, res, next) => {
    try {
      const versionNum = Number(req.params.versionNumber);
      if (!Number.isInteger(versionNum) || versionNum < 1) {
        return res.status(400).json({ error: "Invalid version number." });
      }

      const target = await KnowledgeBaseVersion.findOne({ versionNumber: versionNum }).lean();
      if (!target) {
        return res.status(404).json({ error: "Version not found." });
      }

      await KnowledgeBaseVersion.updateMany(
        { status: "published" },
        { $set: { status: "archived" } }
      );

      const latest = await KnowledgeBaseVersion.findOne({}).sort({ versionNumber: -1 }).lean();
      const nextVersion = (latest?.versionNumber || 0) + 1;

      const restored = await KnowledgeBaseVersion.create({
        versionNumber: nextVersion,
        status: "published",
        sections: target.sections,
        rawMarkdown: target.rawMarkdown,
        isOfficialSource: target.isOfficialSource,
        createdBy: req.user._id,
        publishedBy: req.user._id,
        publishedAt: new Date(),
        auditNote: `Rolled back to version ${versionNum}`,
      });

      return res.json({ published: restored });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
