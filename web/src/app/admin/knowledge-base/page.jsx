"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileUp,
  History,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { MarkdownMessage } from "@/components/MarkdownMessage";

export default function AdminKnowledgeBasePage() {
  const [data, setData] = useState(null);
  const [sections, setSections] = useState([]);
  const [auditNote, setAuditNote] = useState("");
  const [previewMode, setPreviewMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);

  const loadKb = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch("/api/admin/kb");
      setData(res);
      const activeSource = res.draft || res.published;
      setSections(activeSource?.sections || []);
      setAuditNote("");
    } catch (err) {
      setError(err.message || "Failed to load knowledge base.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadKb();
  }, [loadKb]);

  function handleAddSection() {
    setSections((prev) => [
      ...prev,
      {
        id: `section-${Date.now()}`,
        title: "New Section",
        content: "",
        sourceType: "manual",
      },
    ]);
  }

  function handleSectionChange(index, field, value) {
    setSections((prev) =>
      prev.map((s, idx) => (idx === index ? { ...s, [field]: value } : s))
    );
  }

  function handleRemoveSection(index) {
    setSections((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSaveDraft() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiFetch("/api/admin/kb/draft", {
        method: "POST",
        body: JSON.stringify({ sections, auditNote: auditNote || "Manual draft update" }),
      });
      setMessage("Draft saved. Preview and publish when ready.");
      await loadKb();
    } catch (err) {
      setError(err.message || "Failed to save draft.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiFetch("/api/admin/kb/publish", {
        method: "POST",
        body: JSON.stringify({ auditNote: auditNote || "Published draft" }),
      });
      setMessage("Knowledge base published and live for chat.");
      await loadKb();
    } catch (err) {
      setError(err.message || "Failed to publish draft.");
    } finally {
      setBusy(false);
    }
  }

  async function handleImportOfficial() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiFetch("/api/admin/kb/import-official", { method: "POST" });
      setMessage("Imported official kb/alumnx.md into draft.");
      await loadKb();
    } catch (err) {
      setError(err.message || "Failed to import official source.");
    } finally {
      setBusy(false);
    }
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setBusy(true);
    setError("");
    setMessage("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await apiFetch("/api/admin/kb/upload", {
        method: "POST",
        body: formData,
      });
      setMessage(res.warning || "Uploaded document to draft.");
      await loadKb();
    } catch (err) {
      setError(err.message || "Failed to upload document.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRollback(versionNumber) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiFetch(`/api/admin/kb/rollback/${versionNumber}`, { method: "POST" });
      setMessage(`Rolled back live knowledge base to version ${versionNumber}.`);
      await loadKb();
    } catch (err) {
      setError(err.message || "Rollback failed.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <div className="h-96 animate-pulse rounded-3xl bg-[#161618]" />;
  }

  const combinedMarkdown = sections.map((s) => `## ${s.title}\n\n${s.content}`).join("\n\n");

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-3xl border border-[#F6D776]/30 bg-[#F6D776]/10 px-5 py-4 text-xs text-[#F6D776]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          {data?.contradictionWarning ||
            "Always check new or edited text for contradictions with the official Alumnx knowledge base (kb/alumnx.md) before publishing."}
        </p>
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      ) : null}

      {message ? (
        <div className="flex items-center gap-2 rounded-2xl border border-[#7BE8A0]/30 bg-[#7BE8A0]/10 px-4 py-3 text-xs text-[#7BE8A0]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Editor / Preview */}
        <section className="rounded-3xl border border-[#2E2E33] bg-[#161618] p-5 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E2E33] pb-4">
            <div>
              <h1 className="text-base font-medium text-white">
                Knowledge Base Editor{" "}
                <span className="ml-2 rounded-full bg-[#222226] px-2.5 py-0.5 text-[11px] text-[#C9ADF0]">
                  {data?.draft ? `Draft v${data.draft.versionNumber}` : `Published v${data?.published?.versionNumber || 1}`}
                </span>
              </h1>
              <p className="text-xs text-zinc-400">
                Changes stay in draft until you preview and publish.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#2E2E33] bg-[#222226] px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
              >
                <FileUp className="h-3.5 w-3.5" />
                <span>Upload File</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleImportOfficial}
                className="rounded-full border border-[#2E2E33] bg-[#222226] px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
              >
                Import Official kb/alumnx.md
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#2E2E33] bg-[#222226] px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{previewMode ? "Edit" : "Preview"}</span>
              </button>
            </div>
          </div>

          {previewMode ? (
            <div className="mt-4 max-h-[540px] overflow-y-auto rounded-2xl border border-[#2E2E33] bg-[#222226] p-5">
              <MarkdownMessage content={combinedMarkdown} />
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {sections.map((sec, idx) => (
                <div
                  key={sec.id || idx}
                  className="rounded-2xl border border-[#2E2E33] bg-[#222226] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) => handleSectionChange(idx, "title", e.target.value)}
                      placeholder="Section title"
                      className="flex-1 rounded-xl border border-[#2E2E33] bg-[#161618] px-3 py-1.5 text-xs font-medium text-white outline-none focus:border-[#C9ADF0]"
                    />
                    <span className="rounded-full bg-[#161618] px-2 py-0.5 text-[10px] text-zinc-400">
                      {sec.sourceType}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSection(idx)}
                      aria-label="Remove section"
                      className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/20 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={6}
                    value={sec.content}
                    onChange={(e) => handleSectionChange(idx, "content", e.target.value)}
                    placeholder="Section Markdown content..."
                    className="mt-3 w-full rounded-xl border border-[#2E2E33] bg-[#161618] p-3 text-xs text-zinc-200 outline-none focus:border-[#C9ADF0]"
                  />
                </div>
              ))}

              <button
                type="button"
                onClick={handleAddSection}
                className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[#2E2E33] px-4 py-2 text-xs text-zinc-300 hover:border-[#C9ADF0]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Section</span>
              </button>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#2E2E33] pt-4">
            <input
              type="text"
              value={auditNote}
              onChange={(e) => setAuditNote(e.target.value)}
              placeholder="Audit note (e.g. Updated FDE Talent Hunt dates)"
              className="min-w-[240px] flex-1 rounded-full border border-[#2E2E33] bg-[#222226] px-4 py-2 text-xs text-white outline-none focus:border-[#C9ADF0]"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#2E2E33] bg-[#222226] px-4 py-2 text-xs font-medium text-white hover:border-zinc-500 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save Draft</span>
              </button>
              <button
                type="button"
                disabled={busy || !data?.draft}
                onClick={handlePublish}
                className="rounded-full bg-[#C9ADF0] px-5 py-2 text-xs font-semibold text-black hover:opacity-90 disabled:opacity-40"
              >
                Publish Draft
              </button>
            </div>
          </div>
        </section>

        {/* Version History & Audit Log */}
        <section className="rounded-3xl border border-[#2E2E33] bg-[#161618] p-5 lg:col-span-4">
          <div className="flex items-center gap-2 border-b border-[#2E2E33] pb-4">
            <History className="h-4 w-4 text-[#C9ADF0]" />
            <h2 className="text-sm font-medium text-white">Version History & Audit Log</h2>
          </div>

          <div className="mt-4 max-h-[600px] space-y-2.5 overflow-y-auto pr-1">
            {(data?.versions || []).map((v) => (
              <div
                key={v._id || v.versionNumber}
                className="rounded-2xl border border-[#2E2E33] bg-[#222226] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-white">Version {v.versionNumber}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      v.status === "published"
                        ? "bg-[#7BE8A0] text-black"
                        : v.status === "draft"
                          ? "bg-[#F6D776] text-black"
                          : "bg-[#161618] text-zinc-400"
                    }`}
                  >
                    {v.status}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-zinc-300">
                  {v.auditNote || "No audit note"}
                </p>
                <p className="mt-1 text-[10px] text-zinc-500">
                  {new Date(v.publishedAt || v.updatedAt || v.createdAt).toLocaleString()}
                  {v.publishedBy?.name ? ` · by ${v.publishedBy.name}` : ""}
                </p>
                {v.status === "archived" ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRollback(v.versionNumber)}
                    className="mt-2.5 inline-flex items-center gap-1 rounded-full border border-[#2E2E33] bg-[#161618] px-3 py-1 text-[11px] text-[#C9ADF0] hover:border-[#C9ADF0]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Rollback to v{v.versionNumber}</span>
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
