import type { TextSizeType, ThemeStyleType, ThemeType } from "../types/api";
import type { MessageKey } from "./messageKeys";

export interface ThemeStyleOption {
  id: ThemeStyleType;
  labelKey: MessageKey;
  descriptionKey: MessageKey;
  swatch: string;
  lightMetaColor: string;
  darkMetaColor: string;
}

export const THEME_STYLES: readonly ThemeStyleOption[] = [
  {
    id: "aurora",
    labelKey: "theme_aurora",
    descriptionKey: "theme_desc_aurora",
    swatch: "linear-gradient(135deg, #061318 45%, #14b8a6 55%)",
    lightMetaColor: "#eef6f8",
    darkMetaColor: "#061318",
  },
  {
    id: "editorial",
    labelKey: "theme_editorial",
    descriptionKey: "theme_desc_editorial",
    swatch: "linear-gradient(135deg, #f8f3ea 45%, #ea580c 55%)",
    lightMetaColor: "#f8f3ea",
    darkMetaColor: "#171310",
  },
  {
    id: "retro",
    labelKey: "theme_retro",
    descriptionKey: "theme_desc_retro",
    swatch: "linear-gradient(135deg, #281912 45%, #f59e0b 55%)",
    lightMetaColor: "#f5ebd9",
    darkMetaColor: "#1c120d",
  },
  {
    id: "midnight",
    labelKey: "theme_midnight",
    descriptionKey: "theme_desc_midnight",
    swatch: "linear-gradient(135deg, #070614 45%, #8b5cf6 55%)",
    lightMetaColor: "#eef0ff",
    darkMetaColor: "#070614",
  },
  {
    id: "vivid",
    labelKey: "theme_vivid",
    descriptionKey: "theme_desc_vivid",
    swatch: "linear-gradient(135deg, #071426 18%, #3b82f6 42%, #ec4899 65%, #f59e0b 84%, #14b8a6 100%)",
    lightMetaColor: "#f1f5f9",
    darkMetaColor: "#071426",
  },
  {
    id: "minimal",
    labelKey: "theme_minimal",
    descriptionKey: "theme_desc_minimal",
    swatch: "linear-gradient(135deg, #0c0c0e 45%, #fafafa 55%)",
    lightMetaColor: "#ffffff",
    darkMetaColor: "#0c0c0e",
  },
] as const;

const VALID_THEME_STYLES = new Set<string>(THEME_STYLES.map((t) => t.id));
const VALID_THEME_MODES = new Set<string>(["system", "light", "dark"]);
const THEME_CACHE_KEY = "smruthi_theme_prefs_v1";
const TEXT_SIZE_CACHE_KEY = "smruthi_text_size_v1";
const VALID_TEXT_SIZES = new Set<string>(["compact", "standard", "large", "extra_large", "extra_extra_large"]);

export function normalizeTextSize(raw: unknown): TextSizeType {
  const value = String(raw || "standard").trim().toLowerCase();
  return VALID_TEXT_SIZES.has(value) ? (value as TextSizeType) : "standard";
}

export function loadCachedTextSize(): TextSizeType {
  if (typeof window === "undefined") return "standard";
  try {
    return normalizeTextSize(window.localStorage.getItem(TEXT_SIZE_CACHE_KEY));
  } catch {
    return "standard";
  }
}

export function saveCachedTextSize(size: TextSizeType): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TEXT_SIZE_CACHE_KEY, normalizeTextSize(size));
  } catch {
    // localStorage can be unavailable in restricted browser contexts
  }
}

export function applyTextSize(size: TextSizeType): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-text-size", normalizeTextSize(size));
}

export function normalizeThemeStyle(raw: unknown): ThemeStyleType {
  const value = String(raw || "aurora").trim().toLowerCase();
  return VALID_THEME_STYLES.has(value) ? (value as ThemeStyleType) : "aurora";
}

export function normalizeThemeMode(raw: unknown): ThemeType {
  const value = String(raw || "system").trim().toLowerCase();
  return VALID_THEME_MODES.has(value) ? (value as ThemeType) : "system";
}

export function resolveThemeMode(mode: ThemeType): "light" | "dark" {
  if (mode === "light" || mode === "dark") return mode;
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

export function loadCachedTheme(): { theme: ThemeType; theme_style: ThemeStyleType } {
  if (typeof window === "undefined") {
    return { theme: "system", theme_style: "aurora" };
  }
  try {
    const raw = window.localStorage.getItem(THEME_CACHE_KEY);
    if (!raw) return { theme: "system", theme_style: "aurora" };
    const parsed = JSON.parse(raw) as { theme?: unknown; theme_style?: unknown };
    return {
      theme: normalizeThemeMode(parsed.theme),
      theme_style: normalizeThemeStyle(parsed.theme_style),
    };
  } catch {
    return { theme: "system", theme_style: "aurora" };
  }
}

export function saveCachedTheme(theme: ThemeType, themeStyle: ThemeStyleType): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      THEME_CACHE_KEY,
      JSON.stringify({
        theme: normalizeThemeMode(theme),
        theme_style: normalizeThemeStyle(themeStyle),
      }),
    );
  } catch {
    // ignore storage errors
  }
}

export function applyTheme(theme: ThemeType, themeStyle: ThemeStyleType, persistCache = true): void {
  if (typeof document === "undefined") return;
  const resolvedMode = resolveThemeMode(theme);
  const normalizedStyle = normalizeThemeStyle(themeStyle);
  const root = document.documentElement;
  root.setAttribute("data-theme", resolvedMode);
  root.setAttribute("data-theme-style", normalizedStyle);

  const meta = document.querySelector('meta[name="theme-color"]');
  const styleMeta = THEME_STYLES.find((t) => t.id === normalizedStyle) ?? THEME_STYLES[0];
  if (meta) {
    meta.setAttribute("content", resolvedMode === "dark" ? styleMeta.darkMetaColor : styleMeta.lightMetaColor);
  }

  if (persistCache) {
    saveCachedTheme(theme, normalizedStyle);
  }
}
