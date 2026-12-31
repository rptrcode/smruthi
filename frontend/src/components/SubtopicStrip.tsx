import { Children, isValidElement, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronUp, type LucideIcon } from "lucide-react";
import type { IconTileProps } from "./IconTile";

interface SubtopicOption {
  key: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  disabled: boolean;
  badge?: number;
  onClick: () => void;
}

export function SubtopicStrip({ children, label }: { children: ReactNode; label: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const options = Children.toArray(children).flatMap((child, index): SubtopicOption[] => {
    if (!isValidElement<IconTileProps>(child)) return [];
    const { label: optionLabel, icon, active = false, disabled = false, badge, onClick } = child.props;
    if (typeof optionLabel !== "string" || typeof onClick !== "function") return [];
    return [{ key: `${index}-${optionLabel}`, label: optionLabel, icon: icon as LucideIcon, active, disabled, badge, onClick }];
  });
  const selectedOption = options.find((option) => option.active) ?? options[0];

  return (
    <div role="group" aria-label={label} className="relative mx-auto w-full min-w-0 max-w-5xl px-3 py-1.5 sm:px-5">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls="mobile-subtopic-options"
        onClick={() => setIsOpen((open) => !open)}
        className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-left sm:hidden"
      >
        {selectedOption && <selectedOption.icon className="h-5 w-5 shrink-0 text-[var(--accent-primary)]" />}
        <span className="truncate text-xs text-[var(--text-muted)]">{label}</span>
        <span aria-hidden="true" className="text-[var(--text-muted)]">›</span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--text-primary)]">
          {selectedOption?.label ?? label}
        </span>
        {isOpen ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
      </button>

      {isOpen && (
        <div
          id="mobile-subtopic-options"
          className="absolute left-3 right-3 top-full z-40 mt-1 max-h-[40dvh] overflow-y-auto overscroll-contain rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] p-2 shadow-2xl sm:hidden"
        >
          {options.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.key}
                type="button"
                disabled={option.disabled}
                aria-pressed={option.active || undefined}
                onClick={() => {
                  option.onClick();
                  setIsOpen(false);
                }}
                className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition disabled:opacity-50 ${
                  option.active
                    ? "bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="min-w-0 flex-1 truncate font-semibold">{option.label}</span>
                {option.badge !== undefined && option.badge > 0 && (
                  <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-bold">{option.badge}</span>
                )}
                {option.active && <Check className="h-4 w-4 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}

      <div className="hidden w-full min-w-0 flex-wrap items-center gap-1 sm:flex sm:justify-center sm:gap-2">
        {children}
      </div>
    </div>
  );
}
