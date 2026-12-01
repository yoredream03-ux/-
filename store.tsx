"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { formatBytes } from "@/lib/format";
import {
  CancelError,
  discardPartial,
  fetchBlob,
  loadResume,
  PauseError,
  TransferError,
} from "@/lib/engine";
import * as vaultStore from "@/lib/idb";
import { getPartial } from "@/lib/idb";
import { prettyHost, sanitizeFilename, validateUrl, withExtension } from "@/lib/url";
import { PLATFORM_CATALOGUE } from "@/lib/platforms";
import type {
  Folder,
  Job,
  MediaKind,
  PlatformInfo,
  ResolveResult,
  VaultFile,
} from "@/lib/types";

type Tone = "info" | "error" | "success";
interface Toast {
  id: string;
  text: string;
  tone: Tone;
}

export interface HistoryRow {
  id: number;
  url: string;
  filename: string;
  mime: string | null;
  kind: string;
  bytes: number | null;
  status: string;
  platform: string | null;
  error: string | null;
  createdAt: string;
}

export type VaultFilter = MediaKind | "all" | "favorites";

interface StoreValue {
  ready: boolean;
  jobs: Job[];
  files: VaultFile[];
  folders: Folder[];
  platforms: PlatformInfo[];
  history: HistoryRow[];
  toasts: Toast[];
  theme: "light" | "dark";
  activeTab: string;
  vaultFilter: VaultFilter;
  preview: VaultFile | null;
  busy: boolean;

  setActiveTab: (tab: string) => void;
  setVaultFilter: (f: VaultFilter) => void;
  setPreview: (f: VaultFile | null) => void;
  setTheme: (t: "light" | "dark") => void;
  toast: (text: string, tone?: Tone) => void;

  resolveUrl: (url: string) => Promise<ResolveResult>;
  startDownload: (input: {
    url: string;
    filename?: string;
    mime?: string;
    kind?: MediaKind;
    platform?: string;
  }) => Promise<void>;
  pause: (id: string) => void;
  resume: (id: string) => void;
  cancel: (id: string) => void;
  retry: (id: string) => void;
  dismiss: (id: string) => void;

  refreshVault: () => Promise<void>;
  renameFile: (id: string, name: string) => Promise<void>;
  deleteFile: (id: string) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  moveFile: (id: string, folderId: string | null) => Promise<void>;
  createFolder: (name: string) => Promise<void>;
  removeFolder: (id: string) => Promise<void>;
  clearVault: () => Promise<void>;
  fileUrl: (file: VaultFile) => Promise<string>;

  loadHistory: () => Promise<void>;
  clearHistory: () => Promise<void>;
}

const StoreContext = createContext<StoreValue | null>(null);

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <StoreProvider>");
  return ctx;
}

interface Controller {
  ctrl: AbortController;
  intent: "run" | "pause" | "cancel";
}

async function recordHistory(entry: {
  url: string;
  filename: string;
  mime?: string;
  kind: string;
  status: string;
  bytes?: number | null;
  platform?: string;
  error?: string;
}): Promise<void> {
  try {
    await fetch("/api/downloads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entry),
    });
  } catch {
    /* history is best-effort; the Vault is the source of truth */
  }
}

