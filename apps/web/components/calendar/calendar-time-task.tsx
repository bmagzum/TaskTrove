"use client"

import { useCallback, useMemo } from "react"
import { useAtomValue, useSetAtom } from "jotai"
import { format } from "date-fns"
import { Clock, Pencil } from "lucide-react"
import type { Task, TaskTimeLog } from "@tasktrove/types/core"
import { taskAtoms, toggleTaskAtom } from "@tasktrove/atoms/core/tasks"
import { TaskCheckbox } from "@/components/ui/custom/task-checkbox"
import {
  hoveredTaskIdAtom,
  selectedTaskIdAtom,
  selectedTasksAtom,
} from "@tasktrove/atoms/ui/selection"
import type { TaskId } from "@tasktrove/types/id"
import { settingsAtom } from "@tasktrove/atoms/data/base/atoms"
import { toggleTaskPanelWithViewStateAtom } from "@tasktrove/atoms/ui/views"
import {
  resizingTaskIdAtom,
  isAnyDragActiveAtom,
  isAnyResizeActiveAtom,
} from "@tasktrove/atoms/ui/drag"
import { DraggableTaskElement } from "@/components/task/draggable-task-element"
import { MaterialCard } from "@/components/ui/custom/material-card"
import { cn } from "@/lib/utils"
import { getPriorityColor } from "@/lib/color-utils"
import { getEffectiveEstimation } from "@/lib/utils/time-estimation"
import { useTaskMultiSelectClick } from "@/hooks/use-task-multi-select"
import {
  COMPACT_LABEL_THRESHOLD_PX,
  DEFAULT_TASK_DURATION,
  MICRO_BAR_THRESHOLD_PX,
  MIN_RENDERED_BAR_HEIGHT_PX,
  MINUTES_PER_DAY,
  MINUTES_PER_SUBSLOT,
  PIXELS_PER_MINUTE,
  VISUAL_OVERLAP_GAP_PX,
  toMinutesFromMidnight,
} from "@/lib/calendar/time-grid"
import { useTimeBlockResize, type TimeRangeMinutes } from "@/lib/calendar/use-time-block-resize"
import {
  buildUpdateTimeLogRequest,
  formatLoggedDuration,
  minutesToTimeString,
  timeStringToMinutes,
} from "@/lib/utils/timer-session-logger"

interface CalendarTimeTaskProps {
  task: Task
  timeLog?: TaskTimeLog
  onEditTimeLog?: (task: Task, timeLog: TaskTimeLog) => void
  date: Date
  dayKey: string
  top: number
  height: number
  columnIndex?: number
  columnCount?: number
  zIndex: number
  className?: string
  compact?: boolean
  pixelsPerMinute?: number
  sortedTaskIds?: TaskId[]
  getRangeTaskIds?: (startTaskId: TaskId, endTaskId: TaskId) => TaskId[] | null
}

