package com.smruthijournal.auth

import com.smruthijournal.core.network.ApiClient
import org.json.JSONObject

internal data class AuthStatusInfo(
    val authEnforced: Boolean,
    val ownerProvisioned: Boolean,
    val authenticated: Boolean,
)

/** Typed API client for Smruthi's single-owner auth endpoints. */
internal class AuthApi(private val client: ApiClient) {

    suspend fun fetchStatus(): AuthStatusInfo {
        val obj = client.getJson("/api/auth/status")
        return AuthStatusInfo(
            authEnforced = obj.optBoolean("auth_enforced", false),
            ownerProvisioned = obj.optBoolean("owner_provisioned", false),
            authenticated = obj.optBoolean("authenticated", true),
        )
    }

    suspend fun signIn(password: String): String {
        val payload = JSONObject().apply { put("password", password) }
        val obj = client.postJson("/api/auth/sign-in", payload)
        return obj.getString("access_token")
    }

    suspend fun signOut() {
        runCatching { client.postJson("/api/auth/sign-out", JSONObject()) }
    }
}
