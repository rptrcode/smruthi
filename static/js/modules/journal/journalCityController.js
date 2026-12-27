import { journalApi } from "./journalApi.js";
import { renderCitySelection } from "./journalCityView.js";

/** Keep draft location selection separate from the saved Journal record. */
export function createCitySelection(root, initialLocation) {
  let selected = initialLocation;
  let query = "";
  let results = [];
  let busy = false;
  let status = "Search for a city, then select a result.";
  let generation = 0;
  function render() {
    root.innerHTML = renderCitySelection({ selected, query, results, busy, status });
    const input = root.querySelector("[data-city-query]");
    input.addEventListener("input", () => { query = input.value; });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") { event.preventDefault(); search(); }
    });
    root.querySelector("[data-city-search]").addEventListener("click", search);
    root.querySelector("[data-city-clear]").addEventListener("click", () => {
      generation++;
      selected = null; results = []; busy = false; status = "Location will be cleared when you save."; render();
    });
    root.querySelectorAll("[data-city-result]").forEach((button) => button.addEventListener("click", () => {
      selected = results[Number(button.dataset.cityResult)]; results = [];
      status = "Location selected. Save Changes to apply it."; render();
    }));
  }
  async function search() {
    if (busy) return;
    query = query.trim();
    if (query.length < 2) { status = "Enter at least two characters."; render(); return; }
    const current = ++generation;
    busy = true; results = []; status = "Searching…"; render();
    try {
      const found = await journalApi.searchCities(query);
      if (current !== generation || !root.isConnected) return;
      results = found; status = found.length ? "Select a city below." : "No cities found. Try a different spelling.";
    } catch (error) {
      if (current !== generation || !root.isConnected) return;
      status = error.message || "City search unavailable. Try again.";
    }
    if (current === generation && root.isConnected) { busy = false; render(); }
  }
  render();
  return { getLocation: () => selected };
}
