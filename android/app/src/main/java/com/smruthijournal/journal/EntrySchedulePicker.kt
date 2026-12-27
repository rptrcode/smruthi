package com.smruthijournal.journal

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.text.format.DateFormat
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp

/** Render native date/time controls and forward selections to the composer. */
@Composable
internal fun EntrySchedulePicker(schedule: EntrySchedule, onChange: (Long) -> Unit) {
    val context = LocalContext.current
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(onClick = {
            DatePickerDialog(context, { _, year, month, day ->
                onChange(schedule.withDate(year, month, day))
            }, schedule.year, schedule.month, schedule.day).show()
        }) { Text("Date ${schedule.dateLabel}") }
        OutlinedButton(onClick = {
            TimePickerDialog(context, { _, hour, minute ->
                onChange(schedule.withTime(hour, minute))
            }, schedule.hour, schedule.minute, DateFormat.is24HourFormat(context)).show()
        }) { Text("Time ${schedule.timeLabel}") }
    }
}
