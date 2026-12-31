import type { ComponentType } from "react";
import { useI18n } from "../lib/i18n";

export interface IconTileProps {
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  active?: boolean;
  badge?: number;
  tone?: "default" | "accent" | "warm" | "danger";
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  type?: "button" | "submit";
  className?: string;
}

export function IconTile({
  icon: Icon,
  label,
  active = false,
  badge,
  tone = "default",
  size = "md",
  showLabel = true,
  disabled = false,
  onClick,
  type = "button",
  className = "",
}: IconTileProps) {
  const { showIconLabels } = useI18n();
  const renderLabel = showLabel && showIconLabels;

  const sizeClass = renderLabel
    ? size === "sm"
      ? "min-h-[3.35rem] min-w-[3.5rem] max-w-[5.5rem] shrink-0 flex-col gap-0.5 rounded-xl px-1.5 py-1.5"
      : "min-h-[3.35rem] w-full sm:w-auto sm:min-w-[4.25rem] flex-col gap-0.5 rounded-xl px-1.5 py-1.5"
    : size === "sm"
      ? "h-11 w-11 rounded-xl"
      : size === "lg"
      ? "h-12 w-12 rounded-2xl"
      : "h-11 w-11 rounded-xl";
  const iconClass = renderLabel
    ? "h-5 w-5 shrink-0"
    : size === "sm"
      ? "h-[18px] w-[18px]"
      : size === "lg"
      ? "h-6 w-6"
      : "h-[22px] w-[22px]";

  let toneClass =
    "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]";

  if (tone === "accent") {
    toneClass = "btn-accent border-transparent shadow-md";
  } else if (tone === "warm") {
    toneClass = active
      ? "border-amber-500 bg-amber-500 text-slate-950"
      : "border-amber-500/35 bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:border-amber-500";
  } else if (tone === "danger") {
    toneClass = "border-transparent bg-rose-600 text-white shadow-md hover:bg-rose-500";
  } else if (active) {
    toneClass = "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]";
  }

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={active || undefined}
      className={`relative inline-flex shrink-0 items-center justify-center border transition active:scale-95 disabled:opacity-45 ${sizeClass} ${toneClass} ${className}`}
    >
      <Icon className={iconClass} strokeWidth={active ? 2.25 : 1.9} />
      {renderLabel ? (
        <span className="max-w-full truncate text-[10px] font-semibold leading-tight">
          {label}
        </span>
      ) : (
        <span className="sr-only">{label}</span>
      )}
      {badge !== undefined && badge > 0 && (
        <span className="pointer-events-none absolute -right-1.5 -top-1.5 inline-flex h-[1.15rem] min-w-[1.25rem] items-center justify-center rounded-full bg-[var(--accent-primary)] px-1 text-[10px] font-extrabold leading-none text-[var(--accent-contrast)] shadow-sm">
          {badge > 999 ? "999+" : badge}
        </span>
      )}
    </button>
  );
}
