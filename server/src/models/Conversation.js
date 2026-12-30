import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, default: "New conversation", trim: true, maxlength: 160 },
    summary: { type: String, default: "" },
    summaryUpToMessageCount: { type: Number, default: 0 },
    totalInputTokens: { type: Number, default: 0 },
    totalOutputTokens: { type: Number, default: 0 },
    totalCachedTokens: { type: Number, default: 0 },
    totalThinkingTokens: { type: Number, default: 0 },
    totalCostUsd: { type: Number, default: 0 },
    humanSentiment: { type: String, enum: ["happy", "neutral", "not_happy", null], default: null },
    aiSentiment: { type: String, enum: ["happy", "neutral", "not_happy", null], default: null },
    aiSentimentMessageCount: { type: Number, default: 0 },
    lastMessageAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

export const Conversation =
  mongoose.models.Conversation || mongoose.model("Conversation", conversationSchema);
