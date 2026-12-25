import { escapeHtml, showToast } from "../../core/apiClient.js";
import { habitsApi } from "./habitsApi.js";

export function createHabitsController({ openModal, closeModal }) {
  async function render(container, sidebarExtra) {
    sidebarExtra.innerHTML = "";
    const habits = await habitsApi.listHabits();

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1>Habits</h1>
          <div class="muted">One-tap daily check-ins · Last 7 days</div>
        </div>
        <button id="new-habit-btn" class="btn btn-primary">+ New Habit</button>
      </div>

      <div class="stack">
        ${
          habits.length === 0
            ? `<div class="empty-card">No habits yet. Add a daily habit to track your 7-day strip.</div>`
            : habits
                .map(
                  (h) => `
                  <article class="card">
                    <div class="row-between">
                      <strong>${escapeHtml(h.name)}</strong>
                      <div class="row">
                        <button
                          class="btn btn-sm ${h.checked_today ? "btn-primary" : ""}"
                          data-toggle-today="${escapeHtml(h.id)}"
                          data-today-date="${escapeHtml(h.days[h.days.length - 1]?.date || "")}"
                          data-checked="${h.checked_today ? "1" : "0"}"
                        >${h.checked_today ? "✓ Done Today" : "Check In"}</button>
                        <button class="btn btn-danger btn-sm" data-del-habit="${escapeHtml(h.id)}">Delete</button>
                      </div>
                    </div>
                    <div class="habit-days">
                      ${h.days
                        .map(
                          (d) => `
                          <button
                            class="habit-day-btn ${d.completed ? "done" : ""}"
                            data-habit-id="${escapeHtml(h.id)}"
                            data-day-date="${escapeHtml(d.date)}"
                            data-done="${d.completed ? "1" : "0"}"
                          >
                            <span>${escapeHtml(d.date.slice(5))}</span>
                            <span>${d.completed ? "✓" : "·"}</span>
                          </button>`,
                        )
                        .join("")}
                    </div>
                  </article>`,
                )
                .join("")
        }
      </div>
    `;

    container.querySelector("#new-habit-btn").addEventListener("click", () => {
      openModal(`
        <h2>New Habit</h2>
        <form id="habit-form" class="stack">
          <input name="name" class="input" placeholder="e.g. Morning walk" required />
          <div class="row-between">
            <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
            <button type="submit" class="btn btn-primary">Create</button>
          </div>
        </form>
      `);
      document.getElementById("habit-form").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        await habitsApi.createHabit(fd.get("name"));
        closeModal();
        showToast("Habit created");
        render(container, sidebarExtra);
      });
    });

    container.querySelectorAll("[data-toggle-today]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const checked = btn.dataset.checked === "1";
        if (checked) {
          await habitsApi.undoCheckIn(btn.dataset.toggleToday, btn.dataset.todayDate);
        } else {
          await habitsApi.checkIn(btn.dataset.toggleToday, btn.dataset.todayDate);
        }
        render(container, sidebarExtra);
      });
    });

    container.querySelectorAll("[data-day-date]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const done = btn.dataset.done === "1";
        if (done) {
          await habitsApi.undoCheckIn(btn.dataset.habitId, btn.dataset.dayDate);
        } else {
          await habitsApi.checkIn(btn.dataset.habitId, btn.dataset.dayDate);
        }
        render(container, sidebarExtra);
      });
    });

    container.querySelectorAll("[data-del-habit]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await habitsApi.deleteHabit(btn.dataset.delHabit);
        showToast("Habit deleted");
        render(container, sidebarExtra);
      });
    });
  }

  return { render };
}