export function CalendarTimeTask({
  task,
  timeLog,
  onEditTimeLog,
  date,
  dayKey,
  top,
  height,
  columnIndex = 0,
  columnCount = 1,
  zIndex,
  className,
  compact = false,
  pixelsPerMinute = PIXELS_PER_MINUTE,
  sortedTaskIds,
  getRangeTaskIds,
}: CalendarTimeTaskProps) {
  const updateTask = useSetAtom(taskAtoms.actions.updateTask)
  const toggleTask = useSetAtom(toggleTaskAtom)
  const toggleTaskPanel = useSetAtom(toggleTaskPanelWithViewStateAtom)
  const isLoggedBlock = Boolean(timeLog)
  const settings = useAtomValue(settingsAtom)
  const selectedTaskId = useAtomValue(selectedTaskIdAtom)
  const selectedTasks = useAtomValue(selectedTasksAtom)
  const hoveredTaskId = useAtomValue(hoveredTaskIdAtom)
  const setHoveredTaskId = useSetAtom(hoveredTaskIdAtom)
  const setResizingTaskId = useSetAtom(resizingTaskIdAtom)
  const isAnyDragActive = useAtomValue(isAnyDragActiveAtom)
  const isAnyResizeActive = useAtomValue(isAnyResizeActiveAtom)
  const handleMultiSelectClick = useTaskMultiSelectClick()
  const use24HourTime = Boolean(settings.uiSettings.use24HourTime)

  const startMinutes = useMemo(() => {
    if (timeLog) {
      return timeStringToMinutes(timeLog.startTime) ?? 0
    }
    return toMinutesFromMidnight(task.dueTime) ?? 0
  }, [task.dueTime, timeLog])

  const durationMinutes = useMemo(() => {
    if (timeLog) {
      return Math.max(1, timeLog.durationSeconds / 60)
    }
    const effectiveEstimation = getEffectiveEstimation(task).estimation
    const baseMinutes = effectiveEstimation
      ? Math.max(0, effectiveEstimation / 60)
      : DEFAULT_TASK_DURATION / 60
    return baseMinutes
  }, [task, timeLog])

  const baseRange = useMemo<TimeRangeMinutes>(
    () => ({
      startMinutes: top / pixelsPerMinute,
      endMinutes: (top + height) / pixelsPerMinute,
    }),
    [height, pixelsPerMinute, top],
  )

  const resizeState = useTimeBlockResize({
    range: baseRange,
    pixelsPerMinute,
    minMinutes: timeLog ? 1 : MINUTES_PER_SUBSLOT,
    maxMinutes: MINUTES_PER_DAY,
    onResizeStart: () => {
      setResizingTaskId(task.id)
    },
    onResizeEnd: () => {
      setResizingTaskId(null)
    },
    onCommit: (finalRange) => {
      const finalStart = finalRange.startMinutes
      const finalEnd = finalRange.endMinutes
      const finalDuration = finalEnd - finalStart
      if (finalStart === startMinutes && finalDuration === durationMinutes) return

      if (timeLog) {
        const clampedEnd = Math.min(23 * 60 + 59, Math.max(finalStart + 1, finalEnd))
        const updateRequest = buildUpdateTimeLogRequest(task, {
          ...timeLog,
          date: dayKey,
          startTime: minutesToTimeString(finalStart),
          endTime: minutesToTimeString(clampedEnd),
          durationSeconds: Math.max(60, Math.round((clampedEnd - finalStart) * 60)),
        })
        updateTask({ updateRequest })
        return
      }

      const hours = Math.floor(finalStart / 60)
      const minutes = finalStart % 60
      const dueTime = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes)

      updateTask({
        updateRequest: {
          id: task.id,
          dueDate: date,
          dueTime,
          estimation: Math.round(finalDuration * 60),
        },
      })
    },
  })
  const displayRange: TimeRangeMinutes = resizeState.displayRange
  const { isResizing, startResize } = resizeState

  const handleTaskClick = useCallback(
    (event: React.MouseEvent) => {
      if (isResizing) return
      if (
        handleMultiSelectClick({
          taskId: task.id,
          sortedTaskIds,
          getRangeTaskIds,
          event,
        })
      ) {
        return
      }

      toggleTaskPanel(task)
    },
    [getRangeTaskIds, handleMultiSelectClick, isResizing, sortedTaskIds, task, toggleTaskPanel],
  )

  const displayTop = displayRange.startMinutes * pixelsPerMinute
  const displayHeight =
    Math.max(0, displayRange.endMinutes - displayRange.startMinutes) * pixelsPerMinute
  const renderedHeight = Math.max(MIN_RENDERED_BAR_HEIGHT_PX, displayHeight - 1)

  const durationLabel = useMemo(() => {
    const displayMinutes = Math.round(displayHeight / pixelsPerMinute)
    if (displayMinutes <= 0) return null
    return formatLoggedDuration(displayMinutes * 60)
  }, [displayHeight, pixelsPerMinute])

  const resizeHandleSize = "h-1"
  const cardDensity: "micro" | "compact" | "full" =
    displayHeight < MICRO_BAR_THRESHOLD_PX
      ? "micro"
      : compact || displayHeight < COMPACT_LABEL_THRESHOLD_PX
        ? "compact"
        : "full"
  const isMicroBar = cardDensity === "micro"
  const isCompactTask = cardDensity === "compact"

  const startTimeLabel = useMemo(() => {
    const startMins = Math.round(displayRange.startMinutes)
    const formatPattern = use24HourTime ? "HH:mm" : "h:mm a"
    const startDate = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      Math.floor(startMins / 60),
      startMins % 60,
    )
    return format(startDate, formatPattern)
  }, [date, displayRange.startMinutes, use24HourTime])

  const timeSpanLabel = useMemo(() => {
    const startMins = Math.round(displayRange.startMinutes)
    const endMins = Math.min(
      23 * 60 + 59,
      Math.max(startMins + 1, Math.round(displayRange.endMinutes)),
    )
    const formatPattern = use24HourTime ? "HH:mm" : "h:mm a"
    const startDate = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      Math.floor(startMins / 60),
      startMins % 60,
    )
    const endDate = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      Math.floor(endMins / 60),
      endMins % 60,
    )
    return `${format(startDate, formatPattern)} – ${format(endDate, formatPattern)}`
  }, [date, displayRange.endMinutes, displayRange.startMinutes, use24HourTime])

  const safeColumnCount = Math.max(1, columnCount)
  const safeColumnIndex = Math.min(Math.max(0, columnIndex), safeColumnCount - 1)
  const columnWidth = 100 / safeColumnCount
  const columnLeft = safeColumnIndex * columnWidth

  const isSelected = selectedTaskId === task.id
  const isInSelection = selectedTasks.includes(task.id)
  const shouldShowHoverHighlight = hoveredTaskId === task.id && !(isSelected || isInSelection)

  const handleTaskMouseEnter = () => {
    setHoveredTaskId(task.id)
  }

  const handleTaskMouseLeave = () => {
    setHoveredTaskId(null)
  }

  return (
    <div
      className={cn(
        "absolute pointer-events-auto",
        (isAnyDragActive || isAnyResizeActive) && "opacity-60",
        isAnyDragActive && "pointer-events-none",
        isResizing && "z-30",
        className,
      )}
      style={{
        top: `${displayTop}px`,
        height: `${renderedHeight}px`,
        left: `${columnLeft}%`,
        width: `${columnWidth}%`,
        paddingRight: safeColumnCount > 1 ? `${VISUAL_OVERLAP_GAP_PX}px` : undefined,
        zIndex,
      }}
    >
      <div className="relative h-full group/calendar-task">
        <div
          className={cn(
            "absolute inset-x-0 top-0 cursor-ns-resize opacity-0 group-hover/calendar-task:opacity-100 z-20 pointer-events-auto",
            resizeHandleSize,
          )}
          onPointerDown={startResize("start")}
        />
        <div
          className={cn(
            "absolute inset-x-0 bottom-0 cursor-ns-resize opacity-0 group-hover/calendar-task:opacity-100 z-20 pointer-events-auto",
            resizeHandleSize,
          )}
          onPointerDown={startResize("end")}
        />
        <DraggableTaskElement
          taskId={task.id}
          className="h-full"
          draggableClassName="h-full"
          getDragData={() => ({
            sourceType: "calendar",
            ...(timeLog ? { timeLogId: timeLog.id } : {}),
            fromTimeSlot: {
              date: dayKey,
              time: startMinutes,
            },
          })}
        >
          <MaterialCard
            variant="calendar"
            selected={isSelected || isInSelection}
            completed={isLoggedBlock ? false : task.completed}
            archived={task.archived}
            leftBorderColor={
              isLoggedBlock ? undefined : getPriorityColor(task.priority, "calendar")
            }
            onClick={handleTaskClick}
            onMouseEnter={handleTaskMouseEnter}
            onMouseLeave={handleTaskMouseLeave}
            className={cn(
              "h-full flex relative overflow-hidden",
              isMicroBar
                ? "p-0"
                : isCompactTask
                  ? "items-center justify-start px-1 py-0 text-[10px] leading-none"
                  : "px-1.5 py-0.5 text-xs flex-col justify-start",
              isLoggedBlock
                ? "bg-primary/10 dark:bg-primary/15 border border-dashed border-primary/50"
                : "ring-[0.5px] ring-primary/20",
              shouldShowHoverHighlight && (isLoggedBlock ? "bg-primary/15" : "bg-accent/50"),
              isResizing && "ring-1 ring-primary/40",
            )}
            data-task-id={task.id}
            data-time-log-id={timeLog?.id}
            data-density={cardDensity}
            title={`${task.title} · ${timeSpanLabel}${durationLabel ? ` · ${durationLabel}` : ""}`}
          >
            {isLoggedBlock && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(-45deg, transparent, transparent 6px, hsl(var(--primary) / 0.06) 6px, hsl(var(--primary) / 0.06) 12px)",
                }}
              />
            )}
            {isMicroBar ? null : isCompactTask ? (
              <div className="flex items-center gap-1 min-w-0 pr-4">
                {isLoggedBlock ? (
                  <Clock className="h-2.5 w-2.5 flex-shrink-0 text-primary" />
                ) : (
                  <span
                    onClick={(event) => event.stopPropagation()}
                    className="flex items-center flex-shrink-0"
                  >
                    <TaskCheckbox
                      checked={task.completed}
                      onCheckedChange={() => toggleTask(task.id)}
                      hasDescription={Boolean(task.description?.trim() || task.notes?.trim())}
                      compact={compact}
                      className={compact ? "h-2.5 w-2.5" : "h-3 w-3"}
                    />
                  </span>
                )}
                <span className="font-medium truncate">{task.title}</span>
                <span className="text-[10px] text-muted-foreground truncate">
                  {compact
                    ? startTimeLabel
                    : `${timeSpanLabel}${durationLabel ? ` · ${durationLabel}` : ""}`}
                </span>
              </div>
            ) : (
              <div className="flex flex-col gap-0.5 min-h-0 pr-4">
                <div className="flex items-center gap-1.5 min-w-0">
                  {isLoggedBlock ? (
                    <Clock className="h-3 w-3 flex-shrink-0 text-primary" />
                  ) : (
                    <span
                      onClick={(event) => event.stopPropagation()}
                      className="flex items-center flex-shrink-0"
                    >
                      <TaskCheckbox
                        checked={task.completed}
                        onCheckedChange={() => toggleTask(task.id)}
                        hasDescription={Boolean(task.description?.trim() || task.notes?.trim())}
                        className="h-3.5 w-3.5"
                      />
                    </span>
                  )}
                  <span className="font-medium truncate">{task.title}</span>
                </div>
                <span className="text-[10px] text-muted-foreground truncate">
                  {timeSpanLabel}
                  {durationLabel ? ` · ${durationLabel}` : ""}
                </span>
              </div>
            )}

            {!isMicroBar && timeLog && onEditTimeLog && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  onEditTimeLog(task, timeLog)
                }}
                aria-label="Edit logged time"
                title="Edit logged time"
                className="absolute right-1 top-0.5 opacity-0 group-hover/calendar-task:opacity-100 transition-opacity p-0.5 rounded bg-background/80 hover:bg-background text-muted-foreground hover:text-foreground cursor-pointer z-30"
              >
                <Pencil className="h-2.5 w-2.5" />
              </button>
            )}
          </MaterialCard>
        </DraggableTaskElement>
      </div>
    </div>
  )
}
