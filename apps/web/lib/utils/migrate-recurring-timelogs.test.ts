import { describe, it, expect } from "vitest"
import type { Task, TaskTimeLog } from "@tasktrove/types/core"
import { createTaskId } from "@tasktrove/types/id"
import { migrateDuplicateRecurringTimeLogs } from "./migrate-recurring-timelogs"

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: createTaskId("550e8400-e29b-41d4-a716-446655440001"),
    title: "Test Task",
    completed: false,
    priority: 2,
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: new Date("2026-12-01T08:00:00.000Z"),
    recurringMode: "dueDate",
    ...overrides,
  }
}

describe("migrateDuplicateRecurringTimeLogs", () => {
  it("keeps duplicated recurring timeLogs on the earliest completed occurrence and removes stale copies from newer/active occurrences", () => {
    const yesterdayMorningLog: TaskTimeLog = {
      id: "tlog-morning-dec2",
      date: "2026-12-02",
      startTime: "10:03",
      endTime: "10:22",
      durationSeconds: 1134,
      source: "pomodoro",
    }
    const todayMorningLog: TaskTimeLog = {
      id: "tlog-morning-dec3",
      date: "2026-12-03",
      startTime: "09:00",
      endTime: "09:25",
      durationSeconds: 1500,
      source: "pomodoro",
    }
    const yesterdayBreakfastLog: TaskTimeLog = {
      id: "tlog-breakfast-dec2",
      date: "2026-12-02",
      startTime: "10:22",
      endTime: "10:47",
      durationSeconds: 1505,
      source: "pomodoro",
    }

    const morningYesterdayCompleted = makeTask({
      id: createTaskId("c8192940-0000-4000-8000-000000000001"),
      title: "Mourning Routine",
      completed: true,
      dueDate: new Date("2026-12-02T00:00:00.000Z"),
      completedAt: new Date("2026-12-02T10:22:00.000Z"),
      timeLogs: [yesterdayMorningLog],
    })
    const morningToday = makeTask({
      id: createTaskId("c208d69b-0000-4000-8000-000000000002"),
      title: "Mourning Routine",
      completed: true,
      dueDate: new Date("2026-12-03T00:00:00.000Z"),
      completedAt: new Date("2026-12-03T09:25:00.000Z"),
      timeLogs: [yesterdayMorningLog, todayMorningLog],
    })
    const breakfastActive = makeTask({
      id: createTaskId("bab784c5-0000-4000-8000-000000000003"),
      title: "Breakfast",
      completed: false,
      recurring: "RRULE:FREQ=DAILY",
      dueDate: new Date("2026-12-03T00:00:00.000Z"),
      timeLogs: [yesterdayBreakfastLog],
    })
    const breakfastYesterdayCompleted = makeTask({
      id: createTaskId("2b3ee8cf-0000-4000-8000-000000000004"),
      title: "Breakfast",
      completed: true,
      dueDate: new Date("2026-12-02T00:00:00.000Z"),
      completedAt: new Date("2026-12-02T10:47:00.000Z"),
      timeLogs: [yesterdayBreakfastLog],
    })

    const firstPass = migrateDuplicateRecurringTimeLogs([
      breakfastActive,
      morningToday,
      morningYesterdayCompleted,
      breakfastYesterdayCompleted,
    ])

    expect(firstPass.migratedCount).toBe(2)

    const byId = new Map(firstPass.tasks.map((t) => [t.id, t]))
    // Earliest completed occurrences retain their historical logs
    expect(byId.get(morningYesterdayCompleted.id)?.timeLogs).toEqual([yesterdayMorningLog])
    expect(byId.get(breakfastYesterdayCompleted.id)?.timeLogs).toEqual([yesterdayBreakfastLog])

    // Newer / active occurrences keep only their own unique sessions
    expect(byId.get(morningToday.id)?.timeLogs).toEqual([todayMorningLog])
    expect(byId.get(breakfastActive.id)?.timeLogs).toEqual([])

    // Idempotent on second run
    const secondPass = migrateDuplicateRecurringTimeLogs(firstPass.tasks)
    expect(secondPass.migratedCount).toBe(0)
    expect(secondPass.tasks).toEqual(firstPass.tasks)
  })

  it("leaves non-recurring tasks with multiple multi-day logs completely untouched", () => {
    const multiDayTask = makeTask({
      id: createTaskId("11111111-1111-4111-8111-111111111111"),
      title: "Write Report",
      timeLogs: [
        {
          id: "report-day-1",
          date: "2026-12-01",
          startTime: "09:00",
          endTime: "09:30",
          durationSeconds: 1800,
          source: "pomodoro",
        },
        {
          id: "report-day-2",
          date: "2026-12-02",
          startTime: "10:00",
          endTime: "10:45",
          durationSeconds: 2700,
          source: "stopwatch",
        },
      ],
    })

    const result = migrateDuplicateRecurringTimeLogs([multiDayTask])
    expect(result.migratedCount).toBe(0)
    expect(result.tasks[0]?.timeLogs).toEqual(multiDayTask.timeLogs)
  })
})
