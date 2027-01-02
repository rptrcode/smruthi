import { describe, expect, it } from "vitest";
import { matchesNestedTag, parseInlineTokens, parseMarkdownBlocks, toggleCheckboxLine } from "./markdown";

describe("journal markdown helpers", () => {
  it("parses headings, checkboxes, bullets, numbered lists, and paragraphs", () => {
    const src = [
      "## Morning Plan",
      "- [ ] Pack rain jacket",
      "- [x] Charge camera",
      "- Coffee stop",
      "1. Leave by 6 AM",
      "Regular **bold** and `code` line",
    ].join("\n");

    const blocks = parseMarkdownBlocks(src);
    expect(blocks.map((b) => b.type)).toEqual([
      "heading",
      "checkbox",
      "checkbox",
      "bullet",
      "numbered",
      "paragraph",
    ]);
    expect(blocks[1]).toMatchObject({ type: "checkbox", checked: false, text: "Pack rain jacket", lineIndex: 1 });
    expect(blocks[2]).toMatchObject({ type: "checkbox", checked: true, text: "Charge camera", lineIndex: 2 });
  });

  it("toggles checkbox lines cleanly without touching other lines", () => {
    const src = "## List\n- [ ] First\n- [x] Second";
    const toggledOnce = toggleCheckboxLine(src, 1);
    expect(toggledOnce).toBe("## List\n- [x] First\n- [x] Second");
    const toggledBack = toggleCheckboxLine(toggledOnce, 2);
    expect(toggledBack).toBe("## List\n- [x] First\n- [ ] Second");
  });

  it("parses inline bold, italic, code, and safe https links", () => {
    const tokens = parseInlineTokens("Check **Smruthi** *app* `v1` [site](https://smruthi.siritech.cc)");
    expect(tokens).toEqual([
      { type: "text", value: "Check " },
      { type: "bold", value: "Smruthi" },
      { type: "text", value: " " },
      { type: "italic", value: "app" },
      { type: "text", value: " " },
      { type: "code", value: "v1" },
      { type: "text", value: " " },
      { type: "link", label: "site", href: "https://smruthi.siritech.cc" },
    ]);
  });

  it("matches hierarchical nested tags by parent prefix", () => {
    expect(matchesNestedTag(["travel/coorg", "coffee"], "travel")).toBe(true);
    expect(matchesNestedTag(["travel/coorg"], "travel/coorg")).toBe(true);
    expect(matchesNestedTag(["traveler"], "travel")).toBe(false);
  });
});
