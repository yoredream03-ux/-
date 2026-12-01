"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDownUp,
  Check,
  FolderPlus,
  Grid2x2,
  List,
  Pencil,
  Search,
  Share2,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useStore, type VaultFilter } from "../store";
import { Button, Chip, EmptyState, ProgressBar, SectionTitle, cx } from "../ui";
import { formatBytes, formatTimeAgo } from "@/lib/format";
import { storageEstimate } from "@/lib/idb";
import { shareFile } from "@/lib/share";
import type { VaultFile } from "@/lib/types";

const FILTERS: Array<{ id: VaultFilter; label: string }> = [
  { id: "all", label: "All downloads" },
  { id: "video", label: "Videos" },
  { id: "image", label: "Photos" },
  { id: "audio", label: "Music" },
  { id: "document", label: "Documents" },
  { id: "website", label: "Websites" },
  { id: "favorites", label: "Favorites" },
];

function Thumb({ file }: { file: VaultFile }) {
  const { fileUrl } = useStore();
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (file.kind !== "image") return;
    let alive = true;
    fileUrl(file)
      .then((u) => alive && setSrc(u))
      .catch(() => alive && setSrc(null));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file.id, file.objectUrl]);

  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" />;
  }
  return (
    <span style={{ fontSize: "1.5rem" }}>
      {file.kind === "video" ? "▶" : file.kind === "audio" ? "♪" : file.kind === "image" ? "◆" : file.kind === "website" ? "🔗" : "▤"}
    </span>
  );
}

