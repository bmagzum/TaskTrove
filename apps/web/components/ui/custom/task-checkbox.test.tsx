import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import { TaskCheckbox } from "./task-checkbox"

describe("TaskCheckbox", () => {
  it("renders an empty rounded-square checkbox with no inner glyph when the task has no description", () => {
    render(<TaskCheckbox checked={false} hasDescription={Boolean("".trim())} aria-label="Task" />)

    const checkbox = screen.getByRole("checkbox", { name: "Task" })
    expect(checkbox).toHaveClass("rounded-[5px]", "h-[15px]", "w-[15px]")
    expect(checkbox).not.toHaveClass("rounded-full")
    expect(checkbox.querySelector('[data-slot="task-checkbox-note-glyph"]')).toBeNull()
  })

  it("renders an empty rounded-square checkbox with no inner glyph when the description is only whitespace", () => {
    render(
      <TaskCheckbox
        checked={false}
        hasDescription={Boolean("   \n\t ".trim())}
        aria-label="Task"
      />,
    )

    const checkbox = screen.getByRole("checkbox", { name: "Task" })
    expect(checkbox).toHaveClass("rounded-[5px]")
    expect(checkbox).not.toHaveClass("rounded-full")
    expect(checkbox.querySelector('[data-slot="task-checkbox-note-glyph"]')).toBeNull()
  })

  it("renders a rounded-square checkbox with inner note glyph when unchecked and has description", () => {
    render(
      <TaskCheckbox
        checked={false}
        hasDescription={Boolean("Meeting agenda notes".trim())}
        aria-label="Task with notes"
      />,
    )

    const checkbox = screen.getByRole("checkbox", { name: "Task with notes" })
    expect(checkbox).toHaveClass("rounded-[5px]", "h-[15px]", "w-[15px]")
    expect(checkbox).not.toHaveClass("rounded-full")
    expect(checkbox.querySelector('[data-slot="task-checkbox-note-glyph"]')).toBeInTheDocument()
  })

  it("hides the inner note glyph when the task with description is checked", () => {
    render(
      <TaskCheckbox checked={true} hasDescription={true} aria-label="Completed task with notes" />,
    )

    const checkbox = screen.getByRole("checkbox", { name: "Completed task with notes" })
    expect(checkbox).toHaveClass("rounded-[5px]")
    expect(checkbox).not.toHaveClass("rounded-full")
    expect(checkbox.querySelector('[data-slot="task-checkbox-note-glyph"]')).toBeNull()
  })

  it("supports compact sizing while preserving priority colors and toggle behavior", () => {
    const onCheckedChange = vi.fn()

    render(
      <TaskCheckbox
        checked={false}
        priority={1}
        hasDescription={true}
        compact={true}
        onCheckedChange={onCheckedChange}
        aria-label="Compact high priority task with notes"
      />,
    )

    const checkbox = screen.getByRole("checkbox", { name: "Compact high priority task with notes" })
    expect(checkbox).toHaveClass(
      "rounded-[5px]",
      "h-[13px]",
      "w-[13px]",
      "border-red-500",
      "text-red-500",
    )
    expect(checkbox.querySelector('[data-slot="task-checkbox-note-glyph"]')).toBeInTheDocument()

    fireEvent.click(checkbox)
    expect(onCheckedChange).toHaveBeenCalledWith(true)
  })
})
