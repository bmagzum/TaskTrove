"use client"

import React, { useEffect, useState } from "react"
import { atom, useSetAtom, useAtomValue } from "jotai"
import { useContextMenuVisibility } from "@/hooks/use-context-menu-visibility"
import { TaskCheckbox } from "@/components/ui/custom/task-checkbox"
import { Badge } from "@/components/ui/badge"
import { LinkifiedText } from "@/components/ui/custom/linkified-text"
import { LinkifiedEditableDiv } from "@/components/ui/custom/linkified-editable-div"
import { MarkdownEditableDiv } from "@/components/ui/custom/markdown-editable-div"
import { MaterialCard } from "@/components/ui/custom/material-card"
import { TimeEstimationPopover } from "./time-estimation-popover"
import { LabelManagementPopover } from "./label-management-popover"
import { TruncatedMetadataText } from "./truncated-metadata-text"
import {
  MessageSquare,
  Flag,
  CheckSquare,
  Folder,
  Tag,
  ClockFading,
  Play,
  Pause,
  Square,
  GripVertical,
  X,
} from "lucide-react"
import { cn, getContrastColor } from "@/lib/utils"
import { formatTime, getEffectiveEstimation } from "@/lib/utils/time-estimation"
import { getPriorityColor, getPriorityTextColor } from "@/lib/color-utils"
import { isPro } from "@/lib/utils/env"
import { TaskSchedulePopover } from "./task-schedule-popover"
import { TaskScheduleTrigger } from "./task-schedule-trigger"
import { CommentManagementPopover } from "./comment-management-popover"
import { SubtaskPopover } from "./subtask-popover"
import { PriorityPopover } from "./priority-popover"
import { ProjectPopover } from "./project-popover"
import { TaskActionsMenu } from "./task-actions-menu"
import { AssigneeManagementPopover } from "@/components/task/assignee-management-popover"
import { AssigneeBadges } from "@/components/task/assignee-badges"
import { deleteTaskAtom, updateTaskAtom, toggleTaskAtom } from "@tasktrove/atoms/core/tasks"
import { tasksAtom, labelsAtom, projectsAtom, settingsAtom } from "@tasktrove/atoms/data/base/atoms"
import { DEFAULT_COLOR_PALETTE } from "@tasktrove/constants"
import {
  pomodoroTimerAtom,
  pausePomodoroAtom,
  resumePomodoroAtom,
  resetPomodoroAtom,
  type PomodoroTimerState,
} from "@tasktrove/atoms/ui/pomodoro"
import {
  toggleTaskSelectionAtom,
  hoveredTaskIdAtom,
  taskByIdAtom,
  isTaskSelectedAtom,
  isTaskHoveredAtom,
  isTaskCheckedAtom,
} from "@tasktrove/atoms/ui/selection"
import { addCommentAtom } from "@tasktrove/atoms/core/tasks"
import { toast } from "@/lib/toast"
import {
  buildTimerTaskUpdate,
  clampMinLogMinutes,
  formatDurationSummary,
  formatLoggedDuration,
  getTaskLoggedSeconds,
  timerMinLogMinutesAtom,
} from "@/lib/utils/timer-session-logger"
import { addLabelAndWaitForRealIdAtom, labelsFromIdsAtom } from "@tasktrove/atoms/core/labels"
import {
  quickAddTaskAtom,
  updateQuickAddTaskAtom,
  showQuickAddAtom,
} from "@tasktrove/atoms/ui/dialogs"
import { toggleTaskPanelWithViewStateAtom } from "@tasktrove/atoms/ui/views"
import type { Task, Subtask } from "@tasktrove/types/core"
import type { TaskPriority } from "@tasktrove/types/constants"
import type { CreateTaskRequest } from "@tasktrove/types/api-requests"
import type { TaskId, LabelId } from "@tasktrove/types/id"
import { INBOX_PROJECT_ID } from "@tasktrove/types/constants"
import { createTaskId } from "@tasktrove/types/id"
import { TimeEstimationPicker } from "../ui/custom/time-estimation-picker"
import { useTranslation } from "@tasktrove/i18n"
import { useTaskMetadataFlash } from "@/hooks/use-flash-on-change"
import { useTaskMultiSelectClick } from "@/hooks/use-task-multi-select"
import { DeleteConfirmDialog } from "@/components/dialogs/delete-confirm-dialog"
// Responsive width for metadata columns to ensure consistent alignment
const METADATA_COLUMN_WIDTH = "w-auto sm:w-20 md:w-24"
const EMPTY_TASKS_ATOM = atom<readonly Task[]>([])

// Helper component for time estimation & logged time indicator button
const TimeEstimationTrigger = React.memo(function TimeEstimationTrigger({
  task,
  compact = false,
  className,
}: {
  task: Task
  compact?: boolean
  className?: string
}) {
  const pomodoro = useAtomValue(pomodoroTimerAtom)
  const [liveNow, setLiveNow] = useState(() => Date.now())

  const isLoggableMode = pomodoro.sessionType === "work" || pomodoro.sessionType === "stopwatch"
  const isActiveTimer =
    pomodoro.taskId === task.id &&
    isLoggableMode &&
    (pomodoro.isRunning || pomodoro.elapsedTime > 0)

  useEffect(() => {
    if (!isActiveTimer || !pomodoro.isRunning) return
    setLiveNow(Date.now())
    const interval = window.setInterval(() => setLiveNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [isActiveTimer, pomodoro.isRunning])

  const liveElapsedSeconds = isActiveTimer
    ? (pomodoro.isRunning && pomodoro.startTime
        ? pomodoro.elapsedTime + Math.max(0, liveNow - pomodoro.startTime)
        : pomodoro.elapsedTime) / 1000
    : 0

  const allTasks = useAtomValue(task.recurring ? tasksAtom : EMPTY_TASKS_ATOM)
  const { estimation, ownEstimation, subtasksEstimation } = getEffectiveEstimation(task)
  const totalLoggedSeconds = getTaskLoggedSeconds(task, allTasks) + liveElapsedSeconds
  const hasEstimate = estimation > 0
  const hasLogged = totalLoggedSeconds > 0 || isActiveTimer
  const hasDisplay = hasEstimate || hasLogged
  const isPurelyFromSubtasks = ownEstimation === 0 && subtasksEstimation > 0

  const estimateBreakdown =
    subtasksEstimation > 0
      ? ownEstimation > 0
        ? ` (${formatDurationSummary(ownEstimation)} task + ${formatDurationSummary(subtasksEstimation)} subtasks)`
        : " (from subtasks)"
      : ""

  const displayLabel =
    hasLogged && hasEstimate
      ? `${formatDurationSummary(totalLoggedSeconds)} / ${formatDurationSummary(estimation)}`
      : hasLogged
        ? formatDurationSummary(totalLoggedSeconds)
        : formatTime(estimation)

  return (
    <span
      className={cn(
        "flex items-center gap-1 cursor-pointer hover:bg-accent transition-colors rounded px-0.5",
        isActiveTimer
          ? "text-primary"
          : hasDisplay
            ? "hover:opacity-100 text-foreground"
            : "text-muted-foreground hover:text-foreground opacity-70 hover:opacity-100",
        className,
      )}
      title={
        hasLogged && hasEstimate
          ? `Logged ${formatDurationSummary(totalLoggedSeconds)} of ${formatDurationSummary(estimation)} estimated${estimateBreakdown}`
          : hasLogged
            ? `Logged ${formatDurationSummary(totalLoggedSeconds)}`
            : hasEstimate
              ? `Estimated ${formatTime(estimation)}${estimateBreakdown}`
              : "Set time estimate"
      }
    >
      <ClockFading className={cn(compact ? "h-2.5 w-2.5" : "h-3 w-3")} />
      {hasDisplay && (
        <span
          className={cn(
            compact ? "text-[11px]" : "text-xs",
            "font-medium leading-none whitespace-nowrap",
            !hasLogged && isPurelyFromSubtasks && "border-b border-dotted border-current",
          )}
        >
          {displayLabel}
        </span>
      )}
    </span>
  )
})

// Helper function to check if unified Pomodoro/Focus timer trigger should be shown for a task
function shouldShowFocusTimer(taskId: TaskId, pomodoro: PomodoroTimerState) {
  const isLoggableMode = pomodoro.sessionType === "work" || pomodoro.sessionType === "stopwatch"
  const hasActiveSession = isLoggableMode && (pomodoro.isRunning || pomodoro.elapsedTime > 0)
  return !hasActiveSession || !pomodoro.taskId || pomodoro.taskId === taskId
}

// Unified focus timer trigger button connected to pomodoroTimerAtom & task.timeLogs
const FocusTimerTrigger = React.memo(function FocusTimerTrigger({
  task,
  className,
}: {
  task: Task
  className?: string
}) {
  const { t } = useTranslation("task")

  const pomodoro = useAtomValue(pomodoroTimerAtom)
  const setPomodoro = useSetAtom(pomodoroTimerAtom)
  const pausePomodoro = useSetAtom(pausePomodoroAtom)
  const resumePomodoro = useSetAtom(resumePomodoroAtom)
  const resetPomodoro = useSetAtom(resetPomodoroAtom)
  const updateTask = useSetAtom(updateTaskAtom)
  const settings = useAtomValue(settingsAtom)
  const use24HourTime = Boolean(settings.uiSettings.use24HourTime)
  const storedMinMinutes = useAtomValue(timerMinLogMinutesAtom)
  const minMinutes = clampMinLogMinutes(storedMinMinutes)

  const isLoggableMode = pomodoro.sessionType === "work" || pomodoro.sessionType === "stopwatch"
  const isThisTaskActive =
    pomodoro.taskId === task.id &&
    isLoggableMode &&
    (pomodoro.isRunning || pomodoro.elapsedTime > 0)
  const isThisTaskRunning = isThisTaskActive && pomodoro.isRunning
  const isThisTaskPaused = isThisTaskActive && !pomodoro.isRunning && pomodoro.elapsedTime > 0

  const handleStartClick = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const targetMode = pomodoro.sessionType === "stopwatch" ? "stopwatch" : "work"
    setPomodoro({
      ...pomodoro,
      sessionType: targetMode,
      isRunning: true,
      startTime: Date.now(),
      elapsedTime: 0,
      elapsedByMode: {
        ...pomodoro.elapsedByMode,
        [targetMode]: 0,
      },
      taskId: task.id,
      taskTitle: task.title,
    })
  }

  const handlePauseResumeClick = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()

    if (isThisTaskRunning) {
      pausePomodoro()
    } else if (isThisTaskPaused) {
      resumePomodoro()
    }
  }

  const handleStopClick = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()

    const elapsedMs =
      pomodoro.isRunning && pomodoro.startTime
        ? pomodoro.elapsedTime + Math.max(0, Date.now() - pomodoro.startTime)
        : pomodoro.elapsedTime
    const endedAt = new Date()
    const startedAt = new Date(endedAt.getTime() - Math.max(0, elapsedMs))
    const isStopwatch = pomodoro.sessionType === "stopwatch"

    const result = buildTimerTaskUpdate({
      task,
      startedAt,
      endedAt,
      durationSeconds: elapsedMs / 1000,
      minMinutes,
      source: isStopwatch ? "stopwatch" : "pomodoro",
      use24HourTime,
    })

    if (result.skipped) {
      toast.info(`Session under ${result.minMinutes} min minimum — not logged to Calendar`)
    } else {
      void updateTask({ updateRequest: result.updateRequest })
      const modeLabel = isStopwatch ? "Timer" : "Pomodoro"
      toast.success(
        `Logged ${formatLoggedDuration(result.loggedSeconds)} ${modeLabel} (${result.timeSpanLabel})`,
      )
    }

    resetPomodoro()
  }

  if (!shouldShowFocusTimer(task.id, pomodoro)) {
    return null
  }

  if (!isThisTaskActive) {
    return (
      <span
        onClick={handleStartClick}
        className={cn(
          "flex items-center gap-1 cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent transition-colors opacity-70 hover:opacity-100",
          className,
        )}
        title={t("focusTimer.start", "Start focus timer")}
      >
        <Play className="h-3 w-3" />
      </span>
    )
  }

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <span
        onClick={handlePauseResumeClick}
        className="cursor-pointer text-primary hover:bg-accent transition-colors"
        title={
          isThisTaskRunning
            ? t("focusTimer.pause", "Pause timer")
            : t("focusTimer.resume", "Resume timer")
        }
      >
        {isThisTaskRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
      </span>
      <span
        onClick={handleStopClick}
        className="cursor-pointer hover:bg-accent transition-colors text-red-500"
        title={t("focusTimer.stopAndLog", "Stop & Log to Calendar")}
      >
        <Square className="h-3 w-3" />
      </span>
    </div>
  )
})

