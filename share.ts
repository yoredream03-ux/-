/** Client-side file sharing / saving helpers (Web Share API with fallbacks). */

export function triggerSave(url: string, filename: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function shareFile(
  url: string,
  filename: string,
  mime: string,
): Promise<"shared" | "saved" | "unsupported" | "canceled"> {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const file = new File([blob], filename, { type: mime || blob.type });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: filename });
      return "shared";
    }
    triggerSave(url, filename);
    return "saved";
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") return "canceled";
    try {
      triggerSave(url, filename);
      return "saved";
    } catch {
      return "unsupported";
    }
  }
}
