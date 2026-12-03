import { describe, it, expect, vi } from "vitest"
import { HOUR_SLOT_HEIGHT, MAX_HOUR_HEIGHT, MIN_HOUR_HEIGHT } from "./time-grid"
import {
  CALENDAR_HOUR_HEIGHT_STORAGE_KEY,
  clampHourHeight,
  computeAnchoredScrollTop,
  computeNextHourHeightFromWheel,
  formatZoomPercentage,
  readStoredHourHeight,
  writeStoredHourHeight,
} from "./zoom"

describe("calendar vertical zoom utilities", () => {
  describe("clampHourHeight", () => {
    it("clamps values to [MIN_HOUR_HEIGHT, MAX_HOUR_HEIGHT] and falls back to default for non-finite inputs", () => {
      expect(clampHourHeight(10)).toBe(MIN_HOUR_HEIGHT)
      expect(clampHourHeight(MIN_HOUR_HEIGHT)).toBe(MIN_HOUR_HEIGHT)
      expect(clampHourHeight(120)).toBe(120)
      expect(clampHourHeight(MAX_HOUR_HEIGHT)).toBe(MAX_HOUR_HEIGHT)
      expect(clampHourHeight(999)).toBe(MAX_HOUR_HEIGHT)
      expect(clampHourHeight(Number.NaN)).toBe(HOUR_SLOT_HEIGHT)
      expect(clampHourHeight(Number.POSITIVE_INFINITY)).toBe(HOUR_SLOT_HEIGHT)
    })
  })

  describe("computeNextHourHeightFromWheel", () => {
    it("zooms in on negative deltaY and zooms out on positive deltaY while clamping bounds", () => {
      const zoomedIn = computeNextHourHeightFromWheel(60, -100, 0)
      expect(zoomedIn).toBeGreaterThan(60)
      expect(zoomedIn).toBeLessThanOrEqual(MAX_HOUR_HEIGHT)

      const zoomedOut = computeNextHourHeightFromWheel(60, 100, 0)
      expect(zoomedOut).toBeLessThan(60)
      expect(zoomedOut).toBeGreaterThanOrEqual(MIN_HOUR_HEIGHT)

      // Respects upper & lower bounds
      expect(computeNextHourHeightFromWheel(MAX_HOUR_HEIGHT, -500, 0)).toBe(MAX_HOUR_HEIGHT)
      expect(computeNextHourHeightFromWheel(MIN_HOUR_HEIGHT, 500, 0)).toBe(MIN_HOUR_HEIGHT)

      // Zero delta is a no-op
      expect(computeNextHourHeightFromWheel(80, 0, 0)).toBe(80)
    })

    it("normalizes DOM_DELTA_LINE (1) and DOM_DELTA_PAGE (2) wheel modes smoothly", () => {
      const lineZoomIn = computeNextHourHeightFromWheel(60, -3, 1)
      expect(lineZoomIn).toBeGreaterThan(60)

      const pageZoomOut = computeNextHourHeightFromWheel(120, 1, 2)
      expect(pageZoomOut).toBeLessThan(120)
      expect(pageZoomOut).toBeGreaterThanOrEqual(MIN_HOUR_HEIGHT)
    })
  })

  describe("computeAnchoredScrollTop", () => {
    it("keeps the focal timestamp under the cursor stationary when zooming in and out", () => {
      // Suppose the grid starts 100px below scrollTop=0, user scrolled to 600px,
      // and cursor is 200px down from the scroll container top.
      // Grid Y under cursor = (600 + 200) - 100 = 700px.
      // At 60px/hr -> 700px = 11.6667 hours.
      // Zooming to 120px/hr (2x) -> new Grid Y = 1400px -> new scrollTop = 1400 + 100 - 200 = 1300px.
      const scrollAfterZoomIn = computeAnchoredScrollTop({
        currentScrollTop: 600,
        cursorOffsetY: 200,
        gridTopOffsetInScroll: 100,
        oldHourHeight: 60,
        newHourHeight: 120,
      })
      expect(scrollAfterZoomIn).toBe(1300)

      // Zooming back out from 120px/hr to 60px/hr returns to 600px
      const scrollAfterZoomOut = computeAnchoredScrollTop({
        currentScrollTop: 1300,
        cursorOffsetY: 200,
        gridTopOffsetInScroll: 100,
        oldHourHeight: 120,
        newHourHeight: 60,
      })
      expect(scrollAfterZoomOut).toBe(600)
    })

    it("clamps anchored scrollTop to >= 0", () => {
      const result = computeAnchoredScrollTop({
        currentScrollTop: 10,
        cursorOffsetY: 300,
        gridTopOffsetInScroll: 100,
        oldHourHeight: 120,
        newHourHeight: 32,
      })
      expect(result).toBe(0)
    })
  })

  describe("formatZoomPercentage", () => {
    it("formats hourHeight relative to 60px/hr default", () => {
      expect(formatZoomPercentage(60)).toBe("100%")
      expect(formatZoomPercentage(120)).toBe("200%")
      expect(formatZoomPercentage(32)).toBe("53%")
      expect(formatZoomPercentage(240)).toBe("400%")
    })
  })

  describe("readStoredHourHeight & writeStoredHourHeight", () => {
    it("reads, clamps, and persists hourHeight safely when storage is available", () => {
      const store = new Map<string, string>()
      const mockStorage = {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value)
        },
      }

      expect(readStoredHourHeight(mockStorage)).toBe(HOUR_SLOT_HEIGHT)

      writeStoredHourHeight(150, mockStorage)
      expect(store.get(CALENDAR_HOUR_HEIGHT_STORAGE_KEY)).toBe("150")
      expect(readStoredHourHeight(mockStorage)).toBe(150)

      // Corrupted or out-of-range stored values are handled safely
      store.set(CALENDAR_HOUR_HEIGHT_STORAGE_KEY, "not-a-number")
      expect(readStoredHourHeight(mockStorage)).toBe(HOUR_SLOT_HEIGHT)

      store.set(CALENDAR_HOUR_HEIGHT_STORAGE_KEY, "9999")
      expect(readStoredHourHeight(mockStorage)).toBe(MAX_HOUR_HEIGHT)
    })

    it("falls back cleanly when storage is unavailable or throws", () => {
      const throwingStorage = {
        getItem: vi.fn(() => {
          throw new Error("Storage blocked")
        }),
        setItem: vi.fn(() => {
          throw new Error("Storage blocked")
        }),
      }

      expect(readStoredHourHeight(null)).toBe(HOUR_SLOT_HEIGHT)
      expect(readStoredHourHeight(throwingStorage)).toBe(HOUR_SLOT_HEIGHT)
      expect(() => writeStoredHourHeight(120, throwingStorage)).not.toThrow()
    })
  })
})
