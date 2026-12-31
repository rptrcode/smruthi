import { describe, expect, it } from "vitest";
import { normalizeTextSize } from "./theme";

describe("text-size preference normalization", () => {
  it.each([
    ["compact", "compact"],
    ["standard", "standard"],
    ["large", "large"],
    ["extra_large", "extra_large"],
    ["extra_extra_large", "extra_extra_large"],
    ["LARGE", "large"],
    ["unknown", "standard"],
    [null, "standard"],
  ])("normalizes %s to %s", (value, expected) => {
    expect(normalizeTextSize(value)).toBe(expected);
  });
});