export default function VaultTab() {
  const {
    files,
    folders,
    vaultFilter,
    setVaultFilter,
    setPreview,
    renameFile,
    deleteFile,
    toggleFavorite,
    moveFile,
    createFolder,
    removeFolder,
    clearVault,
    fileUrl,
    toast,
  } = useStore();

  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"date" | "name" | "size">("date");
  const [desc, setDesc] = useState(true);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openFolder, setOpenFolder] = useState<string | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [folderDraft, setFolderDraft] = useState("");
  const [moveOpen, setMoveOpen] = useState(false);
  const [estimate, setEstimate] = useState<{ usage: number; quota: number } | null>(null);

  useEffect(() => {
    void storageEstimate().then(setEstimate);
  }, [files.length]);

  const list = useMemo(() => {
    let out = files.slice();
    if (vaultFilter === "favorites") out = out.filter((f) => f.favorite);
    else if (vaultFilter !== "all") out = out.filter((f) => f.kind === vaultFilter);
    if (openFolder) out = out.filter((f) => f.folderId === openFolder);

    const q = query.trim().toLowerCase();
    if (q) {
      out = out.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.sourceHost.toLowerCase().includes(q) ||
          f.url.toLowerCase().includes(q),
      );
    }

    out.sort((a, b) => {
      let cmp = 0;
      if (sort === "name") cmp = a.name.localeCompare(b.name);
      else if (sort === "size") cmp = a.bytes - b.bytes;
      else cmp = a.createdAt - b.createdAt;
      return desc ? -cmp : cmp;
    });
    return out;
  }, [files, vaultFilter, openFolder, query, sort, desc]);

  const totalBytes = list.reduce((s, f) => s + f.bytes, 0);
  const selectedFiles = files.filter((f) => selected.has(f.id));

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exitSelect = () => {
    setSelecting(false);
    setSelected(new Set());
    setMoveOpen(false);
  };

  const bulkShare = async () => {
    let shared = 0;
    for (const f of selectedFiles) {
      try {
        const u = await fileUrl(f);
        const outcome = await shareFile(u, f.name, f.mime);
        if (outcome === "canceled") break;
        if (outcome === "shared") shared += 1;
      } catch {
        /* skip file */
      }
    }
    toast(shared > 0 ? `Shared ${shared} file(s).` : "Sharing is unavailable in this browser.", shared > 0 ? "success" : "info");
  };

  const bulkDelete = async () => {
    if (!window.confirm(`Delete ${selected.size} file(s) from the Vault?`)) return;
    for (const id of selected) await deleteFile(id);
    exitSelect();
  };

  const quotaPct = estimate && estimate.quota > 0 ? (estimate.usage / estimate.quota) * 100 : null;

  return (
    <div className="flex flex-col gap-6 pt-2">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="section-title">Vault</span>
          <h1 className="m-0" style={{ fontSize: "1.6rem", fontWeight: 700 }}>
            {files.length} files · {formatBytes(files.reduce((s, f) => s + f.bytes, 0))}
          </h1>
          <p className="tiny muted m-0">Offline file manager — works with no connection.</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={selecting ? "filled" : "outline"}
            size="sm"
            onClick={() => (selecting ? exitSelect() : setSelecting(true))}
          >
            {selecting ? "Done" : "Select"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setNewFolderOpen(true)}>
            <FolderPlus size={14} /> Folder
          </Button>
        </div>
      </header>

      {/* categories */}
      <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
        {FILTERS.map((f) => (
          <Chip key={f.id} active={vaultFilter === f.id} onClick={() => setVaultFilter(f.id)}>
            {f.label}
          </Chip>
        ))}
      </div>

      {/* folders */}
      <div className="flex flex-wrap items-center gap-2">
        <Chip active={openFolder === null} onClick={() => setOpenFolder(null)}>
          Root
        </Chip>
        {folders.map((folder) => (
          <span key={folder.id} className="inline-flex items-center gap-1">
            <Chip active={openFolder === folder.id} onClick={() => setOpenFolder(folder.id)}>
              📁 {folder.name}
            </Chip>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 28, height: 28 }}
              onClick={() => {
                if (window.confirm(`Remove folder “${folder.name}”? Files return to Root.`)) {
                  void removeFolder(folder.id);
                  if (openFolder === folder.id) setOpenFolder(null);
                }
              }}
              aria-label={`Delete folder ${folder.name}`}
            >
              <X size={13} />
            </button>
          </span>
        ))}
      </div>

      {/* toolbar */}
      <div className="flex flex-wrap gap-2">
        <label className="field light-field" style={{ flex: "1 1 200px" }}>
          <Search size={15} style={{ opacity: 0.6 }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, host or link"
            aria-label="Search files"
            style={{ padding: "10px 0" }}
          />
          {query ? (
            <button type="button" className="icon-btn" onClick={() => setQuery("")} aria-label="Clear search">
              <X size={14} />
            </button>
          ) : null}
        </label>

        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => {
            if (sort === "date" && desc) setDesc(false);
            else if (sort === "date") {
              setSort("name");
              setDesc(true);
            } else if (sort === "name") {
              setDesc(false);
            } else {
              setSort("date");
              setDesc(true);
            }
          }}
          title="Toggle sort"
        >
          <ArrowDownUp size={13} />
          {sort === "date" ? (desc ? "Newest" : "Oldest") : sort === "name" ? (desc ? "Z→A" : "A→Z") : desc ? "Big" : "Small"}
        </button>

        <div className="seg">
          <button type="button" className={cx(view === "grid" && "on")} onClick={() => setView("grid")} aria-label="Grid view">
            <Grid2x2 size={14} />
          </button>
          <button type="button" className={cx(view === "list" && "on")} onClick={() => setView("list")} aria-label="List view">
            <List size={14} />
          </button>
        </div>
      </div>

      <p className="job-meta m-0">
        {list.length} shown · {formatBytes(totalBytes)}
        {vaultFilter !== "all" ? ` · filtered` : ""}
        {openFolder ? ` · in folder` : ""}
      </p>

      {/* files */}
      {list.length === 0 ? (
        <EmptyState
          image="images/tray.jpg"
          title={query ? "No matches" : "This shelf is empty"}
          body={
            query
              ? "Nothing in the Vault matches that search."
              : "Downloads you complete appear here automatically. Everything stays on this device and opens without a network."
          }
        />
      ) : view === "grid" ? (
        <div className="file-grid">
          {list.map((file) => (
            <button
              key={file.id}
              type="button"
              className="file-card"
              onClick={() => (selecting ? toggleSelect(file.id) : setPreview(file))}
            >
              <span className="file-thumb">
                <Thumb file={file} />
              </span>
              {file.favorite ? <span className="fav-badge">★</span> : null}
              {selecting ? (
                <span className={cx("file-check", selected.has(file.id) && "on")}>
                  <Check size={13} />
                </span>
              ) : null}
              <span className="file-body">
                <span className="file-name">{file.name}</span>
                <span className="file-meta">
                  {formatBytes(file.bytes)} · {formatTimeAgo(file.createdAt)}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="card">
          {list.map((file) => (
            <div
              key={file.id}
              className="row cursor-pointer"
              onClick={() => (selecting ? toggleSelect(file.id) : setPreview(file))}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  selecting ? toggleSelect(file.id) : setPreview(file);
                }
              }}
            >
              <span className={cx("file-check", selected.has(file.id) && "on")} style={{ position: "static" }}>
                {selecting ? <Check size={13} /> : null}
              </span>
              <span className={`glyph glyph-${file.kind}`}>
                {file.kind === "video" ? "▶" : file.kind === "audio" ? "♪" : file.kind === "image" ? "◆" : file.kind === "website" ? "🔗" : "▤"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate" style={{ fontWeight: 600, fontSize: "0.88rem" }}>
                  {file.favorite ? "★ " : ""}
                  {file.name}
                </span>
                <span className="job-meta">
                  {formatBytes(file.bytes)} · {formatTimeAgo(file.createdAt)} · {file.sourceHost}
                </span>
              </span>
              {!selecting ? (
                <span className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => void toggleFavorite(file.id)}
                    aria-label="Favorite"
                  >
                    <Star size={14} fill={file.favorite ? "currentColor" : "none"} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => {
                      const next = window.prompt("Rename file", file.name);
                      if (next) void renameFile(file.id, next);
                    }}
                    aria-label="Rename"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => {
                      void (async () => {
                        try {
                          const u = await fileUrl(file);
                          await shareFile(u, file.name, file.mime);
                        } catch {
                          toast("Could not share this file.", "error");
                        }
                      })();
                    }}
                    aria-label="Share"
                  >
                    <Share2 size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => {
                      if (window.confirm(`Delete ${file.name}?`)) void deleteFile(file.id);
                    }}
                    aria-label="Delete"
                  >
                    <Trash2 size={14} />
                  </button>
                </span>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {/* bulk action bar */}
      {selecting && selected.size > 0 ? (
        <div className="card sticky bottom-24 flex flex-wrap items-center gap-2" style={{ zIndex: 35 }}>
          <span className="job-meta">{selected.size} selected · {formatBytes(selectedFiles.reduce((s, f) => s + f.bytes, 0))}</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => void bulkShare()}>
              <Share2 size={13} /> Share
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void (async () => {
                  for (const f of selectedFiles) await toggleFavorite(f.id);
                  toast("Favorites updated.", "success");
                })();
              }}
            >
              <Star size={13} /> Favorite
            </Button>
            <Button size="sm" variant="tonal" onClick={() => setMoveOpen(true)}>
              Move
            </Button>
            <Button size="sm" variant="danger" onClick={() => void bulkDelete()}>
              <Trash2 size={13} /> Delete
            </Button>
          </div>
        </div>
      ) : null}

      {/* storage */}
      <section>
        <SectionTitle>Storage</SectionTitle>
        <div className="card flex flex-col gap-2">
          <div className="flex justify-between">
            <span className="job-meta">
              {estimate ? `${formatBytes(estimate.usage)} used` : "calculating…"}
            </span>
            <span className="job-meta">
              {quotaPct !== null ? `${quotaPct.toFixed(1)}% of quota` : ""}
            </span>
          </div>
          <ProgressBar value={estimate?.usage ?? 0} total={estimate?.quota ?? null} indeterminate={!estimate} />
          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                if (window.confirm("Delete every file in the Vault? This cannot be undone.")) {
                  void clearVault();
                }
              }}
              disabled={files.length === 0}
            >
              <Trash2 size={13} /> Clear Vault
            </Button>
            <span className="tiny muted self-center">
              Clearing frees space in this app&apos;s private storage only.
            </span>
          </div>
        </div>
      </section>

      {/* new folder sheet */}
      {newFolderOpen ? (
        <div className="sheet-backdrop" onClick={() => setNewFolderOpen(false)} role="presentation">
          <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-grip" />
            <div className="sheet-head">
              <h3>New folder</h3>
              <button type="button" className="icon-btn" onClick={() => setNewFolderOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <div className="sheet-body">
              <div className="field light-field">
                <input
                  value={folderDraft}
                  onChange={(e) => setFolderDraft(e.target.value)}
                  placeholder="Folder name"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && folderDraft.trim()) {
                      void createFolder(folderDraft.trim());
                      setFolderDraft("");
                      setNewFolderOpen(false);
                    }
                  }}
                />
              </div>
              <Button
                variant="filled"
                onClick={() => {
                  void createFolder(folderDraft.trim());
                  setFolderDraft("");
                  setNewFolderOpen(false);
                }}
              >
                Create folder
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* move sheet */}
      {moveOpen ? (
        <div className="sheet-backdrop" onClick={() => setMoveOpen(false)} role="presentation">
          <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-grip" />
            <div className="sheet-head">
              <h3>Move {selected.size} file(s)</h3>
              <button type="button" className="icon-btn" onClick={() => setMoveOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <div className="sheet-body">
              <div className="flex flex-wrap gap-2">
                <Chip
                  onClick={() => {
                    void (async () => {
                      for (const id of selected) await moveFile(id, null);
                      toast("Moved to Root.", "success");
                      setMoveOpen(false);
                      exitSelect();
                    })();
                  }}
                >
                  Root
                </Chip>
                {folders.map((f) => (
                  <Chip
                    key={f.id}
                    onClick={() => {
                      void (async () => {
                        for (const id of selected) await moveFile(id, f.id);
                        toast(`Moved to ${f.name}.`, "success");
                        setMoveOpen(false);
                        exitSelect();
                      })();
                    }}
                  >
                    📁 {f.name}
                  </Chip>
                ))}
              </div>
              <p className="tiny muted m-0">
                Tip: create a folder first with the Folder button if you need a new destination.
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
