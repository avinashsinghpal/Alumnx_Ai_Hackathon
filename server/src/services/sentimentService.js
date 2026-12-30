import { Conversation } from "../models/Conversation.js";
import { Message } from "../models/Message.js";
import { inferConversationSentiment } from "./geminiService.js";
import { recordModelCall } from "./costService.js";

const DEFAULT_IDLE_MS = 5 * 60 * 1000;

export async function runIdleSentimentSweep({
  idleMs = DEFAULT_IDLE_MS,
  limit = 10,
  geminiSvc = { inferConversationSentiment },
  costSvc = { recordModelCall },
} = {}) {
  const cutoff = new Date(Date.now() - idleMs);
  const candidates = await Conversation.find({
    humanSentiment: null,
    lastMessageAt: { $lte: cutoff },
  })
    .sort({ lastMessageAt: -1 })
    .limit(limit);

  let updatedCount = 0;

  for (const conv of candidates) {
    const messages = await Message.find({ conversationId: conv._id })
      .sort({ createdAt: 1 })
      .lean();

    if (messages.length === 0) continue;
    if ((conv.aiSentimentMessageCount || 0) >= messages.length) {
      continue;
    }

    const result = await geminiSvc.inferConversationSentiment(messages);
    await costSvc.recordModelCall({
      userId: conv.userId,
      conversationId: conv._id,
      stage: "sentiment",
      model: result.model,
      usage: result.usage,
      latencyMs: result.latencyMs,
    });

    conv.aiSentiment = result.sentiment;
    conv.aiSentimentMessageCount = messages.length;
    await conv.save();
    updatedCount += 1;
  }

  return { updatedCount };
}
