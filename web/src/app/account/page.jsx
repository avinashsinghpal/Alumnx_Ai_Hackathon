"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, Trash2, UserX } from "lucide-react";
import { apiFetch, clearCsrfToken } from "@/lib/api";

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadMe() {
      try {
        const data = await apiFetch("/api/auth/me");
        if (active) setUser(data.user);
      } catch (err) {
        if (err.status === 401) {
          router.push("/login");
          return;
        }
        if (active) setError(err.message || "Failed to load account.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadMe();
    return () => {
      active = false;
    };
  }, [router]);

  async function handleExport() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/account/export", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to export account data.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "alumnx-account-export.json";
      a.click();
      URL.revokeObjectURL(url);
      setMessage("Account data exported.");
    } catch (err) {
      setError(err.message || "Export failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteConversations() {
    if (!window.confirm("Delete all your conversations permanently?")) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiFetch("/api/account/conversations", { method: "DELETE" });
      setMessage("All conversations deleted.");
    } catch (err) {
      setError(err.message || "Could not delete conversations.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAccount() {
    if (!window.confirm("Permanently delete your account and all data? This cannot be undone.")) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiFetch("/api/account", { method: "DELETE" });
      clearCsrfToken();
      router.push("/");
    } catch (err) {
      setError(err.message || "Could not delete account.");
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-16">
        <div className="h-64 animate-pulse rounded-2xl bg-zinc-900" />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-16 text-zinc-200">
      <Link
        href="/chat"
        className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to chat</span>
      </Link>

      <h1 className="mt-6 text-3xl font-light text-white">Account Settings</h1>
      <p className="mt-1 text-sm text-zinc-400">
        {user?.name} · {user?.email}
      </p>

      {error ? (
        <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      ) : null}
      {message ? (
        <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          {message}
        </div>
      ) : null}

      <div className="mt-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-zinc-900/70 p-5">
          <div>
            <h2 className="text-sm font-medium text-white">Export your data</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Download your profile, conversations, and messages as JSON.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-medium text-black hover:bg-zinc-200 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-zinc-900/70 p-5">
          <div>
            <h2 className="text-sm font-medium text-white">Delete all conversations</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Remove all your saved chat histories permanently.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleDeleteConversations}
            className="inline-flex items-center gap-2 rounded-full border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete Conversations</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-red-500/30 bg-red-500/5 p-5">
          <div>
            <h2 className="text-sm font-medium text-red-300">Delete account</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Permanently delete your account, conversations, and usage records.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleDeleteAccount}
            className="inline-flex items-center gap-2 rounded-full bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-500 disabled:opacity-50"
          >
            <UserX className="h-3.5 w-3.5" />
            <span>Delete Account</span>
          </button>
        </div>
      </div>
    </main>
  );
}
