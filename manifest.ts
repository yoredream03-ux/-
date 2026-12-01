import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DWYC Media Downloader",
    short_name: "DWYC",
    description:
      "Real download engine for authorised direct media links, with an offline Vault, folders, previews and honest platform limits.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#111214",
    theme_color: "#111214",
    categories: ["utilities", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
    shortcuts: [
      { name: "New download", url: "/#/home" },
      { name: "Vault", url: "/#/vault" },
      { name: "Music", url: "/#/music" },
    ],
  };
}
