import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { Provider, createStore } from "jotai"

const sidePanelContentSpy = vi.fn()
const mainViewChildrenSpy = vi.fn()
const mainViewMountSpy = vi.fn()
const scheduleContentMountSpy = vi.fn()

vi.unmock("@tasktrove/atoms/ui/selection")
vi.unmock("@tasktrove/atoms/ui/views")
vi.unmock("@tasktrove/atoms/ui/dialogs")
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

vi.mock("@/components/task/task-schedule-content", () => ({
  TaskScheduleContent: () => {
    scheduleContentMountSpy()
    return <div data-testid="schedule-content" />
  },
}))

vi.mock("@/components/ui/custom/markdown-editable-div", () => ({
  MarkdownEditableDiv: ({ value }: { value: string }) => {
    sidePanelContentSpy(value)
    return <div>{value}</div>
  },
}))

vi.mock("@/components/ui/custom/editable-div", () => ({
  EditableDiv: ({ value }: { value: string }) => <div>{value}</div>,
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
vi.mock("@/components/task/subtask-content", () => ({
  SubtaskContent: () => null,
}))
vi.mock("@/components/task/label-content", () => ({
  LabelContent: () => null,
}))
vi.mock("@/components/task/comment-content", () => ({
  CommentContent: () => null,
}))
vi.mock("@/components/task/task-completion-history", () => ({
  TaskCompletionHistory: () => null,
}))
vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => false,
}))

import { render, act } from "@testing-library/react"
import type { Task } from "@tasktrove/types/core"
import { createTaskId } from "@tasktrove/types/id"
import { tasksAtom } from "@tasktrove/atoms/data/base/atoms"
import {
  hasSelectedTaskAtom,
  selectedTaskAtom,
  selectedTaskIdAtom,
} from "@tasktrove/atoms/ui/selection"
import {
  currentViewStateAtom,
  setViewOptionsAtom,
  updateGlobalViewOptionsAtom,
} from "@tasktrove/atoms/ui/views"
import { TaskViewSidePanelLayout } from "./task-view-side-panel-layout"

function makeTask(id: string, title: string): Task {
  return {
    id: createTaskId(id),
    title,
    description: "",
    notes: "Notes",
    completed: false,
    priority: 4,
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: new Date("2026-01-01T00:00:00Z"),
    recurringMode: "dueDate",
  }
}

const MainViewChild = React.memo(function MainViewChild() {
  mainViewChildrenSpy()
  React.useEffect(() => {
    mainViewMountSpy()
  }, [])
  return <div data-testid="main-view" />
})

