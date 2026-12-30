import fs from "node:fs";
import path from "node:path";
import { KnowledgeBaseVersion } from "../models/KnowledgeBaseVersion.js";

function resolveOfficialKbPath() {
  const candidates = [
    path.resolve(process.cwd(), "kb", "alumnx.md"),
    path.resolve(process.cwd(), "..", "kb", "alumnx.md"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function readOfficialKbMarkdown() {
  const filePath = resolveOfficialKbPath();
  if (!filePath) {
    throw new Error("Official knowledge base file kb/alumnx.md not found.");
  }
  return fs.readFileSync(filePath, "utf8");
}

export async function getPublishedKnowledgeBase() {
  const published = await KnowledgeBaseVersion.findOne({ status: "published" })
    .sort({ versionNumber: -1 })
    .lean();

  if (published) {
    return published;
  }

  const rawMarkdown = readOfficialKbMarkdown();
  const created = await KnowledgeBaseVersion.create({
    versionNumber: 1,
    status: "published",
    sections: [
      {
        id: "official-alumnx-kb",
        title: "Official Alumnx Knowledge Base",
        content: rawMarkdown,
        sourceType: "official",
      },
    ],
    rawMarkdown,
    isOfficialSource: true,
    publishedAt: new Date(),
    auditNote: "Initial import from kb/alumnx.md",
  });

  return created.toObject();
}
