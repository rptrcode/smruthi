import { createContext, useContext, type ReactNode } from "react";
import type { LanguageType } from "../types/api";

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

const MESSAGES = {
  kn: {
    brand_title: "ಸ್ಮೃತಿ",
    brand_subtitle: "ದಿನಚರಿ · ದಾಖಲೆ · ಅಭ್ಯಾಸ",
    search_placeholder: "ಹುಡುಕಿ…",
    connected: "ಸಂಪರ್ಕಿತ",
    offline: "ಆಫ್‌ಲೈನ್",
    sign_out: "ಹೊರನಡೆಯಿರಿ",
    pending_sync: "ಸಿಂಕ್ ಬಾಕಿ",
    switch_lang: "English ಗೆ ಬದಲಿಸಿ",
    lang_badge: "EN",

    nav_journal: "ದಿನಚರಿ",
    nav_records: "ದಾಖಲೆ",
    nav_books: "ಪುಸ್ತಕ",
    nav_tasks: "ಕಾರ್ಯ",
    nav_habits: "ಅಭ್ಯಾಸ",
    nav_voice: "ಧ್ವನಿ",
    nav_settings: "ಸಿದ್ಧತೆ",

    // Journal
    journal_eyebrow: "ನೆನಪುಗಳು ಮತ್ತು ಬರಹಗಳು",
    journal_title: "ದಿನಚರಿ",
    journal_new: "ಹೊಸ ಬರಹ",
    journal_all_books: "ಎಲ್ಲಾ",
    journal_filter_placeholder: "ಶೀರ್ಷಿಕೆ, ಬರಹ ಅಥವಾ #ಟ್ಯಾಗ್ ಹುಡುಕಿ…",
    journal_view_list: "ಪಟ್ಟಿ",
    journal_view_calendar: "ಕ್ಯಾಲೆಂಡರ್",
    journal_view_map: "ನಕ್ಷೆ",
    journal_view_trash: "ಕಸ",
    journal_empty_title: "ಯಾವುದೇ ಬರಹಗಳಿಲ್ಲ",
    journal_empty_trash: "ಕಸದ ಬುಟ್ಟಿ ಖಾಲಿಯಾಗಿದೆ",

    // Records
    records_eyebrow: "ವೈಯಕ್ತಿಕ ದಾಖಲೆ ಸಂಗ್ರಹ",
    records_title: "ದಾಖಲೆಗಳು",
    records_new: "ಹೊಸ ದಾಖಲೆ",
    records_all: "ಎಲ್ಲಾ",
    records_expiring: "ಮುಕ್ತಾಯ",
    records_search_placeholder: "ವಸ್ತು, ದಾಖಲೆ, ಸ್ಥಳ ಹುಡುಕಿ…",
    records_view_grid: "ಗ್ರಿಡ್",
    records_view_list: "ಪಟ್ಟಿ",
    records_type_item: "ವಸ್ತು",
    records_type_document: "ದಾಖಲೆ",
    records_type_maintenance: "ನಿರ್ವಹಣೆ",
    records_type_health: "ಆರೋಗ್ಯ",
    records_type_person: "ಜನರು",
    records_type_place: "ಸ್ಥಳ",

    // Books
    books_eyebrow: "ವೈಯಕ್ತಿಕ ಗ್ರಂಥಾಲಯ",
    books_title: "ಪುಸ್ತಕಗಳು",
    books_new: "ಪುಸ್ತಕ ಸೇರಿಸಿ",
    books_stat_reading: "ಓದುತ್ತಿರುವ",
    books_stat_finished: "ಮುಗಿದವು",
    books_stat_pages: "ಪುಟಗಳು",
    books_stat_lent: "ಕೊಟ್ಟವು",
    books_search_placeholder: "ಶೀರ್ಷಿಕೆ, ಲೇಖಕ ಅಥವಾ ಟ್ಯಾಗ್ ಹುಡುಕಿ…",
    books_shelf_all: "ಎಲ್ಲಾ",
    books_shelf_reading: "ಓದುತ್ತಿರುವ",
    books_shelf_to_read: "ಓದಬೇಕು",
    books_shelf_finished: "ಮುಗಿದವು",
    books_shelf_wishlist: "ಆಸಕ್ತಿ",
    books_shelf_paused: "ತಡೆ",
    books_shelf_dnf: "ಬಿಟ್ಟವು",
    books_empty_title: "ಈ ಶೆಲ್ಫ್‌ನಲ್ಲಿ ಪುಸ್ತಕಗಳಿಲ್ಲ",

    // Tasks
    tasks_eyebrow: "ಯೋಜನೆಗಳು ಮತ್ತು ಕಾರ್ಯಗಳು",
    tasks_title: "ಕಾರ್ಯಗಳು",
    tasks_new_project: "ಯೋಜನೆ",
    tasks_new: "ಹೊಸ ಕಾರ್ಯ",
    tasks_filter_all: "ಎಲ್ಲಾ",
    tasks_filter_today: "ಇಂದು",
    tasks_filter_overdue: "ಬಾಕಿ",
    tasks_filter_upcoming: "ಮುಂಬರುವ",
    tasks_filter_someday: "ಮುಂದೊಮ್ಮೆ",
    tasks_filter_done: "ಮುಗಿದವು",
    tasks_layout_tree: "ಪಟ್ಟಿ",
    tasks_layout_board: "ಬೋರ್ಡ್",
    tasks_all_projects: "ಎಲ್ಲಾ",
    tasks_inbox: "ಇನ್‌ಬಾಕ್ಸ್",
    tasks_empty_title: "ಎಲ್ಲವೂ ಪೂರ್ಣಗೊಂಡಿದೆ",

    // Habits
    habits_eyebrow: "ದೈನಂದಿನ ಲಯ",
    habits_title: "ಅಭ್ಯಾಸಗಳು",
    habits_placeholder: "ಹೊಸ ಅಭ್ಯಾಸ ಸೇರಿಸಿ (ಉದಾ: ಬೆಳಗಿನ ನಡಿಗೆ)…",
    habits_add: "ಸೇರಿಸಿ",
    habits_current: "ಈಗಿನ",
    habits_today_progress: "ಇಂದಿನ ಪ್ರಗತಿ",
    habits_weekly: "ವಾರ",
    habits_monthly: "ತಿಂಗಳು",
    habits_quarterly: "ತ್ರೈಮಾಸಿಕ",
    habits_yearly: "ವರ್ಷ",

    // Voice
    voice_eyebrow: "ಧ್ವನಿ ಮತ್ತು ಲಿಪ್ಯಂತರ",
    voice_title: "ಧ್ವನಿ ಟಿಪ್ಪಣಿ",
    voice_record: "ಮುದ್ರಿಸಿ",
    voice_stop: "ನಿಲ್ಲಿಸಿ",
    voice_upload: "ಅಪ್‌ಲೋಡ್",

    // Settings
    settings_title: "ಸಿದ್ಧತೆಗಳು",
    settings_subtitle: "ಬಳಕೆದಾರರ ಆದ್ಯತೆಗಳು (SQLite) ಮತ್ತು ಸರ್ವರ್ ಮಾಹಿತಿ.",
    settings_reset: "ಮರುಹೊಂದಿಸಿ",
    settings_save: "ಉಳಿಸಿ",
    settings_saving: "ಉಳಿಸಲಾಗುತ್ತಿದೆ…",
    settings_appearance: "ನೋಟ ಮತ್ತು ಭಾಷೆ",
    settings_appearance_desc: "ಭಾಷೆ, ಐಕಾನ್ ಪಠ್ಯ, ಬಣ್ಣದ ಮೋಡ್ ಮತ್ತು ಥೀಮ್ ಆಯ್ಕೆಮಾಡಿ.",
    settings_language: "ಭಾಷೆ",
    settings_show_icon_labels: "ಐಕಾನ್ ಪಠ್ಯ ತೋರಿಸಿ",
    settings_show_icon_labels_desc: "ಮೇಲಿನ ಬಾರ್ ಮತ್ತು ಆಯ್ಕೆಗಳ ಐಕಾನ್‌ಗಳ ಕೆಳಗೆ ಸಣ್ಣ ಪಠ್ಯ ತೋರಿಸಿ.",
    settings_color_mode: "ಬಣ್ಣದ ಮೋಡ್",
    settings_theme_style: "ಥೀಮ್ ಶೈಲಿ",
    settings_mode_system: "ಸಿಸ್ಟಮ್",
    settings_mode_light: "ಬೆಳಕು",
    settings_mode_dark: "ಕತ್ತಲು",
    settings_defaults: "ಪೂರ್ವನಿಯೋಜಿತ",
    settings_reminders: "ಜ್ಞಾಪನೆಗಳು",
    settings_show_completed_tasks: "ಪೂರ್ಣಗೊಂಡ ಕಾರ್ಯಗಳನ್ನು ತೋರಿಸಿ",
  },
  en: {
    brand_title: "Smruthi",
    brand_subtitle: "Journal · Vault · Rhythm",
    search_placeholder: "Search…",
    connected: "Connected",
    offline: "Offline",
    sign_out: "Sign out",
    pending_sync: "pending sync",
    switch_lang: "ಕನ್ನಡಕ್ಕೆ ಬದಲಿಸಿ",
    lang_badge: "ಕನ್ನಡ",

    nav_journal: "Journal",
    nav_records: "Records",
    nav_books: "Books",
    nav_tasks: "Tasks",
    nav_habits: "Habits",
    nav_voice: "Voice",
    nav_settings: "Settings",

    // Journal
    journal_eyebrow: "Memories & Reflections",
    journal_title: "Journal",
    journal_new: "New Entry",
    journal_all_books: "All",
    journal_filter_placeholder: "Filter entries by title, body, or #tag…",
    journal_view_list: "List",
    journal_view_calendar: "Calendar",
    journal_view_map: "Map",
    journal_view_trash: "Trash",
    journal_empty_title: "No entries yet",
    journal_empty_trash: "Trash is empty",

    // Records
    records_eyebrow: "Personal Memory Vault",
    records_title: "Records",
    records_new: "Add Record",
    records_all: "All",
    records_expiring: "Expiring",
    records_search_placeholder: "Search items, documents, locations…",
    records_view_grid: "Grid",
    records_view_list: "List",
    records_type_item: "Items",
    records_type_document: "Docs",
    records_type_maintenance: "Service",
    records_type_health: "Health",
    records_type_person: "People",
    records_type_place: "Places",

    // Books
    books_eyebrow: "Personal Library",
    books_title: "Books & Reading",
    books_new: "Add Book",
    books_stat_reading: "Reading",
    books_stat_finished: "Finished",
    books_stat_pages: "Pages",
    books_stat_lent: "Lent",
    books_search_placeholder: "Search by title, author, or tag…",
    books_shelf_all: "All",
    books_shelf_reading: "Reading",
    books_shelf_to_read: "To Read",
    books_shelf_finished: "Finished",
    books_shelf_wishlist: "Wishlist",
    books_shelf_paused: "Paused",
    books_shelf_dnf: "DNF",
    books_empty_title: "No books on this shelf",

    // Tasks
    tasks_eyebrow: "Projects & Execution",
    tasks_title: "Tasks",
    tasks_new_project: "Project",
    tasks_new: "Add Task",
    tasks_filter_all: "All",
    tasks_filter_today: "Today",
    tasks_filter_overdue: "Overdue",
    tasks_filter_upcoming: "Upcoming",
    tasks_filter_someday: "Someday",
    tasks_filter_done: "Done",
    tasks_layout_tree: "Tree",
    tasks_layout_board: "Board",
    tasks_all_projects: "All",
    tasks_inbox: "Inbox",
    tasks_empty_title: "All clear here",

    // Habits
    habits_eyebrow: "Daily Rhythm",
    habits_title: "Habits",
    habits_placeholder: "Add a daily habit (e.g., Morning walk)…",
    habits_add: "Add",
    habits_current: "Current",
    habits_today_progress: "Today's progress",
    habits_weekly: "Week",
    habits_monthly: "Month",
    habits_quarterly: "Quarter",
    habits_yearly: "Year",

    // Voice
    voice_eyebrow: "Voice & Transcription",
    voice_title: "Voice Notes",
    voice_record: "Record",
    voice_stop: "Stop",
    voice_upload: "Upload",

    // Settings
    settings_title: "Settings",
    settings_subtitle: "Synced user preferences (SQLite) & read-only server diagnostics.",
    settings_reset: "Reset",
    settings_save: "Save Changes",
    settings_saving: "Saving…",
    settings_appearance: "Appearance & Language",
    settings_appearance_desc: "Choose your language, icon text, color mode, and theme across devices.",
    settings_language: "Language",
    settings_show_icon_labels: "Show icon labels",
    settings_show_icon_labels_desc: "Display short localized text under top-bar and fan-out icons.",
    settings_color_mode: "Color Mode",
    settings_theme_style: "Theme Style",
    settings_mode_system: "System",
    settings_mode_light: "Light",
    settings_mode_dark: "Dark",
    settings_defaults: "Defaults",
    settings_reminders: "Reminders",
    settings_show_completed_tasks: "Show completed tasks by default",
  },
} as const;

export type MessageKey = keyof (typeof MESSAGES)["en"];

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
        t: (key) => dict[key] ?? MESSAGES.en[key],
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
