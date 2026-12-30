import { getEnv } from "../config/env.js";
import { ModelCallLog } from "../models/ModelCallLog.js";

export function calculateCostUsd(usage, prices) {
  const input = ((usage.inputTokens || 0) / 1_000_000) * (prices.inputPer1M || 0);
  const output = ((usage.outputTokens || 0) / 1_000_000) * (prices.outputPer1M || 0);
  const cached = ((usage.cachedTokens || 0) / 1_000_000) * (prices.cachedPer1M || 0);
  const thinking = ((usage.thinkingTokens || 0) / 1_000_000) * (prices.thinkingPer1M || 0);
  return Number((input + output + cached + thinking).toFixed(8));
}

export function extractUsageMetadata(usageMetadata, prices) {
  const inputTokens = usageMetadata?.promptTokenCount || 0;
  const outputTokens = usageMetadata?.candidatesTokenCount || 0;
  const cachedTokens = usageMetadata?.cachedContentTokenCount || 0;
  const thinkingTokens = usageMetadata?.thoughtsTokenCount || 0;
  const estimatedCostUsd = calculateCostUsd(
    { inputTokens, outputTokens, cachedTokens, thinkingTokens },
    prices
  );
  return {
    inputTokens,
    outputTokens,
    cachedTokens,
    thinkingTokens,
    estimatedCostUsd,
  };
}

export async function checkTokenAndSpendCaps(userId) {
  const env = getEnv();
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  if (env.dailyUserTokenCap > 0) {
    const userAgg = await ModelCallLog.aggregate([
      { $match: { userId, createdAt: { $gte: startOfDay } } },
      {
        $group: {
          _id: null,
          totalTokens: {
            $sum: {
              $add: ["$inputTokens", "$outputTokens", "$cachedTokens", "$thinkingTokens"],
            },
          },
        },
      },
    ]);
    const usedTokens = userAgg[0]?.totalTokens || 0;
    if (usedTokens >= env.dailyUserTokenCap) {
      return {
        allowed: false,
        reason: "Daily token limit reached for your account. Please try again tomorrow.",
      };
    }
  }

  if (env.globalDailySpendCapUsd > 0) {
    const globalAgg = await ModelCallLog.aggregate([
      { $match: { createdAt: { $gte: startOfDay } } },
      { $group: { _id: null, totalCost: { $sum: "$estimatedCostUsd" } } },
    ]);
    const spentUsd = globalAgg[0]?.totalCost || 0;
    if (spentUsd >= env.globalDailySpendCapUsd) {
      return {
        allowed: false,
        reason: "The assistant has reached its daily capacity limit. Please try again later.",
      };
    }
  }

  return { allowed: true };
}

export async function recordModelCall({
  userId,
  conversationId = null,
  messageId = null,
  stage,
  model,
  usage,
  latencyMs,
  status = "success",
}) {
  return ModelCallLog.create({
    userId,
    conversationId,
    messageId,
    stage,
    model,
    inputTokens: usage?.inputTokens || 0,
    outputTokens: usage?.outputTokens || 0,
    cachedTokens: usage?.cachedTokens || 0,
    thinkingTokens: usage?.thinkingTokens || 0,
    estimatedCostUsd: usage?.estimatedCostUsd || 0,
    latencyMs: latencyMs || 0,
    status,
  });
}
