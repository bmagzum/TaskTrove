import React from "react"
import { describe, it, expect, vi } from "vitest"
import { render, act } from "@testing-library/react"
import { Provider, atom, createStore } from "jotai"
import type { Project, Task } from "@tasktrove/types/core"
import { DEFAULT_USER_SETTINGS } from "@tasktrove/types/defaults"
import { createGroupId, createProjectId, createSubtaskId, createTaskId } from "@tasktrove/types/id"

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

vi.mock("@tasktrove/atoms/core/projects", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/core/projects")>()
  const { projectsAtom } = await import("@tasktrove/atoms/data/base/atoms")
  return {
    ...actual,
    projectAtoms: {
      ...actual.projectAtoms,
      derived: {
        ...actual.projectAtoms.derived,
        projectById: atom((get) => (id: string) => get(projectsAtom).find((p) => p.id === id)),
      },
    },
  }
})

vi.mock("@tasktrove/atoms/core/tasks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/core/tasks")>()
  const { tasksAtom } = await import("@tasktrove/atoms/data/base/atoms")
  return {
    ...actual,
    taskAtoms: {
      ...actual.taskAtoms,
      derived: {
        ...actual.taskAtoms.derived,
        orderedTasksBySection: atom((get) => () => get(tasksAtom)),
        taskById: atom((get) => new Map(get(tasksAtom).map((t) => [t.id, t]))),
      },
    },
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

vi.mock("@/components/task/selection-toolbar", () => ({
  SelectionToolbar: () => null,
}))

vi.mock("@/components/task/project-view-toolbar", () => ({
  ProjectViewToolbar: () => null,
}))

vi.mock("@/components/task/task-view-side-panel-layout", () => ({
  TaskViewSidePanelLayout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="side-panel-layout">{children}</div>
  ),
}))

vi.mock("@/components/task/section-header", () => ({
  SectionHeader: ({ title }: { title: string }) => <div>{title}</div>,
}))

vi.mock("@/components/ui/drag-drop/drop-target-element", () => ({
  DropTargetElement: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

import { projectsAtom, tasksAtom } from "@tasktrove/atoms/data/base/atoms"
import { setViewOptionsAtom } from "@tasktrove/atoms/ui/views"
import { KanbanBoard } from "@/components/views/kanban-board"

describe("Kanban compact mode", () => {
  it("updates Kanban card density styling when compactView is toggled from false to true", () => {
    const projectId = createProjectId("123e4567-e89b-12d3-a456-426614174010")
    const sectionId = createGroupId("123e4567-e89b-12d3-a456-426614174020")
    const taskId = createTaskId("123e4567-e89b-12d3-a456-426614174001")

    const project: Project = {
      id: projectId,
      name: "Work",
      color: "#000000",
      sections: [
        {
          id: sectionId,
          type: "section",
          name: "To Do",
          color: "#000000",
          items: [taskId],
        },
      ],
    }

    const task: Task = {
      id: taskId,
      title: "Compact Kanban Task",
      description: "Important task details",
      completed: false,
      priority: 4,
      projectId,
      dueDate: new Date("2026-12-10T00:00:00Z"),
      labels: [],
      subtasks: [
        {
          id: createSubtaskId("123e4567-e89b-12d3-a456-426614174099"),
          title: "Subtask 1",
          completed: false,
        },
      ],
      comments: [],
      createdAt: new Date("2026-01-01T00:00:00Z"),
      recurringMode: "dueDate",
    }

    const store = createStore()
    store.set(projectsAtom, [project])
    store.set(tasksAtom, [task])
    store.set(setViewOptionsAtom, { viewMode: "kanban", compactView: false })

    const { container, getByText, queryByText } = render(
      <Provider store={store}>
        <KanbanBoard project={project} />
      </Provider>,
    )

    const cardBefore = container.querySelector(`[data-task-id="${taskId}"]`)
    expect(cardBefore).not.toBeNull()
    expect(cardBefore).not.toHaveAttribute("data-compact", "true")
    expect(getByText("Important task details")).toBeInTheDocument()
    expect(getByText("0/1")).toBeInTheDocument()

    // Toggle Hide Details ON (compactView: true)
    act(() => {
      store.set(setViewOptionsAtom, { compactView: true })
    })

    const cardAfter = container.querySelector(`[data-task-id="${taskId}"]`)
    expect(cardAfter).not.toBeNull()
    expect(cardAfter).toHaveAttribute("data-compact", "true")
    expect(cardAfter?.className ?? "").toContain("p-2.5")
    expect(queryByText("Important task details")).not.toBeInTheDocument()
    expect(getByText("Compact Kanban Task")).toBeInTheDocument()
    expect(getByText("0/1")).toBeInTheDocument()

    // Toggle Hide Details OFF (compactView: false) -> description returns
    act(() => {
      store.set(setViewOptionsAtom, { compactView: false })
    })
    expect(getByText("Important task details")).toBeInTheDocument()
  })

  it("constrains Kanban card and metadata row width with min-w-0 and wrapping so vertical scrollbars do not clip the right edge", () => {
    const projectId = createProjectId("123e4567-e89b-12d3-a456-426614174011")
    const sectionId = createGroupId("123e4567-e89b-12d3-a456-426614174021")
    const taskId = createTaskId("123e4567-e89b-12d3-a456-426614174002")

    const project: Project = {
      id: projectId,
      name: "Work",
      color: "#000000",
      sections: [
        {
          id: sectionId,
          type: "section",
          name: "Backlog",
          color: "#000000",
          items: [taskId],
        },
      ],
    }

    const task: Task = {
      id: taskId,
      title: "Card with rich metadata",
      description: "Detailed description",
      completed: false,
      priority: 2,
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
    store.set(setViewOptionsAtom, { viewMode: "kanban", compactView: false })

    const { container } = render(
      <Provider store={store}>
        <KanbanBoard project={project} />
      </Provider>,
    )

    const card = container.querySelector(`[data-task-id="${taskId}"]`)
    expect(card).not.toBeNull()
    const cardCls = card?.getAttribute("class") ?? ""
    expect(cardCls).toContain("min-w-0")
    expect(cardCls).toContain("overflow-hidden")

    const descriptionEl = card?.querySelector("p")
    expect(descriptionEl).not.toBeNull()
    expect(descriptionEl?.getAttribute("class") ?? "").not.toContain("min-w-48")

    const bottomRow = card?.lastElementChild
    expect(bottomRow).not.toBeNull()
    const bottomRowCls = bottomRow?.getAttribute("class") ?? ""
    expect(bottomRowCls).toContain("flex-wrap")
    expect(bottomRowCls).toContain("min-w-0")

    const rightMetadata = bottomRow?.lastElementChild
    expect(rightMetadata).not.toBeNull()
    expect(rightMetadata?.getAttribute("class") ?? "").not.toContain("flex-shrink-0")
  })
})
