import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"

vi.unmock("@tasktrove/atoms/ui/views")

import { render, screen, fireEvent, createEvent } from "@/test-utils"
import { CalendarView } from "./calendar-view"
import { ViewOptionsContent } from "@/components/layout/view-options-content"

vi.mock("@/components/ui/drop-target-wrapper", () => ({
  DropTargetWrapper: ({
    children,
    dropTargetId,
    className,
  }: {
    children: React.ReactNode
    dropTargetId?: string
    className?: string
  }) => (
    <div data-testid={`droppable-${dropTargetId}`} className={className}>
      {children}
    </div>
  ),
}))

vi.mock("@tasktrove/atoms/data/base/atoms", async () => {
  const actual = await vi.importActual<typeof import("@tasktrove/atoms/data/base/atoms")>(
    "@tasktrove/atoms/data/base/atoms",
  )
  const { atom } = await import("jotai")
  const { DEFAULT_USER_SETTINGS } = await import("@tasktrove/types/defaults")
  return {
    ...actual,
    settingsAtom: atom({
      ...DEFAULT_USER_SETTINGS,
      uiSettings: { weekStartsOn: 1 },
    }),
  }
})

describe("CalendarView dynamic vertical zoom", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    try {
      const storage: unknown = window.localStorage
      if (
        typeof storage === "object" &&
        storage !== null &&
        "clear" in storage &&
        typeof storage.clear === "function"
      ) {
        storage.clear()
      }
    } catch {
      // Ignore if localStorage is unavailable in the test runtime
    }
  })

  const baseProps = {
    tasks: [],
    onDateClick: () => {},
    viewMode: "week" as const,
    currentDate: new Date(2024, 0, 17),
  }

  it("zooms hour slot height on Ctrl + Wheel and ignores plain wheel scroll", () => {
    const { container } = render(<CalendarView {...baseProps} />, {})

    const slot0 = container.querySelector<HTMLElement>('[data-slot-index="0"]')
    expect(slot0).not.toBeNull()
    expect(slot0?.style.height).toBe("60px")

    const grid = container.querySelector<HTMLElement>('[data-testid="calendar-time-grid"]')
    expect(grid).not.toBeNull()

    // Plain wheel scroll (without ctrlKey/metaKey) must NOT change zoom
    if (grid) {
      fireEvent.wheel(grid, { deltaY: -120, ctrlKey: false })
    }
    expect(slot0?.style.height).toBe("60px")

    // Ctrl + Wheel up zooms in and prevents default browser zoom
    if (!grid) {
      throw new Error("Expected calendar-time-grid element")
    }
    const wheelEvent = createEvent.wheel(grid, {
      deltaY: -120,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    })
    // happy-dom v18 drops ctrlKey in WheelEventInit; define it explicitly to match real browsers
    Object.defineProperty(wheelEvent, "ctrlKey", { value: true })
    fireEvent(grid, wheelEvent)
    expect(wheelEvent.defaultPrevented).toBe(true)

    const updatedHeight = Number.parseFloat(slot0?.style.height ?? "0")
    expect(updatedHeight).toBeGreaterThan(60)
  })

  it("supports header Zoom in, Zoom out, and Reset zoom (100%) buttons", () => {
    const { container } = render(<CalendarView {...baseProps} />, {})

    const slot0 = container.querySelector<HTMLElement>('[data-slot-index="0"]')
    const zoomInButton = screen.getByRole("button", { name: "Zoom in" })
    const zoomOutButton = screen.getByRole("button", { name: "Zoom out" })
    const resetButton = screen.getByRole("button", { name: "Reset zoom" })

    expect(resetButton).toHaveTextContent("100%")

    fireEvent.click(zoomInButton)
    const afterZoomIn = Number.parseFloat(slot0?.style.height ?? "0")
    expect(afterZoomIn).toBeGreaterThan(60)

    fireEvent.click(resetButton)
    expect(slot0?.style.height).toBe("60px")
    expect(resetButton).toHaveTextContent("100%")

    fireEvent.click(zoomOutButton)
    const afterZoomOut = Number.parseFloat(slot0?.style.height ?? "0")
    expect(afterZoomOut).toBeLessThan(60)
  })

  it("hides the binary Compact View switch in ViewOptionsContent when on the calendar view", () => {
    render(<ViewOptionsContent viewId="calendar" />, {})
    expect(screen.queryByLabelText("Compact View")).toBeNull()
  })
})
