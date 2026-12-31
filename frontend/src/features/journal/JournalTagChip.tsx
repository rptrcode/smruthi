import type { CSSProperties } from "react";
import type { JournalTag } from "../../types/api";

function tagColorStyle(color: string | null | undefined): CSSProperties | undefined {
  if (!color) return undefined;
  const match = /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.exec(color);
  if (!match) return undefined;

  const raw = match[1];
  const alpha = raw.length === 8 ? Number.parseInt(raw.slice(0, 2), 16) / 255 : 1;
  const rgb = raw.length === 8 ? raw.slice(2) : raw;
  const channels = [0, 2, 4].map((offset) => Number.parseInt(rgb.slice(offset, offset + 2), 16));
  const visibleChannels = channels.map((channel) => channel * alpha + 255 * (1 - alpha));
  const linear = visibleChannels.map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  const foreground = luminance > 0.42 ? "#172033" : "#ffffff";
  return {
    backgroundColor: `rgba(${channels.join(", ")}, ${alpha})`,
    borderColor: `rgba(${channels.join(", ")}, ${Math.max(alpha, 0.42)})`,
    color: foreground,
  };
}

export function JournalTagChip({
  name,
  definition,
  count,
  className = "",
}: {
  name: string;
  definition?: JournalTag;
  count?: number;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-transparent bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] ${className}`}
      style={tagColorStyle(definition?.color)}
    >
      {name}
      {count !== undefined && <span className="ml-1 opacity-75">({count})</span>}
    </span>
  );
}
