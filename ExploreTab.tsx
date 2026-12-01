"use client";

import React, { useState } from "react";
import { ArrowDownToLine, BookOpen, Loader2 } from "lucide-react";
import { useStore } from "../store";
import { Chip, SectionTitle } from "../ui";
import type { MediaKind } from "@/lib/types";

interface Sample {
  url: string;
  title: string;
  kind: MediaKind;
  mime: string;
  filename: string;
}

/** Real, publicly served files used to exercise the engine end-to-end. */
const SAMPLES: Sample[] = [
  {
    url: "https://www.w3schools.com/html/mov_bbb.mp4",
    title: "Sample MP4 (Big Buck Bunny clip, 788 KB)",
    kind: "video",
    mime: "video/mp4",
    filename: "big_buck_bunny.mp4",
  },
  {
    url: "https://raw.githubusercontent.com/mdn/interactive-examples/main/live-examples/media/cc0-videos/flower.mp4",
    title: "Sample MP4 (flower, 1.1 MB)",
    kind: "video",
    mime: "video/mp4",
    filename: "flower.mp4",
  },
  {
    url: "https://www.w3schools.com/html/horse.mp3",
    title: "Sample MP3 (3 s, 28 KB)",
    kind: "audio",
    mime: "audio/mpeg",
    filename: "horse.mp3",
  },
  {
    url: "https://picsum.photos/900/600",
    title: "Sample JPEG image",
    kind: "image",
    mime: "image/jpeg",
    filename: "sample_photo.jpg",
  },
  {
    url: "https://mozilla.github.io/pdf.js/web/compressed.tracemonkey-pldi-09.pdf",
    title: "Sample PDF (PLDI paper, 1 MB)",
    kind: "document",
    mime: "application/pdf",
    filename: "compressed.tracemonkey.pdf",
  },
];

export default function ExploreTab() {
  const { platforms, startDownload } = useStore();
  const [running, setRunning] = useState<string | null>(null);

  const grab = async (sample: Sample) => {
    setRunning(sample.url);
    try {
      await startDownload({
        url: sample.url,
        filename: sample.filename,
        mime: sample.mime,
        kind: sample.kind,
        platform: "Direct link",
      });
    } finally {
      setRunning(null);
    }
  };

  const toneFor = (policy: string) =>
    policy === "direct" ? "success" : policy === "official-api" ? "accent" : "danger";
  const labelFor = (policy: string) =>
    policy === "direct" ? "Supported" : policy === "official-api" ? "Official API only" : "Not permitted";

  return (
    <div className="flex flex-col gap-7 pt-2">
      <section>
        <div className="deck">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="deck-bg" src="images/deck.jpg" alt="" aria-hidden="true" />
          <span className="deck-label">Explore · integrations</span>
          <h1>
            Eleven platforms.<br />
            <em>Honest limits.</em>
          </h1>
          <p className="m-0" style={{ color: "rgba(240,236,228,0.72)", fontSize: "0.88rem", maxWidth: "52ch" }}>
            Direct file links download today. For social platforms DWYC uses, or points you to, the
            provider&apos;s own authorised API — and refuses the rest instead of pretending.
          </p>
          <div className="readout">
            <span>
              <span className="k">Direct links</span>
              <b>works</b>
            </span>
            <span>
              <span className="k">Social platforms</span>
              <b>official API only</b>
            </span>
            <span>
              <span className="k">DRM / paywalls</span>
              <b>never touched</b>
            </span>
          </div>
        </div>
      </section>

      <section>
        <SectionTitle>Test the engine</SectionTitle>
        <div className="card flex flex-col gap-2.5">
          <p className="m-0 tiny muted">
            These are real public files. Every button performs an actual HTTP transfer with live byte
            counts — progress you see is measured, never simulated.
          </p>
          {SAMPLES.map((s) => (
            <div key={s.url} className="row">
              <span className={`glyph glyph-${s.kind}`}>
                {s.kind === "video" ? "▶" : s.kind === "audio" ? "♪" : s.kind === "image" ? "◆" : "▤"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate" style={{ fontWeight: 600, fontSize: "0.88rem" }}>
                  {s.title}
                </span>
                <span className="job-meta block truncate">{s.url}</span>
              </span>
              <button
                type="button"
                className="btn btn-tonal btn-sm"
                disabled={running === s.url}
                onClick={() => void grab(s)}
              >
                {running === s.url ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <ArrowDownToLine size={13} />
                )}
                {running === s.url ? "Starting" : "Download"}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle>Supported &amp; unsupported platforms</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          {platforms.map((p) => (
            <article key={p.id} className="platform-card">
              <div className="platform-name">
                {p.name}
                <Chip tone={toneFor(p.policy)}>{labelFor(p.policy)}</Chip>
              </div>
              <p className="tiny muted m-0">{p.summary}</p>
              {p.alternative ? (
                <p className="tiny m-0" style={{ color: "var(--warn)" }}>
                  <strong>Authorised alternative:</strong> {p.alternative}
                </p>
              ) : null}
              {p.docsUrl ? (
                <a
                  href={p.docsUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="tiny inline-flex items-center gap-1"
                  style={{ color: "var(--accent)" }}
                >
                  <BookOpen size={13} /> Official docs ↗
                </a>
              ) : null}
              {p.hosts[0] !== "*" ? (
                <span className="job-meta">{p.hosts.slice(0, 3).join(" · ")}</span>
              ) : null}
            </article>
          ))}
        </div>
      </section>

      <div className="notice">
        <strong>Copyright &amp; fair use:</strong> download only content you own, content explicitly
        offered for download, or content you have the right to keep. DWYC does not bypass DRM,
        paywalls, geo-restrictions or private-account controls, and it never claims universal
        compatibility with every website.
      </div>
    </div>
  );
}
