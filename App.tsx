"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowDownToLine,
  Compass,
  FolderOpen,
  Globe,
  Home,
  Moon,
  Music2,
  Sun,
  User,
  WifiOff,
} from "lucide-react";
import { StoreProvider, useStore } from "./store";
import HomeTab from "./tabs/HomeTab";
import BrowserTab from "./tabs/BrowserTab";
import ExploreTab from "./tabs/ExploreTab";
import MusicTab from "./tabs/MusicTab";
import VaultTab from "./tabs/VaultTab";
import MeTab from "./tabs/MeTab";
import PreviewModal from "./PreviewModal";
import { cx } from "./ui";
import { validateUrl } from "@/lib/url";

const TABS: Array<{ id: string; label: string; Icon: typeof Home }> = [
  { id: "home", label: "Home", Icon: Home },
  { id: "browser", label: "Browser", Icon: Globe },
  { id: "explore", label: "Explore", Icon: Compass },
  { id: "music", label: "Music", Icon: Music2 },
  { id: "vault", label: "Vault", Icon: FolderOpen },
  { id: "me", label: "Me", Icon: User },
];

function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

function QuickSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { resolveUrl, startDownload, toast } = useStore();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setNote(null);
    navigator.clipboard
      ?.readText()
      .then((t) => {
        const trimmed = t.trim();
        if (validateUrl(trimmed).ok) setValue(trimmed);
      })
      .catch(() => undefined);
  }, [open]);

  if (!open) return null;

  const run = async () => {
    setBusy(true);
    setNote(null);
    const result = await resolveUrl(value);
    if (!result.ok) {
      setNote(result.error ?? "Could not read that link.");
    } else if (!result.supported) {
      setNote(
        `${result.message ?? "Not supported."}${result.alternative ? ` — ${result.alternative}` : ""}`,
      );
    } else if (!result.media) {
      setNote(result.message ?? "No downloadable file at this link.");
    } else {
      await startDownload({
        url: result.media.url,
        filename: result.media.filename,
        mime: result.media.mime,
        kind: result.media.kind,
        platform: result.platform?.name,
      });
      toast(`Queued ${result.media.filename}`, "success");
      onClose();
    }
    setBusy(false);
  };

  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Quick download" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <div className="sheet-head">
          <h3>Quick download</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="sheet-body">
          <p className="tiny muted m-0">
            Paste a direct file link. DWYC probes it first and only downloads what the server actually
            serves.
          </p>
          <div className="field light-field">
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="https://example.com/video.mp4"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              onKeyDown={(e) => {
                if (e.key === "Enter") void run();
              }}
            />
          </div>
          {note ? <div className="notice notice-warn">{note}</div> : null}
          <button type="button" className="btn btn-filled" onClick={() => void run()} disabled={busy || !value.trim()}>
            {busy ? "Checking…" : "Check & download"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ToastStack() {
  const { toasts } = useStore();
  if (toasts.length === 0) return null;
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={cx("toast", t.tone === "error" && "toast-error", t.tone === "success" && "toast-success")}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

function RailNav() {
  const { activeTab, setActiveTab, jobs } = useStore();
  const activeJobs = jobs.filter((j) => j.status === "running" || j.status === "paused").length;
  return (
    <nav className="rail" aria-label="Primary">
      {TABS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          className={cx("rail-item", activeTab === id && "active")}
          onClick={() => setActiveTab(id)}
          aria-current={activeTab === id ? "page" : undefined}
        >
          <span className="relative">
            <Icon aria-hidden="true" />
            {id === "home" && activeJobs > 0 ? (
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  top: -3,
                  right: -6,
                  width: 8,
                  height: 8,
                  borderRadius: 99,
                  background: "var(--accent)",
                  border: "2px solid var(--surface-2)",
                }}
              />
            ) : null}
          </span>
          {label}
        </button>
      ))}
    </nav>
  );
}

function TopBar() {
  const { theme, setTheme } = useStore();
  const online = useOnline();
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="wordmark">
          <span className="dot" />
          DWYC <span style={{ color: "var(--ink-3)", fontWeight: 500 }}>Media Downloader</span>
        </div>
        <div className="flex items-center gap-2">
          {!online ? (
            <span className="chip chip-warn" title="Vault still works offline">
              <WifiOff size={13} aria-hidden="true" /> Offline
            </span>
          ) : null}
          <button
            type="button"
            className="icon-btn"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </div>
    </header>
  );
}

function Shell() {
  const { activeTab } = useStore();
  const [quickOpen, setQuickOpen] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  const showFab = activeTab !== "me" && activeTab !== "music";

  let body: React.ReactNode;
  switch (activeTab) {
    case "browser":
      body = <BrowserTab />;
      break;
    case "explore":
      body = <ExploreTab />;
      break;
    case "music":
      body = <MusicTab />;
      break;
    case "vault":
      body = <VaultTab />;
      break;
    case "me":
      body = <MeTab />;
      break;
    default:
      body = <HomeTab />;
  }

  return (
    <>
      <TopBar />
      <main className="shell">
        <div key={activeTab} className="enter">
          {body}
        </div>
      </main>
      <RailNav />
      {showFab ? (
        <button type="button" className="fab" onClick={() => setQuickOpen(true)} title="Quick download from clipboard">
          <ArrowDownToLine size={18} aria-hidden="true" />
          Download
        </button>
      ) : null}
      <QuickSheet open={quickOpen} onClose={() => setQuickOpen(false)} />
      <PreviewModal />
      <ToastStack />
    </>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
