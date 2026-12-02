import React from "react"
import { render, screen, fireEvent, waitFor } from "@/test-utils"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { NavUser } from "./nav-user"
import { SidebarProvider } from "@/components/ui/custom/sidebar"
import { openSettingsDialogAtom, openUserProfileDialogAtom } from "@tasktrove/atoms/ui/dialogs"

// Mock next-auth/react
vi.mock("next-auth/react", () => ({
  signOut: vi.fn(),
}))

// Mock toast shim
vi.mock("@/lib/toast", () => ({
  toast: {
    success: vi.fn(),
  },
}))

// Mock jotai hooks
vi.mock("jotai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("jotai")>()
  return {
    ...actual,
    useAtomValue: vi.fn(),
    useSetAtom: vi.fn(),
  }
})

// Mock LogoutConfirmDialog
const mockLogoutConfirmDialog = vi.fn()
vi.mock("@/components/dialogs/logout-confirm-dialog", () => ({
  LogoutConfirmDialog: (props: {
    open: boolean
    onOpenChange: (open: boolean) => void
    onConfirm: () => void
  }) => {
    mockLogoutConfirmDialog(props)
    return props.open ? (
      <div data-testid="logout-confirm-dialog">
        <button data-testid="logout-confirm-button" onClick={props.onConfirm}>
          Confirm Logout
        </button>
        <button data-testid="logout-cancel-button" onClick={() => props.onOpenChange(false)}>
          Cancel
        </button>
      </div>
    ) : null
  },
}))

const TestWrapper = ({ children }: { children: React.ReactNode }) => (
  <SidebarProvider>{children}</SidebarProvider>
)

