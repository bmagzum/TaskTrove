import React from "react"
import { render, screen, fireEvent, waitFor } from "@/test-utils"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { NavUser } from "./nav-user"
import { SidebarProvider } from "@/components/ui/custom/sidebar"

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

// Note: Atom mocks are now centralized in test-utils/atoms-mocks.ts

// Mock jotai hooks
vi.mock("jotai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("jotai")>()
  return {
    ...actual,
    useAtomValue: vi.fn(),
    useSetAtom: vi.fn(),
  }
})

// Mock ComingSoonWrapper
vi.mock("@/components/ui/coming-soon-wrapper", () => ({
  ComingSoonWrapper: ({ children }: { children: React.ReactNode }) => children,
}))

// Mock dropdown menu components to avoid portal rendering issues
vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({
    children,
    open,
    onOpenChange,
  }: {
    children: React.ReactNode
    open?: boolean
    onOpenChange?: (open: boolean) => void
  }) => {
    void onOpenChange // Mark as intentionally unused
    return (
      <div data-testid="dropdown-menu" data-open={open}>
        {children}
      </div>
    )
  },
  DropdownMenuTrigger: ({
    children,
    asChild,
  }: {
    children: React.ReactNode
    asChild?: boolean
  }) => (
    <div data-testid="dropdown-trigger" onClick={() => {}}>
      {asChild ? children : <div>{children}</div>}
    </div>
  ),
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dropdown-content">{children}</div>
  ),
  DropdownMenuLabel: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dropdown-label">{children}</div>
  ),
  DropdownMenuItem: ({
    children,
    onClick,
  }: {
    children: React.ReactNode
    onClick?: () => void
  }) => (
    <div data-testid="dropdown-item" onClick={onClick}>
      {children}
    </div>
  ),
  DropdownMenuGroup: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dropdown-group">{children}</div>
  ),
  DropdownMenuSeparator: () => <div data-testid="dropdown-separator" />,
}))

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

  beforeEach(async () => {
    vi.clearAllMocks()

    // Mock useAtomValue to return our mock user data
    const { useAtomValue, useSetAtom } = vi.mocked(await import("jotai"))
    useAtomValue.mockReturnValue(mockUser)
    useSetAtom.mockReturnValue(vi.fn())
  })

  it("renders user information correctly", () => {
    render(
      <TestWrapper>
        <NavUser />
      </TestWrapper>,
    )

    const nameElements = screen.getAllByText("John Doe")
    expect(nameElements.length).toBeGreaterThan(0)
    expect(nameElements[0]).toBeInTheDocument()
    // Email is no longer displayed
  })

  it("has clickable dropdown trigger", () => {
    render(
      <TestWrapper>
        <NavUser />
      </TestWrapper>,
    )

    // Get the dropdown trigger specifically (by data-sidebar attribute)
    const trigger = screen.getByTestId("dropdown-trigger").querySelector("button")
    expect(trigger).toBeInTheDocument()

    // Test that the button can be clicked without errors
    if (trigger) {
      fireEvent.click(trigger)
      expect(trigger).toBeInTheDocument()
    }
  })

  it("renders Settings, Edit Profile, and Sign out as direct vertical menu items", () => {
    render(
      <TestWrapper>
        <NavUser />
      </TestWrapper>,
    )

    expect(screen.getByText("Settings")).toBeInTheDocument()
    expect(screen.getByText("Edit Profile")).toBeInTheDocument()
    expect(screen.getByText("Sign out")).toBeInTheDocument()
    expect(screen.queryByTestId("dropdown-label")).not.toBeInTheDocument()

    expect(screen.queryByText("Report Bug")).not.toBeInTheDocument()
    expect(screen.queryByText("Github")).not.toBeInTheDocument()
    expect(screen.queryByText("Community")).not.toBeInTheDocument()
    expect(screen.queryByText("Install App")).not.toBeInTheDocument()
    expect(screen.queryByText("About")).not.toBeInTheDocument()
  })

  it("renders fallback avatar when no avatar provided", async () => {
    // Mock useAtomValue to return user without avatar
    const { useAtomValue } = vi.mocked(await import("jotai"))
    useAtomValue.mockReturnValue({
      username: "John Doe",
    })

    render(
      <TestWrapper>
        <NavUser />
      </TestWrapper>,
    )

    // Check that initials are shown in avatar fallback (first letter of username)
    const initials = screen.getAllByText("J")
    expect(initials.length).toBeGreaterThan(0)
  })

  it("truncates long names", async () => {
    // Mock useAtomValue to return user with long name
    const { useAtomValue } = vi.mocked(await import("jotai"))
    useAtomValue.mockReturnValue({
      username: "Very Long Name That Should Be Truncated",
    })

    render(
      <TestWrapper>
        <NavUser />
      </TestWrapper>,
    )

    const nameElements = screen.getAllByText("Very Long Name That Should Be Truncated")
    expect(nameElements.length).toBeGreaterThan(0)

    const nameElement = nameElements[0]
    expect(nameElement).toHaveClass("truncate")
  })

  describe("User Profile Functionality", () => {
    it("renders clickable Edit Profile menu item", () => {
      render(
        <TestWrapper>
          <NavUser />
        </TestWrapper>,
      )

      const editProfileItem = screen.getByText("Edit Profile")
      expect(editProfileItem).toBeInTheDocument()

      fireEvent.click(editProfileItem)
      expect(editProfileItem).toBeInTheDocument()
    })
  })

  describe("Logout Functionality", () => {
    it("opens logout confirmation dialog when Sign out is clicked", () => {
      render(
        <TestWrapper>
          <NavUser />
        </TestWrapper>,
      )

      const logoutItem = screen.getByText("Sign out")
      expect(logoutItem).toBeInTheDocument()

      fireEvent.click(logoutItem)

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

      fireEvent.click(screen.getByText("Sign out"))

      const confirmButton = screen.getByTestId("logout-confirm-button")
      fireEvent.click(confirmButton)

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

      fireEvent.click(screen.getByText("Sign out"))

      const confirmButton = screen.getByTestId("logout-confirm-button")
      fireEvent.click(confirmButton)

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

      fireEvent.click(screen.getByText("Sign out"))

      const confirmButton = screen.getByTestId("logout-confirm-button")
      fireEvent.click(confirmButton)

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

      fireEvent.click(screen.getByText("Sign out"))

      expect(screen.getByTestId("logout-confirm-dialog")).toBeInTheDocument()

      const cancelButton = screen.getByTestId("logout-cancel-button")
      fireEvent.click(cancelButton)

      expect(mockLogoutConfirmDialog).toHaveBeenCalledWith(
        expect.objectContaining({
          open: false,
        }),
      )
    })
  })
})
