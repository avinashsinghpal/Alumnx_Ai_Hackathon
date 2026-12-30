import mongoose from "mongoose";

const jobMatchSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    company: { type: String, default: "" },
    location: { type: String, default: "" },
    url: { type: String, required: true },
    fitScore: { type: Number, required: true },
    explanation: { type: String, default: "" },
    mainGap: { type: String, default: "" },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true },
    category: { type: String, default: null, index: true },
    attachmentMeta: {
      filename: { type: String },
      mimeType: { type: String },
      sizeBytes: { type: Number },
    },
    jobMatches: { type: [jobMatchSchema], default: [] },
    usage: {
      inputTokens: { type: Number, default: 0 },
      outputTokens: { type: Number, default: 0 },
      cachedTokens: { type: Number, default: 0 },
      thinkingTokens: { type: Number, default: 0 },
      estimatedCostUsd: { type: Number, default: 0 },
      latencyMs: { type: Number, default: 0 },
    },
    feedback: { type: String, enum: ["happy", "neutral", "not_happy", null], default: null },
    feedbackAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const Message = mongoose.models.Message || mongoose.model("Message", messageSchema);
