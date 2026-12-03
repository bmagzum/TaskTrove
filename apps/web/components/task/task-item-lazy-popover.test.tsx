import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, fireEvent, act } from "@testing-library/react"
import { Provider, atom, createStore } from "jotai"
import type { Project, Task } from "@tasktrove/types/core"
import { DEFAULT_USER_SETTINGS } from "@tasktrove/types/defaults"
import { createProjectId, createTaskId } from "@tasktrove/types/id"

const popoverMountSpy = vi.fn()

vi.mock("@/components/ui/popover", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ui/popover")>()
  return {
    ...actual,
    Popover: (props: React.ComponentProps<typeof actual.Popover>) => {
      popoverMountSpy()
      return <actual.Popover {...props} />
    },
  }
})

vi.mock("@tasktrove/atoms/data/base/atoms", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/data/base/atoms")>()
  return {
    ...actual,
    tasksAtom: atom<Task[]>([]),
    projectsAtom: atom<Project[]>([]),
    labelsAtom: atom([]),
    settingsAtom: atom(DEFAULT_USER_SETTINGS),
  }
})

vi.mock("@tasktrove/atoms/ui/selection", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/ui/selection")>()
  const { atomFamily } = await import("jotai/utils")
  const { tasksAtom } = await import("@tasktrove/atoms/data/base/atoms")
  return {
    ...actual,
    taskByIdAtom: atomFamily((taskId: string) =>
      atom((get) => get(tasksAtom).find((t) => t.id === taskId)),
    ),
  }
})

vi.mock("@tasktrove/atoms/core/labels", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/core/labels")>()
  return {
    ...actual,
    labelAtoms: {
      ...actual.labelAtoms,
      getLabelsFromIds: atom(() => () => []),
    },
  }
})

vi.mock("@tasktrove/atoms/ui/pomodoro", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/ui/pomodoro")>()
  const { atomFamily } = await import("jotai/utils")
  return {
    ...actual,
    pomodoroTimerAtom: atom({
      sessionType: "work",
      status: "idle",
      taskId: null,
      startedAt: null,
      pausedAt: null,
      totalPausedMs: 0,
    }),
    isTaskTimerActiveAtom: atomFamily(() => atom(false)),
  }
})

import { projectsAtom, tasksAtom } from "@tasktrove/atoms/data/base/atoms"
import { quickAddTaskAtom } from "@tasktrove/atoms/ui/dialogs"
import { TaskItem } from "@/components/task/task-item"

describe("TaskItem lazy popover mounting & quickAddTask isolation", () => {
  beforeEach(() => {
    popoverMountSpy.mockClear()
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })
  })

  it("does not mount Radix Popover instances eagerly when TaskItem renders closed, and mounts on click", () => {
    const projectId = createProjectId("123e4567-e89b-12d3-a456-426614174010")
    const taskId = createTaskId("123e4567-e89b-12d3-a456-426614174001")
    const task: Task = {
      id: taskId,
      title: "Lazy Popover Task",
      description: "",
      completed: false,
      priority: 4,
      projectId,
      labels: [],
      subtasks: [],
      comments: [],
      createdAt: new Date("2026-01-01T00:00:00Z"),
      recurringMode: "dueDate",
    }

    const store = createStore()
    store.set(projectsAtom, [{ id: projectId, name: "Work", color: "#000000", sections: [] }])
    store.set(tasksAtom, [task])

    const { container } = render(
      <Provider store={store}>
        <TaskItem taskId={taskId} variant="kanban" />
      </Provider>,
    )

    // Zero Radix Popover instances should be mounted before interaction
    expect(popoverMountSpy).not.toHaveBeenCalled()

    // Clicking a popover trigger mounts and opens its Radix Popover
    const scheduleTrigger = container.querySelector('[data-action="schedule"]')
    expect(scheduleTrigger).not.toBeNull()
    if (scheduleTrigger) {
      fireEvent.click(scheduleTrigger)
    }

    expect(popoverMountSpy).toHaveBeenCalled()
  })

  it("does not re-render non-subtask TaskItem when quickAddTaskAtom updates", () => {
    const projectId = createProjectId("123e4567-e89b-12d3-a456-426614174010")
    const taskId = createTaskId("123e4567-e89b-12d3-a456-426614174002")
    const task: Task = {
      id: taskId,
      title: "Row Task",
      description: "",
      completed: false,
      priority: 4,
      projectId,
      labels: [],
      subtasks: [],
      comments: [],
      createdAt: new Date("2026-01-01T00:00:00Z"),
      recurringMode: "dueDate",
    }

    const store = createStore()
    store.set(projectsAtom, [{ id: projectId, name: "Work", color: "#000000", sections: [] }])
    store.set(tasksAtom, [task])

    const renderSpy = vi.fn()
    render(
      <Provider store={store}>
        <React.Profiler id="task-item" onRender={() => renderSpy()}>
          <TaskItem taskId={taskId} variant="default" />
        </React.Profiler>
      </Provider>,
    )

    const initialRenders = renderSpy.mock.calls.length
    expect(initialRenders).toBeGreaterThan(0)

    act(() => {
      store.set(quickAddTaskAtom, (prev) => ({ ...prev, title: "Drafting quick add" }))
    })

    expect(renderSpy).toHaveBeenCalledTimes(initialRenders)
  })
})
