import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, act } from "@testing-library/react"
import { Provider, atom, createStore } from "jotai"
import type { Project, Task } from "@tasktrove/types/core"
import { createProjectId, createTaskId } from "@tasktrove/types/id"

const { entityContextMenuSpy } = vi.hoisted(() => ({
  entityContextMenuSpy: vi.fn(),
}))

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
  return {
    ...actual,
    projectAtoms: {
      ...actual.projectAtoms,
      derived: {
        ...actual.projectAtoms.derived,
        allProjects: atom<Project[]>([]),
      },
      actions: {
        ...actual.projectAtoms.actions,
        deleteProject: atom(null, vi.fn()),
      },
    },
  }
})

vi.mock("@tasktrove/atoms/core/tasks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/core/tasks")>()
  return {
    ...actual,
    deleteTasksAtom: atom(null, vi.fn()),
    updateTasksAtom: atom(null, vi.fn()),
  }
})

vi.mock("@tasktrove/atoms/ui/filtered-tasks", () => ({
  filteredTasksAtom: atom<Task[]>([]),
}))

vi.mock("@tasktrove/atoms/ui/views", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/ui/views")>()
  return {
    ...actual,
    currentViewAtom: atom("inbox"),
    currentViewStateAtom: atom({ viewMode: "list" }),
  }
})

vi.mock("@tasktrove/atoms/ui/navigation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/ui/navigation")>()
  return {
    ...actual,
    currentRouteContextAtom: atom({ routeType: "inbox", viewId: "inbox", pathname: "/inbox" }),
    openProjectDialogAtom: atom(null, vi.fn()),
  }
})

vi.mock("@/components/views/kanban-board", () => ({
  KanbanBoard: () => <div data-testid="kanban-board" />,
}))
vi.mock("@/components/views/calendar-view", () => ({
  CalendarView: () => <div data-testid="calendar-view" />,
}))
vi.mock("@/components/startup/permission-checker", () => ({
  PermissionChecker: () => null,
}))
vi.mock("@/components/views/today-view", () => ({
  TodayView: () => <div data-testid="today-view" />,
}))
vi.mock("@/components/views/task-list-view", () => ({
  StandardTaskListView: () => <div data-testid="task-list-view" />,
}))
vi.mock("@/components/task/task-view-side-panel-layout", () => ({
  TaskViewSidePanelLayout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="side-panel-layout">{children}</div>
  ),
}))
vi.mock("@/components/ui/custom/entity-context-menu", () => ({
  EntityContextMenu: ({ children }: { children: React.ReactNode }) => {
    entityContextMenuSpy()
    return <div data-testid="entity-context-menu">{children}</div>
  },
}))

import {
  SidebarProvider,
  Sidebar,
  SidebarContent,
  SidebarGroupLabel,
  SidebarMenuButton,
} from "@/components/ui/custom/sidebar"
import { MainContent } from "@/components/layout/main-content"
import { ProjectContextMenu } from "@/components/navigation/project-context-menu"
import { tasksAtom, projectsAtom } from "@tasktrove/atoms/data/base/atoms"

const LAYOUT_THRASH_CLASSES = [
  "transition-all",
  "transition-[width]",
  "transition-[left,right,width]",
  "transition-[margin,opacity]",
  "transition-[width,height,padding]",
]

describe("sidebar and side-panel transition & subscription performance", () => {
  beforeEach(() => {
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

  it("does not apply layout-thrashing transition classes to Sidebar or MainContent shells", () => {
    const store = createStore()
    const { container } = render(
      <Provider store={store}>
        <SidebarProvider>
          <Sidebar>
            <SidebarContent>
              <SidebarGroupLabel>Projects</SidebarGroupLabel>
              <SidebarMenuButton>Inbox</SidebarMenuButton>
            </SidebarContent>
          </Sidebar>
          <MainContent onVoiceCommand={vi.fn()} />
        </SidebarProvider>
      </Provider>,
    )

    const allElements = container.querySelectorAll("[class]")
    for (const element of allElements) {
      const className = element.getAttribute("class") ?? ""
      for (const badClass of LAYOUT_THRASH_CLASSES) {
        expect(className).not.toContain(badClass)
      }
    }
  })

  it("does not re-render ProjectContextMenu when tasksAtom updates", () => {
    const store = createStore()
    const projectId = createProjectId("123e4567-e89b-12d3-a456-426614174010")
    const project: Project = {
      id: projectId,
      name: "Work",
      color: "#000000",
      sections: [],
    }
    const task: Task = {
      id: createTaskId("123e4567-e89b-12d3-a456-426614174001"),
      title: "Original",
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

    store.set(projectsAtom, [project])
    store.set(tasksAtom, [task])
    entityContextMenuSpy.mockClear()

    render(
      <Provider store={store}>
        <ProjectContextMenu projectId={projectId} isVisible />
      </Provider>,
    )

    expect(entityContextMenuSpy).toHaveBeenCalledTimes(1)

    act(() => {
      store.set(tasksAtom, [{ ...task, title: "Edited title" }])
    })

    // ProjectContextMenu should not re-render when tasksAtom changes
    expect(entityContextMenuSpy).toHaveBeenCalledTimes(1)
  })
})
