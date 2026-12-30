"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, Bot, ChevronDown, Clock, MessageSquare, UserCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";

const PERIODS = [
  { id: "today", label: "Today" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "range", label: "Range" },
];

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function formatUsd(val) {
  const num = Number(val || 0);
  if (num === 0) return "$0.00";
  if (num < 0.01) return `$${num.toFixed(4)}`;
  return `$${num.toFixed(2)}`;
}

function CardShell({ children, className = "" }) {
  return (
    <section
      className={`rounded-3xl border border-[#2E2E33] bg-[#161618] p-5 ${className}`}
    >
      {children}
    </section>
  );
}

export default function AdminOverviewPage() {
  const router = useRouter();
  const [period, setPeriod] = useState("month");
  const [categoryPeriod, setCategoryPeriod] = useState("month");
  const [sentimentMode, setSentimentMode] = useState("human");
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [rangeStart, setRangeStart] = useState("");
  const [rangeEnd, setRangeEnd] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ period, categoryPeriod });
      if (period === "range" && rangeStart && rangeEnd) {
        params.set("start", rangeStart);
        params.set("end", rangeEnd);
      }
      const res = await apiFetch(`/api/admin/overview?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err.message || "Failed to load dashboard metrics.");
    } finally {
      setLoading(false);
    }
  }, [period, categoryPeriod, rangeStart, rangeEnd]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(calMonth.year, calMonth.month, 1);
    const daysInMonth = new Date(calMonth.year, calMonth.month + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7; // Mon=0..Sun=6
    const cells = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${calMonth.year}-${String(calMonth.month + 1).padStart(2, "0")}-${String(
        d
      ).padStart(2, "0")}`;
      cells.push({ day: d, iso });
    }
    return cells;
  }, [calMonth]);

  function handleDayClick(iso) {
    if (!rangeStart || (rangeStart && rangeEnd)) {
      setRangeStart(iso);
      setRangeEnd("");
    } else if (iso >= rangeStart) {
      setRangeEnd(iso);
      setPeriod("range");
    } else {
      setRangeStart(iso);
      setRangeEnd("");
    }
  }

  const notHappySet = useMemo(
    () => new Set(data?.calendar?.notHappyDays || []),
    [data]
  );

  const activeSentiment =
    sentimentMode === "human"
      ? data?.sentimentBreakdown?.human
      : data?.sentimentBreakdown?.ai;

  const totalSent = activeSentiment?.total || 0;
  const pctHappy = totalSent ? Math.round((activeSentiment.happy / totalSent) * 100) : 0;
  const pctNeutral = totalSent ? Math.round((activeSentiment.neutral / totalSent) * 100) : 0;
  const pctNotHappy = totalSent ? Math.round((activeSentiment.not_happy / totalSent) * 100) : 0;

  if (error) {
    return (
      <CardShell className="text-center py-12">
        <p className="text-sm text-red-400">{error}</p>
        <button
          type="button"
          onClick={loadOverview}
          className="mt-4 rounded-full bg-white px-4 py-1.5 text-xs font-medium text-black"
        >
          Retry
        </button>
      </CardShell>
    );
  }

  return (
    <div className="space-y-4">
      {/* Row 1: Cost & Queries (5) + Calendar (3) + Feedback per day (4) */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Estimated Cost & Total Queries */}
        <CardShell className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-zinc-200">Cost & Queries</h2>
              <div className="flex items-center gap-1 rounded-full bg-[#222226] p-1">
                {PERIODS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPeriod(p.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      period === p.id ? "bg-white text-black" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="mt-6 h-52 animate-pulse rounded-2xl bg-[#222226]" />
            ) : (
              <>
                <div className="mt-4 flex flex-wrap gap-8">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-3xl font-semibold text-white">
                        {formatUsd(data?.costAndQueries?.totalCostUsd)}
                      </span>
                      {data?.costAndQueries?.costChangePct !== null &&
                      data?.costAndQueries?.costChangePct !== undefined ? (
                        <span className="rounded-full bg-[#7BE8A0] px-2 py-0.5 text-[11px] font-medium text-black">
                          {data.costAndQueries.costChangePct >= 0 ? "+" : ""}
                          {data.costAndQueries.costChangePct}%
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-400">Estimated cost</p>
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-3xl font-semibold text-white">
                        {data?.costAndQueries?.totalQueries ?? 0}
                      </span>
                      {data?.costAndQueries?.queriesChangePct !== null &&
                      data?.costAndQueries?.queriesChangePct !== undefined ? (
                        <span className="rounded-full bg-[#7BE8A0] px-2 py-0.5 text-[11px] font-medium text-black">
                          {data.costAndQueries.queriesChangePct >= 0 ? "+" : ""}
                          {data.costAndQueries.queriesChangePct}%
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-400">Total queries</p>
                  </div>
                </div>

                <div className="mt-5 h-44 w-full">
                  {!data?.costAndQueries?.series?.length ? (
                    <div className="flex h-full items-center justify-center rounded-2xl bg-[#222226]/50 text-xs text-zinc-500">
                      No query activity recorded for this period.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={data.costAndQueries.series}>
                        <CartesianGrid stroke="#2E2E33" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="label" stroke="#71717a" fontSize={10} tickLine={false} />
                        <YAxis stroke="#71717a" fontSize={10} tickLine={false} width={35} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#222226",
                            border: "1px solid #2E2E33",
                            borderRadius: "12px",
                            fontSize: "12px",
                            color: "#fff",
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="costUsd"
                          name="Cost ($)"
                          stroke="#C9ADF0"
                          strokeWidth={2}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="queries"
                          name="Queries"
                          stroke="#F6D776"
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </>
            )}
          </div>
        </CardShell>

        {/* Calendar */}
        <CardShell className="lg:col-span-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() =>
                  setCalMonth((prev) => {
                    const d = new Date(prev.year, prev.month - 1, 1);
                    return { year: d.getFullYear(), month: d.getMonth() };
                  })
                }
                className="inline-flex items-center gap-1 rounded-full bg-[#222226] px-3 py-1.5 text-xs text-zinc-200 hover:bg-[#2E2E33]"
              >
                <span>
                  {new Date(calMonth.year, calMonth.month).toLocaleString("en-US", {
                    month: "long",
                    year: "numeric",
                  })}
                </span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => router.push("/admin/costs")}
                aria-label="Open cost details"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#222226] text-zinc-300 hover:text-white"
              >
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px]">
              {calendarDays.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} className="h-8" />;
                const inRange =
                  rangeStart &&
                  ((rangeEnd && cell.iso >= rangeStart && cell.iso <= rangeEnd) ||
                    cell.iso === rangeStart);
                const hasNotHappy = notHappySet.has(cell.iso);
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => handleDayClick(cell.iso)}
                    className={`relative flex h-8 flex-col items-center justify-center rounded-lg transition ${
                      inRange
                        ? "bg-[#C9ADF0] font-medium text-black"
                        : "text-zinc-300 hover:bg-[#222226]"
                    }`}
                  >
                    <span>{cell.day}</span>
                    {hasNotHappy ? (
                      <span
                        className={`mt-0.5 h-1 w-1 rounded-full ${
                          inRange ? "bg-black" : "bg-[#F6D776]"
                        }`}
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between rounded-2xl border border-[#2E2E33] bg-[#222226] px-4 py-3">
            <div>
              <p className="text-[10px] text-zinc-400">Range cost</p>
              <p className="text-xl font-semibold text-white">
                {formatUsd(data?.calendar?.rangeCostUsd)}
              </p>
            </div>
            <Clock className="h-5 w-5 text-zinc-400" />
          </div>
        </CardShell>

        {/* Feedback per day: Human Provided vs AI Evaluated */}
        <CardShell className="lg:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-zinc-200">Feedback</h2>
              <span className="text-[11px] text-zinc-400">Human vs AI</span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-[#2E2E33] bg-[#222226] p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <UserCheck className="h-3.5 w-3.5 text-[#C9ADF0]" />
                  <span>Human Provided</span>
                </div>
                <p className="mt-1 text-2xl font-semibold text-white">
                  {data?.feedbackPerDay?.humanTotal ?? 0}
                </p>
              </div>
              <div className="rounded-2xl border border-[#2E2E33] bg-[#222226] p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <Bot className="h-3.5 w-3.5 text-[#F6D776]" />
                  <span>AI Evaluated</span>
                </div>
                <p className="mt-1 text-2xl font-semibold text-white">
                  {data?.feedbackPerDay?.aiTotal ?? 0}
                </p>
              </div>
            </div>

            <div className="mt-4 h-44 w-full">
              {loading ? (
                <div className="h-full animate-pulse rounded-2xl bg-[#222226]" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.feedbackPerDay?.days || []}>
                    <XAxis dataKey="day" stroke="#71717a" fontSize={10} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#222226",
                        border: "1px solid #2E2E33",
                        borderRadius: "12px",
                        fontSize: "12px",
                        color: "#fff",
                      }}
                    />
                    <Bar dataKey="humanCount" name="Human" fill="#C9ADF0" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="aiCount" name="AI" fill="#F6D776" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </CardShell>
      </div>

      {/* Row 2: Question Categories (3) + Sentiment Bubbles (3) + IST Matrix & Top Conversations (6) */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Question Categories */}
        <CardShell className="lg:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-zinc-200">Question categories</h2>
            <select
              value={categoryPeriod}
              onChange={(e) => setCategoryPeriod(e.target.value)}
              className="rounded-full border border-[#2E2E33] bg-[#222226] px-2.5 py-1 text-[11px] text-zinc-200 outline-none"
            >
              <option value="month">Month</option>
              <option value="week">Week</option>
              <option value="today">Today</option>
              <option value="all">All</option>
            </select>
          </div>

          <div className="mt-4 space-y-2.5">
            {loading ? (
              <div className="h-44 animate-pulse rounded-2xl bg-[#222226]" />
            ) : !data?.categories?.length ? (
              <p className="py-10 text-center text-xs text-zinc-500">
                No categorized questions yet.
              </p>
            ) : (
              data.categories.slice(0, 5).map((cat) => (
                <div
                  key={cat.category}
                  className="flex items-center justify-between rounded-2xl border border-[#2E2E33] bg-[#222226] px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MessageSquare className="h-4 w-4 shrink-0 text-[#C9ADF0]" />
                    <span className="truncate text-xs text-zinc-200">{cat.category}</span>
                  </div>
                  <span className="rounded-xl border border-[#2E2E33] bg-[#161618] px-2.5 py-1 text-xs font-medium text-white">
                    {cat.count}
                  </span>
                </div>
              ))
            )}
          </div>
        </CardShell>

        {/* Sentiment Bubbles (Human / AI switch) */}
        <CardShell className="lg:col-span-3 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-zinc-200">Sentiment</h2>
            <div className="flex rounded-full bg-[#222226] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setSentimentMode("human")}
                className={`rounded-full px-2.5 py-1 transition ${
                  sentimentMode === "human" ? "bg-white text-black" : "text-zinc-400"
                }`}
              >
                Human
              </button>
              <button
                type="button"
                onClick={() => setSentimentMode("ai")}
                className={`rounded-full px-2.5 py-1 transition ${
                  sentimentMode === "ai" ? "bg-white text-black" : "text-zinc-400"
                }`}
              >
                AI
              </button>
            </div>
          </div>

          {totalSent === 0 ? (
            <div className="my-auto py-12 text-center text-xs text-zinc-500">
              No {sentimentMode === "human" ? "human-provided" : "AI-evaluated"} sentiment yet.
            </div>
          ) : (
            <div className="relative my-4 flex h-48 items-center justify-center">
              <div className="flex h-32 w-32 flex-col items-center justify-center rounded-full bg-[#C9ADF0] text-black shadow-lg">
                <span className="text-2xl font-semibold">{pctHappy}%</span>
                <span className="text-[10px]">Happy</span>
              </div>
              <div className="absolute right-4 bottom-2 flex h-24 w-24 flex-col items-center justify-center rounded-full bg-[#F6D776] text-black shadow-lg">
                <span className="text-lg font-semibold">{pctNeutral}%</span>
                <span className="text-[10px]">Neutral</span>
              </div>
              <div className="absolute top-2 right-6 flex h-16 w-16 flex-col items-center justify-center rounded-full bg-[#66DBFF] text-black shadow-lg">
                <span className="text-sm font-semibold">{pctNotHappy}%</span>
                <span className="text-[9px]">Not happy</span>
              </div>
            </div>
          )}

          <p className="text-center text-[11px] text-zinc-400">
            Total {sentimentMode === "human" ? "Human Provided" : "AI Evaluated"}: {totalSent}
          </p>
        </CardShell>

        {/* IST Activity Dot Matrix & Top Conversations */}
        <CardShell className="lg:col-span-6">
          <div className="grid gap-6 md:grid-cols-12">
            <div className="md:col-span-7">
              <h2 className="text-sm font-medium text-zinc-200">Activity by weekday & hour (IST)</h2>
              <div className="mt-4 space-y-1.5">
                {(data?.istActivityMatrix || Array.from({ length: 7 }, () => Array(24).fill(0))).map(
                  (row, rIdx) => (
                    <div key={WEEKDAYS[rIdx]} className="flex items-center gap-1.5">
                      <span className="w-7 text-[10px] text-zinc-500">{WEEKDAYS[rIdx]}</span>
                      <div className="grid flex-1 grid-cols-24 gap-1">
                        {row.map((count, cIdx) => (
                          <div
                            key={`${rIdx}-${cIdx}`}
                            title={`${WEEKDAYS[rIdx]} ${String(cIdx).padStart(2, "0")}:00 IST — ${count} messages`}
                            className="h-2.5 w-2.5 rounded-full"
                            style={{
                              backgroundColor:
                                count === 0
                                  ? "#222226"
                                  : count < 3
                                    ? "#66DBFF"
                                    : "#C9ADF0",
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  )
                )}
              </div>
              <p className="mt-3 text-[10px] text-zinc-500">
                Columns: 00:00 – 23:00 IST. No user location is collected.
              </p>
            </div>

            <div className="md:col-span-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-semibold text-white">
                    {(data?.topConversations?.overallTotalTokens || 0).toLocaleString()}
                  </p>
                  <p className="text-[11px] text-zinc-400">Total tokens across chats</p>
                </div>
                <button
                  type="button"
                  onClick={() => router.push("/admin/conversations")}
                  aria-label="View all conversations"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#222226] text-zinc-300 hover:text-white"
                >
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-2">
                {!data?.topConversations?.items?.length ? (
                  <p className="py-6 text-center text-xs text-zinc-500">No conversations yet.</p>
                ) : (
                  data.topConversations.items.map((conv) => (
                    <button
                      key={conv._id}
                      type="button"
                      onClick={() => router.push(`/admin/conversations?id=${conv._id}`)}
                      className="flex w-full items-center justify-between rounded-2xl border border-[#2E2E33] bg-[#222226] px-3 py-2 text-left transition hover:border-[#C9ADF0]"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="truncate text-xs font-medium text-white">{conv.title}</p>
                        <p className="text-[10px] text-zinc-400">{formatUsd(conv.totalCostUsd)}</p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-[#C9ADF0]">
                        {conv.totalTokens.toLocaleString()}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </CardShell>
      </div>
    </div>
  );
}
