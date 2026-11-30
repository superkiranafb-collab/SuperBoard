"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2, ExternalLink, Upload, FileText, Loader2 } from "lucide-react";
import { Card } from "@/components/ui";

type Doc = {
  key: string;
  size: number;
  contentType: string;
  lastModified: number | null;
  url: string;
};

function prettySize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DocumentsPanel() {
  const [files, setFiles] = useState<Doc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function load() {
    try {
      const res = await fetch("/api/documents");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load documents");
      setFiles(data.files);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load documents");
      setFiles([]);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError("File is larger than 4 MB");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/documents", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove(key: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/documents/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Delete failed");
      }
      setFiles((prev) => (prev ?? []).filter((f) => f.key !== key));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="xl:col-span-2 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
        <div>
          <h2 className="font-bold text-ink-900">Documents</h2>
          <p className="text-xs text-ink-500">
            Neon Object Storage · private <code>uploads</code> bucket, branch-scoped
          </p>
        </div>
        <label
          className={`inline-flex items-center gap-2 h-10 rounded-xl bg-brand-black text-white text-[12px] font-bold px-4 cursor-pointer hover:bg-ink-800 transition ${
            busy ? "opacity-60 pointer-events-none" : ""
          }`}
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
          Upload
          <input ref={inputRef} type="file" className="hidden" onChange={onPick} />
        </label>
      </div>
      <p className="text-[10.5px] text-ink-400 mb-4">PDF, images, CSV, invoices — up to 4 MB each.</p>

      {error && <p className="text-[12px] text-red-600 font-semibold mb-3">{error}</p>}

      {files === null ? (
        <p className="text-[12px] text-ink-500 animate-pulse py-6 text-center">Loading documents…</p>
      ) : files.length === 0 ? (
        <p className="text-[12px] text-ink-500 py-6 text-center">
          Nothing uploaded yet. Company invoices, GST certificates or bank documents fit right in.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {files.map((f) => (
            <li key={f.key} className="flex items-center gap-3 py-2.5">
              <FileText size={17} className="text-ink-400 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] font-bold text-ink-900 truncate">
                  {f.key.replace(/^docs\/\d+-/, "")}
                </span>
                <span className="block text-[10.5px] text-ink-500">
                  {prettySize(f.size)}
                  {f.lastModified ? ` · ${new Date(f.lastModified).toLocaleDateString("en-IN")}` : ""}
                </span>
              </span>
              <a
                href={f.url}
                target="_blank"
                rel="noreferrer"
                aria-label="Open document"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-400 hover:bg-canvas hover:text-ink-900 transition"
              >
                <ExternalLink size={15} />
              </a>
              <button
                onClick={() => remove(f.key)}
                aria-label="Delete document"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-400 hover:bg-pastel-red hover:text-pastel-red-ink transition"
              >
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
