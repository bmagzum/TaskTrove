import React from "react"
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { Provider, createStore } from "jotai"

vi.unmock("@tasktrove/atoms/core/tasks")
vi.unmock("@tasktrove/atoms/core/labels")
vi.unmock("@tasktrove/atoms/ui/views")
vi.unmock("@tasktrove/atoms/ui/selection")
vi.unmock("@tasktrove/atoms/ui/pomodoro")

vi.mock("@tasktrove/atoms/data/base/atoms", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/data/base/atoms")>()
  const { atom } = await import("jotai")
  const { DEFAULT_USER_SETTINGS } = await import("@tasktrove/types/defaults")
  return {
    ...actual,
    tasksAtom: atom([]),
    settingsAtom: atom({
      ...DEFAULT_USER_SETTINGS,
      uiSettings: { ...DEFAULT_USER_SETTINGS.uiSettings, use24HourTime: true },
    }),
  }
})

import { render, screen, fireEvent } from "@/test-utils"
import type { Task, TaskTimeLog } from "@tasktrove/types/core"
import { createTaskId } from "@tasktrove/types/id"
import { tasksAtom } from "@tasktrove/atoms/data/base/atoms"
import { selectedTaskIdAtom } from "@tasktrove/atoms/ui/selection"
import { TaskSidePanel } from "./task-side-panel"

vi.mock("@/lib/toast", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

vi.mock("@/components/task/task-schedule-popover", () => ({
  TaskSchedulePopover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/task/label-management-popover", () => ({
  LabelManagementPopover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/task/project-popover", () => ({
  ProjectPopover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/task/task-priority-popover", () => ({
  TaskPriorityPopover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/task/time-estimation-popover", () => ({
  TimeEstimationPopover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/task/people-management-popover", () => ({
  PeopleManagementPopover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/task/comment-management-popover", () => ({
  CommentManagementPopover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/task/task-actions-menu", () => ({
  TaskActionsMenu: () => null,
}))
vi.mock("@/components/task/subtask-list", () => ({
  SubtaskList: () => null,
}))
vi.mock("@/components/task/comment-list", () => ({
  CommentList: () => null,
}))
vi.mock("@/components/dialogs/manual-time-log-dialog", () => ({
  ManualTimeLogDialog: () => null,
}))

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: createTaskId("550e8400-e29b-41d4-a716-446655440001"),
    title: "Mourning Routine",
    description: "",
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

describe("TaskSidePanel Logged Time scoping", () => {
  beforeEach(() => {
    vi.useFakeTimers().setSystemTime(new Date("2026-12-03T12:00:00.000Z"))
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("shows only the current recurring occurrence's logged time (25m / 30m) and excludes sessions owned by earlier completed occurrences", () => {
    const yesterdayLog: TaskTimeLog = {
      id: "log-yesterday-1003",
      date: "2026-12-02",
      startTime: "10:03",
      endTime: "10:22",
      durationSeconds: 1140, // 19m
      source: "pomodoro",
    }
    const todayLog: TaskTimeLog = {
      id: "log-today-0900",
      date: "2026-12-03",
      startTime: "09:00",
      endTime: "09:25",
      durationSeconds: 1500, // 25m
      source: "pomodoro",
    }

    const completedYesterday = makeTask({
      id: createTaskId("c8192940-0000-4000-8000-000000000001"),
      completed: true,
      dueDate: new Date("2026-12-02T00:00:00.000Z"),
      completedAt: new Date("2026-12-02T10:22:00.000Z"),
      estimation: 1800,
      timeLogs: [yesterdayLog],
    })
    const currentOccurrence = makeTask({
      id: createTaskId("c208d69b-0000-4000-8000-000000000002"),
      completed: false,
      recurring: "RRULE:FREQ=DAILY",
      dueDate: new Date("2026-12-03T00:00:00.000Z"),
      estimation: 1800, // 30m
      timeLogs: [yesterdayLog, todayLog],
    })

    const store = createStore()
    store.set(tasksAtom, [completedYesterday, currentOccurrence])
    store.set(selectedTaskIdAtom, currentOccurrence.id)

    render(
      <Provider store={store}>
        <TaskSidePanel isOpen={true} onClose={vi.fn()} />
      </Provider>,
    )

    // Total header & progress bar reflect only Today's 25m session
    expect(screen.getByText("25m / 30m")).toBeInTheDocument()
    expect(screen.getByText("83% of estimate")).toBeInTheDocument()
    expect(screen.getByText("5m remaining")).toBeInTheDocument()

    // Session list shows Today's 09:00 – 09:25 (25m) and NOT Yesterday's 10:03 – 10:22 (19m)
    expect(screen.getByText("09:00 – 09:25")).toBeInTheDocument()
    expect(screen.queryByText("10:03 – 10:22")).toBeNull()
  })

  it("still sums and lists all multi-day sessions on a non-recurring task and supports delete button interaction", () => {
    const day1Log: TaskTimeLog = {
      id: "nr-day1",
      date: "2026-12-02",
      startTime: "10:00",
      endTime: "10:15",
      durationSeconds: 900, // 15m
      source: "pomodoro",
    }
    const day2Log: TaskTimeLog = {
      id: "nr-day2",
      date: "2026-12-03",
      startTime: "11:00",
      endTime: "11:20",
      durationSeconds: 1200, // 20m
      source: "stopwatch",
    }

    const nonRecurring = makeTask({
      id: createTaskId("44444444-4444-4444-8444-444444444444"),
      title: "Project Spec",
      estimation: 3600, // 1h
      timeLogs: [day1Log, day2Log],
    })

    const store = createStore()
    store.set(tasksAtom, [nonRecurring])
    store.set(selectedTaskIdAtom, nonRecurring.id)

    render(
      <Provider store={store}>
        <TaskSidePanel isOpen={true} onClose={vi.fn()} />
      </Provider>,
    )

    expect(screen.getByText("35m / 1h")).toBeInTheDocument()
    expect(screen.getByText("10:00 – 10:15")).toBeInTheDocument()
    expect(screen.getByText("11:00 – 11:20")).toBeInTheDocument()

    // Edit & Delete buttons exist and are clickable
    const deleteButtons = screen.getAllByRole("button", { name: "Delete logged time" })
    expect(deleteButtons).toHaveLength(2)
    const firstDelete = deleteButtons[0]
    if (firstDelete) {
      fireEvent.click(firstDelete)
    }
  })
})
