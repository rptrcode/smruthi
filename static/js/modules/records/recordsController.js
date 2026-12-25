import { apiFetchBlobUrl, escapeHtml, showToast } from "../../core/apiClient.js";
import { recordsApi } from "./recordsApi.js";

const RECORD_TEMPLATES = {
  item: {
    label: "Items",
    singular: "Item",
    statuses: ["owned", "lent", "wishlist", "sold"],
    subtitleLabel: "Brand / Model",
    locationLabel: "Where it's kept",
    primaryDateLabel: "Acquired date",
    expiryDateLabel: "Warranty / service expiry",
    attrFields: [
      { key: "category", label: "Category (e.g. Electronics, Appliance)" },
      { key: "serial_number", label: "Serial number" },
      { key: "lent_to", label: "Lent to (if applicable)" },
    ],
  },
  document: {
    label: "Documents",
    singular: "Document",
    statuses: ["active", "expiring", "expired", "archived"],
    subtitleLabel: "Document number / Issuer",
    locationLabel: "Physical folder / location",
    primaryDateLabel: "Issue date",
    expiryDateLabel: "Expiry / renewal date",
    attrFields: [
      { key: "holder", label: "Holder name" },
      { key: "issuing_authority", label: "Issuing authority" },
    ],
  },
  maintenance: {
    label: "Maintenance",
    singular: "Maintenance Log",
    statuses: ["completed", "scheduled", "due"],
    subtitleLabel: "Asset / Vehicle / Appliance",
    locationLabel: "Service center / Contact",
    primaryDateLabel: "Service date",
    expiryDateLabel: "Next service due",
    attrFields: [
      { key: "odometer_km", label: "Odometer / Reading" },
      { key: "technician_phone", label: "Technician / Contact phone" },
    ],
  },
  health: {
    label: "Health",
    singular: "Health Log",
    statuses: ["active", "resolved", "routine"],
    subtitleLabel: "Doctor / Clinic / Lab",
    locationLabel: "Hospital / City",
    primaryDateLabel: "Visit / Test date",
    expiryDateLabel: "Next checkup / refill date",
    attrFields: [
      { key: "prescription", label: "Prescription / Eyeglass power" },
      { key: "allergies", label: "Allergies / Key metric" },
    ],
  },
  person: {
    label: "People",
    singular: "Person",
    statuses: ["family", "friend", "colleague", "contact"],
    subtitleLabel: "Relationship / Role",
    locationLabel: "City / Address",
    primaryDateLabel: "Birthday / Anniversary",
    expiryDateLabel: "Next occasion / follow-up",
    attrFields: [
      { key: "gift_ideas", label: "Gift ideas / Past gifts" },
      { key: "preferences", label: "Favorites (food, coffee, sizes)" },
    ],
  },
  place: {
    label: "Places",
    singular: "Place",
    statuses: ["visited", "wishlist", "favorite"],
    subtitleLabel: "Category (Cafe, Hike, Stay...)",
    locationLabel: "Area / City",
    primaryDateLabel: "Visited date",
    expiryDateLabel: "Revisit target date",
    attrFields: [
      { key: "must_try", label: "What to order / Highlights" },
      { key: "companion", label: "Visited with" },
    ],
  },
  book: {
    label: "Books",
    singular: "Book",
    statuses: ["owned", "reading", "finished", "wishlist", "lent"],
    subtitleLabel: "Author",
    locationLabel: "Shelf / Format (Physical, Ebook, Audio)",
    primaryDateLabel: "Started / Bought date",
    expiryDateLabel: "Finished / Return date",
    attrFields: [
      { key: "format", label: "Format (physical / ebook / audio)" },
      { key: "lent_to", label: "Lent to" },
    ],
  },
};

const TYPE_KEYS = Object.keys(RECORD_TEMPLATES);

