import { createContext, useContext, type ReactNode } from "react";
import { parse } from "yaml";
import type { LanguageType } from "../types/api";
import enCatalogYaml from "../../locales/en.yaml?raw";
import knCatalogYaml from "../../locales/kn.yaml?raw";
import { MESSAGE_KEYS, type MessageKey } from "./messageKeys";

export type { MessageKey } from "./messageKeys";

const LANG_CACHE_KEY = "smruthi_lang_v1";
const ICON_LABELS_CACHE_KEY = "smruthi_icon_labels_v1";

export function normalizeLanguage(raw: unknown): LanguageType {
  const val = String(raw || "kn").trim().toLowerCase();
  return val === "en" || val === "english" ? "en" : "kn";
}

export function loadCachedLanguage(): LanguageType {
  if (typeof window === "undefined") return "kn";
  try {
    return normalizeLanguage(window.localStorage.getItem(LANG_CACHE_KEY));
  } catch {
    return "kn";
  }
}

export function applyLanguage(lang: LanguageType, persistCache = true): void {
  const normalized = normalizeLanguage(lang);
  if (typeof document !== "undefined") {
    document.documentElement.lang = normalized;
  }
  if (persistCache && typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LANG_CACHE_KEY, normalized);
    } catch {
      // ignore
    }
  }
}

export function loadCachedIconLabels(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(ICON_LABELS_CACHE_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function saveCachedIconLabels(show: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ICON_LABELS_CACHE_KEY, String(show));
  } catch {
    // ignore
  }
}

type Catalog = Record<MessageKey, string>;

function parseCatalog(locale: string, source: string): Catalog {
  const parsed: unknown = parse(source);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`The ${locale} locale catalog must be a YAML mapping.`);
  }
  const catalog = parsed as Record<string, unknown>;
  const missing = MESSAGE_KEYS.filter((key) => typeof catalog[key] !== "string");
  const unexpected = Object.keys(catalog).filter((key) => !MESSAGE_KEYS.includes(key as MessageKey));
  if (missing.length || unexpected.length) {
    throw new Error(
      `Invalid ${locale} locale catalog. Missing keys: ${missing.join(", ") || "none"}. ` +
      `Unexpected keys: ${unexpected.join(", ") || "none"}.`,
    );
  }
  return catalog as Catalog;
}

const MESSAGES: Record<LanguageType, Catalog> = {
  kn: parseCatalog("kn", knCatalogYaml),
  en: parseCatalog("en", enCatalogYaml),
};

interface I18nContextValue {
  lang: LanguageType;
  showIconLabels: boolean;
  t: (key: MessageKey) => string;
  toggleLanguage: () => void;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "kn",
  showIconLabels: true,
  t: (key) => MESSAGES.kn[key],
  toggleLanguage: () => {},
});

export function I18nProvider({
  lang,
  showIconLabels,
  onToggleLanguage,
  children,
}: {
  lang: LanguageType;
  showIconLabels: boolean;
  onToggleLanguage: () => void;
  children: ReactNode;
}) {
  const dict = MESSAGES[lang] ?? MESSAGES.kn;
  return (
    <I18nContext.Provider
      value={{
        lang,
        showIconLabels,
        t: (key) => dict[key],
        toggleLanguage: onToggleLanguage,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
