import { describe, it, expect } from "vitest"
import type { Task, TaskTimeLog } from "@tasktrove/types/core"
import { createTaskId } from "@tasktrove/types/id"
import { collectCalendarTimeLogsForDate } from "./time-logs"

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: createTaskId("550e8400-e29b-41d4-a716-446655440001"),
    title: "Recurring Focus",
    completed: false,
    priority: 2,
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: new Date("2024-01-01T00:00:00.000Z"),
    recurringMode: "dueDate",
    ...overrides,
  }
}

describe("collectCalendarTimeLogsForDate", () => {
  it("deduplicates identical timeLog.id entries across tasks, preferring the completed historical occurrence", () => {
    const sharedLog: TaskTimeLog = {
      id: "log-1003",
      date: "2024-01-14",
      startTime: "10:03",
      endTime: "10:22",
      durationSeconds: 1140,
      source: "pomodoro",
    }

    const activeNextOccurrence = makeTask({
      id: createTaskId("2656a7d0-0000-4000-8000-000000000001"),
      completed: false,
      recurring: "RRULE:FREQ=DAILY",
      timeLogs: [sharedLog],
    })
    const completedHistoricalOccurrence = makeTask({
      id: createTaskId("c8192940-0000-4000-8000-000000000002"),
      completed: true,
      completedAt: new Date("2024-01-14T10:22:00.000Z"),
      timeLogs: [sharedLog],
    })

    const entries = collectCalendarTimeLogsForDate(
      [activeNextOccurrence, completedHistoricalOccurrence],
      "2024-01-14",
    )

    expect(entries).toHaveLength(1)
    expect(entries[0]?.timeLog.id).toBe("log-1003")
    expect(entries[0]?.task.id).toBe(completedHistoricalOccurrence.id)
  })

  it("preserves distinct time logs on the same day sorted by startTime", () => {
    const logA: TaskTimeLog = {
      id: "log-a",
      date: "2024-01-14",
      startTime: "14:00",
      endTime: "14:25",
      durationSeconds: 1500,
      source: "pomodoro",
    }
    const logB: TaskTimeLog = {
      id: "log-b",
      date: "2024-01-14",
      startTime: "10:03",
      endTime: "10:22",
      durationSeconds: 1140,
      source: "pomodoro",
    }
    const otherDayLog: TaskTimeLog = {
      id: "log-c",
      date: "2024-01-15",
      startTime: "09:00",
      endTime: "09:30",
      durationSeconds: 1800,
      source: "stopwatch",
    }

    const task = makeTask({ timeLogs: [logA, logB, otherDayLog] })
    const entries = collectCalendarTimeLogsForDate([task], "2024-01-14")

    expect(entries.map((e) => e.timeLog.id)).toEqual(["log-b", "log-a"])
  })
})