export function createRecordsController({ onCreateReminderTask, openModal, closeModal }) {
  const state = {
    summary: { total: 0, expiring_soon: 0, by_type: {} },
    records: [],
    selectedType: "all", // "all" | "expiring" | one of TYPE_KEYS
    selectedStatus: "",
    search: "",
    layout: "grid", // "grid" | "table"
  };

  async function render(container, sidebarExtra) {
    const expiringOnly = state.selectedType === "expiring";
    const [summary, records] = await Promise.all([
      recordsApi.getSummary(30),
      recordsApi.listRecords({
        recordType: expiringOnly || state.selectedType === "all" ? "" : state.selectedType,
        status: state.selectedStatus,
        q: state.search,
        expiringWithinDays: expiringOnly ? 30 : null,
      }),
    ]);
    state.summary = summary;
    state.records = records;

    sidebarExtra.innerHTML = `
      <div class="sidebar-section-title">Collections</div>
      <button class="nav-item ${state.selectedType === "all" ? "active" : ""}" data-rec-type="all">
        All Records <span class="muted">(${summary.total})</span>
      </button>
      <button class="nav-item ${state.selectedType === "expiring" ? "active" : ""}" data-rec-type="expiring">
        Expiring Soon <span class="muted">(${summary.expiring_soon})</span>
      </button>
      ${TYPE_KEYS.map((key) => {
        const tpl = RECORD_TEMPLATES[key];
        const count = summary.by_type?.[key] || 0;
        return `
          <button class="nav-item ${state.selectedType === key ? "active" : ""}" data-rec-type="${key}">
            ${escapeHtml(tpl.label)} <span class="muted">(${count})</span>
          </button>`;
      }).join("")}
    `;

    sidebarExtra.querySelectorAll("[data-rec-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedType = btn.dataset.recType;
        state.selectedStatus = "";
        render(container, sidebarExtra);
      });
    });

    const activeTpl = RECORD_TEMPLATES[state.selectedType];
    const heading =
      state.selectedType === "all"
        ? "Records"
        : state.selectedType === "expiring"
          ? "Expiring / Due Soon (30 days)"
          : activeTpl.label;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1>${escapeHtml(heading)}</h1>
          <div class="muted">${state.records.length} records</div>
        </div>
        <div class="row">
          <input id="records-search" class="input" style="width:210px;" placeholder="Search vault, tags..." value="${escapeHtml(state.search)}" />
          <button class="chip ${state.layout === "grid" ? "active" : ""}" data-rec-layout="grid">Grid</button>
          <button class="chip ${state.layout === "table" ? "active" : ""}" data-rec-layout="table">Table</button>
          <button id="new-record-btn" class="btn btn-primary">+ New Record</button>
        </div>
      </div>

      ${
        activeTpl
          ? `<div class="row" style="margin-bottom:14px;">
              <button class="chip ${state.selectedStatus === "" ? "active" : ""}" data-rec-status="">All</button>
              ${activeTpl.statuses
                .map(
                  (st) =>
                    `<button class="chip ${state.selectedStatus === st ? "active" : ""}" data-rec-status="${st}">${st[0].toUpperCase() + st.slice(1)}</button>`,
                )
                .join("")}
            </div>`
          : ""
      }

      ${
        state.records.length === 0
          ? `<div class="empty-card">No records match. Add an item, document, maintenance log, health note, person, place, or book.</div>`
          : state.layout === "grid"
            ? `<div class="entries-grid">${state.records.map(renderRecordCard).join("")}</div>`
            : renderRecordTable(state.records)
      }
    `;

    const searchInput = container.querySelector("#records-search");
    searchInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        state.search = searchInput.value.trim();
        render(container, sidebarExtra);
      }
    });

    container.querySelectorAll("[data-rec-layout]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.layout = btn.dataset.recLayout;
        render(container, sidebarExtra);
      });
    });

    container.querySelectorAll("[data-rec-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedStatus = btn.dataset.recStatus;
        render(container, sidebarExtra);
      });
    });

    container.querySelector("#new-record-btn").addEventListener("click", () => {
      const initialType = TYPE_KEYS.includes(state.selectedType) ? state.selectedType : "item";
      openRecordFormModal({ record: null, initialType, container, sidebarExtra });
    });

    container.querySelectorAll("[data-record-id]").forEach((el) => {
      el.addEventListener("click", () => {
        const rec = state.records.find((r) => r.id === el.dataset.recordId);
        if (rec) openRecordDetailModal(rec, container, sidebarExtra);
      });
    });
  }

  function renderRecordCard(r) {
    const tpl = RECORD_TEMPLATES[r.record_type] || RECORD_TEMPLATES.item;
    return `
      <article class="card stack" data-record-id="${escapeHtml(r.id)}" style="cursor:pointer;">
        <div class="row-between">
          <span class="pill">${escapeHtml(tpl.singular)}</span>
          <span class="pill pill-muted">${escapeHtml(r.status)}</span>
        </div>
        <strong>${escapeHtml(r.title)}</strong>
        ${r.subtitle ? `<div class="muted">${escapeHtml(r.subtitle)}</div>` : ""}
        ${r.location_or_storage ? `<div class="muted">Location: ${escapeHtml(r.location_or_storage)}</div>` : ""}
        <div class="row">
          ${r.expiry_or_next_date ? `<span class="pill">Due/Exp: ${escapeHtml(r.expiry_or_next_date)}</span>` : ""}
          ${r.rating ? `<span class="pill pill-muted">${"★".repeat(r.rating)}</span>` : ""}
        </div>
        ${
          r.tags && r.tags.length
            ? `<div class="row">${r.tags.map((t) => `<span class="pill pill-muted">#${escapeHtml(t)}</span>`).join("")}</div>`
            : ""
        }
      </article>`;
  }

  function renderRecordTable(records) {
    return `
      <div class="card" style="overflow-x:auto;">
        <table style="width:100%; border-collapse:collapse; text-align:left;">
          <thead>
            <tr style="border-bottom:1px solid var(--border);">
              <th style="padding:8px;">Type</th>
              <th style="padding:8px;">Title</th>
              <th style="padding:8px;">Status</th>
              <th style="padding:8px;">Location / Storage</th>
              <th style="padding:8px;">Next / Expiry</th>
            </tr>
          </thead>
          <tbody>
            ${records
              .map((r) => {
                const tpl = RECORD_TEMPLATES[r.record_type] || RECORD_TEMPLATES.item;
                return `
                  <tr data-record-id="${escapeHtml(r.id)}" style="border-bottom:1px solid var(--border); cursor:pointer;">
                    <td style="padding:8px;"><span class="pill">${escapeHtml(tpl.singular)}</span></td>
                    <td style="padding:8px;"><strong>${escapeHtml(r.title)}</strong>${r.subtitle ? `<div class="muted">${escapeHtml(r.subtitle)}</div>` : ""}</td>
                    <td style="padding:8px;">${escapeHtml(r.status)}</td>
                    <td style="padding:8px;">${escapeHtml(r.location_or_storage || "—")}</td>
                    <td style="padding:8px;">${escapeHtml(r.expiry_or_next_date || "—")}</td>
                  </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>`;
  }

  function openRecordFormModal({ record, initialType, container, sidebarExtra }) {
    const isEdit = Boolean(record);
    let currentType = record ? record.record_type : initialType;

    function drawForm() {
      const tpl = RECORD_TEMPLATES[currentType] || RECORD_TEMPLATES.item;
      const attrs = record?.attributes || {};
      openModal(`
        <h2>${isEdit ? `Edit ${escapeHtml(tpl.singular)}` : `New ${escapeHtml(tpl.singular)}`}</h2>
        <form id="record-form" class="stack">
          <div class="row">
            <select id="rec-type-select" name="record_type" class="select" style="flex:1;">
              ${TYPE_KEYS.map(
                (k) => `<option value="${k}" ${k === currentType ? "selected" : ""}>${escapeHtml(RECORD_TEMPLATES[k].singular)}</option>`,
              ).join("")}
            </select>
            <select name="status" class="select" style="flex:1;">
              ${tpl.statuses
                .map(
                  (st) =>
                    `<option value="${st}" ${(record?.status || tpl.statuses[0]) === st ? "selected" : ""}>${st[0].toUpperCase() + st.slice(1)}</option>`,
                )
                .join("")}
            </select>
          </div>
          <input name="title" class="input" placeholder="Title" value="${escapeHtml(record?.title || "")}" required />
          <input name="subtitle" class="input" placeholder="${escapeHtml(tpl.subtitleLabel)}" value="${escapeHtml(record?.subtitle || "")}" />
          <input name="location_or_storage" class="input" placeholder="${escapeHtml(tpl.locationLabel)}" value="${escapeHtml(record?.location_or_storage || "")}" />
          <div class="row">
            <label class="stack" style="flex:1;">
              <span class="muted">${escapeHtml(tpl.primaryDateLabel)}</span>
              <input name="primary_date" type="date" class="input" value="${escapeHtml(record?.primary_date || "")}" />
            </label>
            <label class="stack" style="flex:1;">
              <span class="muted">${escapeHtml(tpl.expiryDateLabel)}</span>
              <input name="expiry_or_next_date" type="date" class="input" value="${escapeHtml(record?.expiry_or_next_date || "")}" />
            </label>
          </div>
          ${tpl.attrFields
            .map(
              (f) => `
              <input
                name="attr__${escapeHtml(f.key)}"
                class="input"
                placeholder="${escapeHtml(f.label)}"
                value="${escapeHtml(attrs[f.key] || "")}"
              />`,
            )
            .join("")}
          <div class="row">
            <input name="tags" class="input" style="flex:2;" placeholder="Tags (comma-separated)" value="${escapeHtml((record?.tags || []).join(", "))}" />
            <select name="rating" class="select" style="flex:1;">
              <option value="">No rating</option>
              ${[5, 4, 3, 2, 1]
                .map((n) => `<option value="${n}" ${record?.rating === n ? "selected" : ""}>${n} ★</option>`)
                .join("")}
            </select>
          </div>
          <textarea name="notes" class="textarea" placeholder="Additional notes...">${escapeHtml(record?.notes || "")}</textarea>
          <div class="row-between">
            <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? "Save Changes" : "Save Record"}</button>
          </div>
        </form>
      `);

      document.getElementById("rec-type-select").addEventListener("change", (ev) => {
        currentType = ev.target.value;
        drawForm();
      });

      document.getElementById("record-form").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        const attributes = {};
        for (const [key, val] of fd.entries()) {
          if (key.startsWith("attr__")) {
            const clean = String(val || "").trim();
            if (clean) attributes[key.slice(6)] = clean;
          }
        }
        const tags = String(fd.get("tags") || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);
        const ratingRaw = fd.get("rating");
        const payload = {
          record_type: fd.get("record_type"),
          title: fd.get("title"),
          subtitle: fd.get("subtitle") || "",
          status: fd.get("status") || "active",
          location_or_storage: fd.get("location_or_storage") || "",
          primary_date: fd.get("primary_date") || null,
          expiry_or_next_date: fd.get("expiry_or_next_date") || null,
          rating: ratingRaw ? Number(ratingRaw) : null,
          notes: fd.get("notes") || "",
          tags,
          attributes,
        };
        if (isEdit) {
          const saved = await recordsApi.updateRecord(record.id, payload);
          showToast("Record updated");
          await render(container, sidebarExtra);
          openRecordDetailModal(saved, container, sidebarExtra);
        } else {
          await recordsApi.createRecord(payload);
          closeModal();
          showToast("Record saved");
          render(container, sidebarExtra);
        }
      });
    }

    drawForm();
  }

  async function openRecordDetailModal(record, container, sidebarExtra) {
    const tpl = RECORD_TEMPLATES[record.record_type] || RECORD_TEMPLATES.item;
    const attachments = await recordsApi.listAttachments(record.id);
    const attrEntries = Object.entries(record.attributes || {});
    openModal(`
      <div class="stack">
        <div class="row-between">
          <div class="row">
            <span class="pill">${escapeHtml(tpl.singular)}</span>
            <span class="pill pill-muted">${escapeHtml(record.status)}</span>
            ${record.rating ? `<span class="pill pill-muted">${"★".repeat(record.rating)}</span>` : ""}
          </div>
          <div class="row">
            <button id="edit-record-btn" class="btn btn-sm">Edit</button>
            <button class="btn btn-ghost btn-sm" data-close-modal>Close</button>
          </div>
        </div>
        <h2 style="margin:0;">${escapeHtml(record.title)}</h2>
        ${record.subtitle ? `<div class="muted">${escapeHtml(tpl.subtitleLabel)}: ${escapeHtml(record.subtitle)}</div>` : ""}
        ${record.location_or_storage ? `<div><strong>${escapeHtml(tpl.locationLabel)}:</strong> ${escapeHtml(record.location_or_storage)}</div>` : ""}
        ${record.primary_date ? `<div><strong>${escapeHtml(tpl.primaryDateLabel)}:</strong> ${escapeHtml(record.primary_date)}</div>` : ""}
        ${record.expiry_or_next_date ? `<div><strong>${escapeHtml(tpl.expiryDateLabel)}:</strong> ${escapeHtml(record.expiry_or_next_date)}</div>` : ""}
        ${
          attrEntries.length
            ? `<div class="stack">${attrEntries
                .map(([k, v]) => `<div><strong>${escapeHtml(k.replaceAll("_", " "))}:</strong> ${escapeHtml(v)}</div>`)
                .join("")}</div>`
            : ""
        }
        ${record.notes ? `<div style="white-space:pre-wrap;">${escapeHtml(record.notes)}</div>` : ""}
        ${
          record.tags?.length
            ? `<div class="row">${record.tags.map((t) => `<span class="pill pill-muted">#${escapeHtml(t)}</span>`).join("")}</div>`
            : ""
        }
        <div>
          <div class="row-between">
            <strong>Photos &amp; Scans (${attachments.length})</strong>
            <label class="btn btn-sm" style="cursor:pointer;">
              + Upload Photo
              <input id="record-photo-input" type="file" accept="image/*" class="hidden" />
            </label>
          </div>
          <div id="record-photos" class="photo-strip"></div>
        </div>
        <div class="row-between" style="border-top:1px solid var(--border); padding-top:12px;">
          <button id="delete-record-btn" class="btn btn-danger btn-sm">Delete</button>
          <button id="record-to-task-btn" class="btn btn-primary">Create Reminder Task</button>
        </div>
      </div>
    `);

    const strip = document.getElementById("record-photos");
    for (const att of attachments) {
      const url = await apiFetchBlobUrl(att.file_url);
      if (url) {
        const img = document.createElement("img");
        img.src = url;
        img.alt = att.original_filename;
        img.className = "photo-thumb";
        strip.appendChild(img);
      }
    }

    document.getElementById("record-photo-input").addEventListener("change", async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      await recordsApi.uploadPhoto(record.id, file);
      showToast("Photo uploaded");
      openRecordDetailModal(record, container, sidebarExtra);
    });

    document.getElementById("edit-record-btn").addEventListener("click", () => {
      openRecordFormModal({ record, initialType: record.record_type, container, sidebarExtra });
    });

    document.getElementById("record-to-task-btn").addEventListener("click", () => {
      closeModal();
      onCreateReminderTask(record);
    });

    document.getElementById("delete-record-btn").addEventListener("click", async () => {
      await recordsApi.deleteRecord(record.id);
      closeModal();
      showToast("Record deleted");
      render(container, sidebarExtra);
    });
  }

  return { render };
}
