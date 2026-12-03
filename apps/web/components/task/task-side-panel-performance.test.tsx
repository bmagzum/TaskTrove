import React from "react"
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { Provider, createStore } from "jotai"

const mockUpdateTask = vi.fn()
const notesRenderSpy = vi.fn()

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
    projectsAtom: atom([]),
    labelsAtom: atom([]),
    settingsAtom: atom({
      ...DEFAULT_USER_SETTINGS,
      uiSettings: { ...DEFAULT_USER_SETTINGS.uiSettings, use24HourTime: true },
    }),
  }
})

vi.mock("@tasktrove/atoms/core/tasks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/core/tasks")>()
  const { atom } = await import("jotai")
  return {
    ...actual,
    updateTaskAtom: atom(null, (_get, _set, arg: unknown) => {
      mockUpdateTask(arg)
    }),
  }
})

vi.mock("@/components/ui/custom/markdown-editable-div", () => ({
  MarkdownEditableDiv: ({ value }: { value: string }) => {
    notesRenderSpy(value)
    return <div data-testid="notes-spy">{value}</div>
  },
}))

vi.mock("@/components/ui/custom/editable-div", () => ({
  EditableDiv: ({
    value,
    onChange,
    placeholder,
  }: {
    value: string
    onChange: (val: string) => void
    placeholder?: string
  }) => (
    <input
      aria-label={placeholder ?? "editable"}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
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
vi.mock("@/components/task/task-completion-history", () => ({
  TaskCompletionHistory: () => null,
}))
vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => false,
}))

import { render, screen, fireEvent, act } from "@/test-utils"
import type { Task } from "@tasktrove/types/core"
import { createTaskId } from "@tasktrove/types/id"
import { tasksAtom } from "@tasktrove/atoms/data/base/atoms"
import { selectedTaskIdAtom } from "@tasktrove/atoms/ui/selection"
import { pomodoroTimerAtom } from "@tasktrove/atoms/ui/pomodoro"
import { TaskSidePanel } from "./task-side-panel"

function makeTask(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id: createTaskId(id),
    title: `Task ${id}`,
    description: "",
    notes: "Initial notes",
    completed: false,
    priority: 4,
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: new Date("2026-01-01T00:00:00Z"),
    recurringMode: "dueDate",
    ...overrides,
  }
}

describe("TaskSidePanel performance & coalescing", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mockUpdateTask.mockClear()
    notesRenderSpy.mockClear()
    const storageMap = new Map<string, string>()
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => storageMap.get(key) ?? null,
        setItem: (key: string, val: string) => {
          storageMap.set(key, val)
        },
        removeItem: (key: string) => {
          storageMap.delete(key)
        },
        clear: () => {
          storageMap.clear()
        },
      },
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("isolates 1-second timer ticks so Notes section does not re-render every second", () => {
    const taskA = makeTask("123e4567-e89b-12d3-a456-426614174010", {
      title: "Timed Task",
      estimation: 1800,
    })

    const store = createStore()
    store.set(tasksAtom, [taskA])
    store.set(selectedTaskIdAtom, taskA.id)

    const currentPomodoro = store.get(pomodoroTimerAtom)
    store.set(pomodoroTimerAtom, {
      ...currentPomodoro,
      sessionType: "work",
      isRunning: true,
      startTime: Date.now(),
      elapsedTime: 0,
      taskId: taskA.id,
      taskTitle: taskA.title,
    })

    render(
      <Provider store={store}>
        <TaskSidePanel isOpen={true} onClose={vi.fn()} />
      </Provider>,
    )

    const initialNotesRenders = notesRenderSpy.mock.calls.length

    act(() => {
      vi.advanceTimersByTime(5000)
    })

    // Timer UI should advance without re-rendering Notes 5 times
    expect(notesRenderSpy.mock.calls.length).toBe(initialNotesRenders)
  })

  it("coalesces rapid multi-field edits and flushes pending edits to the previous task on switch", () => {
    const taskA = makeTask("123e4567-e89b-12d3-a456-426614174020", {
      title: "Task A",
      description: "Desc A",
    })
    const taskB = makeTask("123e4567-e89b-12d3-a456-426614174021", {
      title: "Task B",
      description: "Desc B",
    })

    const store = createStore()
    store.set(tasksAtom, [taskA, taskB])
    store.set(selectedTaskIdAtom, taskA.id)

    render(
      <Provider store={store}>
        <TaskSidePanel isOpen={true} onClose={vi.fn()} />
      </Provider>,
    )

    const titleInput = screen.getByLabelText("Task title...")
    fireEvent.change(titleInput, { target: { value: "Task A edited" } })

    // Switch to Task B before the 500ms debounce timer fires
    act(() => {
      vi.advanceTimersByTime(150)
      store.set(selectedTaskIdAtom, taskB.id)
    })

    expect(mockUpdateTask).toHaveBeenCalledTimes(1)
    expect(mockUpdateTask).toHaveBeenCalledWith({
      updateRequest: { id: taskA.id, title: "Task A edited" },
    })
  })
})
