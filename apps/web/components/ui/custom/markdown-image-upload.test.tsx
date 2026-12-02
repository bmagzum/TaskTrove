import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@/test-utils"
import { MarkdownEditableDiv } from "./markdown-editable-div"

describe("MarkdownEditableDiv image support", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("renders markdown images inline in preview mode and triggers onImageClick without entering edit mode", () => {
    const onImageClick = vi.fn()
    const onEditingChange = vi.fn()

    render(
      <MarkdownEditableDiv
        data-testid="desc-editor"
        value={"Architecture notes\n![Diagram](/api/uploads/test-diagram.png)"}
        onChange={vi.fn()}
        onImageClick={onImageClick}
        onEditingChange={onEditingChange}
        multiline={true}
        allowEmpty={true}
        markdownEnabled={true}
      />,
    )

    const img = screen.getByRole("img", { name: "Diagram" })
    expect(img).toHaveAttribute("src", "/api/uploads/test-diagram.png")
    expect(img).toHaveAttribute("data-markdown-image", "true")

    fireEvent.click(img)
    expect(onImageClick).toHaveBeenCalledWith({
      src: "/api/uploads/test-diagram.png",
      alt: "Diagram",
    })
    expect(onEditingChange).not.toHaveBeenCalledWith(true)
  })

  it("extracts pasted image from clipboardData.items and deduplicates when also in clipboardData.files", () => {
    const onImageUpload = vi.fn()

    render(
      <MarkdownEditableDiv
        data-testid="desc-editor"
        value="Initial notes"
        onChange={vi.fn()}
        onImageUpload={onImageUpload}
        multiline={true}
        allowEmpty={true}
        markdownEnabled={true}
      />,
    )

    const pastedFile = new File(["fake-png"], "clipboard.png", { type: "image/png" })
    const editor = screen.getByTestId("desc-editor")

    fireEvent.paste(editor, {
      clipboardData: {
        items: [
          {
            kind: "file",
            type: "image/png",
            getAsFile: () => pastedFile,
          },
        ],
        files: [pastedFile],
      },
    })

    expect(onImageUpload).toHaveBeenCalledTimes(1)
    expect(onImageUpload).toHaveBeenCalledWith([pastedFile], undefined)
  })

  it("extracts pasted image from clipboardData.files when clipboardData.items is empty", () => {
    const onImageUpload = vi.fn()

    render(
      <MarkdownEditableDiv
        data-testid="desc-editor"
        value="Initial notes"
        onChange={vi.fn()}
        onImageUpload={onImageUpload}
        multiline={true}
        allowEmpty={true}
        markdownEnabled={true}
      />,
    )

    const pastedFile = new File(["fake-jpg"], "photo.jpg", { type: "image/jpeg" })
    const editor = screen.getByTestId("desc-editor")

    fireEvent.paste(editor, {
      clipboardData: {
        items: [],
        files: [pastedFile],
      },
    })

    expect(onImageUpload).toHaveBeenCalledTimes(1)
    expect(onImageUpload).toHaveBeenCalledWith([pastedFile], undefined)
  })

  it("handles drag-and-drop onto an empty description placeholder without entering edit mode first", () => {
    const onImageUpload = vi.fn()

    render(
      <MarkdownEditableDiv
        data-testid="desc-editor"
        value=""
        placeholder="Add description..."
        onChange={vi.fn()}
        onImageUpload={onImageUpload}
        multiline={true}
        allowEmpty={true}
        markdownEnabled={true}
      />,
    )

    const droppedFile = new File(["fake-webp"], "dropped.webp", { type: "image/webp" })
    const editor = screen.getByTestId("desc-editor")

    fireEvent.dragEnter(editor, {
      dataTransfer: { types: ["Files"], items: [], files: [] },
    })
    expect(editor).toHaveAttribute("data-drag-over", "true")

    fireEvent.drop(editor, {
      dataTransfer: {
        types: ["Files"],
        items: [],
        files: [droppedFile],
      },
    })

    expect(editor).not.toHaveAttribute("data-drag-over")
    expect(onImageUpload).toHaveBeenCalledTimes(1)
    expect(onImageUpload).toHaveBeenCalledWith([droppedFile], undefined)
  })

  it("handles drag-and-drop while actively editing and preserves draft text", () => {
    const onImageUpload = vi.fn()
    const onEditingChange = vi.fn()

    render(
      <MarkdownEditableDiv
        data-testid="desc-editor"
        value="Existing"
        placeholder="Add description..."
        onChange={vi.fn()}
        onImageUpload={onImageUpload}
        onEditingChange={onEditingChange}
        multiline={true}
        allowEmpty={true}
        markdownEnabled={true}
      />,
    )

    // Enter edit mode
    fireEvent.click(screen.getByTestId("desc-editor"))
    expect(onEditingChange).toHaveBeenCalledWith(true)

    const editable = screen.getByTestId("desc-editor")
    editable.textContent = "Existing plus unsaved draft"

    const droppedFile = new File(["fake-png"], "diagram.png", { type: "image/png" })
    fireEvent.drop(editable, {
      dataTransfer: {
        types: ["Files"],
        items: [
          {
            kind: "file",
            type: "image/png",
            getAsFile: () => droppedFile,
          },
        ],
        files: [droppedFile],
      },
    })

    expect(onImageUpload).toHaveBeenCalledTimes(1)
    expect(onImageUpload).toHaveBeenCalledWith([droppedFile], "Existing plus unsaved draft")
    expect(onEditingChange).toHaveBeenCalledWith(false)
  })

  it("inserts uploaded markdown image snippet and renders it inline when uploaded via file input", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ url: "/api/uploads/uploaded-123.png", alt: "mockup" }),
    })
    vi.stubGlobal("fetch", mockFetch)

    const onPersist = vi.fn()

    function DescriptionUploadHarness() {
      const [description, setDescription] = React.useState("Initial notes")

      const handleUpload = async (files: File[]) => {
        const snippets: string[] = []
        for (const file of files) {
          const formData = new FormData()
          formData.append("file", file)
          const res = await fetch("/api/uploads", { method: "POST", body: formData })
          const data: unknown = await res.json()
          if (
            data &&
            typeof data === "object" &&
            "url" in data &&
            typeof data.url === "string" &&
            "alt" in data &&
            typeof data.alt === "string"
          ) {
            snippets.push(`![${data.alt}](${data.url})`)
          }
        }
        const next = `${description}\n${snippets.join("\n")}`
        setDescription(next)
        onPersist(next)
      }

      return (
        <div>
          <input
            type="file"
            accept="image/*"
            data-testid="upload-input"
            onChange={(e) => {
              const files = e.target.files ? Array.from(e.target.files) : []
              void handleUpload(files)
            }}
          />
          <MarkdownEditableDiv
            data-testid="desc-editor"
            value={description}
            onChange={setDescription}
            onImageUpload={(files) => void handleUpload(files)}
            multiline={true}
            allowEmpty={true}
            markdownEnabled={true}
          />
        </div>
      )
    }

    render(<DescriptionUploadHarness />)

    const file = new File(["img-bytes"], "mockup.png", { type: "image/png" })
    fireEvent.change(screen.getByTestId("upload-input"), { target: { files: [file] } })

    await waitFor(() => {
      expect(onPersist).toHaveBeenCalledWith(
        "Initial notes\n![mockup](/api/uploads/uploaded-123.png)",
      )
    })

    const img = await screen.findByRole("img", { name: "mockup" })
    expect(img).toHaveAttribute("src", "/api/uploads/uploaded-123.png")

    vi.unstubAllGlobals()
  })
})
