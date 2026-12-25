package com.smruthijournal.reminders

import android.Manifest
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.smruthijournal.MainActivity
import com.smruthijournal.R

/** Handles fired task/habit alarms and in-notification snooze actions. */
internal class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            ReminderScheduler.ACTION_TASK_REMINDER -> handleTaskReminder(context, intent)
            ReminderScheduler.ACTION_HABIT_REMINDER -> handleHabitReminder(context)
            ReminderScheduler.ACTION_SNOOZE_1H -> handleSnooze(context, intent, tomorrow = false)
            ReminderScheduler.ACTION_SNOOZE_TOMORROW -> handleSnooze(context, intent, tomorrow = true)
        }
    }

    private fun handleTaskReminder(context: Context, intent: Intent) {
        if (!canPostNotifications(context)) return
        ReminderScheduler.ensureChannels(context)

        val taskId = intent.getStringExtra(ReminderScheduler.EXTRA_TASK_ID) ?: return
        val title = intent.getStringExtra(ReminderScheduler.EXTRA_TASK_TITLE).orEmpty()
            .ifBlank { "Smruthi Task Reminder" }
        val dueDate = intent.getStringExtra(ReminderScheduler.EXTRA_TASK_DUE).orEmpty()
        val notificationId = ReminderScheduler.requestCodeForTask(taskId)

        val openIntent = PendingIntent.getActivity(
            context,
            notificationId,
            Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val snooze1hPi = PendingIntent.getBroadcast(
            context,
            notificationId + 10_000,
            Intent(context, ReminderReceiver::class.java).apply {
                action = ReminderScheduler.ACTION_SNOOZE_1H
                putExtra(ReminderScheduler.EXTRA_TASK_ID, taskId)
                putExtra(ReminderScheduler.EXTRA_TASK_TITLE, title)
                putExtra(ReminderScheduler.EXTRA_TASK_DUE, dueDate)
                putExtra(ReminderScheduler.EXTRA_NOTIFICATION_ID, notificationId)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val snoozeTomorrowPi = PendingIntent.getBroadcast(
            context,
            notificationId + 20_000,
            Intent(context, ReminderReceiver::class.java).apply {
                action = ReminderScheduler.ACTION_SNOOZE_TOMORROW
                putExtra(ReminderScheduler.EXTRA_TASK_ID, taskId)
                putExtra(ReminderScheduler.EXTRA_TASK_TITLE, title)
                putExtra(ReminderScheduler.EXTRA_TASK_DUE, dueDate)
                putExtra(ReminderScheduler.EXTRA_NOTIFICATION_ID, notificationId)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(context, ReminderScheduler.CHANNEL_TASKS)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(context)
        }

        val notification = builder
            .setSmallIcon(R.drawable.ic_tasks)
            .setContentTitle(title)
            .setContentText(if (dueDate.isNotBlank()) "Due $dueDate · Tap to open Smruthi" else "Tap to open Smruthi")
            .setContentIntent(openIntent)
            .setAutoCancel(true)
            .addAction(
                Notification.Action.Builder(null, "Snooze 1h", snooze1hPi).build(),
            )
            .addAction(
                Notification.Action.Builder(null, "Tomorrow", snoozeTomorrowPi).build(),
            )
            .build()

        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        manager?.notify(notificationId, notification)
    }

    private fun handleHabitReminder(context: Context) {
        if (canPostNotifications(context)) {
            ReminderScheduler.ensureChannels(context)
            val openIntent = PendingIntent.getActivity(
                context,
                700_002,
                Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

            val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Notification.Builder(context, ReminderScheduler.CHANNEL_HABITS)
            } else {
                @Suppress("DEPRECATION")
                Notification.Builder(context)
            }

            val notification = builder
                .setSmallIcon(R.drawable.ic_habits)
                .setContentTitle("Daily Habit Check-in")
                .setContentText("Take a moment to check in on today's habits in Smruthi.")
                .setContentIntent(openIntent)
                .setAutoCancel(true)
                .build()

            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            manager?.notify(700_002, notification)
        }
        // Always schedule tomorrow's habit reminder
        ReminderScheduler.scheduleNextHabitReminder(context)
    }

    private fun handleSnooze(context: Context, intent: Intent, tomorrow: Boolean) {
        val taskId = intent.getStringExtra(ReminderScheduler.EXTRA_TASK_ID) ?: return
        val title = intent.getStringExtra(ReminderScheduler.EXTRA_TASK_TITLE).orEmpty()
        val dueDate = intent.getStringExtra(ReminderScheduler.EXTRA_TASK_DUE).orEmpty()
        val notificationId = intent.getIntExtra(
            ReminderScheduler.EXTRA_NOTIFICATION_ID,
            ReminderScheduler.requestCodeForTask(taskId),
        )

        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        manager?.cancel(notificationId)

        val now = System.currentTimeMillis()
        val nextTrigger = if (tomorrow) {
            val defaultTime = ReminderStore(context).loadDefaultTaskTime()
            ReminderScheduleCalculator.computeTomorrowMorningMillis(defaultTime, now)
        } else {
            now + 60 * 60 * 1000L
        }
        ReminderScheduler.scheduleSnooze(context, taskId, title, dueDate, nextTrigger)
    }

    private fun canPostNotifications(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.POST_NOTIFICATIONS,
        ) == PackageManager.PERMISSION_GRANTED
    }
}
