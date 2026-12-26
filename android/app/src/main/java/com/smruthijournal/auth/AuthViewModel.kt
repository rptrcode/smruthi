package com.smruthijournal.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smruthijournal.core.network.ApiClient
import com.smruthijournal.core.network.ApiHttpException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

internal data class AuthUiState(
    val isChecking: Boolean = true,
    val authEnforced: Boolean = false,
    val isUnlocked: Boolean = true,
    val hasSavedSession: Boolean = false,
    val isSubmitting: Boolean = false,
    val errorMessage: String? = null,
)

internal class AuthViewModel(
    private val apiClient: ApiClient?,
    private val authApi: AuthApi?,
    private val sessionStore: KeystoreSessionStore,
) : ViewModel() {

    private val _state = MutableStateFlow(
        AuthUiState(
            isChecking = authApi != null,
            hasSavedSession = sessionStore.hasSavedToken(),
        ),
    )
    val state: StateFlow<AuthUiState> = _state.asStateFlow()

    init {
        checkAuthStatus()
    }

    fun checkAuthStatus() {
        val api = authApi
        if (api == null) {
            _state.value = AuthUiState(isChecking = false, authEnforced = false, isUnlocked = true)
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(isChecking = true, errorMessage = null) }
            val status = runCatching { api.fetchStatus() }.getOrNull()
            if (status == null || !status.authEnforced) {
                // Offline mode or server without auth enforced -> allow direct access.
                // Pre-load any saved Keystore session token so background/reconnect sync authenticates automatically.
                val saved = sessionStore.readToken()
                if (!saved.isNullOrBlank()) {
                    apiClient?.bearerToken = saved
                }
                _state.value = AuthUiState(
                    isChecking = false,
                    authEnforced = false,
                    isUnlocked = true,
                    hasSavedSession = !saved.isNullOrBlank(),
                )
            } else if (status.authenticated) {
                _state.value = AuthUiState(
                    isChecking = false,
                    authEnforced = true,
                    isUnlocked = true,
                    hasSavedSession = sessionStore.hasSavedToken(),
                )
            } else {
                _state.value = AuthUiState(
                    isChecking = false,
                    authEnforced = true,
                    isUnlocked = false,
                    hasSavedSession = sessionStore.hasSavedToken(),
                )
            }
        }
    }

    fun unlockWithSavedSession(onUnlocked: () -> Unit) {
        val api = authApi ?: return
        val client = apiClient ?: return
        val saved = sessionStore.readToken()
        if (saved.isNullOrBlank()) {
            sessionStore.clear()
            _state.update {
                it.copy(hasSavedSession = false, errorMessage = "Saved session missing. Please sign in.")
            }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(isSubmitting = true, errorMessage = null) }
            client.bearerToken = saved
            val status = runCatching { api.fetchStatus() }.getOrNull()
            if (status?.authenticated == true) {
                _state.update {
                    it.copy(isSubmitting = false, isUnlocked = true, errorMessage = null)
                }
                onUnlocked()
            } else {
                client.bearerToken = null
                sessionStore.clear()
                _state.update {
                    it.copy(
                        isSubmitting = false,
                        hasSavedSession = false,
                        isUnlocked = false,
                        errorMessage = "Session expired. Please sign in again.",
                    )
                }
            }
        }
    }

    fun signIn(password: String, onUnlocked: () -> Unit) {
        val api = authApi ?: return
        val client = apiClient ?: return
        if (password.isBlank()) return
        viewModelScope.launch {
            _state.update { it.copy(isSubmitting = true, errorMessage = null) }
            runCatching { api.signIn(password) }
                .onSuccess { token ->
                    client.bearerToken = token
                    sessionStore.saveToken(token)
                    _state.update {
                        it.copy(
                            isSubmitting = false,
                            authEnforced = true,
                            isUnlocked = true,
                            hasSavedSession = true,
                            errorMessage = null,
                        )
                    }
                    onUnlocked()
                }
                .onFailure { err ->
                    val message = when ((err as? ApiHttpException)?.statusCode) {
                        401 -> "Invalid owner password."
                        429 -> "Too many attempts. Try again in a minute."
                        else -> "Could not reach server. Check your connection."
                    }
                    _state.update { it.copy(isSubmitting = false, errorMessage = message) }
                }
        }
    }

    fun signOut() {
        val api = authApi
        val client = apiClient
        viewModelScope.launch {
            api?.signOut()
            client?.bearerToken = null
            sessionStore.clear()
            _state.update {
                it.copy(
                    isUnlocked = !it.authEnforced,
                    hasSavedSession = false,
                    errorMessage = null,
                )
            }
        }
    }
}
