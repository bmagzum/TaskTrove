import React from "react"
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, act } from "@/test-utils"
import { createProjectId } from "@tasktrove/types/id"
import { EntityContextMenu } from "./entity-context-menu"

describe("EntityContextMenu desktop hover & touch long-press", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("keeps the dots trigger hidden on desktop when not hovered and shows it when isVisible is true", () => {
    const { container, rerender } = render(
      <EntityContextMenu
        id={createProjectId("123e4567-e89b-12d3-a456-426614174011")}
        entityType="project"
        entityName="Work"
        entityColor="#000000"
        isVisible={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onColorChange={vi.fn()}
      />,
    )

    const hiddenButton = container.querySelector('button[data-action="menu"]')
    expect(hiddenButton).not.toBeNull()
    expect(hiddenButton?.getAttribute("class") ?? "").toContain("hidden")

    rerender(
      <EntityContextMenu
        id={createProjectId("123e4567-e89b-12d3-a456-426614174011")}
        entityType="project"
        entityName="Work"
        entityColor="#000000"
        isVisible={true}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onColorChange={vi.fn()}
      />,
    )

    const visibleButton = container.querySelector('button[data-action="menu"]')
    const visibleCls = visibleButton?.getAttribute("class") ?? ""
    expect(visibleCls).toContain("opacity-100")
    expect(visibleCls.split(/\s+/)).not.toContain("hidden")
    expect(visibleCls).toContain("h-5")
    expect(visibleCls).toContain("w-5")
    expect(visibleCls).toContain("items-center")
    expect(visibleCls).toContain("justify-center")

    const wrapperCls = visibleButton?.parentElement?.getAttribute("class") ?? ""
    expect(wrapperCls).toContain("flex")
    expect(wrapperCls).toContain("items-center")
    expect(wrapperCls).toContain("justify-center")
  })

  it("opens menu on 500ms touch long-press and ignores quick taps or >10px scroll moves", () => {
    render(
      <EntityContextMenu
        id={createProjectId("123e4567-e89b-12d3-a456-426614174011")}
        entityType="project"
        entityName="Work"
        entityColor="#000000"
        isVisible={false}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onColorChange={vi.fn()}
      >
        <span>Work</span>
      </EntityContextMenu>,
    )

    const row = screen.getByText("Work")

    // Quick tap (< 500ms) does not open
    fireEvent.touchStart(row, { touches: [{ clientX: 10, clientY: 10 }] })
    act(() => {
      vi.advanceTimersByTime(300)
    })
    fireEvent.touchEnd(row)
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(screen.queryByText("Edit Name")).not.toBeInTheDocument()

    // Scroll move (> 10px) cancels long-press
    fireEvent.touchStart(row, { touches: [{ clientX: 10, clientY: 10 }] })
    fireEvent.touchMove(row, { touches: [{ clientX: 10, clientY: 30 }] })
    act(() => {
      vi.advanceTimersByTime(500)
    })
    fireEvent.touchEnd(row)
    expect(screen.queryByText("Edit Name")).not.toBeInTheDocument()

    // Steady 500ms long-press opens the menu
    fireEvent.touchStart(row, { touches: [{ clientX: 10, clientY: 10 }] })
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(screen.getByText("Edit Name")).toBeInTheDocument()
    expect(screen.getByText(/delete/i)).toBeInTheDocument()
  })
})
