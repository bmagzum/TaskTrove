import { describe, it, expect } from "vitest"
import { normalizeWeekStartsOn, getOrderedWeekdays } from "./weekdays"

describe("normalizeWeekStartsOn", () => {
  it("returns valid weekday indices 0..6 unchanged", () => {
    expect(normalizeWeekStartsOn(0)).toBe(0)
    expect(normalizeWeekStartsOn(1)).toBe(1)
    expect(normalizeWeekStartsOn(2)).toBe(2)
    expect(normalizeWeekStartsOn(3)).toBe(3)
    expect(normalizeWeekStartsOn(4)).toBe(4)
    expect(normalizeWeekStartsOn(5)).toBe(5)
    expect(normalizeWeekStartsOn(6)).toBe(6)
  })

  it("falls back to 0 (Sunday) for undefined, null, NaN, out-of-range, or non-integer values", () => {
    expect(normalizeWeekStartsOn(undefined)).toBe(0)
    expect(normalizeWeekStartsOn(null)).toBe(0)
    expect(normalizeWeekStartsOn(Number.NaN)).toBe(0)
    expect(normalizeWeekStartsOn(-1)).toBe(0)
    expect(normalizeWeekStartsOn(7)).toBe(0)
    expect(normalizeWeekStartsOn(1.5)).toBe(0)
    expect(normalizeWeekStartsOn("1")).toBe(0)
  })
})

describe("getOrderedWeekdays", () => {
  it("returns Sun..Sat when weekStartsOn is 0 (Sunday)", () => {
    const days = getOrderedWeekdays(0)

    expect(days.map((d) => d.shortLabel)).toEqual(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"])
    expect(days.map((d) => d.longLabel)).toEqual([
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ])
    expect(days.map((d) => d.value)).toEqual([0, 1, 2, 3, 4, 5, 6])
  })

  it("returns Mon..Sun when weekStartsOn is 1 (Monday) while keeping canonical 0..6 values", () => {
    const days = getOrderedWeekdays(1)

    expect(days.map((d) => d.shortLabel)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])
    expect(days.map((d) => d.longLabel)).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ])
    expect(days.map((d) => d.value)).toEqual([1, 2, 3, 4, 5, 6, 0])
  })

  it("rotates properly when weekStartsOn is 6 (Saturday) without duplicating days", () => {
    const days = getOrderedWeekdays(6)

    expect(days).toHaveLength(7)
    expect(days.map((d) => d.shortLabel)).toEqual(["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"])
    expect(days.map((d) => d.value)).toEqual([6, 0, 1, 2, 3, 4, 5])
  })

  it("defaults safely to Sunday-first when weekStartsOn is undefined or invalid", () => {
    expect(getOrderedWeekdays(undefined).map((d) => d.value)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(getOrderedWeekdays(99).map((d) => d.value)).toEqual([0, 1, 2, 3, 4, 5, 6])
  })
})
