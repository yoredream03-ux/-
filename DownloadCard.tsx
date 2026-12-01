"use client";

import React from "react";
import { Pause, Play, RotateCcw, X, FolderOpen, Check } from "lucide-react";
import { useStore } from "./store";
import { ProgressBar, cx } from "./ui";
import { formatBytes, formatPercent, formatSpeed } from "@/lib/format";
import type { Job } from "@/lib/types";

const STATUS_LABEL: Record<string, string> = {
  queued: "Queued",
  running: "Transferring",
  paused: "Paused",
  complete: "Saved",
  error: "Failed",
  canceled: "Canceled",
};

export default function DownloadCard({ job }: { job: Job }) {
  const { pause, resume, cancel, retry, dismiss, setPreview } = useStore();
  const pct = formatPercent(job.received, job.size);
  const active = job.status === "running" || job.status === "queued";
  const showBar = active || job.status === "paused";

  return (
    <article className="card job">
      <div className="job-head">
        <span className={cx("glyph", job.status === "complete" && "glyph-image")}>
          {job.status === "complete" ? <Check size={16} /> : job.kind === "video" ? "▶" : job.kind === "audio" ? "♪" : job.kind === "image" ? "◆" : "▤"}
        </span>
        <div className="min-w-0 flex-1">
          <div className="job-name">{job.filename}</div>
          <div className="job-meta">
            {job.platform ? `${job.platform} · ` : ""}
            {job.status === "complete"
              ? formatBytes(job.received)
              : job.size !== null
                ? `${formatBytes(job.received)} / ${formatBytes(job.size)}`
                : `${formatBytes(job.received)} downloaded`}
            {pct !== null ? ` · ${pct}%` : ""}
            {job.status === "running" && job.speed > 0 ? ` · ${formatSpeed(job.speed)}` : ""}
          </div>
        </div>
        <span
          className={cx(
            "chip",
            job.status === "complete" && "chip-success",
            job.status === "error" && "chip-danger",
            job.status === "paused" && "chip-warn",
            (job.status === "running" || job.status === "queued") && "chip-accent",
          )}
        >
          {STATUS_LABEL[job.status]}
        </span>
      </div>

      {showBar ? (
        <ProgressBar
          value={job.received}
          total={job.size}
          indeterminate={job.status === "running" && job.size === null}
        />
      ) : null}

      {job.status === "error" && job.error ? (
        <p className="tiny m-0" style={{ color: "var(--danger)" }}>
          {job.error}
        </p>
      ) : null}

      <div className="job-actions">
        {job.status === "running" ? (
          <>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => pause(job.id)}>
              <Pause size={14} /> Pause
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => cancel(job.id)}>
              <X size={14} /> Cancel
            </button>
          </>
        ) : null}
        {job.status === "paused" ? (
          <>
            <button type="button" className="btn btn-filled btn-sm" onClick={() => resume(job.id)}>
              <Play size={14} /> Resume
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => cancel(job.id)}>
              <X size={14} /> Cancel
            </button>
          </>
        ) : null}
        {job.status === "error" || job.status === "canceled" ? (
          <button type="button" className="btn btn-tonal btn-sm" onClick={() => retry(job.id)}>
            <RotateCcw size={14} /> Retry
          </button>
        ) : null}
        {job.status === "complete" && job.file ? (
          <button type="button" className="btn btn-tonal btn-sm" onClick={() => setPreview(job.file!)}>
            <FolderOpen size={14} /> Open in Vault
          </button>
        ) : null}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => dismiss(job.id)}>
          {job.status === "running" ? "Hide" : "Remove"}
        </button>
      </div>
    </article>
  );
}
