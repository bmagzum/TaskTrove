import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { Provider, createStore } from "jotai"

vi.unmock("@tasktrove/atoms/core/tasks")
vi.unmock("@tasktrove/atoms/core/labels")
vi.mock("@tasktrove/atoms/ui/views", async () =>
  vi.importActual<typeof import("@tasktrove/atoms/ui/views")>("@tasktrove/atoms/ui/views"),
)
vi.unmock("@tasktrove/atoms/ui/selection")
vi.unmock("@tasktrove/atoms/ui/pomodoro")
vi.unmock("@tasktrove/atoms/ui/task-focus")
vi.unmock("@tasktrove/atoms/ui/navigation")
vi.unmock("@tasktrove/atoms/ui/dialogs")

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

import { render, screen, fireEvent } from "@/test-utils"
import type { Project, Task } from "@tasktrove/types/core"
import { createGroupId, createProjectId, createTaskId } from "@tasktrove/types/id"
import { labelsAtom, projectsAtom, tasksAtom } from "@tasktrove/atoms/data/base/atoms"
import { selectedTaskIdAtom } from "@tasktrove/atoms/ui/selection"
import { showTaskPanelAtom } from "@tasktrove/atoms/ui/dialogs"
import { pathnameAtom } from "@tasktrove/atoms/ui/navigation"
import { updateViewStateAtom, viewStatesAtom } from "@tasktrove/atoms/ui/views"
import { buildProjectPath, taskFocusRequestAtom } from "@tasktrove/atoms/ui/task-focus"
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
vi.mock("@/components/task/task-completion-history", () => ({
  TaskCompletionHistory: () => null,
}))
vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => false,
}))

describe("TaskSidePanel Focus action in Kanban view", () => {
  beforeEach(() => {
    vi.clearAllMocks()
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

  it("keeps Kanban viewMode intact when clicking Focus on a task in the side panel", () => {
    const projectId = createProjectId("123e4567-e89b-12d3-a456-426614174100")
    const sectionId = createGroupId("123e4567-e89b-12d3-a456-426614174200")
    const taskId = createTaskId("123e4567-e89b-12d3-a456-426614174300")

    const project: Project = {
      id: projectId,
      name: "Kanban Board",
      color: "#3b82f6",
      sections: [{ id: sectionId, type: "section", name: "Todo", items: [taskId] }],
    }

    const task: Task = {
      id: taskId,
      title: "Kanban task",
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
    store.set(projectsAtom, [project])
    store.set(tasksAtom, [task])
    store.set(labelsAtom, [])
    store.set(selectedTaskIdAtom, taskId)
    store.set(showTaskPanelAtom, true)
    store.set(pathnameAtom, buildProjectPath(project))
    store.set(updateViewStateAtom, {
      viewId: projectId,
      updates: { viewMode: "kanban" },
    })

    render(
      <Provider store={store}>
        <TaskSidePanel isOpen={true} onClose={vi.fn()} />
      </Provider>,
    )

    const focusButton = screen.getByTitle("Focus on task in list")
    fireEvent.click(focusButton)

    expect(store.get(taskFocusRequestAtom)?.taskId).toBe(taskId)
    expect(store.get(viewStatesAtom)[projectId]?.viewMode).toBe("kanban")
  })
})
