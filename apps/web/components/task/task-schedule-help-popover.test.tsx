import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { render } from "@/test-utils"
import type { Task } from "@tasktrove/types/core"
import { createTaskId } from "@tasktrove/types/id"
import { tasksAtom } from "@tasktrove/atoms/data/base/atoms"

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: vi.fn(() => false),
}))

import { TaskSchedulePopover } from "./task-schedule-popover"

describe("TaskSchedulePopover HelpPopover interaction", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("keeps the schedule popover open and displays help content when clicking the ? help button", async () => {
    const task: Task = {
      id: createTaskId("123e4567-e89b-12d3-a456-426614174500"),
      title: "Recurring task",
      description: "",
      completed: false,
      priority: 4,
      labels: [],
      subtasks: [],
      comments: [],
      createdAt: new Date("2026-01-01T00:00:00Z"),
      recurring: "RRULE:FREQ=DAILY",
      recurringMode: "dueDate",
    }

    const user = userEvent.setup()

    render(
      <TaskSchedulePopover taskId={task.id}>
        <button type="button">Open schedule</button>
      </TaskSchedulePopover>,
      {
        initialAtomValues: [[tasksAtom, [task]]],
      },
    )

    await user.click(screen.getByRole("button", { name: "Open schedule" }))

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: /Recurring/ })).toBeInTheDocument()
    })

    await user.click(screen.getByRole("tab", { name: /Recurring/ }))

    await waitFor(() => {
      expect(screen.getByText("Calculate next due date from")).toBeInTheDocument()
    })

    const helpButton = screen.getByTitle("Show help")
    await user.click(helpButton)

    await waitFor(() => {
      expect(screen.getByText("Choose how the next due date is calculated:")).toBeInTheDocument()
    })
    expect(screen.getByText("Calculate next due date from")).toBeInTheDocument()
  })
})
