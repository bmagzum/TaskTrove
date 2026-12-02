import React from "react"
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@/test-utils"
import { Provider, createStore } from "jotai"

// Unmock dialog atoms so QuickAddDialog uses real quickAddTaskAtom / showQuickAddAtom state
vi.unmock("@tasktrove/atoms/ui/dialogs")

import { QuickAddDialog } from "./quick-add-dialog"
import { showQuickAddAtom, quickAddTaskAtom } from "@tasktrove/atoms/ui/dialogs"
import { userAtom } from "@tasktrove/atoms/data/base/atoms"
import { DEFAULT_USER } from "@tasktrove/types/defaults"

vi.mock("@/lib/toast", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

vi.mock("@/components/task/task-schedule-popover", () => ({
  TaskSchedulePopover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/task/label-management-popover", () => ({
  LabelManagementPopover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/task/project-popover", () => ({
  ProjectPopover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/task/task-priority-popover", () => ({
  TaskPriorityPopover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/task/time-estimation-popover", () => ({
  TimeEstimationPopover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/task/subtask-popover", () => ({
  SubtaskPopover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/task/comment-management-popover", () => ({
  CommentManagementPopover: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

describe("QuickAddDialog notes image upload and description separation", () => {
  let store: ReturnType<typeof createStore>

  beforeEach(() => {
    vi.clearAllMocks()
    store = createStore()
    store.set(userAtom, {
      id: DEFAULT_USER.id,
      username: DEFAULT_USER.username,
      password: DEFAULT_USER.password,
    })
    store.set(showQuickAddAtom, true)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("uploads an image via Insert Image input into notes while keeping plain description independent", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ url: "/api/uploads/quick-1.png", alt: "wireframe" }),
    })
    vi.stubGlobal("fetch", mockFetch)

    render(
      <Provider store={store}>
        <QuickAddDialog />
      </Provider>,
    )

    const descriptionInput = screen.getByPlaceholderText("Description")
    fireEvent.change(descriptionInput, { target: { value: "Plain summary" } })

    const fileInput = screen.getByTestId("quick-add-image-input")
    const file = new File(["png-bytes"], "wireframe.png", { type: "image/png" })
    fireEvent.change(fileInput, { target: { files: [file] } })

    await waitFor(() => {
      expect(store.get(quickAddTaskAtom).notes).toBe("![wireframe](/api/uploads/quick-1.png)")
    })
    expect(store.get(quickAddTaskAtom).description).toBe("Plain summary")

    const thumb = await screen.findByRole("img", { name: "wireframe" })
    expect(thumb).toHaveAttribute("src", "/api/uploads/quick-1.png")

    // Clicking remove cleans the markdown image out of the pending task notes
    fireEvent.click(screen.getByRole("button", { name: "Remove image" }))
    await waitFor(() => {
      expect(store.get(quickAddTaskAtom).notes).toBe("")
    })
    expect(store.get(quickAddTaskAtom).description).toBe("Plain summary")
  })

  it("uploads an image when pasted or dropped onto the QuickAddDialog notes field", async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ url: "/api/uploads/pasted-1.png", alt: "pasted" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ url: "/api/uploads/dropped-2.png", alt: "dropped" }),
      })
    vi.stubGlobal("fetch", mockFetch)

    render(
      <Provider store={store}>
        <QuickAddDialog />
      </Provider>,
    )

    const notesTextarea = screen.getByPlaceholderText("Notes (Markdown & images)...")

    // Paste via clipboardData.files
    const pastedFile = new File(["paste-bytes"], "pasted.png", { type: "image/png" })
    fireEvent.paste(notesTextarea, {
      clipboardData: {
        items: [],
        files: [pastedFile],
      },
    })

    await waitFor(() => {
      expect(store.get(quickAddTaskAtom).notes).toBe("![pasted](/api/uploads/pasted-1.png)")
    })

    // Drop another image
    const droppedFile = new File(["drop-bytes"], "dropped.png", { type: "image/png" })
    fireEvent.drop(notesTextarea, {
      dataTransfer: {
        types: ["Files"],
        items: [],
        files: [droppedFile],
      },
    })

    await waitFor(() => {
      expect(store.get(quickAddTaskAtom).notes).toBe(
        "![pasted](/api/uploads/pasted-1.png)\n![dropped](/api/uploads/dropped-2.png)",
      )
    })
    expect(store.get(quickAddTaskAtom).description ?? "").toBe("")
  })
})
