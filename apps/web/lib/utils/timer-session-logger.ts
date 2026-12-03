import { atomWithStorage } from "jotai/utils"
import type { Task, TaskTimeLog, TaskTimeLogSource } from "@tasktrove/types/core"
import type { UpdateTaskRequest } from "@tasktrove/types/api-requests"
import { getEffectiveEstimation } from "@tasktrove/utils/time-estimation"
import { resolveCanonicalTimeLogOwners } from "./migrate-recurring-timelogs"

export const DEFAULT_MIN_LOG_MINUTES = 1
export const MAX_MIN_LOG_MINUTES = 60

export function clampMinLogMinutes(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_MIN_LOG_MINUTES
  return Math.min(MAX_MIN_LOG_MINUTES, Math.max(DEFAULT_MIN_LOG_MINUTES, Math.round(value)))
}

/**
 * Persisted minimum session duration (in minutes, 1-60) required before a stopped
 * timer session is logged onto the Calendar. Stored in localStorage (no data.json schema change).
 */
export const timerMinLogMinutesAtom = atomWithStorage<number>(
  "tasktrove-timer-min-log-minutes",
  DEFAULT_MIN_LOG_MINUTES,
)

export function formatLocalDateString(date: Date): string {
  const year = date.getFullYear()
  const month = (date.getMonth() + 1).toString().padStart(2, "0")
  const day = date.getDate().toString().padStart(2, "0")
  return `${year}-${month}-${day}`
}

export function formatLocalTimeString(date: Date): string {
  const hours = date.getHours().toString().padStart(2, "0")
  const minutes = date.getMinutes().toString().padStart(2, "0")
  return `${hours}:${minutes}`
}

export function minutesToTimeString(totalMinutes: number): string {
  const clamped = Math.min(23 * 60 + 59, Math.max(0, Math.round(totalMinutes)))
  const hours = Math.floor(clamped / 60)
    .toString()
    .padStart(2, "0")
  const minutes = (clamped % 60).toString().padStart(2, "0")
  return `${hours}:${minutes}`
}

export function timeStringToMinutes(timeStr: string): number | null {
  const parts = timeStr.split(":")
  if (parts.length < 2) return null
  const hours = Number.parseInt(parts[0] ?? "", 10)
  const minutes = Number.parseInt(parts[1] ?? "", 10)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
  return hours * 60 + minutes
}

export function formatTimeDisplay(timeStr: string, use24HourTime: boolean): string {
  if (use24HourTime) return timeStr
  const totalMinutes = timeStringToMinutes(timeStr)
  if (totalMinutes === null) return timeStr
  const hours24 = Math.floor(totalMinutes / 60)
  const minutes = (totalMinutes % 60).toString().padStart(2, "0")
  const period = hours24 >= 12 ? "PM" : "AM"
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12
  return `${hours12}:${minutes} ${period}`
}

export function formatTimeSpan(
  startTime: string,
  endTime: string,
  use24HourTime: boolean = true,
): string {
  return `${formatTimeDisplay(startTime, use24HourTime)} – ${formatTimeDisplay(endTime, use24HourTime)}`
}

