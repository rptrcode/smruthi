package com.smruthijournal.reminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Restores cached task & habit alarms after device reboot or clock/timezone changes. */
internal class BootRescheduleReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED,
            -> ReminderScheduler.reconcileFromCache(context)
        }
    }
}
