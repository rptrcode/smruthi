package com.smruthijournal.search

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

internal data class UniversalSearchUiState(
    val isVisible: Boolean = false,
    val query: String = "",
    val selectedType: SearchEntityType? = null,
    val isLoading: Boolean = false,
    val error: String? = null,
    val result: UniversalSearchResult = UniversalSearchResult(),
)

internal class SearchViewModel(
    private val api: SearchApi? = null,
) : ViewModel() {

    private val _state = MutableStateFlow(UniversalSearchUiState())
    val state: StateFlow<UniversalSearchUiState> = _state.asStateFlow()

    private var searchJob: Job? = null

    fun setVisible(visible: Boolean) {
        _state.update {
            if (visible) it.copy(isVisible = true, error = null)
            else UniversalSearchUiState(isVisible = false)
        }
        if (!visible) searchJob?.cancel()
    }

    fun updateQuery(query: String) {
        _state.update { it.copy(query = query, error = null) }
        scheduleSearch()
    }

    fun selectType(type: SearchEntityType?) {
        _state.update { it.copy(selectedType = type, error = null) }
        scheduleSearch(immediate = true)
    }

    private fun scheduleSearch(immediate: Boolean = false) {
        searchJob?.cancel()
        val current = _state.value
        val cleaned = current.query.trim()
        if (cleaned.isEmpty()) {
            _state.update { it.copy(isLoading = false, result = UniversalSearchResult(), error = null) }
            return
        }
        if (api == null) {
            _state.update { it.copy(isLoading = false, error = "Backend not configured") }
            return
        }
        searchJob = viewModelScope.launch {
            if (!immediate) delay(200)
            _state.update { it.copy(isLoading = true, error = null) }
            runCatching {
                api.search(cleaned, selectedType = _state.value.selectedType, limit = 8)
            }.onSuccess { res ->
                _state.update { it.copy(isLoading = false, result = res, error = null) }
            }.onFailure { err ->
                _state.update {
                    it.copy(isLoading = false, error = err.message ?: "Search failed")
                }
            }
        }
    }
}