describe("NavUser", () => {
  const mockUser = {
    username: "John Doe",
    avatar: "https://example.com/avatar.jpg",
  }

  let mockOpenSettings: ReturnType<typeof vi.fn>
  let mockOpenUserProfile: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    vi.clearAllMocks()
    mockOpenSettings = vi.fn()
    mockOpenUserProfile = vi.fn()

    const { useAtomValue, useSetAtom } = vi.mocked(await import("jotai"))
    useAtomValue.mockReturnValue(mockUser)
    useSetAtom.mockImplementation((atomArg: unknown) => {
      if (atomArg === openSettingsDialogAtom) return mockOpenSettings
      if (atomArg === openUserProfileDialogAtom) return mockOpenUserProfile
      return vi.fn()
    })
  })

  it("renders user information correctly", () => {
    render(
      <TestWrapper>
        <NavUser />
      </TestWrapper>,
    )

    expect(screen.getByText("John Doe")).toBeInTheDocument()
  })

  it("renders inline icon-only hover-revealed action buttons without visible text labels", () => {
    render(
      <TestWrapper>
        <NavUser />
      </TestWrapper>,
    )

    const actionsContainer = screen.getByTestId("nav-user-actions")
    expect(actionsContainer).toHaveClass(
      "ml-auto",
      "opacity-0",
      "pointer-events-none",
      "group-hover/user:opacity-100",
      "group-hover/user:pointer-events-auto",
      "focus-within:opacity-100",
      "max-sm:opacity-100",
      "group-data-[collapsible=icon]:hidden",
    )

    const settingsBtn = screen.getByRole("button", { name: "Settings" })
    const editProfileBtn = screen.getByRole("button", { name: "Edit Profile" })
    const signOutBtn = screen.getByRole("button", { name: "Sign out" })

    // Accessible hover tooltips via title and aria-label, no visible text content
    expect(settingsBtn).toHaveAttribute("title", "Settings")
    expect(editProfileBtn).toHaveAttribute("title", "Edit Profile")
    expect(signOutBtn).toHaveAttribute("title", "Sign out")

    expect(settingsBtn).toHaveTextContent("")
    expect(editProfileBtn).toHaveTextContent("")
    expect(signOutBtn).toHaveTextContent("")

    expect(screen.queryByText("Settings")).not.toBeInTheDocument()
    expect(screen.queryByText("Edit Profile")).not.toBeInTheDocument()
    expect(screen.queryByText("Sign out")).not.toBeInTheDocument()
  })

  it("triggers Settings and Edit Profile actions when their icon buttons are clicked", () => {
    render(
      <TestWrapper>
        <NavUser />
      </TestWrapper>,
    )

    fireEvent.click(screen.getByRole("button", { name: "Settings" }))
    expect(mockOpenSettings).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole("button", { name: "Edit Profile" }))
    expect(mockOpenUserProfile).toHaveBeenCalledTimes(1)
  })

  it("renders fallback avatar when no avatar provided", async () => {
    const { useAtomValue } = vi.mocked(await import("jotai"))
    useAtomValue.mockReturnValue({
      username: "John Doe",
    })

    render(
      <TestWrapper>
        <NavUser />
      </TestWrapper>,
    )

    const initials = screen.getAllByText("J")
    expect(initials.length).toBeGreaterThan(0)
  })

  it("truncates long names", async () => {
    const { useAtomValue } = vi.mocked(await import("jotai"))
    useAtomValue.mockReturnValue({
      username: "Very Long Name That Should Be Truncated",
    })

    render(
      <TestWrapper>
        <NavUser />
      </TestWrapper>,
    )

    const nameElement = screen.getByText("Very Long Name That Should Be Truncated")
    expect(nameElement).toHaveClass("truncate")
  })

  describe("Logout Functionality", () => {
    it("opens logout confirmation dialog when Sign out icon button is clicked", () => {
      render(
        <TestWrapper>
          <NavUser />
        </TestWrapper>,
      )

      fireEvent.click(screen.getByRole("button", { name: "Sign out" }))

      expect(mockLogoutConfirmDialog).toHaveBeenCalledWith(
        expect.objectContaining({
          open: true,
        }),
      )
    })

    it("calls signOut function when logout is confirmed", async () => {
      render(
        <TestWrapper>
          <NavUser />
        </TestWrapper>,
      )

      fireEvent.click(screen.getByRole("button", { name: "Sign out" }))
      fireEvent.click(screen.getByTestId("logout-confirm-button"))

      const { signOut } = await import("next-auth/react")
      expect(signOut).toHaveBeenCalledTimes(1)
    })

    it("uses custom onSignOut handler when provided", async () => {
      const customSignOut = vi.fn()

      render(
        <TestWrapper>
          <NavUser onSignOut={customSignOut} />
        </TestWrapper>,
      )

      fireEvent.click(screen.getByRole("button", { name: "Sign out" }))
      fireEvent.click(screen.getByTestId("logout-confirm-button"))

      await waitFor(() => {
        expect(customSignOut).toHaveBeenCalled()
      })

      const { signOut } = await import("next-auth/react")
      expect(signOut).not.toHaveBeenCalled()
    })

    it("shows success toast when logout is confirmed", async () => {
      const { toast } = await import("@/lib/toast")

      render(
        <TestWrapper>
          <NavUser />
        </TestWrapper>,
      )

      fireEvent.click(screen.getByRole("button", { name: "Sign out" }))
      fireEvent.click(screen.getByTestId("logout-confirm-button"))

      await waitFor(() => {
        expect(toast.success).toHaveBeenCalledWith("Signed out")
      })
    })

    it("closes dialog when cancel is clicked", () => {
      render(
        <TestWrapper>
          <NavUser />
        </TestWrapper>,
      )

      fireEvent.click(screen.getByRole("button", { name: "Sign out" }))
      expect(screen.getByTestId("logout-confirm-dialog")).toBeInTheDocument()

      fireEvent.click(screen.getByTestId("logout-cancel-button"))

      expect(mockLogoutConfirmDialog).toHaveBeenCalledWith(
        expect.objectContaining({
          open: false,
        }),
      )
    })
  })
})
