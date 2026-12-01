"use client";

import React, { useEffect, useState } from "react";
import { ArrowDownToLine, ClipboardPaste, Link2, Loader2, X } from "lucide-react";
import { useStore } from "./store";
import { Button, Chip, cx } from "./ui";
import { formatBytes } from "@/lib/format";
import type { QualityVariant, ResolveResult } from "@/lib/types";

const KIND_LABEL: Record<string, string> = {
  video: "Video",
  audio: "Audio",
  image: "Image",
  document: "Document",
  website: "Web page",
  unknown: "File",
};

export default function UrlDeck({
  tone = "hero",
  seed,
}: {
  tone?: "hero" | "panel";
  seed?: { url: string; n: number } | null;
}) {
  const { resolveUrl, startDownload, toast, platforms } = useStore();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ResolveResult | null>(null);
  const [chosen, setChosen] = useState<QualityVariant | null>(null);

  // Allows other surfaces (Browser history) to push a link into the deck.
  useEffect(() => {
    if (!seed?.url) return;
    setValue(seed.url);
    void submit(seed.url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);

  const submit = async (raw = value) => {
    if (!raw.trim()) {
      toast("Paste a link first.", "error");
      return;
    }
    setBusy(true);
    setResult(null);
    setChosen(null);
    const res = await resolveUrl(raw);
    setResult(res);
    setBusy(false);
    if (!res.ok && res.error) toast(res.error, "error");
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        toast("Clipboard is empty.", "info");
        return;
      }
      setValue(text.trim());
      await submit(text.trim());
    } catch {
      toast("The browser blocked clipboard access — paste manually.", "error");
    }
  };

  const download = async () => {
    if (!result?.media) return;
    const variant = chosen;
    await startDownload({
      url: variant?.url ?? result.media.url,
      filename: variant ? `${KIND_LABEL[result.media.kind] || "file"}_${variant.label}_${result.media.filename}` : result.media.filename,
      mime: result.media.mime,
      kind: result.media.kind,
      platform: result.platform?.name,
    });
    setResult(null);
    setChosen(null);
    setValue("");
  };

  const isHero = tone === "hero";
  const supportedHosts = platforms.filter((p) => p.policy !== "unsupported");

  return (
    <div className={cx(isHero ? "deck" : "card", "enter")}>
      {isHero ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="deck-bg" src="images/deck.jpg" alt="" aria-hidden="true" />
          <span className="deck-label">Transfer deck · direct links</span>
          <h1>
            Paste a link.<br />
            Get the <em>real file.</em>
          </h1>
        </>
      ) : (
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="panel-title">New download</h2>
          <span className="chip">Direct links</span>
        </div>
      )}

      <div className="field-row">
        <label className={cx("field", !isHero && "light-field")}>
          <Link2 size={16} aria-hidden="true" style={{ opacity: 0.6, flex: "0 0 auto" }} />
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="https://…/video.mp4"
            inputMode="url"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Media URL"
            onKeyDown={(e) => {
              if (e.key === "Enter") void submit();
            }}
          />
          {value ? (
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                setValue("");
                setResult(null);
              }}
              aria-label="Clear"
              style={{ background: "transparent" }}
            >
              <X size={15} />
            </button>
          ) : null}
          <button type="button" className="icon-btn" onClick={() => void paste()} aria-label="Paste from clipboard" title="Paste">
            <ClipboardPaste size={16} />
          </button>
        </label>
        <button
          type="button"
          className="btn btn-filled"
          onClick={() => void submit()}
          disabled={busy}
          style={{ flex: "0 0 auto" }}
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowDownToLine size={16} />}
          {busy ? "Checking" : "Get"}
        </button>
      </div>

      {isHero ? (
        <div className="readout">
          <span>
            <span className="k">Engine</span>
            <b>HTTP · Range resume</b>
          </span>
          <span>
            <span className="k">Vault</span>
            <b>offline IndexedDB</b>
          </span>
          <span>
            <span className="k">Policy</span>
            <b>no DRM bypass</b>
          </span>
        </div>
      ) : null}

      {busy && !result ? (
        <p className="tiny muted mt-3 mb-0">Probing the server for content type and size…</p>
      ) : null}

      {result ? <ResolveCard result={result} chosen={chosen} setChosen={setChosen} onDownload={() => void download()} onDismiss={() => setResult(null)} /> : null}

      {!result && isHero ? (
        <p className="tiny mt-3 mb-0" style={{ color: "rgba(240,236,228,0.55)" }}>
          Supports MP4 · WebM · MKV · MP3 · M4A · WAV · OGG · JPG · PNG · WEBP · GIF · PDF · TXT — and
          explains clearly when a platform does not permit downloading. Try{" "}
          <button
            type="button"
            onClick={() => void submit("https://www.w3schools.com/html/mov_bbb.mp4")}
            style={{ background: "none", border: 0, color: "var(--accent)", cursor: "pointer", font: "inherit", textDecoration: "underline" }}
          >
            a sample MP4
          </button>
          .
        </p>
      ) : null}

      {!result && !isHero ? (
        <p className="tiny muted mt-3 mb-0">
          {supportedHosts.length} integrations loaded · direct file links always work.
        </p>
      ) : null}
    </div>
  );
}

