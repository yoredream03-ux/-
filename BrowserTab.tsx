"use client";

import React, { useMemo, useState } from "react";
import { ExternalLink, Globe, ShieldCheck, Sparkles } from "lucide-react";
import UrlDeck from "../UrlDeck";
import { useStore } from "../store";
import { Chip, SectionTitle } from "../ui";
import { formatBytes } from "@/lib/format";

export default function BrowserTab() {
  const { platforms, history, resolveUrl, startDownload, toast } = useStore();
  const [seed, setSeed] = useState<{ url: string; n: number } | null>(null);
  const [busyUrl, setBusyUrl] = useState<string | null>(null);

  const recent = useMemo(() => {
    const seen = new Set<string>();
    const out: typeof history = [];
    for (const row of history) {
      if (seen.has(row.url)) continue;
      seen.add(row.url);
      out.push(row);
    }
    return out.slice(0, 8);
  }, [history]);

  const supported = platforms.filter((p) => p.policy !== "unsupported");
  const refused = platforms.filter((p) => p.policy === "unsupported");

  const openExternally = (url: string) => {
    if (!/^https?:\/\//i.test(url)) return;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const downloadAgain = async (url: string) => {
    setBusyUrl(url);
    const res = await resolveUrl(url);
    setBusyUrl(null);
    if (!res.ok) return toast(res.error ?? "Could not read that link.", "error");
    if (!res.supported) return toast(res.message ?? "That platform does not permit downloading.", "error");
    if (!res.media) return toast(res.message ?? "No file at that link.", "info");
    await startDownload({
      url: res.media.url,
      filename: res.media.filename,
      mime: res.media.mime,
      kind: res.media.kind,
      platform: res.platform?.name,
    });
  };

  return (
    <div className="flex flex-col gap-7 pt-2">
      <UrlDeck tone="panel" seed={seed} />

      <section>
        <SectionTitle>Browser</SectionTitle>
        <div className="card flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <Globe size={18} style={{ color: "var(--accent)", marginTop: 2 }} />
            <p className="m-0 tiny muted">
              The Browser tab opens links in a normal new tab and checks them server-side before any
              transfer starts. DWYC never injects scripts into third-party sites and never reads your
              browsing history — only links you paste are looked at.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck size={18} style={{ color: "var(--success)", marginTop: 2 }} />
            <p className="m-0 tiny muted">
              Private/loopback addresses are blocked, filenames are sanitised against path traversal,
              and transfers run over HTTPS wherever the source supports it.
            </p>
          </div>
        </div>
      </section>

      <section>
        <SectionTitle>Paste from history</SectionTitle>
        {recent.length === 0 ? (
          <div className="card">
            <p className="m-0 tiny muted">
              No links yet. Anything you download is recorded here so you can re-check or re-download
              it with one tap.
            </p>
          </div>
        ) : (
          <div className="card">
            {recent.map((row) => (
              <div key={row.id} className="row">
                <span className={`glyph glyph-${row.kind}`}>
                  {row.kind === "video" ? "▶" : row.kind === "audio" ? "♪" : row.kind === "image" ? "◆" : "▤"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate" style={{ fontWeight: 600, fontSize: "0.86rem" }}>
                    {row.filename}
                  </span>
                  <span className="job-meta block truncate">{row.url}</span>
                </span>
                <span className="flex gap-1.5">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setSeed({ url: row.url, n: Date.now() })}
                  >
                    <Sparkles size={13} /> Check
                  </button>
                  <button
                    type="button"
                    className="btn btn-tonal btn-sm"
                    disabled={busyUrl === row.url}
                    onClick={() => void downloadAgain(row.url)}
                  >
                    {busyUrl === row.url ? "…" : `Re-download ${formatBytes(row.bytes)}`}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => openExternally(row.url)}
                    aria-label="Open in a new tab"
                    title="Open in a new tab"
                  >
                    <ExternalLink size={14} />
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <SectionTitle>Integration status</SectionTitle>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {supported.map((p) => (
            <div key={p.id} className="platform-card">
              <div className="platform-name">
                {p.name}
                <Chip tone={p.policy === "direct" ? "success" : "accent"}>
                  {p.policy === "direct" ? "Direct" : "Official API"}
                </Chip>
              </div>
              <p className="tiny muted m-0">{p.summary}</p>
            </div>
          ))}
          {refused.map((p) => (
            <div key={p.id} className="platform-card">
              <div className="platform-name">
                {p.name}
                <Chip tone="danger">Not permitted</Chip>
              </div>
              <p className="tiny muted m-0">{p.summary}</p>
              {p.alternative ? (
                <p className="tiny m-0" style={{ color: "var(--warn)" }}>
                  Instead: {p.alternative}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
