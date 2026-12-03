import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, act } from "@testing-library/react"
import { Provider, createStore } from "jotai"

const memoryStorage = vi.hoisted(() => {
  const map = new Map<string, string>()
  const storage: Storage = {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key)
    },
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
  }
  if (typeof window !== "undefined") {
    Object.defineProperty(window, "localStorage", {
      value: storage,
      configurable: true,
      writable: true,
    })
  }
  Object.defineProperty(globalThis, "localStorage", {
    value: storage,
    configurable: true,
    writable: true,
  })
  return storage
})

vi.unmock("@tasktrove/atoms/ui/views")
vi.unmock("@tasktrove/atoms/ui/selection")

import { SidebarProvider, useSidebar } from "@/components/ui/custom/sidebar"
import { TaskViewSidePanelLayout } from "@/components/task/task-view-side-panel-layout"
import {
  globalViewOptionsAtom,
  sidePanelWidthAtom,
  currentViewStateAtom,
  setViewOptionsAtom,
  updateGlobalViewOptionsAtom,
} from "@tasktrove/atoms/ui/views"
import {
  hasSelectedTaskAtom,
  selectedTaskAtom,
  selectedTaskIdAtom,
} from "@tasktrove/atoms/ui/selection"
import type { Task } from "@tasktrove/types/core"
import { createTaskId } from "@tasktrove/types/id"

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => false,
}))

vi.mock("@/components/task/task-side-panel", () => ({
  TaskSidePanel: ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) =>
    isOpen ? (
      <div data-testid="mock-task-side-panel">
        <button type="button" onClick={onClose}>
          Close Side Panel
        </button>
      </div>
    ) : null,
}))

let latestOnLayout: ((sizes: number[]) => void) | undefined
let latestOnDragging: ((dragging: boolean) => void) | undefined
const mockSetLayout = vi.fn()

vi.mock("@/components/ui/resizable", () => {
  const MockResizablePanelGroup = React.forwardRef(function MockResizablePanelGroup(
    {
      children,
      onLayout,
    }: {
      children: React.ReactNode
      onLayout?: (sizes: number[]) => void
    },
    ref: React.ForwardedRef<{ setLayout: (sizes: number[]) => void }>,
  ) {
    latestOnLayout = onLayout
    React.useImperativeHandle(ref, () => ({
      setLayout: mockSetLayout,
    }))
    return <div data-testid="resizable-group">{children}</div>
  })

  return {
    ResizablePanelGroup: MockResizablePanelGroup,
    ResizablePanel: ({
      children,
      defaultSize,
      className,
    }: {
      children: React.ReactNode
      defaultSize?: number
      className?: string
    }) => (
      <div data-testid="resizable-panel" data-default-size={defaultSize} className={className}>
        {children}
      </div>
    ),
    ResizableHandle: ({ onDragging }: { onDragging?: (dragging: boolean) => void }) => {
      latestOnDragging = onDragging
      return <div data-testid="resizable-handle" />
    },
  }
})

const MOCK_TASK: Task = {
  id: createTaskId("11111111-1111-4111-8111-111111111111"),
  title: "Test task",
  completed: false,
  priority: 2,
  labels: [],
  subtasks: [],
  comments: [],
  createdAt: new Date("2026-01-01T09:00:00Z"),
  recurringMode: "dueDate",
}

function SidebarStateProbe() {
  const { state, toggleSidebar } = useSidebar()
  return (
    <div>
      <span data-testid="sidebar-state">{state}</span>
      <button type="button" onClick={toggleSidebar}>
        Toggle Sidebar
      </button>
    </div>
  )
}

