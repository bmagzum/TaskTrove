import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { Provider, createStore } from "jotai"

const rowRenderCounts = new Map<string, number>()

vi.unmock("@tasktrove/atoms/ui/selection")
vi.unmock("@tasktrove/atoms/ui/pomodoro")

vi.mock("@tasktrove/atoms/data/base/atoms", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/data/base/atoms")>()
  const { atom } = await import("jotai")
  const { DEFAULT_USER_SETTINGS } = await import("@tasktrove/types/defaults")
  return {
    ...actual,
    tasksAtom: atom([]),
    projectsAtom: atom([]),
    labelsAtom: atom([]),
    settingsAtom: atom(DEFAULT_USER_SETTINGS),
  }
})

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
vi.mock("@/components/task/task-actions-menu", () => ({
  TaskActionsMenu: () => null,
}))
vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => false,
}))

import { render, act } from "@/test-utils"
import type { Task } from "@tasktrove/types/core"
import { createTaskId } from "@tasktrove/types/id"
import { tasksAtom } from "@tasktrove/atoms/data/base/atoms"
import { hoveredTaskIdAtom, selectedTaskIdAtom } from "@tasktrove/atoms/ui/selection"
import { TaskItem } from "./task-item"

function makeTask(id: string, title: string): Task {
  return {
    id: createTaskId(id),
    title,
    description: "",
    completed: false,
    priority: 4,
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: new Date("2026-01-01T00:00:00Z"),
    recurringMode: "dueDate",
  }
}

function CountingWrapper({ taskId }: { taskId: ReturnType<typeof createTaskId> }) {
  return (
    <React.Profiler
      id={taskId}
      onRender={() => {
        rowRenderCounts.set(taskId, (rowRenderCounts.get(taskId) ?? 0) + 1)
      }}
    >
      <TaskItem taskId={taskId} />
    </React.Profiler>
  )
}

describe("TaskItem render isolation", () => {
  beforeEach(() => {
    rowRenderCounts.clear()
  })

  it("does not re-render sibling TaskItem rows when hovering, selecting, or editing another task", () => {
    const taskA = makeTask("123e4567-e89b-12d3-a456-426614174101", "Task A")
    const taskB = makeTask("123e4567-e89b-12d3-a456-426614174102", "Task B")
    const taskC = makeTask("123e4567-e89b-12d3-a456-426614174103", "Task C")

    const store = createStore()
    store.set(tasksAtom, [taskA, taskB, taskC])

    render(
      <Provider store={store}>
        <CountingWrapper taskId={taskA.id} />
        <CountingWrapper taskId={taskB.id} />
        <CountingWrapper taskId={taskC.id} />
      </Provider>,
    )

    const initialB = rowRenderCounts.get(taskB.id) ?? 0
    const initialC = rowRenderCounts.get(taskC.id) ?? 0

    act(() => {
      store.set(hoveredTaskIdAtom, taskA.id)
      store.set(selectedTaskIdAtom, taskA.id)
      store.set(tasksAtom, [{ ...taskA, title: "Task A updated" }, taskB, taskC])
    })

    expect(rowRenderCounts.get(taskB.id)).toBe(initialB)
    expect(rowRenderCounts.get(taskC.id)).toBe(initialC)
  })
})
