"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Briefcase,
  ExternalLink,
  Frown,
  LogOut,
  Meh,
  MessageSquarePlus,
  Paperclip,
  Search,
  Send,
  ShieldAlert,
  Smile,
  Trash2,
  User as UserIcon,
  X,
} from "lucide-react";
import { apiFetch, clearCsrfToken, streamSse } from "@/lib/api";
import { MarkdownMessage } from "@/components/MarkdownMessage";

function formatTime(dateStr) {
  if (!dateStr) return "";
  return new Date(dateStr).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatCost(usd) {
  const val = Number(usd || 0);
  if (val === 0) return "$0.00";
  if (val < 0.01) return `$${val.toFixed(5)}`;
  return `$${val.toFixed(4)}`;
}

export default function ChatPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [search, setSearch] = useState("");
  const [input, setInput] = useState("");
  const [streamingText, setStreamingText] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState("");
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [uploadingResume, setUploadingResume] = useState(false);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const me = await apiFetch("/api/auth/me");
        if (!active) return;
        setUser(me.user);
        const list = await apiFetch("/api/conversations");
        if (!active) return;
        setConversations(list.conversations || []);
      } catch (err) {
        if (err.status === 401) {
          router.push("/login");
          return;
        }
        setError(err.message || "Failed to load chat.");
      } finally {
        if (active) setLoadingList(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingText]);

  async function selectConversation(id) {
    setError("");
    setActiveId(id);
    setMobileShowChat(true);
    try {
      const data = await apiFetch(`/api/conversations/${id}`);
      setActiveConversation(data.conversation);
      setMessages(data.messages || []);
    } catch (err) {
      setError(err.message || "Failed to load conversation.");
    }
  }

  async function handleNewChat() {
    setError("");
    try {
      const data = await apiFetch("/api/conversations", { method: "POST", body: JSON.stringify({}) });
      const created = data.conversation;
      setConversations((prev) => [created, ...prev]);
      setActiveId(created._id);
      setActiveConversation(created);
      setMessages([]);
      setMobileShowChat(true);
      return created;
    } catch (err) {
      setError(err.message || "Could not create conversation.");
      return null;
    }
  }

  async function handleDeleteConversation(id, e) {
    e.stopPropagation();
    try {
      await apiFetch(`/api/conversations/${id}`, { method: "DELETE" });
      setConversations((prev) => prev.filter((c) => c._id !== id));
      if (activeId === id) {
        setActiveId(null);
        setActiveConversation(null);
        setMessages([]);
        setMobileShowChat(false);
      }
    } catch (err) {
      setError(err.message || "Could not delete conversation.");
    }
  }

  async function handleSend(e) {
    e?.preventDefault();
    const text = input.trim();
    if (!text || isStreaming) return;
    setError("");

    let targetId = activeId;
    if (!targetId) {
      const created = await handleNewChat();
      if (!created) return;
      targetId = created._id;
    }

    setInput("");
    setIsStreaming(true);
    setStreamingText("");

    try {
      await streamSse(
        `/api/conversations/${targetId}/messages`,
        { content: text },
        {
          user_message: ({ message }) => {
            setMessages((prev) => [...prev, message]);
          },
          chunk: ({ text: delta }) => {
            setStreamingText((prev) => prev + delta);
          },
          done: ({ message, conversation }) => {
            setStreamingText("");
            setMessages((prev) => [...prev, message]);
            setActiveConversation(conversation);
            setConversations((prev) => {
              const updated = prev.map((c) => (c._id === conversation._id ? { ...c, ...conversation } : c));
              return updated.sort(
                (a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt)
              );
            });
          },
          error: ({ error: streamErr }) => {
            setStreamingText("");
            setError(streamErr || "Failed to generate reply.");
          },
        }
      );
    } catch (err) {
      setStreamingText("");
      setError(err.message || "Failed to send message.");
    } finally {
      setIsStreaming(false);
    }
  }

  async function handleLogout() {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    clearCsrfToken();
    router.push("/login");
  }

  async function handleFeedback(messageId, feedbackValue) {
    if (!activeId) return;
    try {
      const data = await apiFetch(`/api/conversations/${activeId}/messages/${messageId}/feedback`, {
        method: "PATCH",
        body: JSON.stringify({ feedback: feedbackValue }),
      });
      setMessages((prev) =>
        prev.map((m) => (m._id === messageId ? { ...m, feedback: data.message.feedback } : m))
      );
    } catch (err) {
      setError(err.message || "Could not save feedback.");
    }
  }

  function handleAttachClick() {
    setError("");
    if (!user?.resumeConsentAt) {
      setShowConsentModal(true);
      return;
    }
    fileInputRef.current?.click();
  }

  async function handleAcceptConsent() {
    setError("");
    try {
      const data = await apiFetch("/api/auth/resume-consent", { method: "POST" });
      setUser(data.user);
      setShowConsentModal(false);
      fileInputRef.current?.click();
    } catch (err) {
      setError(err.message || "Could not record resume consent.");
    }
  }

  async function handleResumeSelected(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || uploadingResume || isStreaming) return;

    setError("");
    let targetId = activeId;
    if (!targetId) {
      const created = await handleNewChat();
      if (!created) return;
      targetId = created._id;
    }

    setUploadingResume(true);
    try {
      const formData = new FormData();
      formData.append("resume", file);
      const data = await apiFetch(`/api/conversations/${targetId}/resume`, {
        method: "POST",
        body: formData,
      });
      setMessages((prev) => [...prev, data.userMessage, data.assistantMessage]);
      setActiveConversation(data.conversation);
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c._id === data.conversation._id ? { ...c, ...data.conversation } : c
        );
        return updated.sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
      });
    } catch (err) {
      setError(err.message || "Resume upload failed.");
    } finally {
      setUploadingResume(false);
    }
  }

  const filteredConversations = conversations.filter((c) =>
    (c.title || "").toLowerCase().includes(search.toLowerCase())
  );

  const convTokens =
    (activeConversation?.totalInputTokens || 0) +
    (activeConversation?.totalOutputTokens || 0) +
    (activeConversation?.totalCachedTokens || 0) +
    (activeConversation?.totalThinkingTokens || 0);

  return (
    <div className="flex h-screen bg-[#0b0c0e] text-zinc-100">
      {/* Sidebar: Conversation List */}
      <aside
        className={`flex w-full flex-col border-r border-white/10 bg-[#111215] md:w-80 lg:w-96 ${
          mobileShowChat ? "hidden md:flex" : "flex"
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
          <div>
            <p className="text-sm font-medium text-white">Alumnx AI Assistant</p>
            <p className="text-xs text-zinc-400">{user ? user.name : "Loading..."}</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleNewChat}
              title="New conversation"
              className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-200 transition hover:bg-white/10"
            >
              <MessageSquarePlus className="h-4 w-4" />
            </button>
            <Link
              href="/account"
              title="Account"
              className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-200 transition hover:bg-white/10"
            >
              <UserIcon className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-200 transition hover:bg-white/10"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="border-b border-white/10 p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations"
              className="w-full rounded-xl border border-white/10 bg-black/40 py-2 pr-3 pl-9 text-xs text-white outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {loadingList ? (
            <div className="space-y-2 p-2">
              <div className="h-14 animate-pulse rounded-xl bg-white/5" />
              <div className="h-14 animate-pulse rounded-xl bg-white/5" />
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-zinc-500">
              No conversations yet. Start a new chat to ask about Alumnx programs or career advice.
            </div>
          ) : (
            filteredConversations.map((c) => {
              const isSelected = c._id === activeId;
              const tokens =
                (c.totalInputTokens || 0) +
                (c.totalOutputTokens || 0) +
                (c.totalCachedTokens || 0) +
                (c.totalThinkingTokens || 0);
              return (
                <div
                  key={c._id}
                  role="button"
                  tabIndex={0}
                  onClick={() => selectConversation(c._id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") selectConversation(c._id);
                  }}
                  className={`group mb-1 flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 transition ${
                    isSelected ? "bg-white/10" : "hover:bg-white/5"
                  }`}
                >
                  <div className="min-w-0 flex-1 pr-2">
                    <p className="truncate text-sm font-medium text-zinc-100">{c.title}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      {formatTime(c.lastMessageAt)} · {tokens} tok · {formatCost(c.totalCostUsd)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteConversation(c._id, e)}
                    aria-label="Delete conversation"
                    className="rounded p-1 text-zinc-500 opacity-0 transition hover:bg-red-500/20 hover:text-red-300 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Chat Area */}
      <main
        className={`flex flex-1 flex-col bg-[#0b0c0e] ${
          mobileShowChat ? "flex" : "hidden md:flex"
        }`}
      >
        {/* Chat Header */}
        <header className="flex items-center justify-between border-b border-white/10 bg-[#111215] px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileShowChat(false)}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 md:hidden"
              aria-label="Back to conversations"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-medium text-white">
                {activeConversation ? activeConversation.title : "Alumnx AI Assistant"}
              </h1>
              {activeConversation ? (
                <p className="text-[11px] text-zinc-400">
                  Conversation usage: {convTokens.toLocaleString()} tokens ·{" "}
                  {formatCost(activeConversation.totalCostUsd)}
                </p>
              ) : (
                <p className="text-[11px] text-zinc-400">
                  Answers grounded in the official Alumnx knowledge base
                </p>
              )}
            </div>
          </div>
          {user?.role === "admin" ? (
            <Link
              href="/admin"
              className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-zinc-200 hover:bg-white/10"
            >
              Admin Dashboard
            </Link>
          ) : null}
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-6">
          {error ? (
            <div className="mx-auto mb-4 max-w-2xl rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
              {error}
            </div>
          ) : null}

          {messages.length === 0 && !isStreaming ? (
            <div className="mx-auto flex h-full max-w-lg flex-col items-center justify-center text-center">
              <p className="text-lg font-light text-white">Ask about Alumnx AI Labs</p>
              <p className="mt-2 text-xs text-zinc-400">
                Ask about the AI FDE Accelerator, Personalised AI Mentorship, FDE Talent Hunt,
                curriculum, fees, or career guidance.
              </p>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-4">
              {messages.map((m) => {
                const isUser = m.role === "user";
                const msgTokens =
                  (m.usage?.inputTokens || 0) +
                  (m.usage?.outputTokens || 0) +
                  (m.usage?.cachedTokens || 0) +
                  (m.usage?.thinkingTokens || 0);
                return (
                  <div
                    key={m._id}
                    className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                        isUser
                          ? "bg-blue-600 text-white rounded-br-sm"
                          : "border border-white/10 bg-[#18191d] text-zinc-100 rounded-bl-sm"
                      }`}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap break-words">{m.content}</p>
                      ) : (
                        <>
                          <MarkdownMessage content={m.content} />
                          {Array.isArray(m.jobMatches) && m.jobMatches.length > 0 ? (
                            <div className="mt-3 space-y-2.5">
                              {m.jobMatches.map((job, idx) => (
                                <div
                                  key={`${job.url}-${idx}`}
                                  className="rounded-xl border border-white/10 bg-black/30 p-3"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <p className="flex items-center gap-1.5 text-sm font-medium text-white">
                                        <Briefcase className="h-3.5 w-3.5 text-blue-400" />
                                        <span>{job.title}</span>
                                      </p>
                                      <p className="text-xs text-zinc-400">
                                        {[job.company, job.location].filter(Boolean).join(" · ")}
                                      </p>
                                    </div>
                                    <span className="shrink-0 rounded-full bg-blue-500/20 px-2.5 py-0.5 text-xs font-medium text-blue-300">
                                      {job.fitScore}% fit
                                    </span>
                                  </div>
                                  {job.explanation ? (
                                    <p className="mt-2 text-xs text-zinc-200">{job.explanation}</p>
                                  ) : null}
                                  {job.mainGap ? (
                                    <p className="mt-1 text-xs text-amber-300/90">
                                      Main gap: {job.mainGap}
                                    </p>
                                  ) : null}
                                  <a
                                    href={job.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:underline"
                                  >
                                    <span>View on Alumnx Jobs</span>
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </>
                      )}
                      <div
                        className={`mt-1.5 flex flex-wrap items-center gap-2 text-[10px] ${
                          isUser ? "text-blue-100/80 justify-end" : "text-zinc-400"
                        }`}
                      >
                        <span>{formatTime(m.createdAt)}</span>
                        {!isUser && m.category ? (
                          <span className="rounded bg-white/5 px-1.5 py-0.5">{m.category}</span>
                        ) : null}
                        {!isUser && msgTokens > 0 ? (
                          <span>
                            {msgTokens} tok · {formatCost(m.usage?.estimatedCostUsd)} ·{" "}
                            {m.usage?.latencyMs || 0}ms
                          </span>
                        ) : null}
                      </div>
                      {!isUser ? (
                        <div className="mt-2 flex items-center gap-1 border-t border-white/10 pt-2">
                          <span className="mr-1 text-[10px] text-zinc-500">Rate reply:</span>
                          {[
                            { value: "happy", label: "Happy", Icon: Smile },
                            { value: "neutral", label: "Neutral", Icon: Meh },
                            { value: "not_happy", label: "Not happy", Icon: Frown },
                          ].map((item) => {
                            const selected = m.feedback === item.value;
                            return (
                              <button
                                key={item.value}
                                type="button"
                                onClick={() => handleFeedback(m._id, item.value)}
                                title={item.label}
                                aria-label={item.label}
                                className={`rounded-lg p-1.5 transition ${
                                  selected
                                    ? "bg-blue-500/20 text-blue-300"
                                    : "text-zinc-400 hover:bg-white/10 hover:text-zinc-200"
                                }`}
                              >
                                <item.Icon className="h-3.5 w-3.5" />
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}

              {isStreaming ? (
                <div className="flex justify-start">
                  <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-white/10 bg-[#18191d] px-4 py-2.5 text-sm text-zinc-100">
                    {streamingText ? (
                      <MarkdownMessage content={streamingText} />
                    ) : (
                      <div className="flex items-center gap-1.5 py-1 text-xs text-zinc-400">
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:150ms]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:300ms]" />
                      </div>
                    )}
                  </div>
                </div>
              ) : null}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="border-t border-white/10 bg-[#111215] px-4 py-3"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx"
            onChange={handleResumeSelected}
            className="hidden"
          />
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <button
              type="button"
              onClick={handleAttachClick}
              disabled={uploadingResume || isStreaming}
              title="Upload PDF or DOCX resume (max 4 MB)"
              className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-zinc-200 transition hover:bg-white/10 disabled:opacity-40"
              aria-label="Upload resume"
            >
              <Paperclip className="h-4 w-4" />
            </button>
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={
                uploadingResume
                  ? "Analyzing resume and matching jobs..."
                  : "Ask a question about Alumnx AI Labs..."
              }
              disabled={uploadingResume}
              className="max-h-36 flex-1 resize-none rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isStreaming || uploadingResume || !input.trim()}
              className="rounded-xl bg-blue-600 p-2.5 text-white transition hover:bg-blue-500 disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </main>

      {showConsentModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#161618] p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-white">
                <ShieldAlert className="h-5 w-5 text-blue-400" />
                <h2 className="text-base font-medium">Resume Processing Consent</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowConsentModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-white/10"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-zinc-300">
              Before uploading your resume, please confirm that you consent to sending the
              extracted resume text to Google Gemini to identify your skills, experience, and job
              matches.
            </p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-zinc-400">
              <li>Your file is parsed in memory and never stored on disk.</li>
              <li>Raw resume text is not logged by our server.</li>
              <li>Only PDF and DOCX files up to 4 MB are supported.</li>
            </ul>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConsentModal(false)}
                className="rounded-full border border-white/15 px-4 py-2 text-xs text-zinc-300 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAcceptConsent}
                className="rounded-full bg-white px-4 py-2 text-xs font-medium text-black hover:bg-zinc-200"
              >
                I agree, choose file
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
