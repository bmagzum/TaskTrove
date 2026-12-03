import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent } from "@/test-utils"
import { ComingSoonModal } from "./coming-soon-modal"

describe("ComingSoonModal", () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    featureName: "Kanban Board",
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("renders modal when open", () => {
    render(<ComingSoonModal {...defaultProps} />)

    expect(screen.getByText("Kanban Board")).toBeInTheDocument()
    expect(screen.getByText("This feature is not available in this edition.")).toBeInTheDocument()
    expect(screen.getAllByRole("button", { name: "Close" }).length).toBeGreaterThanOrEqual(1)
  })

  it("does not render modal when closed", () => {
    render(<ComingSoonModal {...defaultProps} isOpen={false} />)

    expect(screen.queryByText("Kanban Board")).not.toBeInTheDocument()
  })

  it("displays feature name in title", () => {
    render(<ComingSoonModal {...defaultProps} featureName="Calendar View" />)

    expect(screen.getByText("Calendar View")).toBeInTheDocument()
    expect(screen.getByText("This feature is not available in this edition.")).toBeInTheDocument()
  })

  it("calls onClose when Close button is clicked", () => {
    const onClose = vi.fn()
    render(<ComingSoonModal {...defaultProps} onClose={onClose} />)

    const closeButtons = screen.getAllByRole("button", { name: "Close" })
    const footerClose = closeButtons[0]
    if (!footerClose) {
      throw new Error("Expected Close button")
    }
    fireEvent.click(footerClose)

    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
