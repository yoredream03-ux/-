"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Pause, Play, Plus, Music2 } from "lucide-react";
import { useStore } from "../store";
import { Button, EmptyState, SectionTitle } from "../ui";
import { formatBytes } from "@/lib/format";
import { validateUrl } from "@/lib/url";

export default function MusicTab() {
  const { files, fileUrl, setPreview, startDownload, resolveUrl, toast } = useStore();
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const tracks = useMemo(
    () => files.filter((f) => f.kind === "audio" || f.mime.startsWith("audio/")),
    [files],
  );
  const current = tracks.find((t) => t.id === currentId) ?? null;

  useEffect(() => {
    let alive = true;
    if (!current) {
      setSrc(null);
      return;
    }
    fileUrl(current)
      .then((u) => alive && setSrc(u))
      .catch(() => alive && setSrc(null));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, files.length]);

  const toggle = async (id: string) => {
    if (currentId === id && audioRef.current) {
      if (playing) {
        audioRef.current.pause();
      } else {
        try {
          await audioRef.current.play();
        } catch {
          toast("Playback was blocked by the browser.", "error");
        }
      }
      return;
    }
    setCurrentId(id);
    setPlaying(true);
  };

  const addAudio = async () => {
    const v = validateUrl(url);
    if (!v.ok) return toast(v.error, "error");
    setBusy(true);
    const res = await resolveUrl(v.url.toString());
    setBusy(false);
    if (!res.ok) return toast(res.error ?? "Could not read that link.", "error");
    if (!res.supported)
      return toast(res.message ?? "That platform does not permit downloading.", "error");
    if (!res.media) return toast(res.message ?? "No file at that link.", "info");
    if (res.media.kind !== "audio")
      return toast("That link is not an audio file — use Home for other types.", "info");
    await startDownload({
      url: res.media.url,
      filename: res.media.filename,
      mime: res.media.mime,
      kind: "audio",
      platform: res.platform?.name,
    });
    setUrl("");
  };

  return (
    <div className="flex flex-col gap-7 pt-2">
      <section>
        <div className="card flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <span className="glyph glyph-audio" style={{ width: 46, height: 46, fontSize: "1.3rem" }}>
              ♪
            </span>
            <div>
              <h2 className="panel-title m-0">Music</h2>
              <p className="tiny muted m-0">
                {tracks.length} audio {tracks.length === 1 ? "file" : "files"} in the Vault · plays
                offline
              </p>
            </div>
          </div>

          <div className="field light-field">
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://…/track.mp3"
              inputMode="url"
              spellCheck={false}
              autoComplete="off"
              aria-label="Audio URL"
              onKeyDown={(e) => {
                if (e.key === "Enter") void addAudio();
              }}
            />
            <button
              type="button"
              className="btn btn-filled btn-sm"
              disabled={busy || !url.trim()}
              onClick={() => void addAudio()}
            >
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Add
            </button>
          </div>
        </div>
      </section>

      <section>
        <SectionTitle>Library</SectionTitle>
        {tracks.length === 0 ? (
          <EmptyState
            image="images/tray.jpg"
            title="No audio yet"
            body="Paste a direct .mp3 / .m4a / .wav / .ogg link above, or grab the sample MP3 from Explore."
          />
        ) : (
          <div className="card">
            {tracks.map((track) => (
              <div key={track.id} className="row">
                <button
                  type="button"
                  className="icon-btn"
                  style={{
                    background: currentId === track.id ? "var(--accent)" : undefined,
                    color: currentId === track.id ? "var(--accent-ink)" : undefined,
                  }}
                  onClick={() => void toggle(track.id)}
                  aria-label={currentId === track.id && playing ? "Pause" : "Play"}
                >
                  {currentId === track.id && playing ? <Pause size={15} /> : <Play size={15} />}
                </button>
                <span className="min-w-0 flex-1">
                  <span className="block truncate" style={{ fontWeight: 600, fontSize: "0.88rem" }}>
                    {track.name}
                  </span>
                  <span className="job-meta">
                    {formatBytes(track.bytes)} · {track.sourceHost}
                  </span>
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setPreview(track)}
                >
                  Details
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {current && src ? (
        <div className="player-bar">
          <div className="card flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Music2 size={16} style={{ color: "var(--accent)" }} />
              <span className="truncate" style={{ fontWeight: 600, fontSize: "0.86rem" }}>
                {current.name}
              </span>
              <span className="job-meta ml-auto">{formatBytes(current.bytes)}</span>
            </div>
            <audio
              key={current.id}
              ref={audioRef}
              src={src}
              controls
              autoPlay
              style={{ width: "100%" }}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
            />
          </div>
        </div>
      ) : null}

      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          void (async () => {
            const res = await resolveUrl("https://www.w3schools.com/html/horse.mp3");
            if (res.media) {
              await startDownload({
                url: res.media.url,
                filename: res.media.filename,
                mime: res.media.mime,
                kind: "audio",
              });
            } else {
              toast(res.error ?? "Sample unavailable right now.", "error");
            }
          })();
        }}
      >
        <Plus size={14} /> Add the sample MP3
      </Button>
    </div>
  );
}
