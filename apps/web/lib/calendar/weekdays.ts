import type { WeekStartsOn } from "@tasktrove/types/settings"

export interface OrderedWeekday {
  /** Canonical JS/RRULE weekday index: 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
  value: WeekStartsOn
  shortLabel: string
  longLabel: string
}

const CANONICAL_WEEKDAYS: readonly OrderedWeekday[] = [
  { value: 0, shortLabel: "Sun", longLabel: "Sunday" },
  { value: 1, shortLabel: "Mon", longLabel: "Monday" },
  { value: 2, shortLabel: "Tue", longLabel: "Tuesday" },
  { value: 3, shortLabel: "Wed", longLabel: "Wednesday" },
  { value: 4, shortLabel: "Thu", longLabel: "Thursday" },
  { value: 5, shortLabel: "Fri", longLabel: "Friday" },
  { value: 6, shortLabel: "Sat", longLabel: "Saturday" },
]

/**
 * Safely normalizes an arbitrary setting value to a valid WeekStartsOn (0..6),
 * falling back to 0 (Sunday) when undefined or invalid.
 */
export function normalizeWeekStartsOn(value: unknown): WeekStartsOn {
  switch (value) {
    case 0:
    case 1:
    case 2:
    case 3:
    case 4:
    case 5:
    case 6:
      return value
    default:
      return 0
  }
}

/**
 * Returns the 7 days of the week rotated so that `weekStartsOn` appears first,
 * while preserving each day's canonical 0..6 (`Sun=0..Sat=6`) value.
 */
export function getOrderedWeekdays(weekStartsOn: unknown): OrderedWeekday[] {
  const start = normalizeWeekStartsOn(weekStartsOn)
  return [...CANONICAL_WEEKDAYS.slice(start), ...CANONICAL_WEEKDAYS.slice(0, start)]
}
