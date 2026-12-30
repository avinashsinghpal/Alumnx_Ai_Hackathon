import mongoose from "mongoose";

const kbSectionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    title: { type: String, required: true },
    content: { type: String, required: true },
    sourceType: { type: String, enum: ["official", "manual", "upload"], default: "manual" },
  },
  { _id: false }
);

const knowledgeBaseVersionSchema = new mongoose.Schema(
  {
    versionNumber: { type: Number, required: true, unique: true },
    status: { type: String, enum: ["draft", "published", "archived"], default: "draft", index: true },
    sections: { type: [kbSectionSchema], default: [] },
    rawMarkdown: { type: String, required: true },
    isOfficialSource: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    publishedAt: { type: Date, default: null },
    auditNote: { type: String, default: "" },
  },
  { timestamps: true }
);

export const KnowledgeBaseVersion =
  mongoose.models.KnowledgeBaseVersion ||
  mongoose.model("KnowledgeBaseVersion", knowledgeBaseVersionSchema);