export function createTimeLogId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `tlog_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

export interface BuildTimerTaskUpdateParams {
  task: Task
  startedAt: Date
  endedAt?: Date
  durationSeconds: number
  minMinutes?: number
  source?: TaskTimeLogSource
  logId?: string
  use24HourTime?: boolean
}

export type TimerTaskUpdateResult =
  | {
      skipped: true
      minMinutes: number
    }
  | {
      skipped: false
      updateRequest: UpdateTaskRequest
      loggedSeconds: number
      timeLabel: string
      timeSpanLabel: string
      timeLog: TaskTimeLog
    }

/**
 * Builds an UpdateTaskRequest that appends a new non-overwriting TaskTimeLog entry
 * onto task.timeLogs using exact local wall-clock date/start/end strings so multiple
 * sessions on the same task all stay visible on the Calendar.
 */
export function buildTimerTaskUpdate({
  task,
  startedAt,
  endedAt,
  durationSeconds,
  minMinutes = DEFAULT_MIN_LOG_MINUTES,
  source = "pomodoro",
  logId,
  use24HourTime = true,
}: BuildTimerTaskUpdateParams): TimerTaskUpdateResult {
  const effectiveMinMinutes = clampMinLogMinutes(minMinutes)
  const roundedSeconds = Math.max(0, Math.round(durationSeconds))

  if (roundedSeconds < effectiveMinMinutes * 60) {
    return {
      skipped: true,
      minMinutes: effectiveMinMinutes,
    }
  }

  const date = formatLocalDateString(startedAt)
  const startMinutes = startedAt.getHours() * 60 + startedAt.getMinutes()
  const startTime = minutesToTimeString(startMinutes)

  const durationMinutes = Math.max(1, Math.round(roundedSeconds / 60))
  let endMinutes = startMinutes + durationMinutes

  if (endedAt) {
    const endDateStr = formatLocalDateString(endedAt)
    if (endDateStr === date) {
      const candidateEnd = endedAt.getHours() * 60 + endedAt.getMinutes()
      if (candidateEnd > startMinutes) {
        endMinutes = candidateEnd
      }
    }
  }

  const clampedEndMinutes = Math.min(23 * 60 + 59, Math.max(startMinutes + 1, endMinutes))
  const endTime = minutesToTimeString(clampedEndMinutes)

  const timeLog: TaskTimeLog = {
    id: logId ?? createTimeLogId(),
    date,
    startTime,
    endTime,
    durationSeconds: roundedSeconds,
    source,
  }

  const existingLogs = task.timeLogs ?? []
  const nextTimeLogs = [...existingLogs, timeLog]

  return {
    skipped: false,
    loggedSeconds: roundedSeconds,
    timeLabel: formatTimeDisplay(startTime, use24HourTime),
    timeSpanLabel: formatTimeSpan(startTime, endTime, use24HourTime),
    timeLog,
    updateRequest: {
      id: task.id,
      timeLogs: nextTimeLogs,
    },
  }
}

/**
 * Builds an UpdateTaskRequest that updates an existing TaskTimeLog entry by ID.
 */
export function buildUpdateTimeLogRequest(task: Task, updatedLog: TaskTimeLog): UpdateTaskRequest {
  const existingLogs = task.timeLogs ?? []
  const exists = existingLogs.some((entry) => entry.id === updatedLog.id)
  const nextTimeLogs = exists
    ? existingLogs.map((entry) => (entry.id === updatedLog.id ? updatedLog : entry))
    : [...existingLogs, updatedLog]

  return {
    id: task.id,
    timeLogs: nextTimeLogs,
  }
}

/**
 * Builds an UpdateTaskRequest that removes a single TaskTimeLog entry by ID.
 */
export function buildDeleteTimeLogRequest(task: Task, logId: string): UpdateTaskRequest {
  const existingLogs = task.timeLogs ?? []
  return {
    id: task.id,
    timeLogs: existingLogs.filter((entry) => entry.id !== logId),
  }
}

/**
 * Formats a duration in seconds into a concise human-readable label (e.g. "1m", "25m", "1h 15m").
 */
export function formatLoggedDuration(seconds: number): string {
  const totalMinutes = Math.max(1, Math.round(seconds / 60))
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  if (hours > 0 && minutes > 0) {
    return `${hours}h ${minutes}m`
  }
  if (hours > 0) {
    return `${hours}h`
  }
  return `${minutes}m`
}

/**
 * Formats a duration in seconds including "0m" for zero elapsed time (e.g. "0m", "45m", "1h 30m").
 */
export function formatDurationSummary(seconds: number): string {
  const totalMinutes = Math.max(0, Math.round(seconds / 60))
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  if (hours > 0 && minutes > 0) {
    return `${hours}h ${minutes}m`
  }
  if (hours > 0) {
    return `${hours}h`
  }
  return `${minutes}m`
}

/**
 * Returns the `timeLogs` belonging to this specific task occurrence, excluding any
 * stale duplicate `timeLog.id` whose canonical owner is an earlier completed occurrence.
 */
export function getTaskScopedTimeLogs(task: Task, allTasks?: readonly Task[]): TaskTimeLog[] {
  const logs = task.timeLogs ?? []
  if (!task.recurring || logs.length === 0 || !allTasks || allTasks.length <= 1) {
    return logs
  }
  const ownerIdByLogId = resolveCanonicalTimeLogOwners(allTasks)
  return logs.filter((entry) => {
    const ownerId = ownerIdByLogId.get(entry.id)
    return ownerId === undefined || ownerId === task.id
  })
}

/**
 * Returns the sum of all logged time durations (in seconds) recorded for this task occurrence.
 */
export function getTaskLoggedSeconds(task: Task, allTasks?: readonly Task[]): number {
  const logs = getTaskScopedTimeLogs(task, allTasks)
  return logs.reduce((total, entry) => total + Math.max(0, entry.durationSeconds), 0)
}

export interface TaskEstimationProgress {
  estimatedSeconds: number
  ownEstimatedSeconds: number
  subtasksEstimatedSeconds: number
  estimatedMinutes: number
  loggedSeconds: number
  totalSeconds: number
  remainingSeconds: number
  remainingMinutes: number
  overSeconds: number
  percent: number
  hasEstimate: boolean
  isOverEstimate: boolean
}

/**
 * Computes logged vs. estimated time progress for a task (including subtasks'
 * estimations), optionally including live elapsed seconds from an active
 * Pomodoro/Stopwatch session.
 */
export function getTaskEstimationProgress(
  task: Task,
  activeElapsedSeconds: number = 0,
  allTasks?: readonly Task[],
): TaskEstimationProgress {
  const { estimation, ownEstimation, subtasksEstimation } = getEffectiveEstimation(task)
  const estimatedSeconds = Math.max(0, Math.round(estimation))
  const ownEstimatedSeconds = Math.max(0, Math.round(ownEstimation))
  const subtasksEstimatedSeconds = Math.max(0, Math.round(subtasksEstimation))
  const loggedSeconds = getTaskLoggedSeconds(task, allTasks)
  const liveSeconds = Math.max(0, Math.round(activeElapsedSeconds))
  const totalSeconds = loggedSeconds + liveSeconds
  const remainingSeconds = Math.max(0, estimatedSeconds - totalSeconds)
  const overSeconds = Math.max(0, totalSeconds - estimatedSeconds)
  const remainingMinutes =
    remainingSeconds === 0 ? 0 : Math.max(1, Math.round(remainingSeconds / 60))
  const estimatedMinutes = Math.round(estimatedSeconds / 60)
  const hasEstimate = estimatedSeconds > 0
  const percent = hasEstimate
    ? Math.min(100, Math.round((totalSeconds / estimatedSeconds) * 100))
    : 0

  return {
    estimatedSeconds,
    ownEstimatedSeconds,
    subtasksEstimatedSeconds,
    estimatedMinutes,
    loggedSeconds,
    totalSeconds,
    remainingSeconds,
    remainingMinutes,
    overSeconds,
    percent,
    hasEstimate,
    isOverEstimate: hasEstimate && overSeconds > 0,
  }
}
