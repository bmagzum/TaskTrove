import { describe, expect, it } from "vitest"
import type { Task, TaskTimeLog } from "@tasktrove/types/core"
import { createSubtaskId, createTaskId } from "@tasktrove/types/id"
import {
  buildDeleteTimeLogRequest,
  buildTimerTaskUpdate,
  buildUpdateTimeLogRequest,
  clampMinLogMinutes,
  formatDurationSummary,
  formatLoggedDuration,
  formatTimeSpan,
  getTaskEstimationProgress,
  getTaskLoggedSeconds,
  getTaskScopedTimeLogs,
} from "./timer-session-logger"

const TASK_ID = createTaskId("11111111-1111-4111-8111-111111111111")

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: TASK_ID,
    title: "Write documentation",
    completed: false,
    priority: 2,
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: new Date("2026-01-01T09:00:00Z"),
    recurringMode: "dueDate",
    ...overrides,
  }
}

describe("timer-session-logger", () => {
  it("appends a local wall-clock timeLog entry with start and end times", () => {
    const startedAt = new Date(2026, 4, 10, 14, 35, 42)
    const result = buildTimerTaskUpdate({
      task: makeTask(),
      startedAt,
      durationSeconds: 1500, // 25 minutes
      source: "pomodoro",
      logId: "log-1",
    })

    expect(result.skipped).toBe(false)
    if (result.skipped) return

    expect(result.loggedSeconds).toBe(1500)
    expect(result.timeLabel).toBe("14:35")
    expect(result.timeSpanLabel).toBe("14:35 – 15:00")
    expect(result.updateRequest).toEqual({
      id: TASK_ID,
      timeLogs: [
        {
          id: "log-1",
          date: "2026-05-10",
          startTime: "14:35",
          endTime: "15:00",
          durationSeconds: 1500,
          source: "pomodoro",
        },
      ],
    })
  })

  it("skips logging when duration is shorter than minMinutes", () => {
    const startedAt = new Date(2026, 4, 10, 14, 30)
    const result = buildTimerTaskUpdate({
      task: makeTask(),
      startedAt,
      durationSeconds: 45,
      minMinutes: 1,
    })

    expect(result).toEqual({
      skipped: true,
      minMinutes: 1,
    })
  })

  it("enforces custom minMinutes cap up to 60 minutes", () => {
    expect(clampMinLogMinutes(0)).toBe(1)
    expect(clampMinLogMinutes(15)).toBe(15)
    expect(clampMinLogMinutes(120)).toBe(60)

    const result = buildTimerTaskUpdate({
      task: makeTask(),
      startedAt: new Date(2026, 4, 10, 14, 30),
      durationSeconds: 240, // 4m
      minMinutes: 5,
    })
    expect(result).toEqual({ skipped: true, minMinutes: 5 })
  })

  it("appends a second session without overwriting an earlier session or dueDate", () => {
    const morningLog: TaskTimeLog = {
      id: "log-morning",
      date: "2026-05-10",
      startTime: "09:00",
      endTime: "09:25",
      durationSeconds: 1500,
      source: "pomodoro",
    }

    const result = buildTimerTaskUpdate({
      task: makeTask({
        dueDate: new Date(2026, 4, 12),
        timeLogs: [morningLog],
      }),
      startedAt: new Date(2026, 4, 10, 17, 0),
      durationSeconds: 1800, // 30 minutes
      source: "manual",
      logId: "log-evening",
    })

    expect(result.skipped).toBe(false)
    if (result.skipped) return

    expect(result.timeSpanLabel).toBe("17:00 – 17:30")
    expect(result.updateRequest).toEqual({
      id: TASK_ID,
      timeLogs: [
        morningLog,
        {
          id: "log-evening",
          date: "2026-05-10",
          startTime: "17:00",
          endTime: "17:30",
          durationSeconds: 1800,
          source: "manual",
        },
      ],
    })
  })

  it("updates and deletes individual timeLog entries cleanly", () => {
    const logA: TaskTimeLog = {
      id: "log-a",
      date: "2026-05-10",
      startTime: "09:00",
      endTime: "09:30",
      durationSeconds: 1800,
      source: "pomodoro",
    }
    const logB: TaskTimeLog = {
      id: "log-b",
      date: "2026-05-10",
      startTime: "17:00",
      endTime: "17:30",
      durationSeconds: 1800,
      source: "manual",
    }
    const task = makeTask({ timeLogs: [logA, logB] })

    const updated = buildUpdateTimeLogRequest(task, {
      ...logB,
      startTime: "17:15",
      endTime: "18:00",
      durationSeconds: 2700,
    })
    expect(updated.timeLogs).toEqual([
      logA,
      {
        ...logB,
        startTime: "17:15",
        endTime: "18:00",
        durationSeconds: 2700,
      },
    ])

    const deleted = buildDeleteTimeLogRequest(task, "log-a")
    expect(deleted.timeLogs).toEqual([logB])
  })

  it("formats logged durations and time spans cleanly", () => {
    expect(formatLoggedDuration(60)).toBe("1m")
    expect(formatLoggedDuration(1500)).toBe("25m")
    expect(formatLoggedDuration(3600)).toBe("1h")
    expect(formatLoggedDuration(4500)).toBe("1h 15m")
    expect(formatTimeSpan("17:00", "17:30", true)).toBe("17:00 – 17:30")
    expect(formatTimeSpan("17:00", "17:30", false)).toBe("5:00 PM – 5:30 PM")

    const twelveHour = buildTimerTaskUpdate({
      task: makeTask(),
      startedAt: new Date(2026, 4, 10, 17, 0),
      durationSeconds: 1800,
      use24HourTime: false,
      logId: "log-12h",
    })
    expect(twelveHour.skipped).toBe(false)
    if (!twelveHour.skipped) {
      expect(twelveHour.timeLabel).toBe("5:00 PM")
      expect(twelveHour.timeSpanLabel).toBe("5:00 PM – 5:30 PM")
    }
  })

  it("calculates logged vs estimated progress including live active session seconds", () => {
    const task = makeTask({
      estimation: 5400, // 1h 30m
      timeLogs: [
        {
          id: "l1",
          date: "2026-05-10",
          startTime: "09:00",
          endTime: "09:30",
          durationSeconds: 1800, // 30m
          source: "pomodoro",
        },
      ],
    })

    expect(getTaskLoggedSeconds(task)).toBe(1800)
    expect(formatDurationSummary(0)).toBe("0m")
    expect(formatDurationSummary(5400)).toBe("1h 30m")

    // With 15m live elapsed -> 45m / 1h 30m (50%), 45m left
    const progress = getTaskEstimationProgress(task, 900)
    expect(progress.hasEstimate).toBe(true)
    expect(progress.totalSeconds).toBe(2700)
    expect(progress.remainingSeconds).toBe(2700)
    expect(progress.remainingMinutes).toBe(45)
    expect(progress.percent).toBe(50)
    expect(progress.isOverEstimate).toBe(false)

    // Exceeding estimate -> capped at 100%, isOverEstimate = true
    const over = getTaskEstimationProgress(task, 4200)
    expect(over.percent).toBe(100)
    expect(over.remainingMinutes).toBe(0)
    expect(over.overSeconds).toBe(600)
    expect(over.isOverEstimate).toBe(true)
  })

  it("includes subtask estimations in logged vs estimated progress", () => {
    const taskWithOwnAndSubtasks = makeTask({
      estimation: 1800, // 30m parent
      subtasks: [
        {
          id: createSubtaskId("22222222-2222-4222-8222-222222222221"),
          title: "Sub 1",
          completed: false,
          estimation: 900, // 15m
        },
        {
          id: createSubtaskId("22222222-2222-4222-8222-222222222222"),
          title: "Sub 2",
          completed: false,
          estimation: 900, // 15m
        },
      ],
      timeLogs: [
        {
          id: "l2",
          date: "2026-05-10",
          startTime: "10:00",
          endTime: "10:30",
          durationSeconds: 1800, // 30m logged
          source: "pomodoro",
        },
      ],
    })

    const combined = getTaskEstimationProgress(taskWithOwnAndSubtasks)
    expect(combined.estimatedSeconds).toBe(3600) // 1h total
    expect(combined.ownEstimatedSeconds).toBe(1800)
    expect(combined.subtasksEstimatedSeconds).toBe(1800)
    expect(combined.percent).toBe(50)
    expect(combined.remainingSeconds).toBe(1800)

    const taskWithOnlySubtaskEstimates = makeTask({
      subtasks: [
        {
          id: createSubtaskId("22222222-2222-4222-8222-222222222223"),
          title: "Sub 3",
          completed: false,
          estimation: 1500, // 25m
        },
      ],
    })

    const subtasksOnly = getTaskEstimationProgress(taskWithOnlySubtaskEstimates)
    expect(subtasksOnly.hasEstimate).toBe(true)
    expect(subtasksOnly.estimatedSeconds).toBe(1500)
    expect(subtasksOnly.ownEstimatedSeconds).toBe(0)
    expect(subtasksOnly.subtasksEstimatedSeconds).toBe(1500)
    expect(subtasksOnly.remainingMinutes).toBe(25)
  })

  it("scopes recurring occurrence logged time to only its own sessions, excluding logs owned by earlier completed occurrences", () => {
    const yesterdayLog: TaskTimeLog = {
      id: "shared-log-yesterday",
      date: "2026-12-02",
      startTime: "10:03",
      endTime: "10:22",
      durationSeconds: 1140, // 19m
      source: "pomodoro",
    }
    const todayLog: TaskTimeLog = {
      id: "today-log",
      date: "2026-12-03",
      startTime: "09:00",
      endTime: "09:25",
      durationSeconds: 1500, // 25m
      source: "pomodoro",
    }

    const completedYesterday = makeTask({
      id: createTaskId("c8192940-0000-4000-8000-000000000001"),
      title: "Mourning Routine",
      completed: true,
      dueDate: new Date("2026-12-02T00:00:00.000Z"),
      completedAt: new Date("2026-12-02T10:22:00.000Z"),
      estimation: 1800,
      timeLogs: [yesterdayLog],
    })

    const currentOccurrence = makeTask({
      id: createTaskId("c208d69b-0000-4000-8000-000000000002"),
      title: "Mourning Routine",
      completed: false,
      recurring: "RRULE:FREQ=DAILY",
      dueDate: new Date("2026-12-03T00:00:00.000Z"),
      estimation: 1800, // 30m
      timeLogs: [yesterdayLog, todayLog],
    })

    const allTasks = [completedYesterday, currentOccurrence]

    // Current occurrence sees only Today's 25m log (not Yesterday's 19m)
    expect(getTaskScopedTimeLogs(currentOccurrence, allTasks)).toEqual([todayLog])
    expect(getTaskLoggedSeconds(currentOccurrence, allTasks)).toBe(1500)

    const currentProgress = getTaskEstimationProgress(currentOccurrence, 0, allTasks)
    expect(currentProgress.totalSeconds).toBe(1500)
    expect(currentProgress.estimatedSeconds).toBe(1800)
    expect(currentProgress.percent).toBe(83)
    expect(currentProgress.remainingSeconds).toBe(300)
    expect(currentProgress.isOverEstimate).toBe(false)

    // Completed yesterday occurrence still owns its 19m historical log
    expect(getTaskScopedTimeLogs(completedYesterday, allTasks)).toEqual([yesterdayLog])
    expect(getTaskLoggedSeconds(completedYesterday, allTasks)).toBe(1140)

    // Non-recurring task with logs across multiple days sums all sessions
    const nonRecurring = makeTask({
      id: createTaskId("33333333-3333-4333-8333-333333333333"),
      title: "Multi-day task",
      timeLogs: [
        {
          id: "nr-1",
          date: "2026-12-01",
          startTime: "09:00",
          endTime: "09:15",
          durationSeconds: 900,
          source: "pomodoro",
        },
        {
          id: "nr-2",
          date: "2026-12-02",
          startTime: "10:00",
          endTime: "10:20",
          durationSeconds: 1200,
          source: "stopwatch",
        },
      ],
    })
    expect(getTaskScopedTimeLogs(nonRecurring, [...allTasks, nonRecurring])).toHaveLength(2)
    expect(getTaskLoggedSeconds(nonRecurring, [...allTasks, nonRecurring])).toBe(2100)
  })
})
