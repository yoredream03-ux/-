/**
 * DWYC download engine — real HTTP transfers, no simulated progress.
 *
 *  - streams the response with a ReadableStream reader
 *  - reports byte-accurate progress and measured throughput (EMA)
 *  - pauses by persisting received bytes, resumes with an HTTP Range request
 *  - falls back to the same-origin /api/proxy when the host blocks cross-origin
 *    reads (CORS) or the page is served over https while the file is http
 *  - refuses to save HTML error pages as media
 */

import { deletePartial, getPartial, putPartial } from "./idb";
import type { MediaKind } from "./types";

export class PauseError extends Error {
  constructor() {
    super("paused");
    this.name = "PauseError";
  }
}
export class CancelError extends Error {
  constructor() {
    super("canceled");
    this.name = "CancelError";
  }
}

export interface TransferProgress {
  received: number;
  speed: number; // KiB/s
  total: number | null;
}

export interface FetchBlobParams {
  url: string;
  mime: string;
  expectKind: MediaKind;
  jobId: string;
  signal: AbortSignal;
  intent: () => "run" | "pause" | "cancel";
  onProgress: (p: TransferProgress) => void;
  /** resume state loaded from IndexedDB */
  resume?: { parts: Uint8Array[]; received: number } | null;
}

export interface FetchBlobResult {
  blob: Blob;
  received: number;
  total: number | null;
  finalMime: string;
  finalUrl: string;
  viaProxy: boolean;
}

export class TransferError extends Error {
  detail?: string;
  constructor(message: string, detail?: string) {
    super(message);
    this.name = "TransferError";
    this.detail = detail;
  }
}

export function proxyTarget(url: string): string {
  return `/api/proxy?url=${encodeURIComponent(url)}`;
}

function isAbort(err: unknown): boolean {
  return (
    err instanceof DOMException && err.name === "AbortError"
  ) || (err instanceof Error && err.name === "AbortError");
}

function mediaContentType(header: string | null): string | null {
  if (!header) return null;
  const mime = header.split(";")[0].trim().toLowerCase();
  return mime.includes("/") ? mime : null;
}

function parseTotal(res: Response, offset: number): number | null {
  const contentRange = res.headers.get("content-range");
  if (contentRange) {
    const m = /\/(\d+)\s*$/.exec(contentRange);
    if (m) return Number(m[1]);
  }
  const len = res.headers.get("content-length");
  if (len && /^\d+$/.test(len)) {
    const n = Number(len);
    if (res.status === 206) return n + offset;
    return n;
  }
  return null;
}

async function openResponse(
  params: FetchBlobParams,
  offset: number,
): Promise<{ res: Response; viaProxy: boolean }> {
  const headers: Record<string, string> = { Accept: "*/*" };
  if (offset > 0) headers.Range = `bytes=${offset}-`;

  const attempt = async (target: string): Promise<Response> =>
    fetch(target, { headers, signal: params.signal, redirect: "follow" });

  let directError: unknown = null;
  try {
    const res = await attempt(params.url);
    // Cross-origin reads that are allowed still return 4xx for hotlink
    // protection — retry those server-side once.
    if (res.status === 401 || res.status === 403) {
      res.body?.cancel().catch(() => undefined);
      directError = new Error(`HTTP ${res.status}`);
    } else {
      return { res, viaProxy: false };
    }
  } catch (err) {
    if (isAbort(err)) throw err;
    directError = err;
  }

  // Fallback: same-origin proxy (handles CORS, mixed content and UA checks).
  try {
    const res = await attempt(proxyTarget(params.url));
    return { res, viaProxy: true };
  } catch (err) {
    if (isAbort(err)) throw err;
    const why = err instanceof Error ? err.message : String(err);
    const directWhy = directError instanceof Error ? directError.message : String(directError ?? "unknown");
    throw new TransferError(
      "The server refused the connection. This host may block downloads or require sign-in.",
      `direct: ${directWhy} · proxy: ${why}`,
    );
  }
}

