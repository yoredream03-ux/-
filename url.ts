import type { MediaKind } from "./types";

const PRIVATE_V4 = [
  [0, 0, 0, 0],
  [10, 0, 0, 0],
  [100, 64, 0, 0],
  [127, 0, 0, 0],
  [169, 254, 0, 0],
  [172, 16, 0, 0],
  [192, 0, 0, 0],
  [192, 168, 0, 0],
];

function isPrivateV4(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const octets = m.slice(1, 5).map(Number);
  if (octets.some((o) => o > 255)) return true; // malformed, refuse
  for (const p of PRIVATE_V4) {
    if (p[0] === 100 && octets[1] !== p[1]) continue;
    if (p[0] === 172 && (octets[1] < 16 || octets[1] > 31)) continue;
    if (octets[0] === p[0] && octets[1] === p[1]) {
      if (p[0] === 172 || p[0] === 100) return true;
      if (p[0] === 169 && octets[1] === 254) return true;
      if (p[0] === 192 && octets[1] === 168) return true;
      if (p[0] === 192 && octets[1] === 0) return true;
      if (p[0] === 10 || p[0] === 127 || p[0] === 0) return true;
    }
  }
  return false;
}

/** Blocks loopback, link-local, RFC1918 and cloud-metadata addresses (SSRF guard). */
export function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.$/, "");
  if (!h) return true;
  if (h === "localhost" || h.endsWith(".localhost")) return true;
  if (h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".lan")) return true;
  if (h === "0.0.0.0" || h === "::" || h === "::1" || h === "[::1]") return true;
  if (h.startsWith("fe80:") || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("[fc") || h.startsWith("[fd")) {
    return true;
  }
  if (isPrivateV4(h)) return true;
  if (h === "169.254.169.254") return true;
  return false;
}

export type UrlValidation =
  | { ok: true; url: URL }
  | { ok: false; error: string };

export function validateUrl(raw: string): UrlValidation {
  const input = (raw || "").trim();
  if (!input) return { ok: false, error: "Paste a link first." };
  if (input.length > 4096) return { ok: false, error: "That link is too long." };
  if (/\s/.test(input)) return { ok: false, error: "Links cannot contain spaces." };

  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(input) ? input : `https://${input}`;

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return { ok: false, error: "That does not look like a valid URL." };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, error: `Only http and links are supported (got ${url.protocol.slice(0, -1)}).` };
  }
  if (url.username || url.password) {
    return { ok: false, error: "Links with embedded credentials are rejected." };
  }
  if (!url.hostname || isBlockedHost(url.hostname)) {
    return { ok: false, error: "This address points at a private or local network and is blocked." };
  }
  return { ok: true, url };
}

const EXT_BY_MIME: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/x-matroska": "mkv",
  "video/quicktime": "mov",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/ogg": "ogg",
  "audio/flac": "flac",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
  "application/pdf": "pdf",
  "text/plain": "txt",
  "text/html": "html",
};

export const MIME_BY_EXT: Record<string, string> = Object.fromEntries(
  Object.entries(EXT_BY_MIME).map(([mime, ext]) => [ext, mime]),
);

export function extForMime(mime: string): string | null {
  return EXT_BY_MIME[(mime || "").split(";")[0].trim().toLowerCase()] ?? null;
}

export function kindForMime(mime: string, fallbackExt?: string): MediaKind {
  const m = (mime || "").split(";")[0].trim().toLowerCase();
  if (m.startsWith("video/")) return "video";
  if (m.startsWith("audio/")) return "audio";
  if (m.startsWith("image/")) return "image";
  if (m === "application/pdf" || m.startsWith("text/")) return "document";
  const ext = (fallbackExt || "").toLowerCase();
  if (["mp4", "webm", "mkv", "mov"].includes(ext)) return "video";
  if (["mp3", "m4a", "wav", "ogg", "flac", "aac"].includes(ext)) return "audio";
  if (["jpg", "jpeg", "png", "webp", "gif", "svg", "avif"].includes(ext)) return "image";
  if (["pdf", "txt", "md", "csv"].includes(ext)) return "document";
  if (["html", "htm"].includes(ext)) return "website";
  return "unknown";
}

export function extFromPathname(pathname: string): string {
  const last = pathname.split("/").filter(Boolean).pop() || "";
  const dot = last.lastIndexOf(".");
  if (dot <= 0) return "";
  return last.slice(dot + 1).toLowerCase();
}

/**
 * Strips path separators, traversal sequences, control characters and
 * reserved characters so a hostile URL can never escape the download folder.
 */
export function sanitizeFilename(input: string, fallback = "download"): string {
  let name = (input || "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[\\/]+/g, "_")
    .replace(/\.\.+/g, ".")
    .replace(/[<>:"|?*]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  // Never allow hidden files or directory-ish names.
  name = name.replace(/^\.+/, "");
  name = name.replace(/[. ]+$/, "");
  if (!name || name === "." || name === "..") name = fallback;
  if (name.length > 140) {
    const dot = name.lastIndexOf(".");
    const keepExt = dot > 0 && name.length - dot <= 12 ? name.slice(dot) : "";
    name = name.slice(0, 140 - keepExt.length) + keepExt;
  }
  return name;
}

export function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (star) {
    try {
      return sanitizeFilename(decodeURIComponent(star[1]));
    } catch {
      /* fall through */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  if (plain) return sanitizeFilename(plain[1]);
  return null;
}

export function filenameFromUrl(url: URL): string {
  const base = url.pathname.split("/").filter(Boolean).pop() || "";
  const decoded = (() => {
    try {
      return decodeURIComponent(base);
    } catch {
      return base;
    }
  })();
  if (!decoded) return "";
  return sanitizeFilename(decoded);
}

export function withExtension(name: string, mime: string): string {
  const ext = extForMime(mime);
  if (!ext) return name;
  return name.toLowerCase().endsWith(`.${ext}`) ? name : `${name}.${ext}`;
}

/** Hosts that do not permit downloading — used for the honest capability banner. */
export function prettyHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "unknown host";
  }
}
