"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

export default function AdminCostsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await apiFetch("/api/admin/costs");
        if (active) setData(res);
      } catch (err) {
        if (active) setError(err.message || "Failed to load cost logs.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="h-72 animate-pulse rounded-3xl bg-[#161618]" />;
  }

  if (error) {
    return (
      <div className="rounded-3xl border border-[#2E2E33] bg-[#161618] p-8 text-center text-sm text-red-400">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-[#2E2E33] bg-[#161618] p-5">
          <p className="text-xs text-zinc-400">Today&apos;s Spend (UTC)</p>
          <p className="mt-1 text-2xl font-semibold text-white">
            ${Number(data?.todaySpendUsd || 0).toFixed(5)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Daily cap:{" "}
            {data?.globalDailySpendCapUsd > 0
              ? `$${data.globalDailySpendCapUsd}`
              : "Unconfigured"}
          </p>
        </div>

        {(data?.stageBreakdown || []).map((stage) => (
          <div key={stage._id} className="rounded-3xl border border-[#2E2E33] bg-[#161618] p-5">
            <p className="text-xs capitalize text-zinc-400">
              {String(stage._id).replace("_", " ")}
            </p>
            <p className="mt-1 text-2xl font-semibold text-[#C9ADF0]">
              ${Number(stage.totalCostUsd || 0).toFixed(5)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              {stage.calls} calls · {(stage.inputTokens + stage.outputTokens).toLocaleString()} tok
            </p>
          </div>
        ))}
      </div>

      <section className="rounded-3xl border border-[#2E2E33] bg-[#161618] p-5">
        <h2 className="mb-4 text-sm font-medium text-white">Recent Model Call Logs</h2>
        {!data?.recentLogs?.length ? (
          <p className="py-10 text-center text-xs text-zinc-500">No model calls recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#2E2E33] text-zinc-400">
                <tr>
                  <th className="px-3 py-2.5">Timestamp</th>
                  <th className="px-3 py-2.5">Stage</th>
                  <th className="px-3 py-2.5">Model</th>
                  <th className="px-3 py-2.5">Input</th>
                  <th className="px-3 py-2.5">Output</th>
                  <th className="px-3 py-2.5">Cached</th>
                  <th className="px-3 py-2.5">Thinking</th>
                  <th className="px-3 py-2.5">Est. Cost</th>
                  <th className="px-3 py-2.5">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2E2E33] text-zinc-200">
                {data.recentLogs.map((log) => (
                  <tr key={log._id}>
                    <td className="px-3 py-2.5 text-zinc-400">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5">{log.stage}</td>
                    <td className="px-3 py-2.5 text-zinc-400">{log.model}</td>
                    <td className="px-3 py-2.5">{log.inputTokens}</td>
                    <td className="px-3 py-2.5">{log.outputTokens}</td>
                    <td className="px-3 py-2.5">{log.cachedTokens}</td>
                    <td className="px-3 py-2.5">{log.thinkingTokens}</td>
                    <td className="px-3 py-2.5 text-[#F6D776]">
                      ${Number(log.estimatedCostUsd || 0).toFixed(6)}
                    </td>
                    <td className="px-3 py-2.5">{log.latencyMs}ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