export async function fetchBlob(params: FetchBlobParams): Promise<FetchBlobResult> {
  let offset = params.resume?.received ?? 0;
  let parts: Uint8Array[] = params.resume?.parts ? [...params.resume.parts] : [];

  let opened = await openResponse(params, offset);

  // 416 = the saved offset is at/behind the end (e.g. we crashed right after the
  // last byte). Start over cleanly instead of failing the transfer.
  if (opened.res.status === 416 && offset > 0) {
    opened.res.body?.cancel().catch(() => undefined);
    parts = [];
    offset = 0;
    opened = await openResponse(params, 0);
  }

  const { res, viaProxy } = opened;

  if (!res.ok && res.status !== 206) {
    const status = res.status;
    res.body?.cancel().catch(() => undefined);
    const map: Record<number, string> = {
      400: "The server rejected the request.",
      401: "The file requires sign-in (401).",
      403: "Access to this file was refused (403).",
      404: "File not found (404) — the link may have expired.",
      410: "The file is no longer available (410).",
      416: "The server could not resume from the saved offset.",
      429: "Too many requests — the host is rate limiting (429).",
      500: "The server failed while serving the file (500).",
      502: "The host is unavailable (502).",
      503: "The host is unavailable (503).",
    };
    throw new TransferError(map[status] ?? `The server returned HTTP ${status}.`, `status ${status}`);
  }

  const contentType = mediaContentType(res.headers.get("content-type"));
  const looksLikeHtml =
    contentType === "text/html" || contentType === "application/xhtml+xml";
  if (looksLikeHtml && (params.expectKind === "video" || params.expectKind === "audio" || params.expectKind === "image")) {
    res.body?.cancel().catch(() => undefined);
    throw new TransferError(
      "This link returns a web page, not a file. It may need sign-in, or the media is protected — DWYC will not bypass access controls.",
      contentType ?? "",
    );
  }

  // A 200 while we hold partial bytes means the server ignored our Range header.
  if (res.status === 200 && offset > 0) {
    parts = [];
    offset = 0;
  }

  const total = parseTotal(res, offset);
  const finalMime = contentType && contentType !== "application/octet-stream"
    ? contentType
    : params.mime || contentType || "application/octet-stream";

  if (!res.body) {
    throw new TransferError("The server sent an empty response body.");
  }

  const reader = res.body.getReader();
  let received = offset;
  let lastTick = performance.now();
  let lastBytes = received;
  let speed = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        parts.push(value);
        received += value.byteLength;
      }
      const now = performance.now();
      if (now - lastTick >= 200) {
        const dt = (now - lastTick) / 1000;
        const inst = (received - lastBytes) / 1024 / dt;
        speed = speed > 0 ? speed * 0.7 + inst * 0.3 : inst;
        lastTick = now;
        lastBytes = received;
        params.onProgress({ received, speed, total });
      }
    }
  } catch (err) {
    if (isAbort(err)) {
      if (params.intent() === "pause" && parts.length > 0) {
        await putPartial(params.jobId, new Blob(parts as BlobPart[], { type: finalMime }));
      } else {
        await deletePartial(params.jobId);
      }
      params.onProgress({ received, speed: 0, total });
      throw params.intent() === "pause" ? new PauseError() : new CancelError();
    }
    // Connection dropped: keep what we already received so Retry can resume.
    if (parts.length > 0) {
      await putPartial(params.jobId, new Blob(parts as BlobPart[], { type: finalMime })).catch(
        () => undefined,
      );
    }
    throw new TransferError(
      "The connection dropped mid-transfer. The bytes received were kept — press Retry to resume.",
      err instanceof Error ? err.message : String(err),
    );
  } finally {
    try {
      await reader.cancel().catch(() => undefined);
    } catch {
      /* ignore */
    }
  }

  params.onProgress({ received, speed: 0, total });

  if (received === 0) {
    throw new TransferError("The server returned no data.");
  }
  if (total !== null && received < total) {
    throw new TransferError(
      `Transfer stopped early (${received} of ${total} bytes).`,
      "truncated",
    );
  }

  await deletePartial(params.jobId);
  return {
    blob: new Blob(parts as BlobPart[], { type: finalMime }),
    received,
    total: total ?? received,
    finalMime,
    finalUrl: res.url || params.url,
    viaProxy,
  };
}

/** Load bytes persisted by a previous pause so resume can use a Range request. */
export async function loadResume(jobId: string): Promise<{ parts: Uint8Array[]; received: number } | null> {
  try {
    const blob = await getPartial(jobId);
    if (!blob || blob.size === 0) return null;
    const buf = await blob.arrayBuffer();
    return { parts: [new Uint8Array(buf)], received: blob.size };
  } catch {
    return null;
  }
}

export async function discardPartial(jobId: string): Promise<void> {
  await deletePartial(jobId);
}
