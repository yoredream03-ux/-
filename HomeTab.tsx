"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Film, FolderOpen, Image as ImageIcon, Music2, FileText, Globe, Star } from "lucide-react";
import UrlDeck from "../UrlDeck";
import DownloadCard from "../DownloadCard";
import { useStore, type VaultFilter } from "../store";
import { EmptyState, ProgressBar, SectionTitle, Stat, cx } from "../ui";
import { formatBytes, formatTimeAgo, plural } from "@/lib/format";
import { storageEstimate } from "@/lib/idb";

const CATEGORIES: Array<{ label: string; filter: VaultFilter; Icon: typeof Film }> = [
  { label: "Videos", filter: "video", Icon: Film },
  { label: "Photos", filter: "image", Icon: ImageIcon },
  { label: "Music", filter: "audio", Icon: Music2 },
  { label: "Docs", filter: "document", Icon: FileText },
  { label: "Sites", filter: "website", Icon: Globe },
  { label: "Favorites", filter: "favorites", Icon: Star },
];

export default function HomeTab() {
  const { jobs, files, history, setActiveTab, setVaultFilter, setPreview } = useStore();
  const [estimate, setEstimate] = useState<{ usage: number; quota: number } | null>(null);

  useEffect(() => {
    void storageEstimate().then(setEstimate);
  }, [files.length]);

  const stats = useMemo(() => {
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    const week = Date.now() - 7 * 24 * 3600 * 1000;
    const thisWeek = files.filter((f) => f.createdAt >= week).length;
    const videos = files.filter((f) => f.kind === "video").length;
    return { total, thisWeek, videos };
  }, [files]);

  const active = jobs.filter((j) => j.status === "running" || j.status === "paused" || j.status === "queued");
  const finished = jobs.filter((j) => j.status === "complete" || j.status === "error" || j.status === "canceled");

  const quotaPct =
    estimate && estimate.quota > 0 ? Math.min(100, (estimate.usage / estimate.quota) * 100) : null;

  return (
    <div className="flex flex-col gap-7 pt-2">
      <UrlDeck tone="hero" />

      {active.length > 0 ? (
        <section>
          <SectionTitle>
            Active transfers · {active.length}
          </SectionTitle>
          <div className="flex flex-col gap-3">
            {active.map((job) => (
              <DownloadCard key={job.id} job={job} />
            ))}
          </div>
        </section>
      ) : null}

      <section>
        <SectionTitle>Quick categories</SectionTitle>
        <div className="grid grid-cols-3 gap-2.5">
          {CATEGORIES.map(({ label, filter, Icon }) => (
            <button
              key={label}
              type="button"
              className="card card-flat flex flex-col items-start gap-2 !rounded-2xl !px-3.5 !py-3 text-left transition hover:border-[var(--accent)]"
              onClick={() => {
                setVaultFilter(filter);
                setActiveTab("vault");
              }}
            >
              <Icon size={18} aria-hidden="true" style={{ color: "var(--accent)" }} />
              <span style={{ fontSize: "0.8rem", fontWeight: 600 }}>{label}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle>Your library</SectionTitle>
        <div className="stat-grid">
          <Stat label="Files" value={String(files.length)} hint={plural(stats.videos, "video", "videos")} />
          <Stat label="Stored" value={formatBytes(stats.total)} hint="in the Vault" />
          <Stat label="This week" value={String(stats.thisWeek)} hint="new items" />
        </div>

        <div className="card mt-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="section-title">Storage</span>
            <span className="job-meta">
              {estimate
                ? `${formatBytes(estimate.usage)} of ${formatBytes(estimate.quota)} used`
                : "estimating…"}
            </span>
          </div>
          <ProgressBar value={estimate?.usage ?? 0} total={estimate?.quota ?? null} indeterminate={!estimate} />
          <p className="tiny muted m-0">
            Files live in this device&apos;s private browser storage (IndexedDB) and stay available
            offline.
          </p>
        </div>
      </section>

      <section>
        <SectionTitle
          action={
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setActiveTab("me")}
            >
              History <ArrowRight size={13} />
            </button>
          }
        >
          Recent downloads
        </SectionTitle>

        {files.length === 0 ? (
          <EmptyState
            image="images/tray.jpg"
            title="Nothing saved yet"
            body="Paste a direct media link above. Completed transfers land here, in the Vault, and stay readable offline."
          />
        ) : (
          <div className="card">
            {files.slice(0, 6).map((file) => (
              <button
                key={file.id}
                type="button"
                className="row w-full cursor-pointer border-0 bg-transparent text-left"
                onClick={() => setPreview(file)}
              >
                <span className={`glyph glyph-${file.kind}`}>
                  {file.kind === "video" ? "▶" : file.kind === "audio" ? "♪" : file.kind === "image" ? "◆" : file.kind === "website" ? "🔗" : "▤"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate" style={{ fontWeight: 600, fontSize: "0.88rem" }}>
                    {file.name}
                  </span>
                  <span className="job-meta">
                    {formatBytes(file.bytes)} · {formatTimeAgo(file.createdAt)}
                  </span>
                </span>
                <ArrowRight size={15} style={{ color: "var(--ink-3)" }} />
              </button>
            ))}
          </div>
        )}
      </section>

      <section>
        <SectionTitle
          action={
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setActiveTab("me")}>
              See all
            </button>
          }
        >
          Download history
        </SectionTitle>
        <div className="card">
          {history.length === 0 ? (
            <p className="tiny muted m-0">
              No recorded transfers yet — history is written to PostgreSQL as each transfer finishes.
            </p>
          ) : (
            history.slice(0, 6).map((row) => (
              <div key={row.id} className="row">
                <span className={`glyph glyph-${row.kind}`}>
                  {row.kind === "video" ? "▶" : row.kind === "audio" ? "♪" : row.kind === "image" ? "◆" : "▤"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate" style={{ fontWeight: 600, fontSize: "0.88rem" }}>
                    {row.filename}
                  </span>
                  <span className="job-meta">
                    {formatBytes(row.bytes)} · {formatTimeAgo(Date.parse(row.createdAt))}
                  </span>
                </span>
                <span
                  className={cx(
                    "chip",
                    row.status === "complete" && "chip-success",
                    row.status === "failed" && "chip-danger",
                    row.status === "canceled" && "",
                  )}
                >
                  {row.status}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {finished.length > 0 ? (
        <section>
          <SectionTitle>Finished this session</SectionTitle>
          <div className="flex flex-col gap-3">
            {finished.slice(0, 4).map((job) => (
              <DownloadCard key={job.id} job={job} />
            ))}
          </div>
        </section>
      ) : null}

      <p className="tiny muted text-center">
        DWYC downloads only what a server openly serves. It does not bypass DRM, paywalls or private
        account restrictions.
      </p>
    </div>
  );
}
