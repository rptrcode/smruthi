/**
 * Lightweight, zero-dependency Markdown block & inline parser for Journal notes.
 * Pure functions so it can be unit-tested cleanly without a browser.
 */

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3; text: string; lineIndex: number }
  | { type: "checkbox"; checked: boolean; text: string; lineIndex: number }
  | { type: "bullet"; text: string; lineIndex: number }
  | { type: "numbered"; number: string; text: string; lineIndex: number }
  | { type: "paragraph"; text: string; lineIndex: number };

export type InlineToken =
  | { type: "text"; value: string }
  | { type: "bold"; value: string }
  | { type: "italic"; value: string }
  | { type: "code"; value: string }
  | { type: "link"; label: string; href: string };

export function parseMarkdownBlocks(source: string): MarkdownBlock[] {
  const lines = source.split("\n");
  const blocks: MarkdownBlock[] = [];
  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx];
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push({
        type: "heading",
        level: headingMatch[1].length as 1 | 2 | 3,
        text: headingMatch[2],
        lineIndex: idx,
      });
      continue;
    }

    const checkboxMatch = /^[-*]\s+\[([ xX])\]\s*(.*)$/.exec(trimmed);
    if (checkboxMatch) {
      blocks.push({
        type: "checkbox",
        checked: checkboxMatch[1].toLowerCase() === "x",
        text: checkboxMatch[2],
        lineIndex: idx,
      });
      continue;
    }

    const bulletMatch = /^[-*]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      blocks.push({ type: "bullet", text: bulletMatch[1], lineIndex: idx });
      continue;
    }

    const numMatch = /^(\d+)\.\s+(.+)$/.exec(trimmed);
    if (numMatch) {
      blocks.push({ type: "numbered", number: numMatch[1], text: numMatch[2], lineIndex: idx });
      continue;
    }

    blocks.push({ type: "paragraph", text: raw, lineIndex: idx });
  }
  return blocks;
}

export function toggleCheckboxLine(source: string, lineIndex: number): string {
  const lines = source.split("\n");
  if (lineIndex < 0 || lineIndex >= lines.length) return source;
  lines[lineIndex] = lines[lineIndex].replace(
    /^(\s*[-*]\s+\[)([ xX])(\])/,
    (_full, prefix: string, state: string, suffix: string) =>
      `${prefix}${state.toLowerCase() === "x" ? " " : "x"}${suffix}`,
  );
  return lines.join("\n");
}

export function parseInlineTokens(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: "text", value: text.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      tokens.push({ type: "bold", value: token.slice(2, -2) });
    } else if (token.startsWith("`") && token.endsWith("`")) {
      tokens.push({ type: "code", value: token.slice(1, -1) });
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(token);
      if (linkMatch) {
        tokens.push({ type: "link", label: linkMatch[1], href: linkMatch[2] });
      } else {
        tokens.push({ type: "text", value: token });
      }
    } else if (token.startsWith("*") && token.endsWith("*")) {
      tokens.push({ type: "italic", value: token.slice(1, -1) });
    }
    lastIndex = pattern.lastIndex;
  }
  if (lastIndex < text.length) {
    tokens.push({ type: "text", value: text.slice(lastIndex) });
  }
  return tokens;
}

export function matchesNestedTag(entryTags: string[], selectedTag: string): boolean {
  const target = selectedTag.trim().toLocaleLowerCase();
  if (!target) return true;
  return entryTags.some((tag) => {
    const normalized = tag.trim().toLocaleLowerCase();
    return normalized === target || normalized.startsWith(`${target}/`);
  });
}
