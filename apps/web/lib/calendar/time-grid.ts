import type { Task } from "@tasktrove/types/core"

export const DEFAULT_TASK_DURATION = 1800 // 30 minutes in seconds
export const HOUR_SLOT_HEIGHT = 60 // px per hour row (100% default zoom)
export const MIN_HOUR_HEIGHT = 32 // px per hour row (~53% zoom out)
export const MAX_HOUR_HEIGHT = 240 // px per hour row (400% zoom in)
export const MINUTES_PER_HOUR = 60
export const MINUTES_PER_SUBSLOT = 15
export const SUBSLOTS_PER_HOUR = MINUTES_PER_HOUR / MINUTES_PER_SUBSLOT
export const PIXELS_PER_MINUTE = HOUR_SLOT_HEIGHT / MINUTES_PER_HOUR
export const MINUTES_PER_DAY = MINUTES_PER_HOUR * 24

/** Minimum rendered height for micro bars so 1m logs remain visible & hoverable (px). */
export const MIN_RENDERED_BAR_HEIGHT_PX = 2
/** Rendered height threshold below which cards render as border-only micro bars (px). */
export const MICRO_BAR_THRESHOLD_PX = 15
/** Rendered height threshold below which cards render single-line compact titles (px). */
export const COMPACT_LABEL_THRESHOLD_PX = 34
/** Horizontal gutter between genuinely overlapping side-by-side cards (px). */
export const VISUAL_OVERLAP_GAP_PX = 2

export function toMinutesFromMidnight(dueTime: Task["dueTime"] | string | null): number | null {
  if (!dueTime) return null

  if (dueTime instanceof Date) {
    const hours = dueTime.getHours()
    const minutes = dueTime.getMinutes()
    return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : null
  }

  if (typeof dueTime === "string") {
    const parts = dueTime.split(":")
    if (parts.length < 2) return null
    const hours = Number.parseInt(parts[0] ?? "", 10)
    const minutes = Number.parseInt(parts[1] ?? "", 10)
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null
    return hours * 60 + minutes
  }

  return null
}
