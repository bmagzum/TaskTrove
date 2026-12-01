"use client"

import type { ReactNode } from "react"
import { useSetAtom, useAtomValue } from "jotai"
import { Button } from "@/components/ui/button"
import { Plus, FolderPlus, Eye, EyeOff } from "lucide-react"
import { useTranslation } from "@tasktrove/i18n"
import { TaskFilterControls } from "./task-filter-controls"
import { TaskFilterBadges } from "./task-filter-badges"
import { TaskSearchInput } from "./task-search-input"
import { TaskSortControls } from "./task-sort-controls"
import { TaskGroupControls } from "./task-group-controls"
import {
  openQuickAddAtom,
  openSectionDialogAtom,
  currentRouteContextAtom,
} from "@tasktrove/atoms/ui/navigation"
import {
  currentViewAtom,
  currentViewStateAtom,
  setViewOptionsAtom,
} from "@tasktrove/atoms/ui/views"
import { selectedTasksAtom } from "@tasktrove/atoms/ui/selection"
import { isValidProjectId } from "@/lib/utils/routing"
import { createProjectId } from "@tasktrove/types/id"
import { cn } from "@/lib/utils"

export type ProjectViewToolbarExtraActions =
  | ReactNode
  | {
      left?: ReactNode
      right?: ReactNode
    }

export interface ProjectViewToolbarProps {
  className?: string
  extraActions?: ProjectViewToolbarExtraActions
}

const isExtraActionsConfig = (
  value: ProjectViewToolbarExtraActions | undefined,
): value is { left?: ReactNode; right?: ReactNode } => {
  return Boolean(value && typeof value === "object" && ("left" in value || "right" in value))
}

/**
 * Unified toolbar component for project views containing filter controls, search input, add section button, and add task button.
 * Used across different view types (kanban, project sections, etc.) for consistent UI.
 */
export function ProjectViewToolbar({ className, extraActions }: ProjectViewToolbarProps) {
  const { t } = useTranslation("task")
  const openQuickAddAction = useSetAtom(openQuickAddAtom)
  const openSectionDialog = useSetAtom(openSectionDialogAtom)
  const routeContext = useAtomValue(currentRouteContextAtom)
  const currentView = useAtomValue(currentViewAtom)
  const currentViewState = useAtomValue(currentViewStateAtom)
  const setViewOptions = useSetAtom(setViewOptionsAtom)
  const selectedTaskIds = useAtomValue(selectedTasksAtom)

  const isCalendarMode = currentView === "calendar" || currentViewState.viewMode === "calendar"
  const isCompletedView = currentView === "completed"
  const showCompleted = currentViewState.showCompleted
  const completedToggleLabel = showCompleted
    ? t("actions.hideCompleted", "Hide Completed")
    : t("actions.showCompleted", "Show Completed")

  const isProjectContext =
    routeContext.routeType === "project" && isValidProjectId(routeContext.viewId)
  const projectId = isProjectContext ? createProjectId(routeContext.viewId) : undefined
  const hasSelection = selectedTaskIds.length > 0
  const leftExtraActions = isExtraActionsConfig(extraActions) ? extraActions.left : extraActions
  const rightExtraActions = isExtraActionsConfig(extraActions) ? extraActions.right : null

  const handleAddSection = () => {
    if (projectId) {
      openSectionDialog({ projectId })
    }
  }

  return (
    <div className={cn("my-2 sticky z-10", hasSelection ? "top-14 pt-0" : "top-0", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <TaskFilterControls />
          {!isCalendarMode && <TaskSortControls />}
          {!isCalendarMode && <TaskGroupControls />}
          {!isCompletedView && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 w-9 p-0 cursor-pointer"
              aria-label={completedToggleLabel}
              aria-pressed={showCompleted}
              title={completedToggleLabel}
              onClick={() => setViewOptions({ showCompleted: !showCompleted })}
            >
              {showCompleted ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </Button>
          )}
          <TaskSearchInput />
        </div>
        <div className="flex items-center gap-2 shrink-0 mr-2">
          {isProjectContext && (
            <Button
              onClick={handleAddSection}
              variant="outline"
              size="sm"
              className="shadow-sm shrink-0"
            >
              <FolderPlus className="h-4 w-4 mr-1.5" />
              {t("actions.addSection", "Add Section")}
            </Button>
          )}
          {leftExtraActions}
          <Button
            onClick={() => openQuickAddAction()}
            variant="default"
            size="sm"
            className="shadow-sm shrink-0"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            {t("actions.addTask", "Add Task")}
          </Button>
          {rightExtraActions}
        </div>
      </div>
      <TaskFilterBadges />
    </div>
  )
}
