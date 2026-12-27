import { escapeHtml } from "../../core/apiClient.js";

export function renderCitySelection({ query, selected, results, busy, status }) {
  return `<fieldset class="stack"><legend>Location</legend>
    <div>${escapeHtml(selected ? [selected.place_name, selected.region].filter(Boolean).join(", ") : "No location selected")}</div>
    <div class="row"><input class="input" data-city-query aria-label="City name" placeholder="Search city" value="${escapeHtml(query)}" ${busy ? "disabled" : ""} />
    <button type="button" class="btn" data-city-search ${busy ? "disabled" : ""}>Search</button>
    <button type="button" class="btn" data-city-clear>Clear location</button></div>
    <div role="status">${escapeHtml(status)}</div>
    ${results.map((location, index) => `<button type="button" class="btn" data-city-result="${index}">${escapeHtml([location.place_name, location.region].filter(Boolean).join(", "))}</button>`).join("")}
    <small>City search © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a></small>
  </fieldset>`;
}
