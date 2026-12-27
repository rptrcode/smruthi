package com.smruthijournal.journal

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler

/** Render city search state and emit draft location selections. */
@Composable
internal fun CityLocationPicker(
    state: CitySearchUiState,
    selected: EntryLocation?,
    onSearch: (String) -> Unit,
    onSelect: (EntryLocation?) -> Unit,
) {
    var query by remember { mutableStateOf("") }
    val uriHandler = LocalUriHandler.current
    Column {
        Text("Location")
        Text(selected?.let { "${it.placeName}, ${it.region}" } ?: "No location selected")
        OutlinedTextField(value = query, onValueChange = { query = it }, enabled = !state.busy,
            label = { Text("City name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        TextButton(onClick = { onSearch(query) }, enabled = !state.busy) { Text("Search city") }
        Text(state.message)
        state.results.forEach { location ->
            TextButton(onClick = { onSelect(location) }) { Text("${location.placeName}, ${location.region}") }
        }
        TextButton(onClick = { onSelect(null) }) { Text("Clear location") }
        TextButton(onClick = { uriHandler.openUri("https://www.openstreetmap.org/copyright") }) {
            Text("© OpenStreetMap contributors")
        }
    }
}
