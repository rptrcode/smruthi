import { CheckSquare } from "lucide-react";
import { useI18n } from "../../lib/i18n";
import { parseInlineTokens, parseMarkdownBlocks } from "./markdown";

interface MarkdownBodyProps {
  body: string;
  onToggleCheckbox?: (lineIndex: number) => void;
  onPromoteCheckbox?: (text: string) => void;
}

function InlineText({ text }: { text: string }) {
  const tokens = parseInlineTokens(text);
  return (
    <>
      {tokens.map((tok, idx) => {
        if (tok.type === "bold") return <strong key={idx} className="font-semibold text-[var(--text-primary)]">{tok.value}</strong>;
        if (tok.type === "italic") return <em key={idx}>{tok.value}</em>;
        if (tok.type === "code") {
          return (
            <code key={idx} className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs">
              {tok.value}
            </code>
          );
        }
        if (tok.type === "link") {
          return (
            <a
              key={idx}
              href={tok.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--accent-primary)] underline break-all"
            >
              {tok.label}
            </a>
          );
        }
        return <span key={idx}>{tok.value}</span>;
      })}
    </>
  );
}

export function MarkdownBody({ body, onToggleCheckbox, onPromoteCheckbox }: MarkdownBodyProps) {
  const { t } = useI18n();
  const blocks = parseMarkdownBlocks(body);

  return (
    <div className="selectable-content space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
      {blocks.map((block) => {
        if (block.type === "heading") {
          const cls =
            block.level === 1
              ? "text-base font-bold text-[var(--text-primary)] pt-1"
              : block.level === 2
                ? "text-sm font-bold text-[var(--text-primary)] pt-1"
                : "text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] pt-1";
          return (
            <div key={block.lineIndex} className={cls}>
              <InlineText text={block.text} />
            </div>
          );
        }

        if (block.type === "checkbox") {
          return (
            <div key={block.lineIndex} className="flex items-start gap-2 rounded-xl bg-[var(--bg-subtle)]/50 px-2.5 py-1.5">
              <input
                type="checkbox"
                checked={block.checked}
                disabled={!onToggleCheckbox}
                onChange={() => onToggleCheckbox?.(block.lineIndex)}
                className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent-primary)]"
              />
              <span className={`min-w-0 flex-1 break-words ${block.checked ? "line-through text-[var(--text-muted)]" : ""}`}>
                <InlineText text={block.text} />
              </span>
              {!block.checked && block.text.trim() && onPromoteCheckbox && (
                <button
                  type="button"
                  onClick={() => onPromoteCheckbox(block.text.trim())}
                  title={t("journal_promote_checkbox")}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
                >
                  <CheckSquare className="h-3 w-3" />
                  <span>{t("journal_to_task_short")}</span>
                </button>
              )}
            </div>
          );
        }

        if (block.type === "bullet") {
          return (
            <div key={block.lineIndex} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]" />
              <span className="min-w-0 flex-1 break-words">
                <InlineText text={block.text} />
              </span>
            </div>
          );
        }

        if (block.type === "numbered") {
          return (
            <div key={block.lineIndex} className="flex items-start gap-2 pl-1">
              <span className="shrink-0 text-xs font-bold text-[var(--text-muted)]">{block.number}.</span>
              <span className="min-w-0 flex-1 break-words">
                <InlineText text={block.text} />
              </span>
            </div>
          );
        }

        return (
          <p key={block.lineIndex} className="whitespace-pre-wrap break-words">
            <InlineText text={block.text} />
          </p>
        );
      })}
    </div>
  );
}
