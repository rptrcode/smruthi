package com.smruthijournal.records

import com.smruthijournal.core.network.ApiClient
import org.json.JSONArray
import org.json.JSONObject

/** Typed API client and JSON codec for Smruthi's Unified Records (/api/records) endpoints. */
internal class RecordsApi(private val client: ApiClient) {
    suspend fun fetchRecords(): List<RecordItem> {
        val arr = client.getJsonArray("/api/records")
        return List(arr.length()) { parseRecord(arr.getJSONObject(it)) }
    }

    suspend fun createRecord(record: RecordItem): RecordItem =
        parseRecord(client.postJson("/api/records", toCreatePayload(record)))

    suspend fun updateRecord(record: RecordItem): RecordItem =
        parseRecord(client.putJson("/api/records/${record.id}", toUpdatePayload(record)))

    suspend fun deleteRecord(recordId: String) {
        client.delete("/api/records/$recordId")
    }

    companion object {
        fun toCreatePayload(record: RecordItem): JSONObject = toUpdatePayload(record).apply {
            if (record.id.isNotBlank()) put("id", record.id)
        }

        fun toUpdatePayload(record: RecordItem): JSONObject = JSONObject().apply {
            put("record_type", record.recordType.apiValue)
            put("title", record.title)
            put("subtitle", record.subtitle)
            put("status", record.status)
            put("location_or_storage", record.locationOrStorage)
            put("primary_date", record.primaryDate ?: JSONObject.NULL)
            put("expiry_or_next_date", record.expiryOrNextDate ?: JSONObject.NULL)
            put("rating", record.rating ?: JSONObject.NULL)
            put("notes", record.notes)
            put("tags", JSONArray(record.tags))
            val attrObj = JSONObject()
            record.attributes.forEach { (k, v) -> attrObj.put(k, v) }
            put("attributes", attrObj)
        }

        fun toJson(record: RecordItem): JSONObject = toCreatePayload(record).apply {
            put("id", record.id)
        }

        fun parseRecord(obj: JSONObject): RecordItem {
            val tagsArr = obj.optJSONArray("tags") ?: JSONArray()
            val tags = List(tagsArr.length()) { tagsArr.getString(it) }
            val attrs = mutableMapOf<String, String>()
            obj.optJSONObject("attributes")?.let { attrObj ->
                val keys = attrObj.keys()
                while (keys.hasNext()) {
                    val k = keys.next()
                    attrs[k] = attrObj.optString(k, "")
                }
            }
            return RecordItem(
                id = obj.getString("id"),
                recordType = RecordType.fromApi(obj.optString("record_type", "item")),
                title = obj.getString("title"),
                subtitle = obj.optString("subtitle", ""),
                status = obj.optString("status", "active"),
                locationOrStorage = obj.optString("location_or_storage", ""),
                primaryDate = if (obj.isNull("primary_date")) null else obj.optString("primary_date").takeIf { it.isNotBlank() },
                expiryOrNextDate = if (obj.isNull("expiry_or_next_date")) null else obj.optString("expiry_or_next_date").takeIf { it.isNotBlank() },
                rating = if (obj.isNull("rating")) null else obj.optInt("rating"),
                notes = obj.optString("notes", ""),
                tags = tags,
                attributes = attrs,
            )
        }
    }
}
