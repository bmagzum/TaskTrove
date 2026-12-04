import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { Provider, createStore } from "jotai"

vi.unmock("@tasktrove/atoms/ui/pomodoro")
vi.unmock("@tasktrove/atoms/core/tasks")

vi.mock("@tasktrove/atoms/data/base/atoms", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tasktrove/atoms/data/base/atoms")>()
  const { atom } = await import("jotai")
  const { DEFAULT_USER_SETTINGS } = await import("@tasktrove/types/defaults")
  return {
    ...actual,
    tasksAtom: atom([]),
    settingsAtom: atom(DEFAULT_USER_SETTINGS),
  }
})

vi.mock("@/components/dialogs/manual-time-log-dialog", () => ({
  ManualTimeLogDialog: () => null,
}))

vi.mock("@/lib/toast", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

import { render, screen, fireEvent } from "@/test-utils"
import type { Task } from "@tasktrove/types/core"
import { createTaskId } from "@tasktrove/types/id"
import { tasksAtom } from "@tasktrove/atoms/data/base/atoms"
import { pomodoroTimerAtom } from "@tasktrove/atoms/ui/pomodoro"
import { PomodoroTimer } from "./pomodoro-timer"

const LONG_TITLE =
  "[Feature] Adding reoccuring task automatically sets it for 30 min interval without options to choose start and end time"

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: createTaskId("550e8400-e29b-41d4-a716-446655440055"),
    title: LONG_TITLE,
    completed: false,
    priority: 2,
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: new Date("2026-12-01T08:00:00.000Z"),
    recurringMode: "dueDate",
    ...overrides,
  }
}

describe("PomodoroTimer task selector overflow & truncation", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("constrains trigger width and truncates long task titles without horizontal overflow", () => {
    const longTask = makeTask()
    const store = createStore()
    store.set(tasksAtom, [longTask])
    store.set(pomodoroTimerAtom, {
      ...store.get(pomodoroTimerAtom),
      taskId: longTask.id,
    })

    render(
      <Provider store={store}>
        <PomodoroTimer taskId={longTask.id} />
      </Provider>,
    )

    const trigger = screen.getByRole("combobox", { name: "Select task for timer" })
    expect(trigger).toHaveClass("w-full", "max-w-full", "min-w-0", "overflow-hidden")
    expect(trigger).toHaveAttribute("title", LONG_TITLE)

    // Inner displayed title wrapper must enforce single-line truncation inside the flex trigger
    const valueWrapper = trigger.querySelector(".truncate")
    expect(valueWrapper).not.toBeNull()
    expect(valueWrapper).toHaveClass("min-w-0", "flex-1", "truncate")
    expect(valueWrapper?.textContent).toBe(LONG_TITLE)
  })

  it("selects a long-titled task from the constrained dropdown and displays truncated label in trigger", () => {
    const longTask = makeTask()
    const store = createStore()
    store.set(tasksAtom, [longTask])

    render(
      <Provider store={store}>
        <PomodoroTimer taskId={longTask.id} />
      </Provider>,
    )

    const trigger = screen.getByRole("combobox", { name: "Select task for timer" })
    fireEvent.click(trigger)

    const listbox = screen.getByRole("listbox")
    const contentWrapper = listbox.closest('[data-slot="select-content"]')
    expect(contentWrapper).toHaveClass("w-[var(--radix-select-trigger-width)]", "max-w-full")

    const option = screen.getByRole("option", { name: LONG_TITLE })
    const truncatedLabel = option.querySelector(".truncate")
    expect(truncatedLabel).not.toBeNull()

    fireEvent.click(option)

    expect(store.get(pomodoroTimerAtom).taskId).toBe(longTask.id)
    expect(trigger).toHaveAttribute("title", LONG_TITLE)
    expect(trigger.textContent).toContain(LONG_TITLE)
  })

  it("uses viewport-bounded width on mobile instead of fixed 340px width", () => {
    const store = createStore()
    const { container } = render(
      <Provider store={store}>
        <PomodoroTimer />
      </Provider>,
    )

    const root = container.firstElementChild
    expect(root).not.toBeNull()
    const cls = root?.getAttribute("class") ?? ""
    expect(cls).toContain("w-full")
    expect(cls).toContain("max-w-[calc(100vw-1rem)]")
    expect(cls).not.toContain("w-[340px]")
  })
})
