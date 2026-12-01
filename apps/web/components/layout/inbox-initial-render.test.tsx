import { describe, it, expect, beforeEach, vi } from "vitest"
import { render, screen, act, waitFor } from "@testing-library/react"
import { Provider, createStore, useAtomValue } from "jotai"
import { QueryClient } from "@tanstack/react-query"
import type { Project, Task } from "@tasktrove/types/core"
import { createProjectId, createTaskId } from "@tasktrove/types/id"
import { INBOX_PROJECT_ID } from "@tasktrove/types/constants"
import { DEFAULT_PROJECT_SECTION } from "@tasktrove/types/defaults"
import { PROJECTS_QUERY_KEY, TASKS_QUERY_KEY } from "@tasktrove/constants"

// Unmock globally mocked atoms so we exercise the real route, view, and filtering logic
vi.unmock("@tasktrove/atoms/ui/views")
vi.unmock("@tasktrove/atoms/ui/navigation")
vi.unmock("@tasktrove/atoms/ui/filtered-tasks")
vi.unmock("@tasktrove/atoms/ui/selection")
vi.unmock("@tasktrove/atoms/ui/task-focus")
vi.unmock("@tasktrove/atoms/core/projects")
vi.unmock("@tasktrove/atoms/data/tasks/filters")
vi.unmock("@tasktrove/atoms/data/base/atoms")
vi.unmock("@tasktrove/atoms/data/base/query")

import { filteredTasksAtom } from "@tasktrove/atoms/ui/filtered-tasks"
import { currentViewAtom } from "@tasktrove/atoms/ui/views"
import { currentRouteContextAtom, setPathnameAtom } from "@tasktrove/atoms/ui/navigation"
import { queryClientAtom } from "@tasktrove/atoms/data/base/query"

const WORK_PROJECT_ID = createProjectId("11111111-1111-4111-8111-111111111111")
const ORPHAN_PROJECT_ID = createProjectId("22222222-2222-4222-8222-222222222222")

const workProject: Project = {
  id: WORK_PROJECT_ID,
  name: "Work",
  color: "#3b82f6",
  sections: [DEFAULT_PROJECT_SECTION],
}

const mixedTasks: Task[] = [
  {
    id: createTaskId("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1"),
    title: "Inbox Task Explicit",
    completed: false,
    priority: 4,
    projectId: INBOX_PROJECT_ID,
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: new Date("2025-01-01T10:00:00Z"),
    recurringMode: "dueDate",
  },
  {
    id: createTaskId("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2"),
    title: "Inbox Task Unassigned",
    completed: false,
    priority: 4,
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: new Date("2025-01-01T10:05:00Z"),
    recurringMode: "dueDate",
  },
  {
    id: createTaskId("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3"),
    title: "Work Project Task",
    completed: false,
    priority: 4,
    projectId: WORK_PROJECT_ID,
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: new Date("2025-01-01T10:10:00Z"),
    recurringMode: "dueDate",
  },
  {
    id: createTaskId("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4"),
    title: "Orphaned Project Task",
    completed: false,
    priority: 4,
    projectId: ORPHAN_PROJECT_ID,
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: new Date("2025-01-01T10:15:00Z"),
    recurringMode: "dueDate",
  },
]

function InboxTaskListProbe({ renderLog }: { renderLog: string[][] }) {
  const tasks = useAtomValue(filteredTasksAtom)
  const currentView = useAtomValue(currentViewAtom)
  const routeContext = useAtomValue(currentRouteContextAtom)

  renderLog.push(tasks.map((t) => t.title))

  return (
    <div data-view={currentView} data-route={routeContext.pathname}>
      {tasks.map((task) => (
        <div key={task.id} data-testid="rendered-task">
          {task.title}
        </div>
      ))}
    </div>
  )
}

describe("Inbox initial render filtering", () => {
  let store: ReturnType<typeof createStore>
  let queryClient: QueryClient

  beforeEach(() => {
    store = createStore()
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
          staleTime: Infinity,
        },
      },
    })
    store.set(queryClientAtom, queryClient)
    store.set(setPathnameAtom, "/inbox")
    store.set(currentViewAtom, "inbox")
  })

  it("renders only Inbox tasks on the very first render pass even before projects finish loading", () => {
    // Tasks are already available, while projects have NOT loaded yet (undefined in cache)
    queryClient.setQueryData(TASKS_QUERY_KEY, mixedTasks)

    const renderLog: string[][] = []

    render(
      <Provider store={store}>
        <InboxTaskListProbe renderLog={renderLog} />
      </Provider>,
    )

    // Verify the very first render pass never flashed project-assigned tasks
    expect(renderLog.length).toBeGreaterThanOrEqual(1)
    expect(renderLog[0]).toEqual(["Inbox Task Explicit", "Inbox Task Unassigned"])
    expect(renderLog[0]).not.toContain("Work Project Task")

    expect(screen.getByText("Inbox Task Explicit")).toBeInTheDocument()
    expect(screen.getByText("Inbox Task Unassigned")).toBeInTheDocument()
    expect(screen.queryByText("Work Project Task")).not.toBeInTheDocument()
  })

  it("keeps project tasks excluded and surfaces truly orphaned tasks once projects load", async () => {
    queryClient.setQueryData(TASKS_QUERY_KEY, mixedTasks)

    const renderLog: string[][] = []

    render(
      <Provider store={store}>
        <InboxTaskListProbe renderLog={renderLog} />
      </Provider>,
    )

    // First render pass only shows explicit Inbox tasks
    expect(renderLog[0]).toEqual(["Inbox Task Explicit", "Inbox Task Unassigned"])

    // Projects finish loading with only the Work project (so ORPHAN_PROJECT_ID is genuinely orphaned)
    await act(async () => {
      await queryClient.cancelQueries({ queryKey: PROJECTS_QUERY_KEY })
      queryClient.setQueryData(PROJECTS_QUERY_KEY, [workProject])
    })

    await waitFor(() => {
      expect(screen.getByText("Orphaned Project Task")).toBeInTheDocument()
    })
    expect(screen.getByText("Inbox Task Explicit")).toBeInTheDocument()
    expect(screen.getByText("Inbox Task Unassigned")).toBeInTheDocument()
    expect(screen.queryByText("Work Project Task")).not.toBeInTheDocument()
  })

  it("initializes pathnameAtom and currentViewAtom synchronously from window.location.pathname", async () => {
    window.history.replaceState({}, "", "/inbox")
    vi.resetModules()

    const navigationModule = await import("@tasktrove/atoms/ui/navigation")
    const viewsModule = await import("@tasktrove/atoms/ui/views")

    const freshStore = createStore()
    expect(freshStore.get(navigationModule.pathnameAtom)).toBe("/inbox")
    expect(freshStore.get(viewsModule.currentViewAtom)).toBe("inbox")

    // Reset URL back to root for subsequent tests
    window.history.replaceState({}, "", "/")
  })
})
