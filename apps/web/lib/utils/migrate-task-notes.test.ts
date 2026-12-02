import { describe, it, expect } from "vitest"
import {
  taskDescriptionHasMarkdownImage,
  migrateTaskDescriptionImagesToNotes,
} from "./migrate-task-notes"

describe("migrate-task-notes", () => {
  describe("taskDescriptionHasMarkdownImage", () => {
    it("detects markdown image syntax in task descriptions", () => {
      expect(taskDescriptionHasMarkdownImage("![mockup](/api/uploads/abc.png)")).toBe(true)
      expect(
        taskDescriptionHasMarkdownImage("Overview text\n![](/api/uploads/123.webp)\nMore text"),
      ).toBe(true)
    })

    it("returns false for plain text, links, and empty descriptions", () => {
      expect(taskDescriptionHasMarkdownImage(undefined)).toBe(false)
      expect(taskDescriptionHasMarkdownImage("")).toBe(false)
      expect(taskDescriptionHasMarkdownImage("Plain text description")).toBe(false)
      expect(taskDescriptionHasMarkdownImage("See [spec](https://example.com)")).toBe(false)
    })
  })

  describe("migrateTaskDescriptionImagesToNotes", () => {
    it("moves image-containing descriptions into notes and clears description", () => {
      const input = [
        {
          id: "t1",
          title: "Feature with mockup",
          description: "Mockup:\n![ui](/api/uploads/ui.png)",
        },
        {
          id: "t2",
          title: "Plain task",
          description: "Short plain summary",
        },
        {
          id: "t3",
          title: "Already has notes",
          description: "![legacy](/api/uploads/legacy.png)",
          notes: "Existing rich notes",
        },
      ]

      const firstRun = migrateTaskDescriptionImagesToNotes(input)
      expect(firstRun.migratedCount).toBe(1)
      expect(firstRun.tasks[0]).toEqual({
        id: "t1",
        title: "Feature with mockup",
        description: "",
        notes: "Mockup:\n![ui](/api/uploads/ui.png)",
      })
      // Plain-text-only description is untouched
      expect(firstRun.tasks[1]).toEqual(input[1])
      // Task with existing non-empty notes is untouched
      expect(firstRun.tasks[2]).toEqual(input[2])

      // Idempotent on second run
      const secondRun = migrateTaskDescriptionImagesToNotes(firstRun.tasks)
      expect(secondRun.migratedCount).toBe(0)
      expect(secondRun.tasks).toEqual(firstRun.tasks)
    })
  })
})
