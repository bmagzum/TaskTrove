import { describe, it, expect } from "vitest"
import { PIXELS_PER_MINUTE } from "./time-grid"
import { layoutVisualOverlaps, type VisualOverlapItem } from "./overlap-layout"

interface TestTimeBlock extends VisualOverlapItem {
  id: string
}

function toMinutes(hhmm: string): number {
  const [hoursStr, minutesStr] = hhmm.split(":")
  const hours = Number.parseInt(hoursStr ?? "0", 10)
  const minutes = Number.parseInt(minutesStr ?? "0", 10)
  return hours * 60 + minutes
}

function makeBlock(
  id: string,
  start: string,
  end: string,
  pixelsPerMinute: number = PIXELS_PER_MINUTE,
): TestTimeBlock {
  const startMinutes = toMinutes(start)
  const endMinutes = toMinutes(end)
  const durationMinutes = Math.max(1, endMinutes - startMinutes)
  return {
    id,
    top: startMinutes * pixelsPerMinute,
    height: Math.max(1, durationMinutes * pixelsPerMinute),
    startMinutes,
    endMinutes,
    columnIndex: 0,
    columnCount: 1,
  }
}

describe("layoutVisualOverlaps (true-time overlap only)", () => {
  const sequentialLogs: ReadonlyArray<readonly [string, string, string]> = [
    ["log-1", "17:39", "17:43"],
    ["log-2", "17:44", "17:56"],
    ["log-3", "17:56", "18:04"],
    ["log-4", "18:05", "18:12"],
    ["log-5", "18:13", "18:24"],
    ["log-6", "18:27", "19:16"],
  ]

  it("keeps sequential back-to-back short logs (17:39–19:16) at 100% full width (columnCount: 1)", () => {
    const blocks = sequentialLogs.map(([id, start, end]) => makeBlock(id, start, end))
    const laidOut = layoutVisualOverlaps(blocks)

    expect(laidOut).toHaveLength(6)
    laidOut.forEach((item) => {
      expect(item.columnIndex).toBe(0)
      expect(item.columnCount).toBe(1)
    })
  })

  it("splits genuinely overlapping time intervals into side-by-side columns with greedy reuse and uniform cluster columnCount", () => {
    const blocks = [
      makeBlock("a", "10:00", "10:30"),
      makeBlock("b", "10:15", "10:45"),
      makeBlock("c", "10:20", "10:50"),
      makeBlock("d", "10:35", "11:00"), // reuses Col 0 once 'a' ends at 10:30
    ]

    const laidOut = layoutVisualOverlaps(blocks)
    const byId = new Map(laidOut.map((item) => [item.id, item]))

    expect(byId.get("a")?.columnIndex).toBe(0)
    expect(byId.get("b")?.columnIndex).toBe(1)
    expect(byId.get("c")?.columnIndex).toBe(2)
    expect(byId.get("d")?.columnIndex).toBe(0)
    expect(laidOut.every((item) => item.columnCount === 3)).toBe(true)
  })

  it("treats exact boundary adjacency (end === next start) as non-overlapping", () => {
    const blocks = [makeBlock("first", "10:00", "10:15"), makeBlock("second", "10:15", "10:30")]

    const laidOut = layoutVisualOverlaps(blocks)
    laidOut.forEach((item) => {
      expect(item.columnIndex).toBe(0)
      expect(item.columnCount).toBe(1)
    })
  })

  it("handles empty and single-item inputs cleanly", () => {
    expect(layoutVisualOverlaps([])).toEqual([])

    const single = [makeBlock("solo", "11:00", "11:04")]
    const laidOut = layoutVisualOverlaps(single)
    expect(laidOut).toHaveLength(1)
    expect(laidOut[0]?.columnIndex).toBe(0)
    expect(laidOut[0]?.columnCount).toBe(1)
  })
})
