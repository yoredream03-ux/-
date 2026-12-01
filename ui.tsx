"use client";

import React from "react";
import { formatBytes } from "@/lib/format";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function Card({
  children,
  className,
  as: Tag = "div",
}: {
  children: React.ReactNode;
  className?: string;
  as?: "div" | "section" | "article";
}) {
  return <Tag className={cx("card", className)}>{children}</Tag>;
}

export function SectionTitle({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <h2 className="section-title">{children}</h2>
      {action}
    </div>
  );
}

export function Chip({
  children,
  tone = "neutral",
  onClick,
  active,
  title,
}: {
  children: React.ReactNode;
  tone?: "neutral" | "accent" | "success" | "warn" | "danger";
  onClick?: () => void;
  active?: boolean;
  title?: string;
}) {
  const className = cx(
    "chip",
    active && "chip-active",
    tone === "accent" && "chip-accent",
    tone === "success" && "chip-success",
    tone === "warn" && "chip-warn",
    tone === "danger" && "chip-danger",
    onClick && "cursor-pointer",
  );
  if (onClick) {
    return (
      <button type="button" className={className} onClick={onClick} title={title}>
        {children}
      </button>
    );
  }
  return (
    <span className={className} title={title}>
      {children}
    </span>
  );
}

export function Button({
  children,
  onClick,
  variant = "filled",
  size = "md",
  disabled,
  type = "button",
  title,
  className,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "filled" | "tonal" | "ghost" | "outline" | "danger";
  size?: "sm" | "md";
  disabled?: boolean;
  type?: "button" | "submit";
  title?: string;
  className?: string;
}) {
  return (
    <button
      type={type}
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "btn",
        `btn-${variant}`,
        size === "sm" && "btn-sm",
        disabled && "btn-disabled",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Determinate when the server reports a size, indeterminate otherwise. */
export function ProgressBar({
  value,
  total,
  indeterminate,
  compact,
}: {
  value: number;
  total?: number | null;
  indeterminate?: boolean;
  compact?: boolean;
}) {
  const pct =
    !indeterminate && total && total > 0
      ? Math.min(100, (value / total) * 100)
      : null;
  return (
    <div className={cx("progress", compact && "progress-compact")} aria-hidden="true">
      <div
        className={cx("progress-fill", pct === null && !indeterminate && "progress-indeterminate")}
        style={pct !== null ? { width: `${pct.toFixed(2)}%` } : undefined}
      />
    </div>
  );
}

export function EmptyState({
  image,
  title,
  body,
  action,
}: {
  image?: string;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      {image ? (
        <div className="empty-media">
          <img src={image} alt="" />
          <div className="empty-scrim" />
        </div>
      ) : null}
      <h3>{title}</h3>
      <p>{body}</p>
      {action ? <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="stat">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
      {hint ? <span className="stat-hint">{hint}</span> : null}
    </div>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-grip" />
        <div className="sheet-head">
          <h3>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Bytes({ value }: { value: number | null | undefined }) {
  return <span className="tabular">{formatBytes(value)}</span>;
}

export function KindGlyph({ kind }: { kind: string }) {
  const map: Record<string, string> = {
    video: "▶",
    audio: "♪",
    image: "◆",
    document: "▤",
    website: "🔗",
    unknown: "•",
  };
  return <span className={`glyph glyph-${kind}`}>{map[kind] ?? "•"}</span>;
}
