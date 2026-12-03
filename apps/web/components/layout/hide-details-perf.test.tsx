import React from "react"
import { describe, it, expect, vi } from "vitest"
import { render, fireEvent, act } from "@testing-library/react"
import { Provider, atom, createStore } from "jotai"
import type { Project, Task } from "@tasktrove/types/core"
import { createProjectId, createTaskId } from "@tasktrove/types/id"

vi.mock("@tasktrove/atoms/data/base/atoms", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/data/base/atoms")>()
  return {
    ...actual,
    tasksAtom: atom<Task[]>([]),
    projectsAtom: atom<Project[]>([]),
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

import { tasksAtom, projectsAtom } from "@tasktrove/atoms/data/base/atoms"
import { filteredTasksAtom } from "@tasktrove/atoms/ui/filtered-tasks"
import { setViewOptionsAtom } from "@tasktrove/atoms/ui/views"
import { MainContent } from "@/components/layout/main-content"
import { ViewOptionsContent } from "@/components/layout/view-options-content"

describe("Hide Details (compactView) toggle performance", () => {
  it("does not notify filteredTasksAtom or re-render MainContent when compactView toggles", () => {
    const projectId = createProjectId("123e4567-e89b-12d3-a456-426614174010")
    const task: Task = {
      id: createTaskId("123e4567-e89b-12d3-a456-426614174001"),
      title: "Task 1",
      description: "Details",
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
    store.set(setViewOptionsAtom, { viewMode: "list", compactView: false })

    // Prime filteredTasksAtom before subscribing
    store.get(filteredTasksAtom)
    const filteredTasksSpy = vi.fn()
    const unsub = store.sub(filteredTasksAtom, filteredTasksSpy)

    const mainContentRenderSpy = vi.fn()
    render(
      <Provider store={store}>
        <React.Profiler id="main-content" onRender={() => mainContentRenderSpy()}>
          <MainContent onVoiceCommand={vi.fn()} />
        </React.Profiler>
      </Provider>,
    )

    const initialMainRenders = mainContentRenderSpy.mock.calls.length
    expect(initialMainRenders).toBeGreaterThan(0)

    // Toggling compactView ("Hide Details") must NOT recompute filteredTasksAtom or re-render MainContent
    act(() => {
      store.set(setViewOptionsAtom, { compactView: true })
    })

    expect(filteredTasksSpy).not.toHaveBeenCalled()
    expect(mainContentRenderSpy).toHaveBeenCalledTimes(initialMainRenders)

    unsub()
  })

  it("updates the Hide Details switch state immediately on click", () => {
    const store = createStore()
    store.set(setViewOptionsAtom, { viewMode: "list", compactView: false })

    const { getByRole } = render(
      <Provider store={store}>
        <ViewOptionsContent />
      </Provider>,
    )

    const toggle = getByRole("switch", { name: /Hide Details/i })
    expect(toggle).toHaveAttribute("aria-checked", "false")

    fireEvent.click(toggle)

    expect(toggle).toHaveAttribute("aria-checked", "true")
  })
})
