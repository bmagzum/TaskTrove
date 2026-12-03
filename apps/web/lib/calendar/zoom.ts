import { HOUR_SLOT_HEIGHT, MAX_HOUR_HEIGHT, MIN_HOUR_HEIGHT } from "./time-grid"

export const CALENDAR_HOUR_HEIGHT_STORAGE_KEY = "tasktrove-calendar-hour-height"
export const ZOOM_BUTTON_STEP_PX = 20

const WHEEL_SENSITIVITY = 0.0018
const LINE_DELTA_PX = 16
const PAGE_DELTA_PX = 400
const MAX_WHEEL_DELTA_PX = 240

export interface SimpleStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

export interface AnchoredScrollParams {
  currentScrollTop: number
  cursorOffsetY: number
  gridTopOffsetInScroll: number
  oldHourHeight: number
  newHourHeight: number
}

export function clampHourHeight(height: number): number {
  if (!Number.isFinite(height)) return HOUR_SLOT_HEIGHT
  return Math.min(MAX_HOUR_HEIGHT, Math.max(MIN_HOUR_HEIGHT, Math.round(height)))
}

function normalizeWheelDeltaY(deltaY: number, deltaMode: number = 0): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) return 0
  let pxDelta = deltaY
  if (deltaMode === 1) {
    pxDelta = deltaY * LINE_DELTA_PX
  } else if (deltaMode === 2) {
    pxDelta = deltaY * PAGE_DELTA_PX
  }
  return Math.max(-MAX_WHEEL_DELTA_PX, Math.min(MAX_WHEEL_DELTA_PX, pxDelta))
}

/**
 * Computes the next hourHeight from a Ctrl/Meta + wheel event using multiplicative
 * scaling so zooming feels smooth across both shrunk (32px/hr) and stretched (240px/hr) ranges.
 */
export function computeNextHourHeightFromWheel(
  currentHeight: number,
  deltaY: number,
  deltaMode: number = 0,
): number {
  const safeCurrent = clampHourHeight(currentHeight)
  const normalizedDelta = normalizeWheelDeltaY(deltaY, deltaMode)
  if (normalizedDelta === 0) return safeCurrent

  const scaleFactor = Math.exp(-normalizedDelta * WHEEL_SENSITIVITY)
  let nextHeight = clampHourHeight(safeCurrent * scaleFactor)

  // Ensure a small non-zero wheel tick always nudges by at least 1px unless already at a bound
  if (nextHeight === safeCurrent) {
    nextHeight = clampHourHeight(safeCurrent + (normalizedDelta < 0 ? 1 : -1))
  }

  return nextHeight
}

/**
 * Computes the new `scrollTop` that keeps the exact timestamp under the mouse cursor
 * stationary when the calendar vertical scale changes from `oldHourHeight` to `newHourHeight`.
 */
export function computeAnchoredScrollTop({
  currentScrollTop,
  cursorOffsetY,
  gridTopOffsetInScroll,
  oldHourHeight,
  newHourHeight,
}: AnchoredScrollParams): number {
  if (oldHourHeight <= 0 || newHourHeight <= 0) {
    return Math.max(0, currentScrollTop)
  }
  const gridYUnderCursor = currentScrollTop + cursorOffsetY - gridTopOffsetInScroll
  const scaledGridY = (gridYUnderCursor / oldHourHeight) * newHourHeight
  const nextScrollTop = scaledGridY + gridTopOffsetInScroll - cursorOffsetY
  return Math.max(0, Math.round(nextScrollTop))
}

export function formatZoomPercentage(hourHeight: number): string {
  const safeHeight = clampHourHeight(hourHeight)
  return `${Math.round((safeHeight / HOUR_SLOT_HEIGHT) * 100)}%`
}

function isSimpleStorage(value: unknown): value is SimpleStorage {
  return (
    typeof value === "object" &&
    value !== null &&
    "getItem" in value &&
    "setItem" in value &&
    typeof value.getItem === "function" &&
    typeof value.setItem === "function"
  )
}

function getDefaultStorage(): SimpleStorage | null {
  if (typeof window === "undefined") return null
  try {
    const candidate: unknown = window.localStorage
    return isSimpleStorage(candidate) ? candidate : null
  } catch {
    return null
  }
}

export function readStoredHourHeight(storage?: SimpleStorage | null): number {
  const resolved = storage === undefined ? getDefaultStorage() : storage
  if (!resolved) return HOUR_SLOT_HEIGHT
  try {
    const raw = resolved.getItem(CALENDAR_HOUR_HEIGHT_STORAGE_KEY)
    if (raw === null) return HOUR_SLOT_HEIGHT
    const parsed = Number.parseFloat(raw)
    return clampHourHeight(parsed)
  } catch {
    return HOUR_SLOT_HEIGHT
  }
}

export function writeStoredHourHeight(hourHeight: number, storage?: SimpleStorage | null): void {
  const resolved = storage === undefined ? getDefaultStorage() : storage
  if (!resolved) return
  try {
    resolved.setItem(CALENDAR_HOUR_HEIGHT_STORAGE_KEY, String(clampHourHeight(hourHeight)))
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
