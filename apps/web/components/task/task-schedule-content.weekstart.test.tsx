import React from "react"
import { describe, it, expect, vi } from "vitest"
import { render } from "@/test-utils"
import { fireEvent, waitFor } from "@testing-library/react"
import { atom, useAtomValue } from "jotai"
import { tasksAtom } from "@tasktrove/atoms/data/base/atoms"
import { quickAddTaskAtom } from "@tasktrove/atoms/ui/dialogs"
import { DEFAULT_USER_SETTINGS } from "@tasktrove/types/defaults"
import type { UserSettings, WeekStartsOn } from "@tasktrove/types/settings"

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: vi.fn(() => false),
}))

vi.mock("@tasktrove/atoms/ui/dialogs", async () =>
  vi.importActual<typeof import("@tasktrove/atoms/ui/dialogs")>("@tasktrove/atoms/ui/dialogs"),
)

import { TaskScheduleContent } from "./task-schedule-content"

const writableSettingsAtom = atom<UserSettings>({
  ...DEFAULT_USER_SETTINGS,
  uiSettings: { ...DEFAULT_USER_SETTINGS.uiSettings, weekStartsOn: 1 },
})

vi.mock("@tasktrove/atoms/data/base/atoms", async () => {
  const actual = await vi.importActual<typeof import("@tasktrove/atoms/data/base/atoms")>(
    "@tasktrove/atoms/data/base/atoms",
  )
  return {
    ...actual,
    get settingsAtom() {
      return writableSettingsAtom
    },
  }
})

function QuickAddRecurringObserver() {
  const quickAddTask = useAtomValue(quickAddTaskAtom)
  return <div data-testid="saved-recurring">{quickAddTask.recurring ?? ""}</div>
}

const makeSettingsWithWeekStart = (weekStartsOn: WeekStartsOn) => ({
  ...DEFAULT_USER_SETTINGS,
  uiSettings: { ...DEFAULT_USER_SETTINGS.uiSettings, weekStartsOn },
})

const WEEKDAY_PILL_REGEX = /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/

describe("TaskScheduleContent respects weekStartsOn", () => {
  it("renders calendar starting on Monday when weekStartsOn=1", async () => {
    const { container, getByRole } = render(<TaskScheduleContent onClose={() => {}} />, {
      initialAtomValues: [
        [tasksAtom, []],
        [quickAddTaskAtom, {}],
      ],
    })

    getByRole("button", { name: /Date/ }).click()
    await waitFor(() => {
      expect(container.querySelectorAll(".rdp-weekday").length).toBeGreaterThan(0)
    })

    const weekdayHeaders = Array.from(container.querySelectorAll(".rdp-weekday")).map(
      (node) => node.textContent,
    )

    expect(weekdayHeaders[0]?.toLowerCase()?.startsWith("mo")).toBe(true)
  })

  it("renders Weekly weekday buttons Mon..Sun when weekStartsOn=1 and saves canonical BYDAY values", async () => {
    const { getByRole, getByTestId, getAllByRole } = render(
      <>
        <TaskScheduleContent onClose={() => {}} defaultTab="recurring" />
        <QuickAddRecurringObserver />
      </>,
      {
        initialAtomValues: [
          [tasksAtom, []],
          [quickAddTaskAtom, { recurring: "RRULE:FREQ=WEEKLY" }],
          [writableSettingsAtom, makeSettingsWithWeekStart(1)],
        ],
      },
    )

    const weekdayButtons = getAllByRole("button").filter((btn) =>
      WEEKDAY_PILL_REGEX.test(btn.textContent?.trim() ?? ""),
    )
    expect(weekdayButtons.map((btn) => btn.textContent?.trim())).toEqual([
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
      "Sun",
    ])

    // Clicking Mon (first visual button) must still save canonical MO, not SU
    fireEvent.click(getByRole("button", { name: "Mon" }))
    fireEvent.click(getByRole("button", { name: "Apply" }))
    await waitFor(() => {
      expect(getByTestId("saved-recurring").textContent).toBe("RRULE:FREQ=WEEKLY;BYDAY=MO")
    })

    // Switching selection to Sun (last visual button) must save canonical SU, not SA
    fireEvent.click(getByRole("button", { name: "Mon" }))
    fireEvent.click(getByRole("button", { name: "Sun" }))
    fireEvent.click(getByRole("button", { name: "Apply" }))
    await waitFor(() => {
      expect(getByTestId("saved-recurring").textContent).toBe("RRULE:FREQ=WEEKLY;BYDAY=SU")
    })
  })

  it("preserves Weekdays and Weekends presets under weekStartsOn=1", async () => {
    const { getByRole, getByTestId } = render(
      <>
        <TaskScheduleContent onClose={() => {}} defaultTab="recurring" />
        <QuickAddRecurringObserver />
      </>,
      {
        initialAtomValues: [
          [tasksAtom, []],
          [quickAddTaskAtom, { recurring: "RRULE:FREQ=WEEKLY" }],
          [writableSettingsAtom, makeSettingsWithWeekStart(1)],
        ],
      },
    )

    fireEvent.click(getByRole("button", { name: "Weekdays" }))
    fireEvent.click(getByRole("button", { name: "Apply" }))
    await waitFor(() => {
      expect(getByTestId("saved-recurring").textContent).toBe(
        "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
      )
    })

    fireEvent.click(getByRole("button", { name: "Weekends" }))
    fireEvent.click(getByRole("button", { name: "Apply" }))
    await waitFor(() => {
      expect(getByTestId("saved-recurring").textContent).toBe("RRULE:FREQ=WEEKLY;BYDAY=SU,SA")
    })
  })

  it("renders Weekly weekday buttons Sun..Sat when weekStartsOn=0", async () => {
    const { getByRole, getByTestId, getAllByRole } = render(
      <>
        <TaskScheduleContent onClose={() => {}} defaultTab="recurring" />
        <QuickAddRecurringObserver />
      </>,
      {
        initialAtomValues: [
          [tasksAtom, []],
          [quickAddTaskAtom, { recurring: "RRULE:FREQ=WEEKLY" }],
          [writableSettingsAtom, makeSettingsWithWeekStart(0)],
        ],
      },
    )

    const weekdayButtons = getAllByRole("button").filter((btn) =>
      WEEKDAY_PILL_REGEX.test(btn.textContent?.trim() ?? ""),
    )
    expect(weekdayButtons.map((btn) => btn.textContent?.trim())).toEqual([
      "Sun",
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
    ])

    fireEvent.click(getByRole("button", { name: "Mon" }))
    fireEvent.click(getByRole("button", { name: "Apply" }))
    await waitFor(() => {
      expect(getByTestId("saved-recurring").textContent).toBe("RRULE:FREQ=WEEKLY;BYDAY=MO")
    })
  })

  it("renders calendar starting on Sunday when weekStartsOn=0", async () => {
    const { container, getByRole } = render(<TaskScheduleContent onClose={() => {}} />, {
      initialAtomValues: [
        [tasksAtom, []],
        [quickAddTaskAtom, {}],
        [writableSettingsAtom, makeSettingsWithWeekStart(0)],
      ],
    })

    fireEvent.click(getByRole("button", { name: /Date/ }))
    await waitFor(() => {
      expect(container.querySelectorAll(".rdp-weekday").length).toBeGreaterThan(0)
    })

    const weekdayHeaders = Array.from(container.querySelectorAll(".rdp-weekday")).map(
      (node) => node.textContent,
    )
    expect(weekdayHeaders[0]?.toLowerCase()?.startsWith("su")).toBe(true)
  })
})
