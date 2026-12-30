"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Search, MessageSquare, Bot, UserCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";

function ConversationsContent() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") || "";
  const initialId = searchParams.get("id") || "";

  const [query, setQuery] = useState(initialQ);
  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(initialId);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadList() {
      setLoading(true);
      setError("");
      try {
        const params = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
        const data = await apiFetch(`/api/admin/conversations${params}`);
        if (!active) return;
        setConversations(data.conversations || []);
      } catch (err) {
        if (active) setError(err.message || "Failed to load conversations.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadList();
    return () => {
      active = false;
    };
  }, [query]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let active = true;
    async function loadDetail() {
      setLoadingDetail(true);
      try {
        const data = await apiFetch(`/api/admin/conversations/${selectedId}`);
        if (active) setDetail(data);
      } catch (err) {
        if (active) setError(err.message || "Failed to load conversation details.");
      } finally {
        if (active) setLoadingDetail(false);
      }
    }
    loadDetail();
    return () => {
      active = false;
    };
  }, [selectedId]);

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <section className="rounded-3xl border border-[#2E2E33] bg-[#161618] p-5 lg:col-span-5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations by title..."
            className="w-full rounded-full border border-[#2E2E33] bg-[#222226] py-2.5 pr-4 pl-10 text-xs text-white outline-none focus:border-[#C9ADF0]"
          />
        </div>

        {error ? <p className="mt-3 text-xs text-red-400">{error}</p> : null}

        <div className="mt-4 max-h-[600px] space-y-2 overflow-y-auto pr-1">
          {loading ? (
            <div className="space-y-2">
              <div className="h-16 animate-pulse rounded-2xl bg-[#222226]" />
              <div className="h-16 animate-pulse rounded-2xl bg-[#222226]" />
            </div>
          ) : conversations.length === 0 ? (
            <p className="py-12 text-center text-xs text-zinc-500">No conversations found.</p>
          ) : (
            conversations.map((conv) => {
              const tokens =
                (conv.totalInputTokens || 0) +
                (conv.totalOutputTokens || 0) +
                (conv.totalCachedTokens || 0) +
                (conv.totalThinkingTokens || 0);
              const active = conv._id === selectedId;
              return (
                <button
                  key={conv._id}
                  type="button"
                  onClick={() => setSelectedId(conv._id)}
                  className={`w-full rounded-2xl border p-3.5 text-left transition ${
                    active
                      ? "border-[#C9ADF0] bg-[#222226]"
                      : "border-[#2E2E33] bg-[#222226]/60 hover:border-zinc-600"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium text-white">{conv.title}</p>
                    <span className="shrink-0 text-xs font-medium text-[#C9ADF0]">
                      {tokens.toLocaleString()} tok
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
                    <span>User: {conv.userId?.name || "Unknown"}</span>
                    <span>Cost: ${Number(conv.totalCostUsd || 0).toFixed(5)}</span>
                    {conv.humanSentiment ? (
                      <span className="inline-flex items-center gap-1 text-[#C9ADF0]">
                        <UserCheck className="h-3 w-3" /> {conv.humanSentiment}
                      </span>
                    ) : null}
                    {conv.aiSentiment ? (
                      <span className="inline-flex items-center gap-1 text-[#F6D776]">
                        <Bot className="h-3 w-3" /> {conv.aiSentiment}
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      <section className="rounded-3xl border border-[#2E2E33] bg-[#161618] p-5 lg:col-span-7">
        {!selectedId ? (
          <div className="flex h-full min-h-[320px] flex-col items-center justify-center text-center text-xs text-zinc-500">
            <MessageSquare className="mb-2 h-6 w-6 text-zinc-600" />
            Select a conversation to inspect messages, sentiment, and model calls.
          </div>
        ) : loadingDetail ? (
          <div className="h-72 animate-pulse rounded-2xl bg-[#222226]" />
        ) : detail ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#2E2E33] pb-4">
              <div>
                <h2 className="text-base font-medium text-white">{detail.conversation.title}</h2>
                <p className="text-xs text-zinc-400">
                  User: {detail.conversation.userId?.name || "Unknown"} · Total Cost: $
                  {Number(detail.conversation.totalCostUsd || 0).toFixed(5)}
                </p>
              </div>
              <div className="flex gap-2 text-xs">
                <span className="rounded-full border border-[#2E2E33] bg-[#222226] px-3 py-1 text-[#C9ADF0]">
                  Human: {detail.conversation.humanSentiment || "None"}
                </span>
                <span className="rounded-full border border-[#2E2E33] bg-[#222226] px-3 py-1 text-[#F6D776]">
                  AI: {detail.conversation.aiSentiment || "Pending"}
                </span>
              </div>
            </div>

            <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
              {detail.messages.map((m) => (
                <div
                  key={m._id}
                  className="rounded-2xl border border-[#2E2E33] bg-[#222226] p-3 text-xs"
                >
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="font-medium uppercase text-zinc-200">{m.role}</span>
                    <span>
                      {m.category ? `${m.category} · ` : ""}
                      {m.feedback ? `Feedback: ${m.feedback}` : ""}
                    </span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-zinc-200">{m.content}</p>
                </div>
              ))}
            </div>

            <div>
              <h3 className="mb-2 text-xs font-medium text-zinc-300">
                Model Calls ({detail.modelCalls.length})
              </h3>
              <div className="max-h-48 overflow-auto rounded-2xl border border-[#2E2E33] bg-[#222226]">
                <table className="w-full text-left text-[11px]">
                  <thead className="border-b border-[#2E2E33] text-zinc-400">
                    <tr>
                      <th className="px-3 py-2">Stage</th>
                      <th className="px-3 py-2">In / Out</th>
                      <th className="px-3 py-2">Cached / Think</th>
                      <th className="px-3 py-2">Cost</th>
                      <th className="px-3 py-2">Latency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2E2E33] text-zinc-200">
                    {detail.modelCalls.map((call) => (
                      <tr key={call._id}>
                        <td className="px-3 py-2">{call.stage}</td>
                        <td className="px-3 py-2">
                          {call.inputTokens} / {call.outputTokens}
                        </td>
                        <td className="px-3 py-2">
                          {call.cachedTokens} / {call.thinkingTokens}
                        </td>
                        <td className="px-3 py-2">
                          ${Number(call.estimatedCostUsd || 0).toFixed(6)}
                        </td>
                        <td className="px-3 py-2">{call.latencyMs}ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

export default function AdminConversationsPage() {
  return (
    <Suspense
      fallback={<div className="h-72 animate-pulse rounded-3xl bg-[#161618]" />}
    >
      <ConversationsContent />
    </Suspense>
  );
}
