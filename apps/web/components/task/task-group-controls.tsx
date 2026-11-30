"use client"

import { useMemo } from "react"
import { useAtomValue, useSetAtom } from "jotai"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Layers } from "lucide-react"
import { useTranslation } from "@tasktrove/i18n"
import {
  currentViewStateAtom,
  getViewStateAtom,
  setViewOptionsAtom,
  updateViewStateAtom,
} from "@tasktrove/atoms/ui/views"
import type { TaskGroupBy } from "@tasktrove/types/core"
import type { ViewId } from "@tasktrove/types/id"
import { cn } from "@/lib/utils"

interface TaskGroupControlsProps {
  className?: string
  viewId?: ViewId
}

const GROUP_OPTIONS: Array<{ value: TaskGroupBy; labelKey: string; fallback: string }> = [
  { value: "none", labelKey: "viewOptions.group.options.none", fallback: "None" },
  { value: "project", labelKey: "viewOptions.group.options.project", fallback: "Project" },
  { value: "priority", labelKey: "viewOptions.group.options.priority", fallback: "Priority" },
  { value: "dueDate", labelKey: "viewOptions.group.options.dueDate", fallback: "Due Date" },
  { value: "label", labelKey: "viewOptions.group.options.label", fallback: "Label" },
]

/**
 * Grouping controls rendered next to TaskSortControls in the list toolbar.
 * Matches TaskSortControls styling with an active indicator dot when grouped.
 */
export function TaskGroupControls({ className, viewId }: TaskGroupControlsProps) {
  const { t } = useTranslation("layout")
  const viewStateAtom = useMemo(
    () => (viewId ? getViewStateAtom(viewId) : currentViewStateAtom),
    [viewId],
  )
  const viewState = useAtomValue(viewStateAtom)
  const setViewOptions = useSetAtom(setViewOptionsAtom)
  const updateViewState = useSetAtom(updateViewStateAtom)

  const groupBy: TaskGroupBy = viewState.groupBy ?? "none"
  const hasCustomGroup = groupBy !== "none"

  const handleGroupChange = (value: string) => {
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- Radix RadioGroup returns string from GROUP_OPTIONS
    const nextGroupBy = value as TaskGroupBy
    if (viewId) {
      updateViewState({ viewId, updates: { groupBy: nextGroupBy } })
      return
    }
    setViewOptions({ groupBy: nextGroupBy })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={cn("relative h-9 w-9 p-0 cursor-pointer", className)}
          aria-label={t("viewOptions.group.label", { defaultValue: "Group By" })}
          title={t("viewOptions.group.label", { defaultValue: "Group By" })}
        >
          <Layers className="h-4 w-4" />
          {hasCustomGroup && (
            <span
              className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-foreground"
              data-testid="group-indicator-dot"
            />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <div className="flex items-center justify-between px-2 py-1.5">
          <DropdownMenuLabel className="p-0">
            {t("viewOptions.group.label", { defaultValue: "Group By" })}
          </DropdownMenuLabel>
          <DropdownMenuItem
            className="h-auto px-2 py-1 text-xs underline-offset-2 hover:underline focus:bg-transparent cursor-pointer"
            onClick={() => handleGroupChange("none")}
          >
            {t("viewOptions.group.reset", { defaultValue: "Reset" })}
          </DropdownMenuItem>
        </div>
        <DropdownMenuRadioGroup value={groupBy} onValueChange={handleGroupChange}>
          {GROUP_OPTIONS.map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              className="cursor-pointer"
            >
              {t(option.labelKey, { defaultValue: option.fallback })}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