function uniqueName(desired: string, existing: VaultFile[], ignoreId?: string): string {
  const taken = new Set(existing.filter((f) => f.id !== ignoreId).map((f) => f.name));
  if (!taken.has(desired)) return desired;
  const dot = desired.lastIndexOf(".");
  const stem = dot > 0 ? desired.slice(0, dot) : desired;
  const ext = dot > 0 ? desired.slice(dot) : "";
  let n = 2;
  while (taken.has(`${stem} (${n})${ext}`)) n += 1;
  return `${stem} (${n})${ext}`;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [files, setFiles] = useState<VaultFile[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [platforms, setPlatforms] = useState<PlatformInfo[]>(PLATFORM_CATALOGUE);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [theme, setThemeState] = useState<"light" | "dark">("dark");
  const [activeTab, setActiveTabState] = useState<string>("home");
  const [vaultFilter, setVaultFilter] = useState<VaultFilter>("all");
  const [preview, setPreview] = useState<VaultFile | null>(null);
  const [busy, setBusy] = useState(false);

  const controllers = useRef(new Map<string, Controller>());
  const filesRef = useRef<VaultFile[]>([]);
  filesRef.current = files;
  const jobsRef = useRef<Job[]>([]);
  jobsRef.current = jobs;

  /* ---------------- theme ---------------- */
  useEffect(() => {
    const stored = (localStorage.getItem("dwyc-theme") as "light" | "dark" | null) ?? null;
    const prefersLight = window.matchMedia?.("(prefers-color-scheme: light)").matches;
    const next = stored ?? (prefersLight ? "light" : "dark");
    setThemeState(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    document.documentElement.style.colorScheme = next;
  }, []);

  const setTheme = useCallback((t: "light" | "dark") => {
    setThemeState(t);
    localStorage.setItem("dwyc-theme", t);
    document.documentElement.classList.toggle("dark", t === "dark");
    document.documentElement.style.colorScheme = t;
  }, []);

  /* ---------------- routing (hash based) ---------------- */
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.replace(/^#\/?/, "") || "home";
      setActiveTabState(h);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const setActiveTab = useCallback((tab: string) => {
    setActiveTabState(tab);
    if (window.location.hash !== `#/${tab}`) window.location.hash = `#/${tab}`;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  /* ---------------- toasts ---------------- */
  const toast = useCallback((text: string, tone: Tone = "info") => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  /* ---------------- vault ---------------- */
  const refreshVault = useCallback(async () => {
    try {
      const [rows, folderRows] = await Promise.all([vaultStore.listFiles(), vaultStore.listFolders()]);
      setFiles(
        rows
          .map((r) => r as unknown as VaultFile)
          .sort((a, b) => b.createdAt - a.createdAt),
      );
      setFolders(folderRows.map((f) => f as unknown as Folder).sort((a, b) => a.name.localeCompare(b.name)));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Vault could not be opened.", "error");
    }
  }, [toast]);

  useEffect(() => {
    (async () => {
      await refreshVault();
      setReady(true);
    })();
  }, [refreshVault]);

  const fileUrl = useCallback(async (file: VaultFile): Promise<string> => {
    if (file.objectUrl) return file.objectUrl;
    const blob = await vaultStore.getBlob(file.id);
    if (!blob) throw new Error("File data is missing from the Vault.");
    const url = URL.createObjectURL(blob);
    const next = { ...file, objectUrl: url };
    setFiles((prev) => prev.map((f) => (f.id === file.id ? next : f)));
    if (previewRef.current?.id === file.id) setPreview(next);
    return url;
  }, []);

  const previewRef = useRef<VaultFile | null>(null);
  previewRef.current = preview;

  /* ---------------- download jobs ---------------- */
  const patchJob = useCallback((id: string, patch: Partial<Job>) => {
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, ...patch } : j)));
  }, []);

  const runJob = useCallback(
    async (job: Job) => {
      // Guard against a double Resume/Retry spawning two transfers for one job.
      if (controllers.current.has(job.id)) return;
      const holder: Controller = { ctrl: new AbortController(), intent: "run" };
      controllers.current.set(job.id, holder);
      patchJob(job.id, { status: "running", error: undefined });

      try {
        const resumeState = job.received > 0 ? await loadResume(job.id) : null;
        const result = await fetchBlob({
          url: job.url,
          mime: job.mime,
          expectKind: job.kind,
          jobId: job.id,
          signal: holder.ctrl.signal,
          intent: () => holder.intent,
          resume: resumeState,
          onProgress: ({ received, speed, total }) => {
            patchJob(job.id, { received, speed, size: total ?? job.size });
          },
        });

        const name = uniqueName(
          sanitizeFilename(job.filename, `download_${Date.now()}`),
          filesRef.current,
        );
        const meta: VaultFile = {
          id: job.id,
          url: job.url,
          name,
          mime: result.finalMime,
          kind: job.kind,
          bytes: result.received,
          createdAt: Date.now(),
          folderId: null,
          favorite: false,
          sourceHost: prettyHost(job.url),
        };

        // Insufficient-storage guard (requirement: handle low storage gracefully).
        const est = await navigator.storage?.estimate?.().catch(() => null);
        if (est?.quota && (est.usage ?? 0) + result.blob.size > est.quota) {
          throw new TransferError(
            `Not enough storage left for this file — it needs ${formatBytes(result.blob.size)} but only ${formatBytes(Math.max(0, est.quota - (est.usage ?? 0)))} is free.`,
          );
        }

        await vaultStore.putFileWithBlob(meta, result.blob);
        await refreshVault();
        patchJob(job.id, {
          status: "complete",
          received: result.received,
          speed: 0,
          size: result.total,
          file: meta,
        });
        toast(`Saved to Vault — ${name}`, "success");
        await recordHistory({
          url: job.url,
          filename: name,
          mime: result.finalMime,
          kind: job.kind,
          status: "complete",
          bytes: result.received,
          platform: job.platform,
        });
      } catch (err) {
        if (err instanceof PauseError) {
          patchJob(job.id, { status: "paused", speed: 0 });
        } else if (err instanceof CancelError) {
          patchJob(job.id, { status: "canceled", speed: 0 });
          void recordHistory({
            url: job.url,
            filename: job.filename,
            kind: job.kind,
            status: "canceled",
            platform: job.platform,
          });
        } else {
          const quotaHit =
            err instanceof DOMException &&
            (err.name === "QuotaExceededError" || /quota/i.test(err.message));
          const message = quotaHit
            ? "The device storage quota is full — free space in the Vault and retry."
            : err instanceof TransferError
              ? err.message
              : err instanceof Error
                ? err.message
                : "Download failed.";
          patchJob(job.id, { status: "error", error: message, speed: 0 });
          toast(message, "error");
          void recordHistory({
            url: job.url,
            filename: job.filename,
            kind: job.kind,
            status: "failed",
            platform: job.platform,
            error: message,
          });
        }
      } finally {
        controllers.current.delete(job.id);
      }
    },
    [patchJob, refreshVault, toast],
  );

  const startDownload = useCallback(
    async (input: {
      url: string;
      filename?: string;
      mime?: string;
      kind?: MediaKind;
      platform?: string;
    }) => {
      const v = validateUrl(input.url);
      if (!v.ok) {
        toast(v.error, "error");
        return;
      }
      const url = v.url.toString();

      const already = filesRef.current.find((f) => f.url === url);
      if (already) {
        toast(`Already in Vault — ${already.name}`, "info");
        setPreview(already);
        return;
      }
      const inFlight = jobsRef.current.find(
        (j) =>
          j.url === url &&
          (j.status === "running" || j.status === "paused" || j.status === "queued"),
      );
      if (inFlight) {
        toast("That link is already downloading.", "info");
        return;
      }

      const filename = withExtension(
        sanitizeFilename(input.filename || `download_${Date.now()}`),
        input.mime || "",
      );

      const job: Job = {
        id: vaultStore.uid("job"),
        url,
        filename,
        mime: input.mime || "application/octet-stream",
        kind: input.kind || "unknown",
        size: null,
        received: 0,
        speed: 0,
        status: "queued",
        platform: input.platform,
        startedAt: Date.now(),
      };

      setJobs((prev) => [job, ...prev]);
      await runJob(job);
    },
    [runJob, toast],
  );

  const findController = (id: string) => controllers.current.get(id);

  const pause = useCallback(
    (id: string) => {
      const c = findController(id);
      if (!c) return;
      c.intent = "pause";
      patchJob(id, { status: "paused" });
      c.ctrl.abort();
    },
    [patchJob],
  );

  const cancel = useCallback(
    (id: string) => {
      const c = findController(id);
      if (!c) {
        patchJob(id, { status: "canceled" });
        return;
      }
      c.intent = "cancel";
      patchJob(id, { status: "canceled", speed: 0 });
      c.ctrl.abort();
    },
    [patchJob],
  );

  const resume = useCallback(
    (id: string) => {
      const job = jobsRef.current.find((j) => j.id === id);
      if (job && job.status === "paused") void runJob(job);
    },
    [runJob],
  );

  const retry = useCallback(
    async (id: string) => {
      const job = jobsRef.current.find((j) => j.id === id);
      if (!job) return;
      // Resume from bytes kept by a pause or a dropped connection; otherwise start fresh.
      let received = 0;
      try {
        const partial = await getPartial(id);
        received = partial?.size ?? 0;
      } catch {
        received = 0;
      }
      patchJob(id, { received, speed: 0, status: "queued", error: undefined });
      const fresh: Job = { ...job, received, speed: 0, status: "queued", error: undefined };
      await runJob(fresh);
    },
    [patchJob, runJob],
  );

  const dismiss = useCallback(
    (id: string) => {
      const c = findController(id);
      if (c) {
        c.intent = "cancel";
        c.ctrl.abort();
      }
      void discardPartial(id).catch(() => undefined);
      setJobs((prev) => prev.filter((j) => j.id !== id));
    },
    [],
  );

  // Network interruption: pause live transfers so their bytes are persisted and
  // the user can resume when connectivity returns.
  useEffect(() => {
    const onOffline = () => {
      const live = jobsRef.current.filter((j) => j.status === "running");
      if (live.length === 0) return;
      live.forEach((j) => {
        const c = controllers.current.get(j.id);
        if (c) {
          c.intent = "pause";
          c.ctrl.abort();
        }
        patchJob(j.id, { status: "paused", speed: 0 });
      });
      toast(
        live.length === 1
          ? "Network lost — transfer paused and saved. Resume when you are back online."
          : `Network lost — ${live.length} transfers paused and saved.`,
        "error",
      );
    };
    window.addEventListener("offline", onOffline);
    return () => window.removeEventListener("offline", onOffline);
  }, [patchJob, toast]);

  /* ---------------- vault mutations ---------------- */
  const renameFile = useCallback(
    async (id: string, name: string) => {
      const clean = sanitizeFilename(name);
      if (!clean) return;
      const next = uniqueName(clean, filesRef.current, id);
      await vaultStore.updateFile(id, { name: next });
      await refreshVault();
      toast("Renamed.", "success");
    },
    [refreshVault, toast],
  );

  const deleteFile = useCallback(
    async (id: string) => {
      const target = filesRef.current.find((f) => f.id === id);
      await vaultStore.deleteFile(id);
      if (previewRef.current?.id === id) setPreview(null);
      await refreshVault();
      toast(target ? `Deleted ${target.name}` : "Deleted.", "success");
    },
    [refreshVault, toast],
  );

  const toggleFavorite = useCallback(
    async (id: string) => {
      const target = filesRef.current.find((f) => f.id === id);
      await vaultStore.updateFile(id, { favorite: !target?.favorite });
      await refreshVault();
    },
    [refreshVault],
  );

  const moveFile = useCallback(
    async (id: string, folderId: string | null) => {
      await vaultStore.updateFile(id, { folderId });
      await refreshVault();
    },
    [refreshVault],
  );

  const createFolder = useCallback(
    async (name: string) => {
      const clean = sanitizeFilename(name, "");
      if (!clean) {
        toast("Give the folder a name.", "error");
        return;
      }
      const exists = folders.some((f) => f.name.toLowerCase() === clean.toLowerCase());
      if (exists) {
        toast("A folder with that name already exists.", "error");
        return;
      }
      await vaultStore.putFolder({ id: vaultStore.uid("dir"), name: clean, createdAt: Date.now() });
      await refreshVault();
      toast(`Folder “${clean}” created.`, "success");
    },
    [folders, refreshVault, toast],
  );

  const removeFolder = useCallback(
    async (id: string) => {
      await vaultStore.deleteFolder(id);
      await refreshVault();
      toast("Folder removed — files moved to root.", "success");
    },
    [refreshVault, toast],
  );

  const clearVault = useCallback(async () => {
    setJobs((prev) => prev.filter((j) => j.status === "running" || j.status === "paused"));
    await vaultStore.clearAllFiles();
    await refreshVault();
    toast("Vault cleared.", "success");
  }, [refreshVault, toast]);

  /* ---------------- server data ---------------- */
  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/downloads", { cache: "no-store" });
      const data = await res.json();
      if (data?.ok) setHistory(data.rows as HistoryRow[]);
    } catch {
      /* offline: history stays as-is */
    }
  }, []);

  const clearHistory = useCallback(async () => {
    try {
      await fetch("/api/downloads", { method: "DELETE" });
      setHistory([]);
      toast("History cleared.", "success");
    } catch {
      toast("Could not clear history.", "error");
    }
  }, [toast]);

  useEffect(() => {
    void loadHistory();
    (async () => {
      try {
        const res = await fetch("/api/platforms", { cache: "no-store" });
        const data = await res.json();
        if (data?.ok && Array.isArray(data.platforms) && data.platforms.length > 0) {
          setPlatforms(data.platforms as PlatformInfo[]);
        }
      } catch {
        setPlatforms(PLATFORM_CATALOGUE);
      }
    })();
  }, [loadHistory]);

  /* ---------------- resolve ---------------- */
  const resolveUrl = useCallback(
    async (url: string): Promise<ResolveResult> => {
      const v = validateUrl(url);
      if (!v.ok) {
        return { ok: false, supported: false, error: v.error };
      }
      try {
        const res = await fetch("/api/resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: v.url.toString() }),
        });
        return (await res.json()) as ResolveResult;
      } catch (err) {
        return {
          ok: false,
          supported: true,
          error: err instanceof Error ? err.message : "Could not reach the resolver.",
        };
      }
    },
    [],
  );

  const value = useMemo<StoreValue>(
    () => ({
      ready,
      jobs,
      files,
      folders,
      platforms,
      history,
      toasts,
      theme,
      activeTab,
      vaultFilter,
      preview,
      busy,
      setActiveTab,
      setVaultFilter,
      setPreview,
      setTheme,
      toast,
      resolveUrl,
      startDownload,
      pause,
      resume,
      cancel,
      retry,
      dismiss,
      refreshVault,
      renameFile,
      deleteFile,
      toggleFavorite,
      moveFile,
      createFolder,
      removeFolder,
      clearVault,
      fileUrl,
      loadHistory,
      clearHistory,
    }),
    [
      ready,
      jobs,
      files,
      folders,
      platforms,
      history,
      toasts,
      theme,
      activeTab,
      vaultFilter,
      preview,
      busy,
      setActiveTab,
      setTheme,
      toast,
      resolveUrl,
      startDownload,
      pause,
      resume,
      cancel,
      retry,
      dismiss,
      refreshVault,
      renameFile,
      deleteFile,
      toggleFavorite,
      moveFile,
      createFolder,
      removeFolder,
      clearVault,
      fileUrl,
      loadHistory,
      clearHistory,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
