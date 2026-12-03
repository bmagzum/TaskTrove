import React from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { fireEvent, waitFor } from "@testing-library/react"
import { render } from "@/test-utils"
import { DEFAULT_USER_SETTINGS } from "@tasktrove/types/defaults"
import type { PartialUserSettings, UserSettings, WeekStartsOn } from "@tasktrove/types/settings"

// Mock next-themes so AppearanceForm renders without NextThemeProvider
vi.mock("next-themes", () => ({
  useTheme: () => ({
    theme: "system",
    setTheme: vi.fn(),
  }),
}))

// Mock toast so we can assert notifications without DOM portals
vi.mock("@/lib/toast", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

const { persistedSettingsRef, writableSettingsAtom, realMergeUpdateSettingsAtom } =
  await vi.hoisted(async () => {
    const { atom } = await import("jotai")
    const { DEFAULT_USER_SETTINGS: defaultSettings } = await import("@tasktrove/types/defaults")
    const { mergeDeep } = await import("@tasktrove/utils")

    const initial: UserSettings = {
      ...defaultSettings,
      uiSettings: { ...defaultSettings.uiSettings, weekStartsOn: 1 },
    }
    const ref: { current: UserSettings } = { current: initial }
    const settingsAtomInstance = atom<UserSettings>(initial)
    // Mirrors the real updateSettingsAtom mergeDeep pipeline in packages/atoms/src/core/settings.ts
    const updateAtomInstance = atom(null, (get, set, partial: PartialUserSettings) => {
      const current = get(settingsAtomInstance)
      const merged = mergeDeep(current, partial)
      ref.current = merged
      set(settingsAtomInstance, merged)
    })
    return {
      persistedSettingsRef: ref,
      writableSettingsAtom: settingsAtomInstance,
      realMergeUpdateSettingsAtom: updateAtomInstance,
    }
  })

vi.mock("@tasktrove/atoms/data/base/atoms", async () => {
  const actual = await vi.importActual<typeof import("@tasktrove/atoms/data/base/atoms")>(
    "@tasktrove/atoms/data/base/atoms",
  )
  return {
    ...actual,
    settingsAtom: writableSettingsAtom,
  }
})

vi.mock("@tasktrove/atoms/core/settings", async () => {
  const actual = await vi.importActual<typeof import("@tasktrove/atoms/core/settings")>(
    "@tasktrove/atoms/core/settings",
  )
  return {
    ...actual,
    updateSettingsAtom: realMergeUpdateSettingsAtom,
  }
})

vi.mock("@tasktrove/atoms/ui/views", async () =>
  vi.importActual<typeof import("@tasktrove/atoms/ui/views")>("@tasktrove/atoms/ui/views"),
)

// Mock Radix Select with a native <select> so option values and labels are directly exercised
vi.mock("@/components/ui/select", () => ({
  Select: ({
    value,
    onValueChange,
    children,
  }: {
    value?: string
    onValueChange?: (val: string) => void
    children: React.ReactNode
  }) => {
    const options: Array<{ value: string; label: string }> = []
    const collectOptions = (node: React.ReactNode) => {
      React.Children.forEach(node, (child) => {
        if (!React.isValidElement<{ value?: string; children?: React.ReactNode }>(child)) return
        if (typeof child.props.value === "string") {
          const label =
            typeof child.props.children === "string" ? child.props.children : child.props.value
          options.push({ value: child.props.value, label })
          return
        }
        if (child.props.children) {
          collectOptions(child.props.children)
        }
      })
    }
    collectOptions(children)

    return (
      <select
        aria-label={
          options.some((o) => o.label.includes("Monday")) ? "First day of the week" : "Color scheme"
        }
        value={value ?? ""}
        onChange={(e) => onValueChange?.(e.target.value)}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    )
  },
  SelectTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SelectValue: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => (
    <option value={value}>{children}</option>
  ),
}))

import { AppearanceForm } from "./appearance-form"

const makeSettings = (weekStartsOn: WeekStartsOn | undefined): UserSettings => ({
  ...DEFAULT_USER_SETTINGS,
  uiSettings: { ...DEFAULT_USER_SETTINGS.uiSettings, weekStartsOn },
})

describe("AppearanceForm first day of the week (weekStartsOn)", () => {
  beforeEach(() => {
    persistedSettingsRef.current = makeSettings(1)
  })

  it("persists weekStartsOn=0 and selects Sunday when switching from Monday (1) to Sunday", async () => {
    const initial = makeSettings(1)
    persistedSettingsRef.current = initial

    const { getByLabelText } = render(<AppearanceForm />, {
      initialAtomValues: [[writableSettingsAtom, initial]],
    })

    const select = getByLabelText("First day of the week")
    expect(select).toHaveValue("1")

    const sundayOption = Array.from(select.querySelectorAll("option")).find((opt) =>
      opt.textContent?.includes("Sunday"),
    )
    expect(sundayOption).toBeDefined()

    fireEvent.change(select, { target: { value: sundayOption?.value ?? "0" } })

    await waitFor(() => {
      expect(persistedSettingsRef.current.uiSettings.weekStartsOn).toBe(0)
    })
    expect(select).toHaveValue("0")
  })

  it("displays Sunday selected when weekStartsOn is already 0", () => {
    const initial = makeSettings(0)
    persistedSettingsRef.current = initial

    const { getByLabelText } = render(<AppearanceForm />, {
      initialAtomValues: [[writableSettingsAtom, initial]],
    })

    const select = getByLabelText("First day of the week")
    expect(select).toHaveValue("0")
    const selectedOption = Array.from(select.querySelectorAll("option")).find(
      (opt) => opt.value === "0",
    )
    expect(selectedOption?.textContent).toContain("Sunday")
  })
})
