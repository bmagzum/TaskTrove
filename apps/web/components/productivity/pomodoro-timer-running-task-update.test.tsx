import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { Provider, createStore } from "jotai"

vi.unmock("@tasktrove/atoms/ui/pomodoro")
vi.unmock("@tasktrove/atoms/core/tasks")

vi.mock("@tasktrove/atoms/data/base/atoms", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/data/base/atoms")>()
  const { atom } = await import("jotai")
  const { DEFAULT_USER_SETTINGS } = await import("@tasktrove/types/defaults")
  return {
    ...actual,
    tasksAtom: atom([]),
    settingsAtom: atom(DEFAULT_USER_SETTINGS),
  }
})

vi.mock("@/components/dialogs/manual-time-log-dialog", () => ({
  ManualTimeLogDialog: () => null,
}))

vi.mock("@/lib/toast", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}))

import { render, act } from "@/test-utils"
import type { Task } from "@tasktrove/types/core"
import { createTaskId } from "@tasktrove/types/id"
import { tasksAtom } from "@tasktrove/atoms/data/base/atoms"
import { pomodoroTimerAtom } from "@tasktrove/atoms/ui/pomodoro"
import { PomodoroTimer } from "./pomodoro-timer"

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: createTaskId("550e8400-e29b-41d4-a716-446655440077"),
    title: "Focus task",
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

describe("PomodoroTimer running state across task updates", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    const storage = new Map<string, string>()
    Object.defineProperty(window, "localStorage", {
      value: {
        get length() {
          return storage.size
        },
        clear: () => storage.clear(),
        getItem: (key: string) => storage.get(key) ?? null,
        key: (index: number) => Array.from(storage.keys())[index] ?? null,
        removeItem: (key: string) => storage.delete(key),
        setItem: (key: string, value: string) => storage.set(key, String(value)),
      },
      configurable: true,
      writable: true,
    })
  })

  it("keeps isRunning, startTime and elapsed progress when the linked task is updated", () => {
    const task = makeTask()
    const store = createStore()
    store.set(tasksAtom, [task])

    const startTime = Date.now() - 5 * 60 * 1000
    store.set(pomodoroTimerAtom, {
      ...store.get(pomodoroTimerAtom),
      sessionType: "work",
      isRunning: true,
      startTime,
      elapsedTime: 60 * 1000,
      taskId: task.id,
      taskTitle: task.title,
    })

    const { rerender } = render(
      <Provider store={store}>
        <PomodoroTimer taskId={task.id} taskTitle={task.title} />
      </Provider>,
    )

    const before = store.get(pomodoroTimerAtom)

    // Task metadata updates (title / estimation / timeLogs) while the timer runs
    act(() => {
      store.set(tasksAtom, [
        {
          ...task,
          title: "Focus task (renamed)",
          estimation: 1800,
          timeLogs: [
            {
              id: "log-1",
              date: "2026-12-01",
              startTime: "08:00",
              endTime: "08:25",
              durationSeconds: 1500,
              source: "pomodoro",
            },
          ],
        },
      ])
    })

    rerender(
      <Provider store={store}>
        <PomodoroTimer taskId={task.id} taskTitle="Focus task (renamed)" />
      </Provider>,
    )

    const after = store.get(pomodoroTimerAtom)
    expect(after.isRunning).toBe(true)
    expect(after.startTime).toBe(before.startTime)
    expect(after.elapsedTime).toBe(before.elapsedTime)
    expect(after.elapsedByMode.work).toBe(before.elapsedByMode.work)
    expect(after.taskId).toBe(task.id)
  })
})
