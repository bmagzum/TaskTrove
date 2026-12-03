import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, act } from "@testing-library/react"
import { Provider, atom, createStore } from "jotai"
import type { Project, Task } from "@tasktrove/types/core"
import { createGroupId, createProjectId, createTaskId } from "@tasktrove/types/id"

const sectionRenderSpy = vi.fn()

vi.mock("@tasktrove/atoms/data/base/atoms", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/data/base/atoms")>()
  return {
    ...actual,
    tasksAtom: atom<Task[]>([]),
    projectsAtom: atom<Project[]>([]),
  }
})

vi.mock("@tasktrove/atoms/core/projects", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/core/projects")>()
  const { projectsAtom: mockedProjectsAtom } = await import("@tasktrove/atoms/data/base/atoms")
  return {
    ...actual,
    projectAtoms: {
      ...actual.projectAtoms,
      derived: {
        ...actual.projectAtoms.derived,
        projectById: atom(
          (get) => (id: string) => get(mockedProjectsAtom).find((p) => p.id === id),
        ),
      },
    },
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

vi.mock("@/components/task/virtualized-task-list", () => ({
  VirtualizedTaskList: ({ tasks }: { tasks: Task[] }) => (
    <div data-testid="virtualized-list">{tasks.length}</div>
  ),
}))

vi.mock("@/components/task/section-header", () => ({
  SectionHeader: ({ title }: { title: string }) => <div>{title}</div>,
}))

vi.mock("@/components/ui/drag-drop/drop-target-element", () => ({
  DropTargetElement: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

import { tasksAtom, projectsAtom } from "@tasktrove/atoms/data/base/atoms"
import { selectedTaskIdAtom } from "@tasktrove/atoms/ui/selection"
import { updateGlobalViewOptionsAtom } from "@tasktrove/atoms/ui/views"
import { Section } from "@/components/task/section"
import { KanbanBoard } from "@/components/views/kanban-board"
import { MaterialCard } from "@/components/ui/custom/material-card"

describe("Kanban resize, containment, and memoization performance", () => {
  beforeEach(() => {
    sectionRenderSpy.mockClear()
  })

  it("does not re-render Kanban Section columns when side-panel open state or selectedTaskId changes", () => {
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
      title: "Kanban Task",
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

    render(
      <Provider store={store}>
        <React.Profiler id="kanban-section" onRender={() => sectionRenderSpy()}>
          <Section
            variant="kanban"
            isCollapsible={false}
            sectionId={sectionId}
            projectId={projectId}
            droppableId="kanban-col-0"
          />
        </React.Profiler>
      </Provider>,
    )

    const initialRenders = sectionRenderSpy.mock.calls.length
    expect(initialRenders).toBeGreaterThan(0)

    // Opening side panel & selecting a task should not re-render Kanban Section columns
    act(() => {
      store.set(updateGlobalViewOptionsAtom, { showSidePanel: true })
      store.set(selectedTaskIdAtom, taskId)
    })

    expect(sectionRenderSpy).toHaveBeenCalledTimes(initialRenders)
  })

  it("applies CSS layout containment on KanbanBoard columns and avoids transition-all on MaterialCard", () => {
    const projectId = createProjectId("123e4567-e89b-12d3-a456-426614174011")
    const sectionId = createGroupId("123e4567-e89b-12d3-a456-426614174021")
    const project: Project = {
      id: projectId,
      name: "Board",
      color: "#000000",
      sections: [
        {
          id: sectionId,
          type: "section",
          name: "Backlog",
          color: "#000000",
          items: [],
        },
      ],
    }

    const store = createStore()
    store.set(projectsAtom, [project])

    const { container } = render(
      <Provider store={store}>
        <KanbanBoard project={project} />
        <MaterialCard variant="kanban">Card</MaterialCard>
      </Provider>,
    )

    // MaterialCard must not use layout-interpolating transition-all during Kanban width changes
    const card = container.querySelector('[class*="border-l-[3px]"]')
    expect(card).not.toBeNull()
    expect(card?.className ?? "").not.toContain("transition-all")

    // Kanban column wrapper must include CSS layout/style containment
    const containedColumn = container.querySelector('[class*="contain:layout_style"]')
    expect(containedColumn).not.toBeNull()
  })

  it("uses fixed compact column width (280px) instead of stretching columns with flex-1", () => {
    const projectId = createProjectId("123e4567-e89b-12d3-a456-426614174012")
    const sectionA = createGroupId("123e4567-e89b-12d3-a456-426614174022")
    const sectionB = createGroupId("123e4567-e89b-12d3-a456-426614174023")
    const project: Project = {
      id: projectId,
      name: "Compact Columns",
      color: "#000000",
      sections: [
        { id: sectionA, type: "section", name: "To Do", color: "#000000", items: [] },
        { id: sectionB, type: "section", name: "Doing", color: "#000000", items: [] },
      ],
    }

    const store = createStore()
    store.set(projectsAtom, [project])

    const { container } = render(
      <Provider store={store}>
        <KanbanBoard project={project} />
      </Provider>,
    )

    const columns = container.querySelectorAll(
      '[class*="contain:layout_style"][class*="rounded-lg"]',
    )
    expect(columns).toHaveLength(2)
    for (const column of columns) {
      const cls = column.getAttribute("class") ?? ""
      expect(cls).toContain("sm:w-[280px]")
      expect(cls).toContain("sm:shrink-0")
      expect(cls).not.toContain("flex-1")
    }
  })
})
