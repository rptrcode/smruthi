package com.smruthijournal.reminders

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import com.smruthijournal.settings.AppSettingsState
import com.smruthijournal.tasks.TaskItem

/** Reconciles server-synced task and habit reminders with local Android AlarmManager notifications. */
internal object ReminderScheduler {
    const val CHANNEL_TASKS = "smruthi_tasks"
    const val CHANNEL_HABITS = "smruthi_habits"

    const val ACTION_TASK_REMINDER = "com.smruthijournal.action.TASK_REMINDER"
    const val ACTION_HABIT_REMINDER = "com.smruthijournal.action.HABIT_REMINDER"
    const val ACTION_SNOOZE_1H = "com.smruthijournal.action.SNOOZE_1H"
    const val ACTION_SNOOZE_TOMORROW = "com.smruthijournal.action.SNOOZE_TOMORROW"

    const val EXTRA_TASK_ID = "extra_task_id"
    const val EXTRA_TASK_TITLE = "extra_task_title"
    const val EXTRA_TASK_DUE = "extra_task_due"
    const val EXTRA_NOTIFICATION_ID = "extra_notification_id"

    private const val HABIT_REQUEST_CODE = 700_001

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val tasksChannel = NotificationChannel(
            CHANNEL_TASKS,
            "Task Reminders",
            NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
            description = "Reminders for scheduled Smruthi tasks"
        }
        val habitsChannel = NotificationChannel(
            CHANNEL_HABITS,
            "Daily Habit Check-in",
            NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
            description = "Daily reminder to check in on your Smruthi habits"
        }
        manager.createNotificationChannel(tasksChannel)
        manager.createNotificationChannel(habitsChannel)
    }

    fun requestCodeForTask(taskId: String): Int = 100_000 + (taskId.hashCode() and 0x7FFF)

    fun reconcile(context: Context, tasks: List<TaskItem>, settings: AppSettingsState) {
        ensureChannels(context)
        val appContext = context.applicationContext
        val store = ReminderStore(appContext)
        val alarmManager = appContext.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val now = System.currentTimeMillis()

        val previous = store.loadTaskReminders()
        val desired = ReminderScheduleCalculator.buildDesiredTaskReminders(tasks, settings, now)
        val desiredIds = desired.map { it.taskId }.toSet()

        // Cancel alarms for completed, deleted, or cleared tasks
        previous.filter { it.taskId !in desiredIds }.forEach { stale ->
            cancelTaskAlarm(appContext, alarmManager, stale.taskId)
        }

        // Schedule or update active task alarms
        desired.forEach { item ->
            scheduleTaskAlarm(
                context = appContext,
                alarmManager = alarmManager,
                taskId = item.taskId,
                title = item.title,
                dueDate = item.dueDate,
                triggerAtMillis = item.triggerAtMillis,
            )
        }
        store.saveTaskReminders(desired)
        store.saveDefaultTaskTime(settings.defaultTaskReminderTime)

        // Habit daily check-in reminder
        val habitReminder = ReminderScheduleCalculator.buildDesiredHabitReminder(settings, now)
        store.saveHabitReminder(habitReminder.enabled, habitReminder.timeHhMm)
        if (habitReminder.enabled && habitReminder.triggerAtMillis != null) {
            scheduleHabitAlarm(appContext, alarmManager, habitReminder.triggerAtMillis)
        } else {
            cancelHabitAlarm(appContext, alarmManager)
        }
    }

    fun reconcileFromCache(context: Context) {
        ensureChannels(context)
        val appContext = context.applicationContext
        val store = ReminderStore(appContext)
        val alarmManager = appContext.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val now = System.currentTimeMillis()

        val cached = store.loadTaskReminders()
        val stillUpcoming = cached.filter { it.triggerAtMillis > now }
        stillUpcoming.forEach { item ->
            scheduleTaskAlarm(
                context = appContext,
                alarmManager = alarmManager,
                taskId = item.taskId,
                title = item.title,
                dueDate = item.dueDate,
                triggerAtMillis = item.triggerAtMillis,
            )
        }
        store.saveTaskReminders(stillUpcoming)

        val (habitEnabled, habitTime) = store.loadHabitReminder()
        if (habitEnabled) {
            val nextHabit = ReminderScheduleCalculator.computeNextDailyTriggerMillis(habitTime, now)
            if (nextHabit != null) {
                scheduleHabitAlarm(appContext, alarmManager, nextHabit)
            }
        } else {
            cancelHabitAlarm(appContext, alarmManager)
        }
    }

    fun scheduleSnooze(
        context: Context,
        taskId: String,
        title: String,
        dueDate: String,
        triggerAtMillis: Long,
    ) {
        val appContext = context.applicationContext
        val alarmManager = appContext.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        scheduleTaskAlarm(appContext, alarmManager, taskId, title, dueDate, triggerAtMillis)
    }

    fun scheduleNextHabitReminder(context: Context) {
        val appContext = context.applicationContext
        val store = ReminderStore(appContext)
        val (enabled, time) = store.loadHabitReminder()
        if (!enabled) return
        val alarmManager = appContext.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val next = ReminderScheduleCalculator.computeNextDailyTriggerMillis(
            timeHhMm = time,
            nowMillis = System.currentTimeMillis() + 60_000L,
        ) ?: return
        scheduleHabitAlarm(appContext, alarmManager, next)
    }

    private fun scheduleTaskAlarm(
        context: Context,
        alarmManager: AlarmManager,
        taskId: String,
        title: String,
        dueDate: String,
        triggerAtMillis: Long,
    ) {
        val pi = taskPendingIntent(context, taskId, title, dueDate)
        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi)
    }

    private fun cancelTaskAlarm(context: Context, alarmManager: AlarmManager, taskId: String) {
        val pi = taskPendingIntent(context, taskId, "", "")
        alarmManager.cancel(pi)
        pi.cancel()
    }

    private fun scheduleHabitAlarm(
        context: Context,
        alarmManager: AlarmManager,
        triggerAtMillis: Long,
    ) {
        val pi = habitPendingIntent(context)
        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi)
    }

    private fun cancelHabitAlarm(context: Context, alarmManager: AlarmManager) {
        val pi = habitPendingIntent(context)
        alarmManager.cancel(pi)
        pi.cancel()
    }

    private fun taskPendingIntent(
        context: Context,
        taskId: String,
        title: String,
        dueDate: String,
    ): PendingIntent {
        val intent = Intent(context, ReminderReceiver::class.java).apply {
            action = ACTION_TASK_REMINDER
            putExtra(EXTRA_TASK_ID, taskId)
            putExtra(EXTRA_TASK_TITLE, title)
            putExtra(EXTRA_TASK_DUE, dueDate)
        }
        return PendingIntent.getBroadcast(
            context,
            requestCodeForTask(taskId),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    private fun habitPendingIntent(context: Context): PendingIntent {
        val intent = Intent(context, ReminderReceiver::class.java).apply {
            action = ACTION_HABIT_REMINDER
        }
        return PendingIntent.getBroadcast(
            context,
            HABIT_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}
