"use client";

import React, { useEffect, useState } from "react";
import { Copy, Download, Pencil, Share2, Star, Trash2, X } from "lucide-react";
import { useStore } from "./store";
import { Button, Sheet, cx } from "./ui";
import { formatBytes, formatDateTime } from "@/lib/format";
import { shareFile, triggerSave } from "@/lib/share";
import type { VaultFile } from "@/lib/types";

export default function PreviewModal() {
  const { preview, setPreview, fileUrl, renameFile, deleteFile, toggleFavorite, toast, folders } =
    useStore();
  const [url, setUrl] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [details, setDetails] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let revoked: string | null = null;
    setText(null);
    setError(null);
    setDetails(false);
    setRenaming(false);
    if (!preview) {
      setUrl(null);
      return;
    }
    setNameDraft(preview.name);
    let alive = true;
    fileUrl(preview)
      .then((u) => {
        if (!alive) return;
        setUrl(u);
        if (!u.startsWith("blob:")) return;
        revoked = null;
        if (preview.kind === "document" && /\.(txt|md|csv)$/i.test(preview.name)) {
          fetch(u)
            .then((r) => r.text())
            .then((t) => alive && setText(t.slice(0, 20000)))
            .catch(() => alive && setText("Could not read this text file."));
        }
      })
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : "Preview failed."));
    return () => {
      alive = false;
      void revoked;
    };
  }, [preview, fileUrl]);

  if (!preview) return null;
  const file: VaultFile = preview;
  const folder = folders.find((f) => f.id === file.folderId);

  const doShare = async () => {
    if (!url) return;
    const outcome = await shareFile(url, file.name, file.mime);
    if (outcome === "saved") toast("Sharing is not available here — saved a copy instead.", "info");
    if (outcome === "unsupported") toast("This browser blocked sharing.", "error");
  };

  return (
    <Sheet open={!!preview} onClose={() => setPreview(null)} title={details ? "File details" : "Preview"}>
      <div className="flex flex-col gap-4">
        {!details ? (
          error ? (
            <div className="notice notice-danger">{error}</div>
          ) : !url ? (
            <div className="skeleton" style={{ height: 220, borderRadius: 16 }} />
          ) : file.kind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="preview-media" src={url} alt={file.name} />
          ) : file.kind === "video" ? (
            <video className="preview-media" src={url} controls autoPlay playsInline />
          ) : file.kind === "audio" ? (
            <div className="flex flex-col items-center gap-4 py-6">
              <div className="glyph glyph-audio" style={{ width: 74, height: 74, fontSize: "1.8rem" }}>
                ♪
              </div>
              <audio src={url} controls autoPlay style={{ width: "100%" }} />
            </div>
          ) : file.mime === "application/pdf" ? (
            <iframe className="preview-frame" src={url} title={file.name} />
          ) : text !== null ? (
            <pre
              className="mono"
              style={{
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                maxHeight: "52vh",
                overflow: "auto",
                background: "var(--surface-3)",
                padding: 14,
                borderRadius: 16,
                margin: 0,
              }}
            >
              {text}
            </pre>
          ) : (
            <div className="empty" style={{ border: 0 }}>
              <div className="glyph" style={{ margin: "0 auto 10px" }}>
                {file.kind === "website" ? "🔗" : "•"}
              </div>
              <h3>{file.name}</h3>
              <p>No in-app preview for this type. Save a copy or open it in another app.</p>
            </div>
          )
        ) : (
          <dl className="m-0 flex flex-col gap-2 text-sm">
            <div className="row">
              <dt className="muted w-28 shrink-0">Name</dt>
              <dd className="m-0 font-medium" style={{ wordBreak: "break-all" }}>
                {file.name}
              </dd>
            </div>
            <div className="row">
              <dt className="muted w-28 shrink-0">Size</dt>
              <dd className="m-0 tabular">{formatBytes(file.bytes)}</dd>
            </div>
            <div className="row">
              <dt className="muted w-28 shrink-0">Type</dt>
              <dd className="m-0 mono">{file.mime}</dd>
            </div>
            <div className="row">
              <dt className="muted w-28 shrink-0">Saved</dt>
              <dd className="m-0">{formatDateTime(file.createdAt)}</dd>
            </div>
            <div className="row">
              <dt className="muted w-28 shrink-0">Folder</dt>
              <dd className="m-0">{folder ? folder.name : "Root"}</dd>
            </div>
            <div className="row">
              <dt className="muted w-28 shrink-0">Source</dt>
              <dd className="m-0 mono" style={{ wordBreak: "break-all" }}>
                {file.url}
              </dd>
            </div>
          </dl>
        )}

        {renaming ? (
          <div className="field light-field">
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              autoFocus
              onKeyDown={async (e) => {
                if (e.key === "Enter") {
                  await renameFile(file.id, nameDraft);
                  setRenaming(false);
                }
                if (e.key === "Escape") setRenaming(false);
              }}
            />
            <button
              type="button"
              className="btn btn-filled btn-sm"
              onClick={async () => {
                await renameFile(file.id, nameDraft);
                setRenaming(false);
              }}
            >
              Save
            </button>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button variant="tonal" size="sm" onClick={() => setDetails((d) => !d)}>
            {details ? "Back to preview" : "Details"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setRenaming(true);
              setDetails(false);
            }}
          >
            <Pencil size={14} /> Rename
          </Button>
          <Button variant="outline" size="sm" onClick={() => void toggleFavorite(file.id)}>
            <Star size={14} fill={file.favorite ? "currentColor" : "none"} />{" "}
            {file.favorite ? "Unfavorite" : "Favorite"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void doShare()} disabled={!url}>
            <Share2 size={14} /> Share
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (url) triggerSave(url, file.name);
            }}
            disabled={!url}
          >
            <Download size={14} /> Save copy
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(file.url)
                .then(() => toast("Source link copied.", "success"))
                .catch(() => toast("Clipboard blocked by the browser.", "error"));
            }}
          >
            <Copy size={14} /> Copy link
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={async () => {
              if (window.confirm(`Delete ${file.name} from the Vault?`)) {
                await deleteFile(file.id);
              }
            }}
          >
            <Trash2 size={14} /> Delete
          </Button>
          <button
            type="button"
            className={cx("icon-btn", "ml-auto")}
            onClick={() => setPreview(null)}
            aria-label="Close preview"
          >
            <X size={16} />
          </button>
        </div>
      </div>
    </Sheet>
  );
}
