package com.smruthijournal.core.network

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI

/** HTTP response indicating the API rejected the request. */
internal class ApiHttpException(val statusCode: Int, val responseBody: String = "") :
    IOException("API returned HTTP $statusCode")

/** Lightweight JSON HTTP client matching nidhi-wealth's ApiClient pattern. */
internal class ApiClient(val baseUrl: String) {
    @Volatile
    var bearerToken: String? = null

    private fun HttpURLConnection.attachAuth() {
        bearerToken?.takeIf { it.isNotBlank() }?.let { token ->
            setRequestProperty("Authorization", "Bearer $token")
        }
    }

    suspend fun getJson(path: String): JSONObject = JSONObject(request(path))

    suspend fun getJsonArray(path: String): JSONArray = JSONArray(request(path))

    suspend fun postJson(path: String, body: JSONObject): JSONObject =
        JSONObject(request(path, body.toString().toByteArray(Charsets.UTF_8), method = "POST"))

    suspend fun putJson(path: String, body: JSONObject): JSONObject =
        JSONObject(request(path, body.toString().toByteArray(Charsets.UTF_8), method = "PUT"))

    suspend fun delete(path: String) {
        request(path, method = "DELETE")
    }

    suspend fun deleteForJson(path: String): JSONObject =
        JSONObject(request(path, method = "DELETE"))

    /** Replay a raw JSON mutation from the offline sync outbox. */
    suspend fun executeRaw(method: String, path: String, bodyJson: String? = null): String {
        val bytes = bodyJson?.toByteArray(Charsets.UTF_8)
        return request(path, payload = bytes, method = method.uppercase())
    }

    suspend fun getBytes(path: String): ByteArray = withContext(Dispatchers.IO) {
        val connection = URI.create(baseUrl.trimEnd('/') + path).toURL()
            .openConnection() as HttpURLConnection
        try {
            connection.connectTimeout = 5_000
            connection.readTimeout = 10_000
            connection.instanceFollowRedirects = false
            connection.attachAuth()
            val statusCode = connection.responseCode
            if (statusCode !in 200..299) {
                val errorBody = connection.errorStream?.bufferedReader(Charsets.UTF_8)
                    ?.use { it.readText() }.orEmpty()
                throw ApiHttpException(statusCode, errorBody)
            }
            connection.inputStream.use { it.readBytes() }
        } finally {
            connection.disconnect()
        }
    }

    suspend fun postMultipart(
        path: String,
        fields: Map<String, String>,
        fileField: String,
        filename: String,
        contentType: String,
        fileBytes: ByteArray,
    ): JSONObject = withContext(Dispatchers.IO) {
        val boundary = "----SmruthiBoundary${System.currentTimeMillis()}"
        val lineEnd = "\r\n"
        val bodyStream = java.io.ByteArrayOutputStream()
        fields.forEach { (key, value) ->
            bodyStream.write("--$boundary$lineEnd".toByteArray(Charsets.UTF_8))
            bodyStream.write(
                "Content-Disposition: form-data; name=\"$key\"$lineEnd$lineEnd".toByteArray(Charsets.UTF_8),
            )
            bodyStream.write(value.toByteArray(Charsets.UTF_8))
            bodyStream.write(lineEnd.toByteArray(Charsets.UTF_8))
        }
        val safeName = filename.replace("\"", "_")
        bodyStream.write("--$boundary$lineEnd".toByteArray(Charsets.UTF_8))
        bodyStream.write(
            "Content-Disposition: form-data; name=\"$fileField\"; filename=\"$safeName\"$lineEnd".toByteArray(Charsets.UTF_8),
        )
        bodyStream.write("Content-Type: $contentType$lineEnd$lineEnd".toByteArray(Charsets.UTF_8))
        bodyStream.write(fileBytes)
        bodyStream.write("$lineEnd--$boundary--$lineEnd".toByteArray(Charsets.UTF_8))
        val payload = bodyStream.toByteArray()

        val connection = URI.create(baseUrl.trimEnd('/') + path).toURL()
            .openConnection() as HttpURLConnection
        try {
            connection.connectTimeout = 5_000
            connection.readTimeout = 15_000
            connection.instanceFollowRedirects = false
            connection.requestMethod = "POST"
            connection.doOutput = true
            connection.setRequestProperty("Accept", "application/json")
            connection.setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            connection.attachAuth()
            connection.setFixedLengthStreamingMode(payload.size)
            connection.outputStream.use { it.write(payload) }

            val statusCode = connection.responseCode
            if (statusCode !in 200..299) {
                val errorBody = connection.errorStream?.bufferedReader(Charsets.UTF_8)
                    ?.use { it.readText() }.orEmpty()
                throw ApiHttpException(statusCode, errorBody)
            }
            val text = connection.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            JSONObject(text)
        } finally {
            connection.disconnect()
        }
    }

    private suspend fun request(
        path: String,
        payload: ByteArray? = null,
        method: String? = null,
    ): String = withContext(Dispatchers.IO) {
        val connection = URI.create(baseUrl.trimEnd('/') + path).toURL()
            .openConnection() as HttpURLConnection
        try {
            connection.connectTimeout = 4_000
            connection.readTimeout = 5_000
            connection.instanceFollowRedirects = false
            connection.setRequestProperty("Accept", "application/json")
            connection.attachAuth()
            method?.let { connection.requestMethod = it }
            payload?.let {
                connection.requestMethod = method ?: "POST"
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.setFixedLengthStreamingMode(it.size)
                connection.outputStream.use { stream -> stream.write(it) }
            }
            val statusCode = connection.responseCode
            if (statusCode !in 200..299) {
                val errorBody = connection.errorStream?.bufferedReader(Charsets.UTF_8)
                    ?.use { it.readText() }.orEmpty()
                throw ApiHttpException(statusCode, errorBody)
            }
            if (statusCode == HttpURLConnection.HTTP_NO_CONTENT) ""
            else connection.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        } finally {
            connection.disconnect()
        }
    }
}
