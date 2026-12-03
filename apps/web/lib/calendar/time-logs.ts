import type { Task, TaskTimeLog } from "@tasktrove/types/core"

export interface CalendarTimeLogEntry {
  task: Task
  timeLog: TaskTimeLog
}

/**
 * Collects all time-log entries for `targetDateStr` (`yyyy-MM-dd`) across tasks,
 * deduplicating identical `timeLog.id` values (preferring the completed historical
 * occurrence when legacy data has the same log on both a completed task and an
 * active recurring task).
 */
export function collectCalendarTimeLogsForDate(
  tasks: Task[],
  targetDateStr: string,
): CalendarTimeLogEntry[] {
  const byLogId = new Map<string, CalendarTimeLogEntry>()

  for (const task of tasks) {
    if (!task.timeLogs || task.timeLogs.length === 0) continue
    for (const timeLog of task.timeLogs) {
      if (timeLog.date !== targetDateStr) continue
      const existing = byLogId.get(timeLog.id)
      if (!existing || (!existing.task.completed && task.completed)) {
        byLogId.set(timeLog.id, { task, timeLog })
      }
    }
  }

  return Array.from(byLogId.values()).sort((a, b) =>
    a.timeLog.startTime.localeCompare(b.timeLog.startTime),
  )
}