interface TaskItemProps {
  taskId: TaskId
  className?: string
  showProjectBadge?: boolean
  variant?: "default" | "compact" | "minimal" | "kanban" | "narrow" | "calendar" | "subtask"
  compactTitleEditable?: boolean
  actions?: {
    menu?: "visible" | "context" | "none"
    deleteButton?: boolean
  }
  // Subtask-specific props
  parentTask?: Task | CreateTaskRequest // Parent task for subtask operations - can be CreateTaskRequest in quick-add
  // Range selection props
  sortedTaskIds?: TaskId[] // Array of task IDs in display order for range selection
}

const nullQuickAddTaskAtom = atom<null>(null)

export const TaskItem = React.memo(function TaskItem({
  taskId,
  className,
  showProjectBadge = true,
  variant = "default",
  compactTitleEditable = false,
  actions,
  // Subtask-specific props
  parentTask,
  sortedTaskIds,
}: TaskItemProps) {
  // Translation setup
  const { t } = useTranslation("task")

  const [isHovered, setIsHovered] = useState(false)
  // Compact variant specific state
  const [labelsExpanded, setLabelsExpanded] = useState(false)
  const [isDescriptionEditing, setIsDescriptionEditing] = useState(false)
  const [isDefaultDescriptionEditing, setIsDefaultDescriptionEditing] = useState(false)
  const [isTitleEditing, setIsTitleEditing] = useState(false)
  // Subtask estimation picker state
  const [showEstimationPicker, setShowEstimationPicker] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  // Get task data from scoped per-task atoms - MUST be called before any conditional returns
  const taskFromStore = useAtomValue(taskByIdAtom(taskId))
  const isSelected = useAtomValue(isTaskSelectedAtom(taskId))
  const isInSelection = useAtomValue(isTaskCheckedAtom(taskId))
  const isHoveredAtom = useAtomValue(isTaskHoveredAtom(taskId))
  const allLabels = useAtomValue(labelsAtom)
  const getLabelsFromIds = useAtomValue(labelsFromIdsAtom)
  const allProjects = useAtomValue(projectsAtom)
  const settings = useAtomValue(settingsAtom)

  // Atom actions
  const toggleTask = useSetAtom(toggleTaskAtom)
  const deleteTask = useSetAtom(deleteTaskAtom)
  const updateTask = useSetAtom(updateTaskAtom)
  const addComment = useSetAtom(addCommentAtom)
  const toggleTaskPanel = useSetAtom(toggleTaskPanelWithViewStateAtom)
  const toggleTaskSelection = useSetAtom(toggleTaskSelectionAtom)
  const setHoveredTaskId = useSetAtom(hoveredTaskIdAtom)
  const handleMultiSelectClick = useTaskMultiSelectClick()
  const addLabelAndWaitForRealId = useSetAtom(addLabelAndWaitForRealIdAtom)

  // Quick-add atoms for subtask handling in new tasks (only subscribe when variant === "subtask")
  const quickAddTask = useAtomValue(variant === "subtask" ? quickAddTaskAtom : nullQuickAddTaskAtom)
  const updateQuickAddTask = useSetAtom(updateQuickAddTaskAtom)
  const setShowQuickAdd = useSetAtom(showQuickAddAtom)

  // Find the task after getting all atoms
  let task = taskFromStore

  // Special handling for subtasks - if not found in main tasks atom but variant is subtask
  if (!task && variant === "subtask") {
    // Get parent task from either prop or quick-add atom
    const parent = parentTask || quickAddTask
    const subtask = parent?.subtasks?.find((s) => String(s.id) === String(taskId))
    if (subtask) {
      // Convert Subtask to Task-like object for rendering
      task = {
        id: createTaskId(String(subtask.id)), // Convert SubtaskId to TaskId for rendering
        title: subtask.title,
        completed: subtask.completed,
        description: "",
        priority: 4 satisfies TaskPriority,
        dueDate: undefined,
        projectId: INBOX_PROJECT_ID,
        labels: [],
        subtasks: [],
        comments: [],
        createdAt: new Date(),
        recurringMode: "dueDate",
        estimation: subtask.estimation, // Include estimation from subtask
      }
    }
  }

  // Derived state from atoms
  const shouldShowHoverHighlight = isHoveredAtom && !(isSelected || isInSelection)

  // Context menu visibility with flicker prevention
  const { isMenuOpen: actionsMenuOpen, handleMenuOpenChange: handleActionsMenuChange } =
    useContextMenuVisibility(isHovered, isSelected)

  // Flash metadata badges when values change
  const getFlashClass = useTaskMetadataFlash(task)

  // Early return if task not found - AFTER all hooks are called
  if (!task) {
    console.warn(`TaskItem: Task with id ${taskId} not found`)
    return null
  }

  const handleTaskMouseEnter = () => {
    setIsHovered(true)
    setHoveredTaskId(task.id)
  }

  const handleTaskMouseLeave = () => {
    setIsHovered(false)
    setHoveredTaskId(null)
  }

  // Get project information for this task
  const getTaskProject = () => {
    if (!task.projectId || !allProjects.length) return null
    return allProjects.find((project) => project.id === task.projectId) || null
  }

  const taskProject = getTaskProject()
  const isArchived = Boolean(task.archived)
  const isCompleted = task.completed
  const menuMode =
    actions?.menu ??
    (variant === "minimal" ? "context" : variant === "calendar" ? "none" : "visible")
  const shouldShowActionsMenu = menuMode !== "none"
  const shouldShowDeleteButton = actions?.deleteButton ?? variant === "minimal"

  const handleArchiveToggle = (archived: boolean) => {
    updateTask({ updateRequest: { id: task.id, archived } })
  }

  // Helper function to update subtasks in the appropriate context (existing task vs quick-add)
  const updateSubtasks = (updatedSubtasks: Subtask[]) => {
    if (parentTask && "id" in parentTask) {
      // Existing task - update global state
      updateTask({ updateRequest: { id: parentTask.id, subtasks: updatedSubtasks } })
    } else {
      // Quick-add context - update quick-add atom
      updateQuickAddTask({ updateRequest: { subtasks: updatedSubtasks } })
    }
  }

  // Subtask handlers for isSubTask={true}
  const handleSubtaskToggle = () => {
    if (variant !== "subtask") return

    const parent = parentTask || quickAddTask
    if (!parent?.subtasks) return

    const updatedSubtasks = parent.subtasks.map((subtask) =>
      String(subtask.id) === String(task.id)
        ? { ...subtask, completed: !subtask.completed }
        : subtask,
    )

    updateSubtasks(updatedSubtasks)
  }

  const handleSubtaskDelete = () => {
    if (variant !== "subtask") return

    const parent = parentTask || quickAddTask
    if (!parent?.subtasks) return

    const updatedSubtasks = parent.subtasks.filter(
      (subtask) => String(subtask.id) !== String(task.id),
    )

    updateSubtasks(updatedSubtasks)
  }

  const handleSubtaskTitleUpdate = (newTitle: string) => {
    if (variant !== "subtask") return

    const parent = parentTask || quickAddTask
    if (!parent?.subtasks) return

    const updatedSubtasks = parent.subtasks.map((subtask) =>
      String(subtask.id) === String(task.id) ? { ...subtask, title: newTitle.trim() } : subtask,
    )

    updateSubtasks(updatedSubtasks)
  }

  const handleSubtaskEstimationUpdate = (estimation: number | null) => {
    if (variant !== "subtask") return

    const parent = parentTask || quickAddTask
    if (!parent?.subtasks) return

    const updatedSubtasks = parent.subtasks.map((subtask) =>
      String(subtask.id) === String(task.id)
        ? { ...subtask, estimation: estimation && estimation > 0 ? estimation : undefined }
        : subtask,
    )

    updateSubtasks(updatedSubtasks)
  }

  const handleEstimationMenuClick = () => {
    setShowEstimationPicker(true)
  }

  const handleConvertToTask = () => {
    if (variant !== "subtask") return

    // For subtasks, we need the parent task
    const parent = parentTask
    if (!parent) return

    // Only use parent task data if it's a real Task (not CreateTaskRequest)
    const realParentTask = "id" in parent ? parent : undefined

    // Update the quick add task atom with subtask conversion data
    const convertData: CreateTaskRequest = {
      title: task.title,
      priority: realParentTask?.priority,
      dueDate: realParentTask?.dueDate,
      dueTime: realParentTask?.dueTime,
      projectId: realParentTask?.projectId,
      labels: realParentTask?.labels ? [...realParentTask.labels] : [],
      recurring: realParentTask?.recurring,
      estimation: task.estimation, // Use subtask's estimation
    }

    updateQuickAddTask({ updateRequest: convertData })
    setShowQuickAdd(true)
  }

  const shouldShowPriority = variant === "compact" && task.priority < 4

  const handleTaskClick = (e: React.MouseEvent) => {
    // Don't trigger if clicking on buttons or interactive elements
    const target = e.target
    if (!(target instanceof HTMLElement)) {
      return
    }

    const currentTarget = e.currentTarget
    const roleButtonAncestor = target.closest('[role="button"]')
    const isInternalRoleButton = Boolean(
      roleButtonAncestor &&
        currentTarget.contains(roleButtonAncestor) &&
        roleButtonAncestor !== currentTarget,
    )

    const dialogAncestor = target.closest('[role="dialog"]')
    const popoverTrigger = target.closest('[data-slot="popover-trigger"]')

    if (
      target.closest("button") ||
      target.closest("[data-action]") ||
      isInternalRoleButton ||
      target.closest("input") ||
      target.closest("select") ||
      target.closest("textarea") ||
      // popover elements (allow minimal rows inside popovers)
      (variant !== "minimal" && dialogAncestor) ||
      popoverTrigger
    ) {
      return
    }

    if (variant === "minimal") {
      toggleTaskPanel(task)
      return
    }

    if (handleMultiSelectClick({ taskId, sortedTaskIds, event: e })) {
      return
    }

    // Regular click - open task panel
    toggleTaskPanel(task)
  }

  const handleAddLabel = async (labelName?: string) => {
    if (labelName) {
      // Check if label exists in the system
      const existingLabel = allLabels.find(
        (label) => label.name.toLowerCase() === labelName.toLowerCase(),
      )

      let labelId: LabelId | undefined
      if (!existingLabel) {
        // Create new label with a default color
        const randomColor =
          DEFAULT_COLOR_PALETTE[Math.floor(Math.random() * DEFAULT_COLOR_PALETTE.length)]

        // Wait for the real label ID from the server
        labelId = await addLabelAndWaitForRealId({
          name: labelName,
          color: randomColor,
        })
      } else {
        labelId = existingLabel.id
      }

      // Guard against undefined labelId
      if (!labelId) return

      // Add label ID to task if not already present
      if (!task.labels.includes(labelId)) {
        const updatedLabels = [...task.labels, labelId]
        updateTask({ updateRequest: { id: task.id, labels: updatedLabels } })
      }
    }
  }

  const handleRemoveLabel = (labelIdToRemove: LabelId) => {
    const updatedLabels = task.labels.filter((labelId: LabelId) => labelId !== labelIdToRemove)
    updateTask({ updateRequest: { id: task.id, labels: updatedLabels } })
  }

  const handleTaskContextMenu = (event: React.MouseEvent) => {
    if (!shouldShowActionsMenu) return
    if (isTitleEditing || isDescriptionEditing || isDefaultDescriptionEditing) return
    const target = event.target
    if (!(target instanceof HTMLElement)) return
    if (target.closest("input, textarea, select, [contenteditable='true']")) return

    event.preventDefault()
    event.stopPropagation()
    handleActionsMenuChange(true)
  }

  if (variant === "minimal") {
    return (
      <div
        className={cn(
          "flex items-center gap-2 py-2 rounded text-sm transition-all duration-200 cursor-pointer",
          "hover:bg-accent/50",
          shouldShowHoverHighlight && "bg-accent/50",
          isCompleted && "opacity-60",
          className,
        )}
        onClick={handleTaskClick}
        onContextMenu={handleTaskContextMenu}
        onMouseEnter={handleTaskMouseEnter}
        onMouseLeave={handleTaskMouseLeave}
        data-task-id={task.id}
      >
        <TaskCheckbox
          checked={task.completed}
          onCheckedChange={() => toggleTask(task.id)}
          priority={task.priority}
          hasDescription={Boolean(task.description?.trim() || task.notes?.trim())}
          compact={true}
          data-action="toggle"
        />
        <span className={cn("truncate flex-1", task.completed && "line-through")}>
          {task.title}
        </span>
        <div className="ml-auto flex items-center gap-1 relative">
          {(task.dueDate || task.recurring) && (
            <TaskSchedulePopover taskId={task.id}>
              <TaskScheduleTrigger
                dueDate={task.dueDate}
                dueTime={task.dueTime}
                recurring={task.recurring}
                recurringMode={task.recurringMode}
                completed={task.completed}
                variant="compact"
                className="flex-shrink-0"
              />
            </TaskSchedulePopover>
          )}
          {shouldShowActionsMenu && (
            <TaskActionsMenu
              task={task}
              isVisible={menuMode === "visible"}
              hideTrigger={menuMode === "context"}
              onDeleteClick={() => deleteTask(task.id)}
              onSelectClick={() => toggleTaskSelection(taskId)}
              onArchiveToggle={handleArchiveToggle}
              isSubTask={false}
              open={actionsMenuOpen}
              onOpenChange={handleActionsMenuChange}
            />
          )}
          {shouldShowDeleteButton && (
            <>
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  setShowDeleteConfirm(true)
                }}
                aria-label={t("actions.delete", "Delete")}
                className="inline-flex h-6 w-6 items-center justify-center rounded text-destructive hover:text-destructive/90 hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/40"
                data-action="delete"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <DeleteConfirmDialog
                open={showDeleteConfirm}
                onOpenChange={setShowDeleteConfirm}
                onConfirm={() => {
                  deleteTask(task.id)
                  setShowDeleteConfirm(false)
                }}
                entityType="task"
                entityName={task.title}
              />
            </>
          )}
        </div>
      </div>
    )
  }

  // Compact variant render (works across both mobile and desktop viewports)
  if (variant === "compact") {
    return (
      <MaterialCard
        variant="compact"
        selected={isSelected || isInSelection}
        completed={isCompleted}
        archived={isArchived}
        leftBorderColor={getPriorityColor(task.priority, "compact")}
        onClick={handleTaskClick}
        onContextMenu={handleTaskContextMenu}
        onMouseEnter={handleTaskMouseEnter}
        onMouseLeave={handleTaskMouseLeave}
        className={cn("group/task", shouldShowHoverHighlight && "bg-accent/50", className)}
        data-task-focused={isSelected}
        data-task-id={task.id}
        data-variant="compact"
      >
        <div className="p-2">
          {/* Single row layout */}
          <div className="flex items-center gap-2 min-w-0">
            {/* Task Completion Checkbox */}
            <TaskCheckbox
              checked={task.completed}
              onCheckedChange={() => toggleTask(task.id)}
              hasDescription={Boolean(task.description?.trim() || task.notes?.trim())}
              compact={true}
              data-action="toggle"
            />

            {/* Title */}
            <div className="flex-1 min-w-0 max-w-full flex items-center">
              {compactTitleEditable ? (
                <LinkifiedEditableDiv
                  as="span"
                  value={task.title}
                  onChange={(newTitle) => {
                    if (newTitle.trim() && newTitle !== task.title) {
                      updateTask({ updateRequest: { id: task.id, title: newTitle.trim() } })
                    }
                  }}
                  onEditingChange={setIsTitleEditing}
                  className={cn(
                    "text-sm inline-block w-fit max-w-full min-w-0 break-all",
                    !isTitleEditing && "line-clamp-1",
                    cn(
                      isCompleted && "line-through text-muted-foreground",
                      !isCompleted && isArchived && "text-muted-foreground",
                      !isCompleted && !isArchived && "text-foreground",
                    ),
                  )}
                  data-action="edit"
                  allowEmpty={false}
                />
              ) : (
                <LinkifiedText
                  as="span"
                  className={cn(
                    "text-sm block w-full min-w-0 break-all line-clamp-1",
                    isCompleted && "line-through text-muted-foreground",
                    !isCompleted && isArchived && "text-muted-foreground",
                    !isArchived && !isCompleted && "text-foreground",
                  )}
                >
                  {task.title}
                </LinkifiedText>
              )}
            </div>

            {/* Metadata */}
            <div className="flex items-center gap-2 text-xs flex-shrink-0">
              <div className="flex items-center gap-1">
                {/* Due Date/Recurring */}
                <span className={cn(!(task.dueDate || task.recurring) && "hidden sm:inline-flex")}>
                  <TaskSchedulePopover taskId={task.id}>
                    <TaskScheduleTrigger
                      dueDate={task.dueDate}
                      dueTime={task.dueTime}
                      recurring={task.recurring}
                      recurringMode={task.recurringMode}
                      completed={isCompleted}
                      variant="compact"
                    />
                  </TaskSchedulePopover>
                </span>

                {/* Priority Flag */}
                {shouldShowPriority ? (
                  <PriorityPopover task={task}>
                    <Flag
                      className={cn(
                        "h-3 w-3 flex-shrink-0 cursor-pointer hover:bg-accent transition-colors hover:opacity-100",
                        task.priority === 1
                          ? "text-red-500"
                          : task.priority === 2
                            ? "text-orange-500"
                            : "text-blue-500",
                      )}
                    />
                  </PriorityPopover>
                ) : (
                  <span className="hidden sm:inline-flex">
                    <PriorityPopover task={task}>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground flex-shrink-0 cursor-pointer hover:text-foreground hover:bg-accent transition-colors opacity-70 hover:opacity-100">
                        <Flag className="h-3 w-3" />
                      </span>
                    </PriorityPopover>
                  </span>
                )}

                {/* Subtasks */}
                <span className={cn(task.subtasks.length === 0 && "hidden sm:inline-flex")}>
                  <SubtaskPopover task={task}>
                    <span className="flex items-center gap-1 cursor-pointer hover:text-foreground hover:bg-accent transition-colors">
                      <CheckSquare className="h-3 w-3" />
                      {task.subtasks.length > 0 && (
                        <>
                          {task.subtasks.filter((s: Subtask) => s.completed).length}/
                          {task.subtasks.length}
                        </>
                      )}
                    </span>
                  </SubtaskPopover>
                </span>

                {/* Comments */}
                <span className={cn(task.comments.length === 0 && "hidden sm:inline-flex")}>
                  <CommentManagementPopover
                    task={task}
                    onAddComment={(content) => addComment({ taskId: task.id, content })}
                  >
                    <span className="flex items-center gap-1 cursor-pointer hover:text-foreground hover:bg-accent transition-colors">
                      <MessageSquare className="h-3 w-3" />
                      {task.comments.length > 0 && task.comments.length}
                    </span>
                  </CommentManagementPopover>
                </span>
              </div>

              <div className="hidden sm:flex items-center gap-1">
                {/* Labels */}
                {task.labels.length > 0 && (
                  <LabelManagementPopover
                    task={task}
                    onAddLabel={handleAddLabel}
                    onRemoveLabel={handleRemoveLabel}
                  >
                    <div className="flex items-center gap-1 cursor-pointer hover:bg-accent transition-colors">
                      {getLabelsFromIds(task.labels)
                        .slice(0, labelsExpanded ? task.labels.length : 1)
                        .map((label) => (
                          <Badge
                            key={label.id}
                            variant="secondary"
                            className="text-xs px-1 py-0 h-4 hover:opacity-100"
                            style={{
                              backgroundColor: label.color,
                              color: getContrastColor(label.color),
                              border: "none",
                            }}
                            title={label.name}
                          >
                            {label.name.slice(0, 2)}
                          </Badge>
                        ))}
                      {task.labels.length > 1 && !labelsExpanded && (
                        <Badge
                          variant="outline"
                          className="text-xs px-1 py-0 h-4 cursor-pointer hover:bg-accent transition-colors"
                          title={`+${task.labels.length - 1} more labels`}
                          data-action="labels"
                          onClick={(e) => {
                            e.stopPropagation()
                            setLabelsExpanded(true)
                          }}
                        >
                          +{task.labels.length - 1}
                        </Badge>
                      )}
                    </div>
                  </LabelManagementPopover>
                )}

                {task.labels.length === 0 && (
                  <LabelManagementPopover
                    task={task}
                    onAddLabel={handleAddLabel}
                    onRemoveLabel={handleRemoveLabel}
                  >
                    <span className="flex items-center gap-1 cursor-pointer hover:text-foreground hover:bg-accent transition-colors opacity-70 hover:opacity-100">
                      <Tag className="h-3 w-3" />
                    </span>
                  </LabelManagementPopover>
                )}

                {/* Project Badge */}
                {showProjectBadge && (taskProject || allProjects.length > 0) && (
                  <ProjectPopover task={task}>
                    <span
                      className={cn(
                        "flex items-center cursor-pointer hover:bg-accent transition-colors",
                        taskProject
                          ? "hover:opacity-100"
                          : "text-muted-foreground hover:text-foreground opacity-70 hover:opacity-100",
                      )}
                      style={taskProject ? { color: taskProject.color } : undefined}
                    >
                      <Folder className="h-3 w-3" />
                    </span>
                  </ProjectPopover>
                )}

                {showProjectBadge && !taskProject && allProjects.length === 0 && (
                  <span className="invisible flex items-center">
                    <Folder className="h-3 w-3" />
                  </span>
                )}

                {/* Assignees */}
                {isPro() && (
                  <span className="flex items-center gap-1 cursor-pointer hover:text-foreground hover:bg-accent transition-colors opacity-70 hover:opacity-100">
                    <AssigneeManagementPopover task={task}>
                      <AssigneeBadges task={task} />
                    </AssigneeManagementPopover>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                {/* Timer */}
                <TimeEstimationPopover taskId={task.id}>
                  <TimeEstimationTrigger task={task} compact={true} />
                </TimeEstimationPopover>

                <FocusTimerTrigger task={task} />

                {/* Actions Menu */}
                {shouldShowActionsMenu && (
                  <TaskActionsMenu
                    task={task}
                    isVisible={true}
                    onDeleteClick={() => deleteTask(task.id)}
                    onSelectClick={() => toggleTaskSelection(taskId)}
                    onArchiveToggle={handleArchiveToggle}
                    isSubTask={false}
                    open={actionsMenuOpen}
                    onOpenChange={handleActionsMenuChange}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </MaterialCard>
    )
  }

  // Narrow variant render
  if (variant === "narrow") {
    const taskLabels = getLabelsFromIds(task.labels)

    return (
      <MaterialCard
        variant="narrow"
        selected={isSelected || isInSelection}
        completed={isCompleted}
        archived={isArchived}
        onClick={handleTaskClick}
        onContextMenu={handleTaskContextMenu}
        onMouseEnter={handleTaskMouseEnter}
        onMouseLeave={handleTaskMouseLeave}
        className={cn("group/task", shouldShowHoverHighlight && "bg-accent/50", className)}
        data-task-focused={isSelected}
        data-task-id={task.id}
      >
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-start gap-2 flex-1 min-w-0">
            <TaskCheckbox
              checked={task.completed}
              onCheckedChange={() => toggleTask(task.id)}
              className="mt-[5px]"
              data-action="toggle"
              priority={task.priority}
              hasDescription={Boolean(task.description?.trim() || task.notes?.trim())}
            />
            <LinkifiedEditableDiv
              as="h4"
              value={task.title}
              onChange={(newTitle) =>
                updateTask({ updateRequest: { id: task.id, title: newTitle } })
              }
              className={cn(
                "font-medium text-sm text-foreground line-clamp-2 inline-block max-w-full",
                isCompleted && "line-through text-muted-foreground",
                !isCompleted && isArchived && "text-muted-foreground",
              )}
              placeholder={t("placeholders.taskTitle", "Enter task title...")}
            />
          </div>
          <div className="flex items-center gap-2 flex-shrink-0 text-xs text-muted-foreground">
            <TimeEstimationPopover taskId={task.id}>
              <TimeEstimationTrigger task={task} />
            </TimeEstimationPopover>
            <FocusTimerTrigger task={task} />
            {shouldShowActionsMenu && (
              <TaskActionsMenu
                task={task}
                isVisible={true}
                onDeleteClick={() => deleteTask(task.id)}
                onSelectClick={() => toggleTaskSelection(taskId)}
                onArchiveToggle={handleArchiveToggle}
                isSubTask={false}
                open={actionsMenuOpen}
                onOpenChange={handleActionsMenuChange}
              />
            )}
          </div>
        </div>

        <div className="mb-2">
          <MarkdownEditableDiv
            as="p"
            value={task.description || ""}
            onChange={(newDescription: string) => {
              updateTask({ updateRequest: { id: task.id, description: newDescription } })
            }}
            placeholder={t("placeholders.addDescription", "Add description...")}
            className={cn(
              "text-xs hover:bg-accent min-w-48 max-w-sm",
              task.description
                ? "text-muted-foreground"
                : !isDescriptionEditing
                  ? "text-muted-foreground/60 italic"
                  : "text-muted-foreground",
              !task.description && !isHovered && "invisible",
              task.description && !isDescriptionEditing && "line-clamp-2",
            )}
            editingClassName="max-h-20 overflow-y-auto"
            data-action="edit"
            multiline={true}
            allowEmpty={true}
            onEditingChange={setIsDescriptionEditing}
            markdownEnabled={settings.general.markdownEnabled}
          />
        </div>

        <div className="flex items-center justify-between text-xs">
          <div className="flex flex-wrap gap-3 flex-1 min-w-0 items-center">
            <TaskScheduleTrigger
              dueDate={task.dueDate}
              dueTime={task.dueTime}
              recurring={task.recurring}
              recurringMode={task.recurringMode}
              completed={isCompleted}
            />
            {task.priority < 4 ? (
              <Flag className={cn("h-3 w-3", getPriorityColor(task.priority))} />
            ) : (
              <Flag className="h-3 w-3 text-muted-foreground" />
            )}
            {task.subtasks.length > 0 ? (
              <span className="flex items-center gap-1 text-foreground">
                <CheckSquare className="h-3 w-3" />
                {task.subtasks.filter((s: Subtask) => s.completed).length}/{task.subtasks.length}
              </span>
            ) : (
              <span className="flex items-center text-muted-foreground">
                <CheckSquare className="h-3 w-3" />
              </span>
            )}
            {task.comments.length > 0 ? (
              <span className="flex items-center gap-1 text-foreground">
                <MessageSquare className="h-3 w-3" />
                {task.comments.length}
              </span>
            ) : (
              <span className="flex items-center text-muted-foreground">
                <MessageSquare className="h-3 w-3" />
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-muted-foreground flex-shrink-0">
            {taskLabels.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {taskLabels.map((label) => (
                  <span
                    key={label.id}
                    className="px-1.5 py-0.5 rounded text-xs flex items-center gap-1"
                    style={{
                      backgroundColor: label.color,
                      color: getContrastColor(label.color),
                    }}
                  >
                    <Tag className="h-3 w-3" />
                    {label.name}
                  </span>
                ))}
              </div>
            ) : (
              <span className="flex items-center gap-1">
                <Tag className="h-3 w-3" />
              </span>
            )}

            {showProjectBadge && (taskProject || allProjects.length > 0) && (
              <span
                className={cn("flex items-center", taskProject ? "text-foreground" : undefined)}
                style={taskProject ? { color: taskProject.color } : undefined}
              >
                <Folder className="h-3 w-3" />
              </span>
            )}

            {isPro() && <AssigneeBadges task={task} />}
          </div>
        </div>
      </MaterialCard>
    )
  }

  // Kanban variant render
  if (variant === "kanban") {
    const taskLabels = getLabelsFromIds(task.labels)
    const leftBorderColor = getPriorityColor(task.priority, "kanban")

    return (
      <MaterialCard
        variant={variant}
        selected={isSelected || isInSelection}
        completed={isCompleted}
        archived={isArchived}
        leftBorderColor={leftBorderColor}
        onClick={handleTaskClick}
        onContextMenu={handleTaskContextMenu}
        onMouseEnter={handleTaskMouseEnter}
        onMouseLeave={handleTaskMouseLeave}
        className={cn(
          "group/task min-w-0 max-w-full overflow-hidden",
          compactTitleEditable && "p-2.5",
          shouldShowHoverHighlight && "bg-accent/50",
          className,
        )}
        data-compact={compactTitleEditable ? "true" : undefined}
        data-task-focused={isSelected}
        data-task-id={task.id}
      >
        {/* Header with title, priority, and key metadata */}
        <div
          className={cn(
            "flex items-start justify-between",
            compactTitleEditable ? "mb-1.5" : "mb-2",
          )}
        >
          <div className="flex items-start gap-2 flex-1 min-w-0">
            {/* Task Completion Checkbox */}
            <TaskCheckbox
              checked={task.completed}
              onCheckedChange={() => toggleTask(task.id)}
              className={compactTitleEditable ? "mt-[3px]" : "mt-[5px]"}
              hasDescription={Boolean(task.description?.trim() || task.notes?.trim())}
              data-action="toggle"
            />

            {/* Title (aligned with default variant behavior) */}
            <LinkifiedEditableDiv
              as="h3"
              value={task.title}
              onChange={(newTitle) => {
                if (newTitle.trim() && newTitle !== task.title) {
                  updateTask({ updateRequest: { id: task.id, title: newTitle.trim() } })
                }
              }}
              onEditingChange={setIsTitleEditing}
              className={cn(
                "font-medium w-fit max-w-full",
                compactTitleEditable ? "text-sm leading-4" : "text-sm sm:text-[15px] leading-5",
                !isTitleEditing && "line-clamp-2 break-all",
                cn(
                  isCompleted && "line-through text-muted-foreground",
                  !isCompleted && isArchived && "text-muted-foreground",
                  !isCompleted && !isArchived && "text-foreground",
                ),
              )}
              data-action="edit"
              allowEmpty={false}
              placeholder={t("placeholders.taskTitle", "Enter task title...")}
            />
          </div>

          {/* Right side metadata - timer and actions only */}
          <div className="flex items-center gap-2 flex-shrink-0 text-xs text-muted-foreground">
            {/* Timer and Actions */}
            <TimeEstimationPopover taskId={task.id}>
              <TimeEstimationTrigger task={task} />
            </TimeEstimationPopover>
            <FocusTimerTrigger task={task} />
            {shouldShowActionsMenu && (
              <TaskActionsMenu
                task={task}
                isVisible={true}
                onDeleteClick={() => deleteTask(task.id)}
                onSelectClick={() => toggleTaskSelection(taskId)}
                onArchiveToggle={handleArchiveToggle}
                isSubTask={false}
                open={actionsMenuOpen}
                onOpenChange={handleActionsMenuChange}
              />
            )}
          </div>
        </div>

        {/* Description - hidden when compactView ("Hide Details") is enabled */}
        {!compactTitleEditable && (
          <div className="mb-2">
            <MarkdownEditableDiv
              as="p"
              value={task.description || ""}
              onChange={(newDescription: string) => {
                updateTask({ updateRequest: { id: task.id, description: newDescription } })
              }}
              placeholder={t("placeholders.addDescription", "Add description...")}
              className={cn(
                "text-xs hover:bg-accent w-full min-w-0 max-w-sm",
                task.description
                  ? "text-muted-foreground"
                  : !isDescriptionEditing
                    ? "text-muted-foreground/60 italic"
                    : "text-muted-foreground",
                // Only show when there's content or when hovering
                !task.description && !isHovered && "invisible",
                // Apply line-clamp when description exists and not editing
                task.description && !isDescriptionEditing && "line-clamp-2",
              )}
              editingClassName="max-h-20 overflow-y-auto"
              data-action="edit"
              multiline={true}
              allowEmpty={true}
              onEditingChange={setIsDescriptionEditing}
              markdownEnabled={settings.general.markdownEnabled}
            />
          </div>
        )}

        {/* Bottom row with labels on left and metadata on right */}
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          {/* Left side - Schedule, priority, labels and assignees */}
          <div
            className={cn(
              "flex flex-wrap flex-1 min-w-0 items-center text-xs",
              compactTitleEditable ? "gap-2" : "gap-3",
            )}
          >
            {/* Due date/recurring - show if present */}
            <TaskSchedulePopover taskId={task.id}>
              <TaskScheduleTrigger
                dueDate={task.dueDate}
                dueTime={task.dueTime}
                recurring={task.recurring}
                recurringMode={task.recurringMode}
                completed={isCompleted}
              />
            </TaskSchedulePopover>

            {/* Priority flag */}
            {task.priority < 4 ? (
              <PriorityPopover task={task}>
                <Flag
                  className={cn(
                    "h-3 w-3 cursor-pointer hover:bg-accent transition-colors hover:opacity-100",
                    getPriorityColor(task.priority),
                  )}
                />
              </PriorityPopover>
            ) : (
              <PriorityPopover task={task}>
                <span className="flex items-center opacity-70 hover:opacity-100">
                  <Flag className="h-3 w-3 cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent transition-colors" />
                </span>
              </PriorityPopover>
            )}

            {/* Subtasks - show if present or on hover */}
            {task.subtasks.length > 0 ? (
              <SubtaskPopover task={task}>
                <span className="flex items-center gap-1 cursor-pointer hover:bg-accent transition-colors hover:opacity-100 text-foreground">
                  <CheckSquare className="h-3 w-3" />
                  {task.subtasks.filter((s: Subtask) => s.completed).length}/{task.subtasks.length}
                </span>
              </SubtaskPopover>
            ) : (
              <SubtaskPopover task={task}>
                <span className="flex items-center cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent transition-colors opacity-70 hover:opacity-100">
                  <CheckSquare className="h-3 w-3" />
                </span>
              </SubtaskPopover>
            )}

            {/* Comments - show if present or on hover */}
            {task.comments.length > 0 ? (
              <CommentManagementPopover
                task={task}
                onAddComment={(content) => addComment({ taskId: task.id, content })}
              >
                <span className="flex items-center gap-1 cursor-pointer hover:opacity-100 text-foreground hover:bg-accent transition-colors">
                  <MessageSquare className="h-3 w-3" />
                  {task.comments.length}
                </span>
              </CommentManagementPopover>
            ) : (
              <CommentManagementPopover
                task={task}
                onAddComment={(content) => addComment({ taskId: task.id, content })}
              >
                <span className="flex items-center cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent transition-colors opacity-70 hover:opacity-100">
                  <MessageSquare className="h-3 w-3" />
                </span>
              </CommentManagementPopover>
            )}

            {/* Attachments feature removed */}
          </div>

          {/* Right side - Labels, project, and assignees */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground min-w-0">
            {taskLabels.length > 0 ? (
              <>
                {taskLabels.slice(0, 1).map((label) => (
                  <LabelManagementPopover
                    key={label.id}
                    task={task}
                    onAddLabel={handleAddLabel}
                    onRemoveLabel={handleRemoveLabel}
                    className="flex items-center"
                  >
                    <span
                      key={label.id}
                      className="px-1.5 py-0.5 rounded text-xs flex items-center gap-1 hover:bg-accent transition-colors hover:opacity-100 cursor-pointer"
                      style={{
                        backgroundColor: label.color,
                        color: getContrastColor(label.color),
                      }}
                    >
                      <Tag className="h-3 w-3" />
                      {label.name}
                    </span>
                  </LabelManagementPopover>
                ))}
                {taskLabels.length > 1 && (
                  <LabelManagementPopover
                    task={task}
                    onAddLabel={handleAddLabel}
                    onRemoveLabel={handleRemoveLabel}
                    className="flex items-center"
                  >
                    <Badge
                      variant="outline"
                      className="text-xs px-1.5 py-0.5 cursor-pointer hover:bg-accent transition-colors hover:opacity-100"
                    >
                      +{taskLabels.length - 1}
                    </Badge>
                  </LabelManagementPopover>
                )}
              </>
            ) : (
              <LabelManagementPopover
                task={task}
                onAddLabel={handleAddLabel}
                onRemoveLabel={handleRemoveLabel}
                className="flex items-center"
              >
                <span className="group flex items-center gap-1 cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent transition-colors opacity-70 hover:opacity-100">
                  <Tag className="h-3 w-3" />
                </span>
              </LabelManagementPopover>
            )}

            {showProjectBadge && (taskProject || allProjects.length > 0) && (
              <ProjectPopover task={task}>
                <span
                  className={cn(
                    "flex items-center cursor-pointer hover:bg-accent transition-colors",
                    taskProject
                      ? "hover:opacity-100"
                      : "text-muted-foreground hover:text-foreground opacity-70 hover:opacity-100",
                  )}
                  style={taskProject ? { color: taskProject.color } : undefined}
                >
                  <Folder className="h-3 w-3" />
                </span>
              </ProjectPopover>
            )}
            {showProjectBadge && !taskProject && allProjects.length === 0 && (
              <span className="invisible flex items-center">
                <Folder className="h-3 w-3" />
              </span>
            )}
            {isPro() && (
              <AssigneeManagementPopover
                task={task}
                className="group flex items-center gap-1 cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent transition-colors opacity-70 hover:opacity-100"
              >
                <AssigneeBadges task={task} />
              </AssigneeManagementPopover>
            )}
          </div>
        </div>
      </MaterialCard>
    )
  }

  // Calendar variant render - minimal layout for calendar days
  if (variant === "calendar") {
    return (
      <MaterialCard
        variant="calendar"
        selected={isSelected || isInSelection}
        completed={isCompleted}
        archived={isArchived}
        leftBorderColor={getPriorityColor(task.priority, "calendar")}
        onClick={handleTaskClick}
        onContextMenu={handleTaskContextMenu}
        onMouseEnter={handleTaskMouseEnter}
        onMouseLeave={handleTaskMouseLeave}
        className={cn(
          "group/task text-xs py-0 px-0.5",
          shouldShowHoverHighlight && "bg-accent/50",
          className,
        )}
        data-task-id={task.id}
      >
        <div className="flex items-center gap-1 min-w-0">
          <LinkifiedText as="span" className="truncate text-xs flex-1">
            {task.title}
          </LinkifiedText>
          {isPro() && <AssigneeBadges task={task} className="flex-shrink-0" showOwner={false} />}
          {shouldShowActionsMenu && (
            <TaskActionsMenu
              task={task}
              isVisible={true}
              onDeleteClick={() => deleteTask(task.id)}
              onSelectClick={() => toggleTaskSelection(taskId)}
              onArchiveToggle={handleArchiveToggle}
              isSubTask={false}
              open={actionsMenuOpen}
              onOpenChange={handleActionsMenuChange}
            />
          )}
        </div>
      </MaterialCard>
    )
  }

  // Subtask variant render - minimal layout for subtasks (mobile and desktop)
  if (variant === "subtask") {
    // Get current subtask's estimation from parent
    const parent = parentTask || quickAddTask
    const currentSubtask = parent?.subtasks?.find((s) => String(s.id) === String(taskId))
    const currentEstimation = currentSubtask?.estimation || 0

    return (
      <MaterialCard
        variant="subtask"
        completed={isCompleted}
        archived={isArchived}
        onContextMenu={handleTaskContextMenu}
        onMouseEnter={handleTaskMouseEnter}
        onMouseLeave={handleTaskMouseLeave}
        className={cn(
          "group/task flex items-start",
          shouldShowHoverHighlight && "bg-accent/50",
          className,
        )}
        data-task-id={task.id}
      >
        {/* Drag handle for subtasks */}
        <div className="flex items-center mt-[6.5px] mr-2 cursor-grab active:cursor-grabbing">
          <GripVertical className="h-3 w-3 text-muted-foreground" />
        </div>
        <TaskCheckbox
          checked={task.completed}
          onCheckedChange={() => handleSubtaskToggle()}
          hasDescription={Boolean(task.description?.trim() || task.notes?.trim())}
          className="mt-[5.5px] mr-3"
        />
        <LinkifiedEditableDiv
          as="span"
          value={task.title}
          onChange={(newTitle) => {
            if (newTitle.trim() && newTitle !== task.title) {
              handleSubtaskTitleUpdate(newTitle)
            }
          }}
          className={cn(
            "flex-1 text-sm leading-5 border border-transparent hover:border-accent mr-3",
            task.completed
              ? "line-through text-muted-foreground"
              : isArchived
                ? "text-muted-foreground"
                : "text-foreground",
          )}
          data-action="edit"
          allowEmpty={false}
        />
        <div className="h-6 flex items-center gap-1">
          {currentEstimation > 0 && (
            <TimeEstimationPopover
              value={currentEstimation}
              onChange={handleSubtaskEstimationUpdate}
            >
              <div
                className={cn(
                  "h-6 min-w-6 px-1 hover:no-underline flex items-center justify-center cursor-pointer rounded-md border border-transparent hover:bg-accent hover:border-border transition-colors text-foreground",
                )}
              >
                <div className="flex items-center gap-0.5">
                  <ClockFading className="h-2.5 w-2.5 opacity-70" />
                  <span className="text-xs font-medium leading-none">
                    {formatTime(currentEstimation)}
                  </span>
                </div>
              </div>
            </TimeEstimationPopover>
          )}
          {shouldShowActionsMenu && (
            <TaskActionsMenu
              task={task}
              isVisible={true}
              onDeleteClick={handleSubtaskDelete}
              onSelectClick={() => toggleTaskSelection(taskId)}
              onEstimationClick={handleEstimationMenuClick}
              onConvertToTaskClick={handleConvertToTask}
              isSubTask={true}
              open={actionsMenuOpen}
              onOpenChange={handleActionsMenuChange}
            />
          )}
        </div>

        {/* Hidden TimeEstimationPicker to be triggered programmatically from menu */}
        <TimeEstimationPicker
          value={currentEstimation}
          onChange={handleSubtaskEstimationUpdate}
          trigger={<button type="button" className="sr-only" aria-hidden="true" />}
          open={showEstimationPicker}
          setOpen={setShowEstimationPicker}
          triggerMode="click"
          disableOutsideInteraction={actionsMenuOpen}
        />
      </MaterialCard>
    )
  }

  // Default variant render
  return (
    <MaterialCard
      variant="default"
      selected={isSelected || isInSelection}
      completed={isCompleted}
      archived={isArchived}
      leftBorderColor={getPriorityColor(task.priority, "default")}
      onClick={handleTaskClick}
      onContextMenu={handleTaskContextMenu}
      onMouseEnter={handleTaskMouseEnter}
      onMouseLeave={handleTaskMouseLeave}
      className={cn(shouldShowHoverHighlight && "bg-accent/50", className)}
      data-task-focused={isSelected}
      data-task-id={task.id}
    >
      {/* Main Layout - Flex with proper alignment */}
      <div className="flex gap-2 sm:gap-3">
        {/* Left Side - Checkboxes aligned with title */}
        <div className="flex items-start gap-2 sm:gap-3 flex-shrink-0">
          {/* Task Completion Checkbox */}
          <TaskCheckbox
            checked={task.completed}
            onCheckedChange={() => toggleTask(task.id)}
            className="mt-[5px]"
            hasDescription={Boolean(task.description?.trim() || task.notes?.trim())}
            data-action="toggle"
          />
        </div>

        {/* Right Side - All Content Vertically Aligned */}
        <div className="flex-1 min-w-0">
          {/* Title Row */}
          <div className="flex items-start justify-between gap-2 mb-1">
            <div className="flex items-start gap-2 flex-1 min-w-0">
              {/* Title - Responsive max-width */}
              <LinkifiedEditableDiv
                as="h3"
                value={task.title}
                onChange={(newTitle) => {
                  if (newTitle.trim() && newTitle !== task.title) {
                    updateTask({ updateRequest: { id: task.id, title: newTitle.trim() } })
                  }
                }}
                onEditingChange={setIsTitleEditing}
                className={cn(
                  "font-medium text-sm sm:text-[15px] leading-5 w-fit",
                  "max-w-full",
                  !isTitleEditing && "line-clamp-2",
                  task.completed
                    ? "line-through text-muted-foreground"
                    : isArchived
                      ? "text-muted-foreground"
                      : "text-foreground",
                )}
                data-action="edit"
                allowEmpty={false}
              />

              {/* Favorite feature removed */}
            </div>

            {/* Timer and Actions - Now on the right */}
            <div className="flex items-center gap-2">
              <TimeEstimationPopover taskId={task.id}>
                <TimeEstimationTrigger task={task} />
              </TimeEstimationPopover>
              <FocusTimerTrigger task={task} />
              {shouldShowActionsMenu && (
                <TaskActionsMenu
                  task={task}
                  isVisible={true}
                  onDeleteClick={() => deleteTask(task.id)}
                  onSelectClick={() => toggleTaskSelection(taskId)}
                  onArchiveToggle={handleArchiveToggle}
                  isSubTask={false}
                  open={actionsMenuOpen}
                  onOpenChange={handleActionsMenuChange}
                />
              )}
            </div>
          </div>

          {/* Description - Hide on mobile in default variant to save space */}
          <div className={cn("mb-2 hidden sm:block")}>
            <div className="flex gap-2 sm:gap-3">
              <MarkdownEditableDiv
                as="p"
                value={task.description || ""}
                onChange={(newDescription: string) => {
                  updateTask({ updateRequest: { id: task.id, description: newDescription } })
                }}
                placeholder={t("placeholders.addDescription", "Add description...")}
                className={cn(
                  "text-xs sm:text-sm hover:bg-accent",
                  "w-full sm:w-[28rem] md:w-[32rem] lg:w-[36rem] xl:w-[40rem]",
                  "max-w-full break-all min-w-0",
                  task.description
                    ? "text-muted-foreground"
                    : !isDefaultDescriptionEditing
                      ? "text-muted-foreground/60 italic"
                      : "text-muted-foreground",
                  // Only show when there's content or when hovering
                  !task.description && !isHovered && "invisible",
                )}
                previewClassName="max-h-20 overflow-y-auto"
                editingClassName="max-h-none overflow-visible"
                data-action="edit"
                multiline={true}
                allowEmpty={true}
                onEditingChange={setIsDefaultDescriptionEditing}
                markdownEnabled={settings.general.markdownEnabled}
              />
              {/* Invisible placeholder to balance the checkbox on the left */}
              <div className="flex-shrink-0 w-5" aria-hidden="true" />
            </div>
          </div>

          {/* Task Metadata - Clean Single Line with Icons */}
          {(() => {
            const leftMetadataItems = []
            const rightMetadataItems = []

            // Left side - Fixed width items
            // Due Date/Recurring - Now clickable with popover
            leftMetadataItems.push(
              <TaskSchedulePopover key="due-date" taskId={task.id}>
                <TaskScheduleTrigger
                  dueDate={task.dueDate}
                  dueTime={task.dueTime}
                  recurring={task.recurring}
                  recurringMode={task.recurringMode}
                  completed={isCompleted}
                  className={cn("group/metadata", METADATA_COLUMN_WIDTH, getFlashClass("schedule"))}
                  fallbackLabel={
                    <TruncatedMetadataText showOnHover className="text-xs">
                      {t("actions.addDate", "Add date")}
                    </TruncatedMetadataText>
                  }
                />
              </TaskSchedulePopover>,
            )

            // Priority Flag - Now clickable with popover
            if (task.priority < 4) {
              leftMetadataItems.push(
                <PriorityPopover key="priority" task={task}>
                  <span
                    className={cn(
                      "flex items-center gap-1 cursor-pointer hover:bg-accent transition-colors hover:opacity-100",
                      METADATA_COLUMN_WIDTH,
                      getPriorityTextColor(task.priority),
                      getFlashClass("priority"),
                    )}
                  >
                    <Flag className="h-3 w-3" />P{task.priority}
                  </span>
                </PriorityPopover>,
              )
            } else {
              // Show add priority button when priority is 4 (no priority)
              leftMetadataItems.push(
                <PriorityPopover key="priority-hover" task={task}>
                  <span
                    className={cn(
                      "group/metadata flex items-center gap-1 cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent transition-colors opacity-70 hover:opacity-100",
                      METADATA_COLUMN_WIDTH,
                      getFlashClass("priority"),
                    )}
                  >
                    <Flag className="h-3 w-3" />
                    <TruncatedMetadataText showOnHover className="text-xs">
                      {t("actions.addPriority", "Add priority")}
                    </TruncatedMetadataText>
                  </span>
                </PriorityPopover>,
              )
            }

            // Subtasks - Show if present or add subtask
            const completed = task.subtasks.filter((s: Subtask) => s.completed).length
            leftMetadataItems.push(
              <SubtaskPopover key="subtasks" task={task}>
                {task.subtasks.length > 0 ? (
                  <span
                    className={cn(
                      "flex items-center gap-1 cursor-pointer hover:bg-accent transition-colors hover:opacity-100 text-foreground",
                      METADATA_COLUMN_WIDTH,
                      getFlashClass("subtasks"),
                    )}
                  >
                    <CheckSquare className="h-3 w-3" />
                    {completed}/{task.subtasks.length}
                  </span>
                ) : (
                  <span
                    className={cn(
                      "group/metadata flex items-center gap-1 cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent transition-colors whitespace-nowrap opacity-70 hover:opacity-100",
                      METADATA_COLUMN_WIDTH,
                      getFlashClass("subtasks"),
                    )}
                  >
                    <CheckSquare className="h-3 w-3" />
                    <TruncatedMetadataText showOnHover className="text-xs">
                      {t("actions.addSubtask", "Add subtask")}
                    </TruncatedMetadataText>
                  </span>
                )}
              </SubtaskPopover>,
            )

            // Comments - Use unified popover for both viewing and adding
            if (task.comments.length > 0) {
              leftMetadataItems.push(
                <CommentManagementPopover
                  key="comments"
                  task={task}
                  onAddComment={(content) => addComment({ taskId: task.id, content })}
                  onOpenChange={(open) => {
                    if (!open) return
                    // TODO: Handle onViewAll functionality if needed
                  }}
                >
                  <span
                    className={cn(
                      "flex items-center gap-1 cursor-pointer hover:bg-accent transition-colors hover:opacity-100 text-foreground",
                      METADATA_COLUMN_WIDTH,
                      getFlashClass("comments"),
                    )}
                  >
                    <MessageSquare className="h-3 w-3" />
                    {task.comments.length}
                  </span>
                </CommentManagementPopover>,
              )
            } else {
              // Show add comment button when no comments exist
              leftMetadataItems.push(
                <CommentManagementPopover
                  key="comments"
                  task={task}
                  onAddComment={(content) => addComment({ taskId: task.id, content })}
                >
                  <span
                    className={cn(
                      "group/metadata flex items-center gap-1 cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent transition-colors whitespace-nowrap opacity-70 hover:opacity-100",
                      METADATA_COLUMN_WIDTH,
                      getFlashClass("comments"),
                    )}
                  >
                    <MessageSquare className="h-3 w-3" />
                    <TruncatedMetadataText showOnHover className="text-xs">
                      {t("actions.addComment", "Add comment")}
                    </TruncatedMetadataText>
                  </span>
                </CommentManagementPopover>,
              )
            }

            // Right side - Flexible width items
            // Labels - Now clickable with popover for editing
            if (task.labels.length > 0) {
              const taskLabels = getLabelsFromIds(task.labels)
              rightMetadataItems.push(
                <LabelManagementPopover
                  key="labels"
                  task={task}
                  onAddLabel={handleAddLabel}
                  onRemoveLabel={handleRemoveLabel}
                >
                  <span
                    className={cn(
                      "flex items-center gap-1 cursor-pointer hover:bg-accent transition-colors",
                      getFlashClass("labels"),
                    )}
                  >
                    {taskLabels.map((label) => (
                      <span
                        key={label.id}
                        className="px-1.5 py-0.5 rounded text-xs flex items-center gap-1 hover:opacity-100 truncate max-w-20 sm:max-w-none break-all"
                        style={{
                          backgroundColor: label.color,
                          color: getContrastColor(label.color),
                        }}
                      >
                        <Tag className="h-3 w-3 flex-shrink-0" />
                        <TruncatedMetadataText>{label.name}</TruncatedMetadataText>
                      </span>
                    ))}
                  </span>
                </LabelManagementPopover>,
              )
            } else {
              // Show add labels button when no labels
              rightMetadataItems.push(
                <LabelManagementPopover
                  key="labels"
                  task={task}
                  onAddLabel={handleAddLabel}
                  onRemoveLabel={handleRemoveLabel}
                >
                  <span
                    className={cn(
                      "group/metadata flex items-center gap-1 cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent transition-colors opacity-70 hover:opacity-100",
                      getFlashClass("labels"),
                    )}
                  >
                    <Tag className="h-3 w-3" />
                    <TruncatedMetadataText showOnHover className="text-xs">
                      {t("actions.addLabel", "Add label")}
                    </TruncatedMetadataText>
                  </span>
                </LabelManagementPopover>,
              )
            }

            // Project - Now clickable with project picker (always show to maintain consistent width)
            if (showProjectBadge) {
              if (taskProject) {
                rightMetadataItems.push(
                  <ProjectPopover key="project" task={task}>
                    <span
                      className={cn(
                        "flex items-center gap-1 cursor-pointer hover:bg-accent transition-colors hover:opacity-100",
                        METADATA_COLUMN_WIDTH,
                        getFlashClass("project"),
                      )}
                    >
                      <Folder
                        className="h-3 w-3 flex-shrink-0"
                        style={{ color: taskProject.color }}
                      />
                      <TruncatedMetadataText>{taskProject.name}</TruncatedMetadataText>
                    </span>
                  </ProjectPopover>,
                )
              } else if (allProjects.length > 0) {
                // Always show project area to maintain consistent width
                rightMetadataItems.push(
                  <ProjectPopover key="project-hover" task={task}>
                    <span
                      className={cn(
                        "group/metadata flex items-center gap-1 cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent transition-colors opacity-70 hover:opacity-100",
                        METADATA_COLUMN_WIDTH,
                        getFlashClass("project"),
                      )}
                    >
                      <Folder className="h-3 w-3" />
                      <TruncatedMetadataText showOnHover className="text-xs">
                        {t("actions.addProject", "Add project")}
                      </TruncatedMetadataText>
                    </span>
                  </ProjectPopover>,
                )
              } else {
                // Always maintain space even with no projects available
                rightMetadataItems.push(
                  <span
                    key="project-placeholder"
                    className={cn("invisible", METADATA_COLUMN_WIDTH, getFlashClass("project"))}
                  >
                    <Folder className="h-3 w-3" />
                    <span className="text-xs">Placeholder</span>
                  </span>,
                )
              }
            }

            if (isPro()) {
              const taskOwnerId =
                "ownerId" in task && typeof task.ownerId === "string" ? task.ownerId : undefined
              const taskAssignees =
                "assignees" in task && Array.isArray(task.assignees) ? task.assignees : []
              const hasAssignees = taskAssignees.length > 0
              const hasOwner = Boolean(taskOwnerId)

              rightMetadataItems.push(
                <AssigneeManagementPopover key="assignees" task={task}>
                  <span
                    className={cn(
                      "group/metadata flex items-center gap-1 cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent transition-colors opacity-70 hover:opacity-100",
                      METADATA_COLUMN_WIDTH,
                      getFlashClass("assignees"),
                    )}
                  >
                    <span className="flex items-center gap-1">
                      <AssigneeBadges task={task} />
                      {!hasAssignees && !hasOwner && (
                        <TruncatedMetadataText showOnHover className="text-xs">
                          {t("actions.addAssignee", "Add assignee")}
                        </TruncatedMetadataText>
                      )}
                    </span>
                  </span>
                </AssigneeManagementPopover>,
              )
            }

            // Attachments feature removed

            return leftMetadataItems.length > 0 || rightMetadataItems.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                {/* Left side metadata */}
                <div className="flex flex-wrap items-center gap-1 sm:gap-2">
                  {leftMetadataItems.map((item, index) => (
                    <React.Fragment key={index}>
                      {item}
                      {index < leftMetadataItems.length - 1 && (
                        <span className="mx-1 sm:mx-2 text-border hidden sm:inline">|</span>
                      )}
                    </React.Fragment>
                  ))}
                </div>

                {/* Right side metadata */}
                {rightMetadataItems.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 sm:gap-2">
                    {rightMetadataItems.map((item, index) => (
                      <React.Fragment key={index}>
                        {item}
                        {index < rightMetadataItems.length - 1 && (
                          <span className="mx-1 sm:mx-2 text-border hidden sm:inline">|</span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            ) : null
          })()}
        </div>
      </div>
    </MaterialCard>
  )
})