function ResolveCard({
  result,
  chosen,
  setChosen,
  onDownload,
  onDismiss,
}: {
  result: ResolveResult;
  chosen: QualityVariant | null;
  setChosen: (v: QualityVariant | null) => void;
  onDownload: () => void;
  onDismiss: () => void;
}) {
  if (!result.ok) {
    return (
      <div className="notice notice-danger mt-4 flex flex-col gap-2">
        <strong>{result.error}</strong>
        <span className="tiny">
          Check the link, or open it in the Browser tab to confirm the file exists.
        </span>
        <div>
          <Button size="sm" variant="ghost" onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
      </div>
    );
  }

  if (!result.supported) {
    return (
      <div className="notice notice-warn mt-4 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <strong>{result.platform?.name ?? "This platform"} does not permit downloading.</strong>
          <Chip tone="warn">Not permitted</Chip>
        </div>
        <span>{result.message}</span>
        {result.alternative ? (
          <span>
            <strong>Authorised alternative:</strong> {result.alternative}
          </span>
        ) : null}
        {result.platform?.docsUrl ? (
          <a href={result.platform.docsUrl} target="_blank" rel="noreferrer noopener" className="underline">
            Official documentation ↗
          </a>
        ) : null}
        <div>
          <Button size="sm" variant="ghost" onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
      </div>
    );
  }

  if (!result.media) {
    return (
      <div className="notice mt-4 flex flex-col gap-2">
        <span>{result.message}</span>
        <div>
          <Button size="sm" variant="ghost" onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
      </div>
    );
  }

  const media = result.media;
  const variants = result.variants ?? [];

  return (
    <div className="mt-4 flex flex-col gap-3 rounded-2xl p-3" style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.14)" }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div style={{ fontWeight: 600, wordBreak: "break-word" }}>{media.filename}</div>
          <div className="job-meta" style={{ color: "rgba(240,236,228,0.65)" }}>
            {KIND_LABEL[media.kind]} · {media.contentTypeLabel} ·{" "}
            {media.bytes !== null ? formatBytes(media.bytes) : "size unknown"} ·{" "}
            {media.acceptsRanges ? "resumable" : "single stream"}
            {result.platform ? ` · ${result.platform.name}` : ""}
          </div>
        </div>
        <Chip tone={media.acceptsRanges ? "success" : "neutral"}>
          {media.acceptsRanges ? "Range OK" : "No resume"}
        </Chip>
      </div>

      {variants.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="deck-label" style={{ width: "100%" }}>
            Available renditions (probed)
          </span>
          {variants.map((v) => (
            <button
              key={v.label}
              type="button"
              className={cx("chip", chosen?.label === v.label && "chip-active")}
              onClick={() => setChosen(chosen?.label === v.label ? null : v)}
            >
              {v.label}
              {v.bytes !== null ? ` · ${formatBytes(v.bytes)}` : ""}
            </button>
          ))}
        </div>
      ) : null}

      {result.probeNote ? (
        <p className="tiny m-0" style={{ color: "rgba(240,236,228,0.6)" }}>
          {result.probeNote}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-filled" onClick={onDownload}>
          <ArrowDownToLine size={16} />
          {chosen ? `Download ${chosen.label}` : "Download"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onDismiss}>
          Cancel
        </button>
      </div>
    </div>
  );
}
