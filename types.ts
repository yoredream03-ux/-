export type MediaKind = "video" | "audio" | "image" | "document" | "website" | "unknown";

export type JobStatus =
  | "queued"
  | "running"
  | "paused"
  | "complete"
  | "error"
  | "canceled";

export interface VaultFile {
  id: string;
  url: string;
  name: string;
  mime: string;
  kind: MediaKind;
  bytes: number;
  createdAt: number;
  folderId: string | null;
  favorite: boolean;
  sourceHost: string;
  /** object URL is created lazily and cached for preview/playback */
  objectUrl?: string;
}

export interface Folder {
  id: string;
  name: string;
  createdAt: number;
}

export interface Job {
  id: string;
  url: string;
  filename: string;
  mime: string;
  kind: MediaKind;
  /** total bytes when the server reports them */
  size: number | null;
  received: number;
  speed: number; // KiB/s
  status: JobStatus;
  error?: string;
  platform?: string;
  startedAt: number;
  file?: VaultFile;
}

export interface QualityVariant {
  label: string;
  url: string;
  bytes: number | null;
  available: boolean;
  note?: string;
}

export interface PlatformInfo {
  id: string;
  name: string;
  hosts: string[];
  policy: "direct" | "official-api" | "unsupported";
  summary: string;
  alternative?: string | null;
  docsUrl?: string | null;
}

export interface ResolvedMedia {
  url: string;
  finalUrl: string;
  mime: string;
  bytes: number | null;
  filename: string;
  kind: MediaKind;
  acceptsRanges: boolean;
  contentTypeLabel: string;
}

export interface ResolveResult {
  ok: boolean;
  error?: string;
  /** false when the platform does not permit media downloads at all */
  supported: boolean;
  platform?: PlatformInfo;
  message?: string;
  alternative?: string;
  media?: ResolvedMedia;
  variants?: QualityVariant[];
  probeNote?: string;
}
