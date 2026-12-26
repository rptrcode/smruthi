package com.smruthijournal.search

import com.smruthijournal.core.network.ApiClient
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

/** Typed API client for Smruthi's Universal Search (/api/search) endpoint. */
internal class SearchApi(private val client: ApiClient) {
    suspend fun search(
        query: String,
        selectedType: SearchEntityType? = null,
        limit: Int = 8,
    ): UniversalSearchResult {
        val encoded = URLEncoder.encode(query, "UTF-8")
        val typePart = selectedType?.let { "&types=${it.apiValue}" } ?: ""
        val obj = client.getJson("/api/search?q=$encoded&limit=$limit$typePart")
        return parseResponse(obj)
    }

    private fun parseResponse(obj: JSONObject): UniversalSearchResult {
        val groupsObj = obj.optJSONObject("groups") ?: JSONObject()
        val groups = linkedMapOf<SearchEntityType, List<SearchHit>>()
        for (entityType in SearchEntityType.entries) {
            val arr = groupsObj.optJSONArray(entityType.apiValue) ?: JSONArray()
            groups[entityType] = List(arr.length()) { idx ->
                val item = arr.getJSONObject(idx)
                SearchHit(
                    id = item.getString("id"),
                    entityType = SearchEntityType.fromApi(item.optString("entity_type", entityType.apiValue)),
                    title = item.optString("title", ""),
                    subtitle = item.optString("subtitle", ""),
                    snippet = item.optString("snippet", ""),
                    badge = item.optString("badge", ""),
                    parentId = if (item.isNull("parent_id")) null else item.optString("parent_id").takeIf { it.isNotBlank() },
                )
            }
        }
        return UniversalSearchResult(
            query = obj.optString("query", ""),
            total = obj.optInt("total", 0),
            groups = groups,
        )
    }
}