describe("Sidebar & Side Panel Persistence", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    latestOnLayout = undefined
    latestOnDragging = undefined
    memoryStorage.clear()
    document.cookie = "sidebar_state=; path=/; max-age=0"
  })

  it("persists left sidebar collapsed state across remounts/reloads", () => {
    const store1 = createStore()
    const { unmount } = render(
      <Provider store={store1}>
        <SidebarProvider>
          <SidebarStateProbe />
        </SidebarProvider>
      </Provider>,
    )

    expect(screen.getByTestId("sidebar-state")).toHaveTextContent("expanded")

    fireEvent.click(screen.getByText("Toggle Sidebar"))
    expect(screen.getByTestId("sidebar-state")).toHaveTextContent("collapsed")
    expect(window.localStorage.getItem("tasktrove-sidebar-open")).toBe("false")

    unmount()

    // Remount with a fresh Jotai store simulating a full page reload
    const store2 = createStore()
    render(
      <Provider store={store2}>
        <SidebarProvider>
          <SidebarStateProbe />
        </SidebarProvider>
      </Provider>,
    )

    expect(screen.getByTestId("sidebar-state")).toHaveTextContent("collapsed")
  })

  it("persists custom dragged right side panel width and ignores mount-time layout resets", () => {
    const store1 = createStore()
    store1.set(setViewOptionsAtom, { showSidePanel: true })
    store1.set(updateGlobalViewOptionsAtom, { sidePanelWidth: 35 })

    // Provide a selected task via a wrapper store mock
    const TestLayout = ({ store }: { store: ReturnType<typeof createStore> }) => (
      <Provider store={store}>
        <TaskViewSidePanelLayout>
          <div>Main Content</div>
        </TaskViewSidePanelLayout>
      </Provider>
    )

    // Spy on selectedTaskAtom by overriding its read via store
    const baseGet = store1.get.bind(store1)
    vi.spyOn(store1, "get").mockImplementation((atom) => {
      if (atom === selectedTaskAtom) return MOCK_TASK
      if (atom === hasSelectedTaskAtom) return true
      return baseGet(atom)
    })

    const { unmount } = render(<TestLayout store={store1} />)

    // Programmatic mount onLayout([70, 30]) while NOT dragging must NOT overwrite width
    act(() => {
      latestOnLayout?.([70, 30])
    })
    expect(store1.get(sidePanelWidthAtom)).toBe(35)

    // User drags handle to 48% and releases
    act(() => {
      latestOnDragging?.(true)
      latestOnLayout?.([52, 48])
      latestOnDragging?.(false)
    })
    expect(store1.get(sidePanelWidthAtom)).toBe(48)

    // Verify 48% was persisted straight to localStorage
    const rawStored = memoryStorage.getItem("tasktrove-global-view-options")
    expect(rawStored).not.toBeNull()
    expect(JSON.parse(rawStored ?? "{}").sidePanelWidth).toBe(48)

    unmount()

    // Remount with a fresh store simulating a full reload; onMount restores 48% from localStorage
    const store2 = createStore()
    const baseGet2 = store2.get.bind(store2)
    vi.spyOn(store2, "get").mockImplementation((atom) => {
      if (atom === selectedTaskAtom) return MOCK_TASK
      if (atom === hasSelectedTaskAtom) return true
      return baseGet2(atom)
    })
    render(<TestLayout store={store2} />)
    expect(store2.get(globalViewOptionsAtom).sidePanelWidth).toBe(48)
    expect(store2.get(sidePanelWidthAtom)).toBe(48)
  })

  it("keeps the right side panel closed across reloads after user closes it", () => {
    const store1 = createStore()
    store1.set(setViewOptionsAtom, { showSidePanel: true })
    expect(store1.get(currentViewStateAtom).showSidePanel).toBe(true)

    store1.set(setViewOptionsAtom, { showSidePanel: false })
    expect(store1.get(currentViewStateAtom).showSidePanel).toBe(false)

    // Fresh store simulating a full reload
    const store2 = createStore()
    expect(store2.get(globalViewOptionsAtom).showSidePanel).toBe(false)
    expect(store2.get(currentViewStateAtom).showSidePanel).toBe(false)
  })

  it("renders left sidebar collapsed on the very first render pass when stored as false", () => {
    memoryStorage.setItem("tasktrove-sidebar-open", "false")
    const observedStates: string[] = []

    function RenderPassProbe() {
      const { state } = useSidebar()
      observedStates.push(state)
      return <span data-testid="sidebar-state">{state}</span>
    }

    const store = createStore()
    render(
      <Provider store={store}>
        <SidebarProvider>
          <RenderPassProbe />
        </SidebarProvider>
      </Provider>,
    )

    expect(observedStates).toEqual(["collapsed"])
    expect(screen.getByTestId("sidebar-state")).toHaveTextContent("collapsed")
  })

  it("clears selectedTaskId when closing the right side panel and never renders open on reload", () => {
    const store1 = createStore()
    store1.set(selectedTaskIdAtom, MOCK_TASK.id)
    store1.set(setViewOptionsAtom, { showSidePanel: true })

    const baseGet1 = store1.get.bind(store1)
    vi.spyOn(store1, "get").mockImplementation((atom) => {
      if (atom === selectedTaskAtom) {
        return baseGet1(selectedTaskIdAtom) ? MOCK_TASK : null
      }
      if (atom === hasSelectedTaskAtom) {
        return Boolean(baseGet1(selectedTaskIdAtom))
      }
      return baseGet1(atom)
    })

    const { unmount } = render(
      <Provider store={store1}>
        <TaskViewSidePanelLayout>
          <div>Main Content</div>
        </TaskViewSidePanelLayout>
      </Provider>,
    )

    expect(screen.getByTestId("mock-task-side-panel")).toBeInTheDocument()

    // Click Close Side Panel -> clears selectedTaskId and persists showSidePanel: false
    fireEvent.click(screen.getByText("Close Side Panel"))
    expect(store1.get(selectedTaskIdAtom)).toBeNull()
    expect(store1.get(globalViewOptionsAtom).showSidePanel).toBe(false)
    expect(screen.queryByTestId("mock-task-side-panel")).not.toBeInTheDocument()

    unmount()

    // Simulate reload with a fresh store: right side panel never renders open on any pass
    const store2 = createStore()
    render(
      <Provider store={store2}>
        <TaskViewSidePanelLayout>
          <div>Main Content</div>
        </TaskViewSidePanelLayout>
      </Provider>,
    )

    expect(screen.getByText("Main Content")).toBeInTheDocument()
    expect(screen.queryByTestId("mock-task-side-panel")).not.toBeInTheDocument()
    const panels = screen.getAllByTestId("resizable-panel")
    expect(panels[1]).toHaveAttribute("data-default-size", "0")
    expect(panels[1]).toHaveClass("hidden")
  })
})