describe("TaskSidePanel open & layout performance", () => {
  beforeEach(() => {
    sidePanelContentSpy.mockClear()
    mainViewChildrenSpy.mockClear()
    mainViewMountSpy.mockClear()
    scheduleContentMountSpy.mockClear()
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

  it("does not re-render TaskSidePanel or TaskViewSidePanelLayout when unrelated tasks update, and does not mount closed popovers on open", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const taskA = makeTask("123e4567-e89b-12d3-a456-426614174601", "Task A")
      const taskB = makeTask("123e4567-e89b-12d3-a456-426614174602", "Task B")

      const store = createStore()
      store.set(tasksAtom, [taskA, taskB])
      store.set(updateGlobalViewOptionsAtom, { showSidePanel: true, sidePanelWidth: 35 })

      const layoutRenderSpy = vi.fn()
      const nonNestedLayoutRenderSpy = vi.fn()

      const { getByText } = render(
        <Provider store={store}>
          <React.Profiler
            id="side-panel-layout"
            onRender={(_id, phase) => {
              layoutRenderSpy()
              if (phase !== "nested-update") {
                nonNestedLayoutRenderSpy()
              }
            }}
          >
            <TaskViewSidePanelLayout>
              <MainViewChild />
            </TaskViewSidePanelLayout>
          </React.Profiler>
        </Provider>,
      )

      const selectedTaskSubSpy = vi.fn()
      store.sub(selectedTaskAtom, selectedTaskSubSpy)

      // Open side panel by selecting taskA
      act(() => {
        store.set(selectedTaskIdAtom, taskA.id)
      })

      // Side panel must actually be open with bounded render count and no layout warnings
      expect(getByText("Task A")).toBeInTheDocument()
      expect(warnSpy).not.toHaveBeenCalled()

      // Closed popovers like TaskScheduleContent must not mount eagerly on open
      expect(scheduleContentMountSpy).not.toHaveBeenCalled()

      selectedTaskSubSpy.mockClear()
      const layoutRendersAfterOpen = layoutRenderSpy.mock.calls.length
      const rendersAfterOpen = sidePanelContentSpy.mock.calls.length
      const mainViewRendersAfterOpen = mainViewChildrenSpy.mock.calls.length

      expect(rendersAfterOpen).toBeGreaterThan(0)
      expect(rendersAfterOpen).toBeLessThanOrEqual(3)
      expect(nonNestedLayoutRenderSpy.mock.calls.length).toBeLessThanOrEqual(3)

      // Mutate an unrelated taskB in tasksAtom: selectedTaskAtom, TaskSidePanel, & TaskViewSidePanelLayout must NOT fire
      act(() => {
        store.set(tasksAtom, [taskA, { ...taskB, title: "Task B updated" }])
      })

      expect(selectedTaskSubSpy).not.toHaveBeenCalled()
      expect(sidePanelContentSpy.mock.calls.length).toBe(rendersAfterOpen)
      expect(layoutRenderSpy.mock.calls.length).toBe(layoutRendersAfterOpen)
      expect(mainViewChildrenSpy.mock.calls.length).toBe(mainViewRendersAfterOpen)

      // Mutate the selected taskA itself: main view must NOT re-render while side panel reflects updated title
      act(() => {
        store.set(tasksAtom, [{ ...taskA, title: "Task A updated" }, taskB])
      })

      expect(mainViewChildrenSpy.mock.calls.length).toBe(mainViewRendersAfterOpen)
      expect(getByText("Task A updated")).toBeInTheDocument()
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("mounts side-panel header/title immediately on initial open without remounting the main view or using slow panel transitions", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const taskA = makeTask("123e4567-e89b-12d3-a456-426614174603", "Immediate Open Task")
      const store = createStore()
      store.set(tasksAtom, [taskA])
      store.set(setViewOptionsAtom, { showSidePanel: true })
      store.set(selectedTaskIdAtom, null)

      const { getByText } = render(
        <Provider store={store}>
          <TaskViewSidePanelLayout>
            <MainViewChild />
          </TaskViewSidePanelLayout>
        </Provider>,
      )

      const mountsBeforeOpen = mainViewMountSpy.mock.calls.length
      expect(mountsBeforeOpen).toBeGreaterThan(0)

      // Initial open: null -> taskA.id
      act(() => {
        store.set(selectedTaskIdAtom, taskA.id)
        store.set(updateGlobalViewOptionsAtom, { showSidePanel: true })
      })

      expect(store.get(selectedTaskIdAtom)).toBe(taskA.id)
      expect(store.get(tasksAtom)).toHaveLength(1)
      expect(store.get(hasSelectedTaskAtom)).toBe(true)
      expect(store.get(currentViewStateAtom).showSidePanel).toBe(true)
      expect(warnSpy).not.toHaveBeenCalled()

      // Main view must stay mounted (not unmounted & remounted into ResizablePanelGroup)
      expect(mainViewMountSpy).toHaveBeenCalledTimes(mountsBeforeOpen)
      // Header/title must be visible immediately on the first synchronous commit
      expect(getByText("Immediate Open Task")).toBeInTheDocument()
    } finally {
      warnSpy.mockRestore()
    }
  })
})
