# DWYC MEDIA DOWNLOADER

A production-oriented, installable **PWA** media downloader with a real HTTP transfer engine, an
offline **Vault** file manager, and an honest platform-integration layer.

> Environment note: this project is a web environment (Next.js + PostgreSQL), so the deliverable is
> the **installable PWA** option described in the brief rather than an APK. Native Android
> capabilities that would require a compiled APK are listed at the bottom of this file and inside
> the app's **Me** tab.

---

## 1. What is implemented

| Area | Status |
| --- | --- |
| Transfer engine (streaming fetch, byte-accurate progress, measured speed) | ✅ real |
| Pause / resume via persisted partial bytes + HTTP `Range` | ✅ real |
| Cancel / retry / duplicate prevention | ✅ real |
| CORS + mixed-content fallback through same-origin `/api/proxy` | ✅ real |
| URL validation, SSRF (private network) guard, filename sanitising / traversal guard | ✅ real |
| Resolve endpoint: HEAD/ranged-GET probe of content type, size, ranges | ✅ real |
| Quality options: only renditions that actually respond are shown (probed siblings) | ✅ real |
| Vault: IndexedDB (metadata + blobs), folders, search, sort, multi-select, move, rename, delete, favorite, share, previews | ✅ real |
| Offline Vault (service worker shell + cached assets) | ✅ real |
| PostgreSQL history via Drizzle (`downloads`, `platforms`) | ✅ real |
| 6-tab navigation: Home · Browser · Explore · Music · Vault · Me | ✅ real |
| Dark/light mode (Material-3 style tokens), animations, reduced-motion support | ✅ real |
| PWA manifest + icons + service worker | ✅ real |
| Platform policy layer (no DRM/paywall/private-account bypass) | ✅ real |

---

## 2. Install & build

```bash
npm install
npm run dev          # http://localhost:3000

npm run build        # production build
npm run start        # serve it

npx drizzle-kit push # apply src/db/schema.ts to DATABASE_URL
node scripts/gen-icons.mjs   # regenerate public/icon-*.png (no image tooling needed)
```

Install on Android: open the served URL in Chrome → menu → **Add to Home screen** → **Install**.
The app runs standalone, with an offline app shell.

---

## 3. Architecture

```
src/
├─ app/
│  ├─ page.tsx               → <App/> (client shell)
│  ├─ layout.tsx             → fonts, theme bootstrap, metadata, manifest link
│  ├─ manifest.ts            → PWA manifest
│  ├─ icon.svg               → favicon / icon
│  └─ api/
│     ├─ resolve/            → validates + probes a URL, policy check, quality probing
│     ├─ proxy/              → streams a file through our origin (CORS / mixed content)
│     ├─ downloads/          → history CRUD (PostgreSQL)
│     ├─ downloads/[id]/     → patch/delete one record
│     ├─ platforms/          → platform registry (self-seeding)
│     └─ health/             → liveness probe
├─ components/
│  ├─ App.tsx                → shell, rail nav, FAB quick-download, toasts, SW registration
│  ├─ store.tsx              → jobs, vault, theme, toasts, history (React context)
│  ├─ engine.ts              → streaming fetch, pause/resume/cancel, proxy fallback
│  ├─ UrlDeck.tsx            → URL input + resolve result + quality selector
│  ├─ DownloadCard.tsx       → live transfer card
│  ├─ PreviewModal.tsx       → preview / details / rename / share / delete
│  └─ tabs/                  → Home, Browser, Explore, Music, Vault, Me
├─ lib/
│  ├─ url.ts                 → validation, SSRF guard, sanitising, mime/kind mapping
│  ├─ platforms.ts           → capability catalogue
│  ├─ idb.ts                 → IndexedDB Vault (files/blobs/partials/folders)
│  ├─ share.ts               → Web Share API + download fallback
│  └─ format.ts              → bytes/speed/time formatting
└─ db/                       → Drizzle client + schema
public/sw.js                 → offline shell service worker
```

**Download flow**

1. `POST /api/resolve` — validate URL, refuse unsupported platforms *before* any network call,
   `HEAD` (or ranged `GET`) to read `content-type`, `content-length`, `accept-ranges`,
   `content-disposition`; probe sibling URLs for alternate renditions when a quality token exists.
2. `GET /api/engine → engine.fetchBlob()` — direct `fetch` first; on CORS/mixed-content/401/403 it
   retries through `/api/proxy?url=…` with the same `Range` header.
3. Reader loop accumulates chunks, computes throughput (EMA over 200 ms ticks), reports progress.
4. Pause persists accumulated bytes to the `partials` store; resume issues
   `Range: bytes=<offset>-` and continues (or restarts cleanly if the server ignores ranges).
5. The assembled `Blob` is written to `files` + `blobs`, the Vault refreshes, and a row is inserted
   into `downloads` (PostgreSQL).

No progress value in this app is fabricated — every number comes from bytes actually received.

---

## 4. Supported / unsupported platforms

**Works today**

- **Direct file links** (MP4, WebM, MKV, MOV, MP3, M4A, WAV, OGG, FLAC, JPG, PNG, WEBP, GIF, PDF, TXT)
  — any http(s) URL a server openly serves.

**Official-API only** (the app points you to the provider's own authorised route and never extracts):

- Instagram (Graph API), Facebook (Graph API), X/Twitter (X API), Pinterest (API),
  Reddit (official API), Threads (Threads API), Telegram (Bot API for your own bot),
  Vimeo & similar (provider API / files you own).

**Not permitted — refused with an explanation and an authorised alternative:**

- YouTube, TikTok, Snapchat (and any DRM-protected, paywalled, geo-blocked or
  private/account-gated media; HLS/DASH manifests are also declined).

---

## 5. Native Android capabilities that need an APK

| Capability | Why it needs a native build |
| --- | --- |
| `DownloadManager` / `WorkManager` background transfers | survives app exit, OS-scheduled |
| System notification progress | `NotificationManager` + foreground service |
| Scoped storage writes to `Download/` | `MediaStore` (Android 10+) or SAF |
| `ConnectivityManager` callbacks | native network monitoring (PWA uses online/offline events) |
| Share sheet via `FileProvider` intents | `Intent.ACTION_SEND` |

The PWA covers everything else: engine, resume, Vault, folders, previews, sharing, offline.

---

## 6. Testing

Run:

```bash
npx next typegen && npm exec tsc -- --noEmit   # types
npm run build                                   # production build
npm run start                                   # then exercise /api/health, /api/platforms,
                                                # /api/resolve, /api/proxy and the UI
```

The **Me → Testing report** section inside the app lists each check and how it was verified.

---

## 7. Security

- Only `http`/`https`; credentials-in-URL links rejected.
- Loopback, RFC1918, link-local, `.local/.internal` and cloud-metadata hosts refused (client **and**
  server, including redirect targets).
- Filenames sanitised: separators, traversal, control chars, reserved chars, length cap.
- `Range` header allow-listed on the proxy (no header injection).
- No API keys in the client bundle; all server secrets stay in `process.env`.
- No script injection into third-party sites; only URLs the user explicitly submits are probed.
