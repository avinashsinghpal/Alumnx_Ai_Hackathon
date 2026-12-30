import mongoose from "mongoose";

const modelCallLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      default: null,
      index: true,
    },
    messageId: { type: mongoose.Schema.Types.ObjectId, ref: "Message", default: null },
    stage: {
      type: String,
      enum: ["routing", "answer", "resume_extraction", "ranking", "sentiment", "summary"],
      required: true,
      index: true,
    },
    model: { type: String, required: true },
    inputTokens: { type: Number, default: 0 },
    outputTokens: { type: Number, default: 0 },
    cachedTokens: { type: Number, default: 0 },
    thinkingTokens: { type: Number, default: 0 },
    estimatedCostUsd: { type: Number, default: 0 },
    latencyMs: { type: Number, default: 0 },
    status: { type: String, enum: ["success", "error"], default: "success" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

modelCallLogSchema.index({ createdAt: -1 });

export const ModelCallLog =
  mongoose.models.ModelCallLog || mongoose.model("ModelCallLog", modelCallLogSchema);
