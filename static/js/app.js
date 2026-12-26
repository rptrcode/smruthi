import { apiGet, apiPost, setOnUnauthorized, setToken, showToast } from "./core/apiClient.js";
import { createBooksController } from "./modules/books/booksController.js";
import { createHabitsController } from "./modules/habits/habitsController.js";
import { createJournalController } from "./modules/journal/journalController.js";
import { createRecordsController } from "./modules/records/recordsController.js";
import { createUniversalSearch } from "./modules/search/searchModal.js";
import { settingsApi } from "./modules/settings/settingsApi.js";
import { createSettingsController } from "./modules/settings/settingsController.js";
import { createTasksController } from "./modules/tasks/tasksController.js";
import { createVoiceController } from "./modules/voice/voiceController.js";

const mainEl = document.getElementById("main-content");
const sidebarExtraEl = document.getElementById("sidebar-extra");
const modalRoot = document.getElementById("modal-root");
const authOverlay = document.getElementById("auth-overlay");
const authForm = document.getElementById("auth-form");
const authError = document.getElementById("auth-error");
const healthPill = document.getElementById("health-pill");
const signOutBtn = document.getElementById("sign-out-btn");

let activeTab = "journal";
let appSettings = {
  default_tab: "journal",
  theme: "system",
  default_task_priority: 4,
};

function applyTheme(theme) {
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const effective = theme === "system" ? (prefersDark ? "dark" : "light") : theme;
  document.documentElement.setAttribute("data-theme", effective);
}

function openModal(html) {
  modalRoot.innerHTML = `<div class="modal-card">${html}</div>`;
  modalRoot.classList.remove("hidden");
  modalRoot.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", closeModal);
  });
}

function closeModal() {
  modalRoot.classList.add("hidden");
  modalRoot.innerHTML = "";
}

modalRoot.addEventListener("click", (ev) => {
  if (ev.target === modalRoot) closeModal();
});

const journalController = createJournalController({
  openModal,
  closeModal,
  onCreateTaskFromEntry: async (entry) => {
    await switchTab("tasks", false);
    await tasksController.createFromJournalEntry(entry, mainEl, sidebarExtraEl);
  },
});

const tasksController = createTasksController({
  openModal,
  closeModal,
  getDefaultPriority: () => appSettings.default_task_priority || 4,
  onOpenSourceNote: async (entryId) => {
    await switchTab("journal", false);
    await journalController.openEntryById(entryId, mainEl, sidebarExtraEl);
  },
});

const habitsController = createHabitsController({ openModal, closeModal });
const recordsController = createRecordsController({
  openModal,
  closeModal,
  onCreateReminderTask: async (record) => {
    await switchTab("tasks", false);
    await tasksController.createFromRecord(record, mainEl, sidebarExtraEl);
  },
});
const booksController = createBooksController({
  openModal,
  closeModal,
  onCreateReadingTask: async (book) => {
    await switchTab("tasks", false);
    await tasksController.createFromBook(book, mainEl, sidebarExtraEl);
  },
});
const voiceController = createVoiceController();
const settingsController = createSettingsController({
  onSettingsUpdated: (updated) => {
    appSettings = updated;
    applyTheme(updated.theme);
  },
});

const controllers = {
  journal: journalController,
  records: recordsController,
  books: booksController,
  tasks: tasksController,
  habits: habitsController,
  voice: voiceController,
  settings: settingsController,
};

const universalSearch = createUniversalSearch({
  openModal,
  closeModal,
  onSelectHit: async (hit) => {
    if (hit.entity_type === "journal") {
      await switchTab("journal", false);
      await journalController.openEntryById(hit.id, mainEl, sidebarExtraEl);
    } else if (hit.entity_type === "record") {
      await switchTab("records", false);
      await recordsController.openRecordById(hit.id, mainEl, sidebarExtraEl);
    } else if (hit.entity_type === "book") {
      await switchTab("books", false);
      await booksController.openBookById(hit.id, mainEl, sidebarExtraEl);
    } else if (hit.entity_type === "book_note") {
      await switchTab("books", false);
      await booksController.openBookById(hit.parent_id || hit.id, mainEl, sidebarExtraEl);
    } else if (hit.entity_type === "task") {
      await switchTab("tasks", false);
      await tasksController.openTaskById(hit.id, mainEl, sidebarExtraEl);
    } else if (hit.entity_type === "habit") {
      await switchTab("habits", true);
    }
  },
});

document.getElementById("universal-search-btn")?.addEventListener("click", () => {
  universalSearch.open();
});

document.addEventListener("keydown", (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") {
    if (!authOverlay.classList.contains("hidden")) return;
    ev.preventDefault();
    universalSearch.open();
  }
});

async function switchTab(tab, shouldRender = true) {
  activeTab = tab;
  document.querySelectorAll(".nav-item[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
  if (shouldRender) {
    try {
      await controllers[tab].render(mainEl, sidebarExtraEl);
    } catch (err) {
      if (err.status !== 401) {
        mainEl.innerHTML = `<div class="empty-card error-text">Error: ${err.message}</div>`;
      }
    }
  }
}

document.querySelectorAll(".nav-item[data-tab]").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

function showAuthOverlay() {
  authOverlay.classList.remove("hidden");
  document.getElementById("auth-password").focus();
}

setOnUnauthorized(() => {
  showAuthOverlay();
});

authForm.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  authError.classList.add("hidden");
  const pwInput = document.getElementById("auth-password");
  try {
    const res = await apiPost("/api/auth/sign-in", { password: pwInput.value });
    setToken(res.access_token);
    pwInput.value = "";
    authOverlay.classList.add("hidden");
    signOutBtn.classList.remove("hidden");
    await bootstrapAuthenticated();
  } catch (err) {
    authError.textContent = err.message || "Sign in failed";
    authError.classList.remove("hidden");
  }
});

signOutBtn.addEventListener("click", async () => {
  try {
    await apiPost("/api/auth/sign-out", {});
  } catch {
    // ignore
  }
  setToken("");
  signOutBtn.classList.add("hidden");
  showToast("Signed out");
  showAuthOverlay();
});

async function bootstrapAuthenticated() {
  try {
    appSettings = await settingsApi.getSettings();
    applyTheme(appSettings.theme);
  } catch {
    applyTheme("system");
  }
  const initialTab = controllers[appSettings.default_tab] ? appSettings.default_tab : "journal";
  await switchTab(initialTab);
}

async function init() {
  applyTheme("system");
  try {
    const health = await apiGet("/api/health");
    healthPill.textContent = health.status === "ok" ? "Connected" : "Degraded";
    healthPill.className = "pill pill-positive";
  } catch {
    healthPill.textContent = "Offline";
    healthPill.className = "pill pill-muted";
  }

  try {
    const authStatus = await apiGet("/api/auth/status");
    if (authStatus.auth_enforced && !authStatus.authenticated) {
      showAuthOverlay();
      return;
    }
    if (authStatus.auth_enforced) {
      signOutBtn.classList.remove("hidden");
    }
  } catch {
    // proceed
  }
  await bootstrapAuthenticated();
}

init();
