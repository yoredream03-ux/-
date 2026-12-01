import type { PlatformInfo } from "./types";

/**
 * Platform capability catalogue.
 *
 * Policy meanings:
 *  - direct         : direct media/file links are fetched as-is (this is what the
 *                     engine actually downloads).
 *  - official-api   : downloading is only performed through the platform's own
 *                     authorised API for content the user owns or is licensed to.
 *  - unsupported    : the platform's terms do not permit third-party media
 *                     extraction. The app refuses and offers an authorised route.
 *
 * Nothing here bypasses DRM, paywalls, private-account restrictions or
 * platform access controls.
 */
export const PLATFORM_CATALOGUE: PlatformInfo[] = [
  {
    id: "direct",
    name: "Direct links",
    hosts: ["*"],
    policy: "direct",
    summary:
      "Any direct http(s) link that serves a file — MP4, WebM, MKV, MP3, M4A, WAV, OGG, JPG, PNG, WEBP, GIF, PDF, TXT — is validated, probed and downloaded by the built-in engine.",
    alternative: null,
    docsUrl: null,
  },
  {
    id: "tiktok",
    name: "TikTok",
    hosts: ["tiktok.com", "vt.tiktok.com", "vm.tiktok.com"],
    policy: "unsupported",
    summary:
      "TikTok's terms prohibit extracting other users' videos. No extraction is attempted.",
    alternative:
      "Use TikTok's in-app Save video for posts that allow it, or the official TikTok API for content you own.",
    docsUrl: "https://developers.tiktok.com/doc/",
  },
  {
    id: "instagram",
    name: "Instagram",
    hosts: ["instagram.com", "instagr.am", "cdninstagram.com"],
    policy: "official-api",
    summary:
      "Public post media may be retrieved only through the Instagram Graph API for accounts and content you manage.",
    alternative:
      "Use the Instagram Graph API / Content Publishing API for your own media, or the in-app Save for posts that allow it.",
    docsUrl: "https://developers.facebook.com/docs/instagram-api",
  },
  {
    id: "youtube",
    name: "YouTube",
    hosts: ["youtube.com", "youtu.be", "m.youtube.com"],
    policy: "unsupported",
    summary:
      "Downloading streams outside the official player violates YouTube's Terms of Service. No stream extraction is performed.",
    alternative:
      "Use YouTube Premium offline downloads, YouTube Music offline, or YouTube's official Data API for metadata of your own content.",
    docsUrl: "https://developers.google.com/youtube",
  },
  {
    id: "facebook",
    name: "Facebook",
    hosts: ["facebook.com", "fb.watch", "fbcdn.net"],
    policy: "official-api",
    summary:
      "Only media published by Pages or Apps you control can be fetched, through the Graph API.",
    alternative: "Use the Graph API for your own Page media, or the in-app Save video option.",
    docsUrl: "https://developers.facebook.com/docs/graph-api",
  },
  {
    id: "x",
    name: "X (Twitter)",
    hosts: ["x.com", "twitter.com", "t.co", "twimg.com"],
    policy: "official-api",
    summary:
      "Tweet media is available to approved developers through the X API for permitted use cases only.",
    alternative:
      "Use the X API v2 media endpoints with your own developer project, or the in-app bookmark/save feature.",
    docsUrl: "https://developer.x.com/en/docs/twitter-api",
  },
  {
    id: "pinterest",
    name: "Pinterest",
    hosts: ["pinterest.com", "pin.it", "pinterest.cc"],
    policy: "official-api",
    summary:
      "Pin media is retrievable through the official API for your own boards and for licensed use.",
    alternative: "Use the Pinterest API for your Pins, or Save from the Pinterest app.",
    docsUrl: "https://developers.pinterest.com/",
  },
  {
    id: "snapchat",
    name: "Snapchat",
    hosts: ["snapchat.com", "snap.com"],
    policy: "unsupported",
    summary:
      "Snapchat content is protected and ephemeral; extraction is not supported and not attempted.",
    alternative: "Use Snapchat's own export/share options for content you created.",
    docsUrl: null,
  },
  {
    id: "reddit",
    name: "Reddit",
    hosts: ["reddit.com", "redd.it", "v.redd.it", "i.redd.it"],
    policy: "official-api",
    summary:
      "Post media URLs can be read through the official Reddit API for permitted, non-commercial use.",
    alternative: "Register an app at reddit.com/prefs/apps and use the Reddit API.",
    docsUrl: "https://www.reddit.com/dev/api",
  },
  {
    id: "threads",
    name: "Threads",
    hosts: ["threads.net", "threads.com"],
    policy: "official-api",
    summary:
      "Threads media is accessible through the Threads Graph API for content you publish.",
    alternative: "Use the Threads API for your own threads and media.",
    docsUrl: "https://developers.facebook.com/docs/threads",
  },
  {
    id: "telegram",
    name: "Telegram",
    hosts: ["t.me", "telegram.me", "telegram.org"],
    policy: "official-api",
    summary:
      "Files are available through the Bot API for chats where your bot is a member; private channels are never accessed.",
    alternative: "Use the Bot API get_file for files shared with your own bot, or the client's Save to gallery.",
    docsUrl: "https://core.telegram.org/bots/api",
  },
  {
    id: "vimeo",
    name: "Vimeo & others",
    hosts: ["vimeo.com", "dailymotion.com", "streamable.com"],
    policy: "official-api",
    summary:
      "Direct file URLs exposed by a site (for example a CDN link you own) download normally; DRM-protected or logged-in streams are not touched.",
    alternative: "Use the provider's developer API or export your own project files.",
    docsUrl: null,
  },
];

export function matchPlatform(hostname: string): PlatformInfo | null {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  for (const p of PLATFORM_CATALOGUE) {
    if (p.hosts[0] === "*") continue;
    for (const h of p.hosts) {
      if (host === h || host.endsWith(`.${h}`)) return p;
    }
  }
  return null;
}

export const PLATFORM_POLICY_LABEL: Record<PlatformInfo["policy"], string> = {
  direct: "Supported",
  "official-api": "Official API only",
  unsupported: "Not permitted",
};
