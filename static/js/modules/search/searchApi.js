import { apiGet } from "../../core/apiClient.js";

export const searchApi = {
  search: (query, { types = "", limit = 8 } = {}) => {
    const params = new URLSearchParams();
    params.set("q", query);
    params.set("limit", String(limit));
    if (types) params.set("types", types);
    return apiGet(`/api/search?${params.toString()}`);
  },
};
