"use client"

import React, { useState, useCallback, useEffect, useRef, useMemo } from "react"
import { atom, useSetAtom, useAtomValue } from "jotai"
import { atomFamily, selectAtom } from "jotai/utils"
import { useTranslation } from "@tasktrove/i18n"
import {
  X,
  Flag,
  Folder,
  Users,
  Crosshair,
  GripVertical,
  Clock,
  Pencil,
  Trash2,
  ImagePlus,
  Loader2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { TaskCheckbox } from "@/components/ui/custom/task-checkbox"
import { EditableDiv } from "@/components/ui/custom/editable-div"
import { MarkdownEditableDiv } from "@/components/ui/custom/markdown-editable-div"
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/custom/drawer"
import { cn } from "@/lib/utils"
import { useIsMobile } from "@/hooks/use-mobile"
import { useTaskMetadataFlash } from "@/hooks/use-flash-on-change"
import { isPro } from "@/lib/utils/env"
import { TaskSchedulePopover } from "./task-schedule-popover"
import { TaskScheduleTrigger } from "./task-schedule-trigger"
import { PriorityPopover } from "./priority-popover"
import { ProjectPopover } from "./project-popover"
import { AssigneeManagementPopover } from "@/components/task/assignee-management-popover"
import { AssigneeBadges } from "@/components/task/assignee-badges"
import { SubtaskContent } from "./subtask-content"
import { LabelContent } from "./label-content"
import { CommentContent } from "./comment-content"
import { TaskActionsMenu } from "./task-actions-menu"
import { TaskCompletionHistory } from "@/components/task/task-completion-history"
import { ManualTimeLogDialog } from "@/components/dialogs/manual-time-log-dialog"
import { TaskDebugBadge } from "@/components/debug"
import { useDebouncedCallback } from "@/hooks/use-debounced-callback"
import { updateTaskAtom, deleteTaskAtom, toggleTaskAtom } from "@tasktrove/atoms/core/tasks"
import { projectsAtom } from "@tasktrove/atoms/data/base/atoms"
import { selectedTaskAtom } from "@tasktrove/atoms/ui/selection"
import { draggingTaskIdsAtom } from "@tasktrove/atoms/ui/drag"
import { focusTaskActionAtom } from "@tasktrove/atoms/ui/task-focus"
import { addCommentAtom } from "@tasktrove/atoms/core/tasks"
import { log } from "@/lib/utils/logger"
import { labelsAtom, settingsAtom, tasksAtom } from "@tasktrove/atoms/data/base/atoms"
import { addLabelAndWaitForRealIdAtom } from "@tasktrove/atoms/core/labels"
import type { Task, TaskTimeLog } from "@tasktrove/types/core"
import type { LabelId, TaskId } from "@tasktrove/types/id"
import { toast } from "@/lib/toast"
import {
  buildDeleteTimeLogRequest,
  formatDurationSummary,
  formatLocalDateString,
  formatLoggedDuration,
  formatTimeSpan,
  getTaskEstimationProgress,
  getTaskScopedTimeLogs,
} from "@/lib/utils/timer-session-logger"
import {
  extractImageFilesFromDataTransfer,
  hasFileDrag,
  uploadImageFiles,
} from "@/lib/utils/description-images"
import { pomodoroTimerAtom } from "@tasktrove/atoms/ui/pomodoro"
import { getPriorityTextColor } from "@/lib/color-utils"
import { DEFAULT_COLOR_PALETTE } from "@tasktrove/constants"
import { CurrencyRewardPopover } from "@/components/task/currency-reward-popover"
import { CurrencyRewardBadge } from "@/components/task/currency-reward-badge"
import { draggable } from "@atlaskit/pragmatic-drag-and-drop/element/adapter"
import { setCustomNativeDragPreview } from "@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview"
import { useResetSortOnDrag } from "@/hooks/use-reset-sort-on-drag"

// Constants
const SIDE_PANEL_WIDTH = 420 // Comfortable reading/editing width in overlay mode

// Custom draggable component for side panel task dragging
function SidePanelDragHandle({
  taskId,
  taskTitle,
  children,
}: {
  taskId: Task["id"]
  taskTitle: string
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { applyDefaultSort, restorePreviousSort } = useResetSortOnDrag()
  const setDraggingTaskIds = useSetAtom(draggingTaskIdsAtom)

  useEffect(() => {
    const element = ref.current
    if (!element) return

    return draggable({
      element,
      getInitialData: () => ({
        type: "list-item",
        id: taskId,
        ids: [taskId],
        index: 0,
        rect: element.getBoundingClientRect(),
      }),
      onGenerateDragPreview: ({ nativeSetDragImage }) => {
        setCustomNativeDragPreview({
          nativeSetDragImage,
          render: ({ container }) => {
            // Create a custom task-like preview
            const preview = document.createElement("div")
            preview.className =
              "bg-background border border-border rounded-lg shadow-lg p-3 flex items-center gap-2 min-w-[200px] max-w-[300px]"
            preview.style.transform = "rotate(2deg)"

            // Add grip icon using textContent for safety
            const grip = document.createElement("div")
            grip.textContent = "⋮⋮"
            grip.className = "text-muted-foreground flex-shrink-0 text-xs"

            // Add task title
            const title = document.createElement("div")
            title.textContent = taskTitle
            title.className = "text-sm font-medium text-foreground truncate flex-1"

            preview.appendChild(grip)
            preview.appendChild(title)

            container.appendChild(preview)
          },
        })
      },
      onDragStart: () => {
        applyDefaultSort()
        setDraggingTaskIds([taskId])
      },
      onDrop: () => {
        restorePreviousSort()
        setDraggingTaskIds([])
      },
    })
  }, [applyDefaultSort, restorePreviousSort, setDraggingTaskIds, taskId, taskTitle])

  return <div ref={ref}>{children}</div>
}
// Shared task panel content component
interface TaskPanelContentProps {
  task: Task
  className?: string
  onAddComment: (content: string) => void
  onAddLabel: (labelName?: string) => void
  onRemoveLabel: (labelId: LabelId) => void
  getTaskProject: () => { id: string; name: string; color: string } | null
  markdownEnabled: boolean
}

function formatTimeLogDateLabel(dateStr: string): string {
  const today = new Date()
  const todayStr = formatLocalDateString(today)
  if (dateStr === todayStr) return "Today"

  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  if (dateStr === formatLocalDateString(yesterday)) return "Yesterday"

  const [yearStr, monthStr, dayStr] = dateStr.split("-")
  const year = Number(yearStr)
  const month = Number(monthStr)
  const day = Number(dayStr)
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return dateStr
  }
  const parsed = new Date(year, month - 1, day)
  return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

const EMPTY_TIME_LOGS: readonly TaskTimeLog[] = []
const emptyTimeLogsAtom = atom<readonly TaskTimeLog[]>(EMPTY_TIME_LOGS)
emptyTimeLogsAtom.debugLabel = "emptyTimeLogsAtom"

function areTimeLogsEqual(a: readonly TaskTimeLog[], b: readonly TaskTimeLog[]): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false
  }
  return true
}

const recurringScopedTimeLogsAtom = atomFamily((taskId: TaskId) => {
  const derived = selectAtom(
    tasksAtom,
    (tasks): readonly TaskTimeLog[] => {
      if (!Array.isArray(tasks)) return EMPTY_TIME_LOGS
      const target = tasks.find((t) => t.id === taskId)
      if (!target || !target.timeLogs || target.timeLogs.length === 0) {
        return EMPTY_TIME_LOGS
      }
      return getTaskScopedTimeLogs(target, tasks)
    },
    areTimeLogsEqual,
  )
  derived.debugLabel = `recurringScopedTimeLogsAtom:${taskId}`
  return derived
})

const TaskLoggedTimeSection = React.memo(function TaskLoggedTimeSection({
  task,
  use24HourTime,
  openNewTrigger,
}: {
  task: Task
  use24HourTime: boolean
  openNewTrigger: number
}) {
  const updateTask = useSetAtom(updateTaskAtom)
  const needsRecurringTimeLogScoping = Boolean(
    task.recurring && task.timeLogs && task.timeLogs.length > 0,
  )
  const recurringScopedLogs = useAtomValue(
    needsRecurringTimeLogScoping ? recurringScopedTimeLogsAtom(task.id) : emptyTimeLogsAtom,
  )
  const scopedTimeLogs = useMemo(
    () =>
      needsRecurringTimeLogScoping
        ? Array.isArray(recurringScopedLogs)
          ? recurringScopedLogs
          : EMPTY_TIME_LOGS
        : (task.timeLogs ?? EMPTY_TIME_LOGS),
    [needsRecurringTimeLogScoping, recurringScopedLogs, task.timeLogs],
  )
  const pomodoro = useAtomValue(pomodoroTimerAtom)
  const [manualTimeLogOpen, setManualTimeLogOpen] = useState(false)
  const [editingTimeLog, setEditingTimeLog] = useState<TaskTimeLog | null>(null)
  const [liveNow, setLiveNow] = useState(() => Date.now())

  useEffect(() => {
    if (openNewTrigger > 0) {
      setEditingTimeLog(null)
      setManualTimeLogOpen(true)
    }
  }, [openNewTrigger])

  const isActiveTimerForTask =
    pomodoro.taskId === task.id &&
    (pomodoro.sessionType === "work" || pomodoro.sessionType === "stopwatch")

  useEffect(() => {
    if (!isActiveTimerForTask || !pomodoro.isRunning) return
    setLiveNow(Date.now())
    const interval = window.setInterval(() => setLiveNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [isActiveTimerForTask, pomodoro.isRunning])

  const activeTimerElapsedSeconds = isActiveTimerForTask
    ? (pomodoro.isRunning && pomodoro.startTime
        ? pomodoro.elapsedTime + Math.max(0, liveNow - pomodoro.startTime)
        : pomodoro.elapsedTime) / 1000
    : 0

  const estimationProgress = useMemo(() => {
    const taskForProgress =
      scopedTimeLogs === (task.timeLogs ?? EMPTY_TIME_LOGS)
        ? task
        : { ...task, timeLogs: [...scopedTimeLogs] }
    return getTaskEstimationProgress(taskForProgress, activeTimerElapsedSeconds)
  }, [task, scopedTimeLogs, activeTimerElapsedSeconds])

  const sortedTimeLogs = useMemo(
    () =>
      [...scopedTimeLogs].sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date)
        return b.startTime.localeCompare(a.startTime)
      }),
    [scopedTimeLogs],
  )

  const handleEditTimeLog = useCallback((entry: TaskTimeLog) => {
    setEditingTimeLog(entry)
    setManualTimeLogOpen(true)
  }, [])

  const handleDeleteTimeLog = useCallback(
    (entry: TaskTimeLog) => {
      void updateTask({ updateRequest: buildDeleteTimeLogRequest(task, entry.id) })
      toast.success("Removed logged time entry")
    },
    [task, updateTask],
  )

  return (
    <>
      {(sortedTimeLogs.length > 0 || estimationProgress.hasEstimate) && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm text-foreground font-bold">Logged Time</h3>
            {estimationProgress.hasEstimate ? (
              <span className="text-xs font-medium text-foreground">
                {formatDurationSummary(estimationProgress.totalSeconds)} /{" "}
                {formatDurationSummary(estimationProgress.estimatedSeconds)}
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">
                {formatDurationSummary(estimationProgress.totalSeconds)} total
              </span>
            )}
          </div>

          {estimationProgress.hasEstimate && (
            <div className="space-y-1">
              <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                <div
                  className={cn(
                    "h-full transition-all duration-300",
                    estimationProgress.isOverEstimate
                      ? "bg-amber-500"
                      : estimationProgress.remainingSeconds === 0
                        ? "bg-emerald-500"
                        : "bg-primary",
                  )}
                  style={{ width: `${estimationProgress.percent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{estimationProgress.percent}% of estimate</span>
                <span
                  className={cn(
                    "font-medium",
                    estimationProgress.isOverEstimate
                      ? "text-amber-600 dark:text-amber-400"
                      : estimationProgress.remainingSeconds === 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-muted-foreground",
                  )}
                >
                  {estimationProgress.isOverEstimate
                    ? `+${formatDurationSummary(estimationProgress.overSeconds)} over`
                    : estimationProgress.remainingSeconds === 0
                      ? "Estimate met"
                      : `${formatDurationSummary(estimationProgress.remainingSeconds)} remaining`}
                </span>
              </div>
              {estimationProgress.subtasksEstimatedSeconds > 0 && (
                <div className="text-[11px] text-muted-foreground">
                  {estimationProgress.ownEstimatedSeconds > 0
                    ? `Includes ${formatDurationSummary(estimationProgress.ownEstimatedSeconds)} task + ${formatDurationSummary(estimationProgress.subtasksEstimatedSeconds)} subtasks`
                    : `From subtasks (${formatDurationSummary(estimationProgress.subtasksEstimatedSeconds)})`}
                </div>
              )}
            </div>
          )}

          {sortedTimeLogs.length > 0 && (
            <div className="space-y-1.5">
              {sortedTimeLogs.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-muted/30 px-3 py-1.5 text-xs"
                >
                  <div className="min-w-0 truncate text-foreground">
                    <span className="font-medium">{formatTimeLogDateLabel(entry.date)}, </span>
                    <span>{formatTimeSpan(entry.startTime, entry.endTime, use24HourTime)}</span>
                    <span className="text-muted-foreground">
                      {" "}
                      ({formatLoggedDuration(entry.durationSeconds)})
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 flex-shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-foreground cursor-pointer"
                      onClick={() => handleEditTimeLog(entry)}
                      aria-label="Edit logged time"
                      title="Edit logged time"
                    >
                      <Pencil className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive cursor-pointer"
                      onClick={() => handleDeleteTimeLog(entry)}
                      aria-label="Delete logged time"
                      title="Delete logged time"
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {manualTimeLogOpen && (
        <ManualTimeLogDialog
          open={manualTimeLogOpen}
          onOpenChange={(nextOpen) => {
            setManualTimeLogOpen(nextOpen)
            if (!nextOpen) setEditingTimeLog(null)
          }}
          defaultTaskId={task.id}
          editingLog={editingTimeLog}
        />
      )}
    </>
  )
})

const TaskPanelContent = React.memo(function TaskPanelContent({
  task,
  className = "",
  onAddComment,
  onAddLabel,
  onRemoveLabel,
  getTaskProject,
  markdownEnabled,
}: TaskPanelContentProps) {
  const isMobile = useIsMobile()
  const { t } = useTranslation("task")
  const updateTask = useSetAtom(updateTaskAtom)
  const settings = useAtomValue(settingsAtom)
  const use24HourTime = Boolean(settings.uiSettings.use24HourTime)
  const [openNewTimeLogCounter, setOpenNewTimeLogCounter] = useState(0)
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [isNotesDragOver, setIsNotesDragOver] = useState(false)
  const [previewImage, setPreviewImage] = useState<{ src: string; alt: string } | null>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)

  const handleOpenNewTimeLog = useCallback(() => {
    setOpenNewTimeLogCounter((count) => count + 1)
  }, [])

  const handleUploadNotesImages = useCallback(
    async (files: File[], currentDraftText?: string) => {
      if (files.length === 0) return

      setIsUploadingImage(true)
      try {
        const uploaded = await uploadImageFiles(files)
        if (uploaded.length > 0) {
          const snippets = uploaded.map((item) => item.markdown)
          const baseText = (currentDraftText ?? task.notes ?? "").trimEnd()
          const nextNotes = baseText ? `${baseText}\n${snippets.join("\n")}` : snippets.join("\n")

          void updateTask({ updateRequest: { id: task.id, notes: nextNotes } })
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to upload image"
        toast.error(message)
      } finally {
        setIsUploadingImage(false)
      }
    },
    [task.notes, task.id, updateTask],
  )

  // Visual flash when metadata changes
  const getFlashClass = useTaskMetadataFlash(task)

  return (
    <div className={cn("space-y-2", className)}>
      {/* Debug Badge */}
      <TaskDebugBadge task={task} />

      {/* Due Date & Assignment Section */}
      <div className="space-y-3">
        <div className={cn(isPro() && "grid grid-cols-2 gap-2.5")}>
          {/* Due Date */}
          <TaskSchedulePopover taskId={task.id}>
            <TaskScheduleTrigger
              dueDate={task.dueDate}
              dueTime={task.dueTime}
              recurring={task.recurring}
              recurringMode={task.recurringMode}
              completed={task.completed}
              variant="panel"
              className={cn("text-sm font-medium truncate", getFlashClass("schedule"))}
              fallbackLabel={t("sidePanel.dueDate.placeholder", "Due Date")}
            />
          </TaskSchedulePopover>

          {/* Assignment */}
          {isPro() && (
            <AssigneeManagementPopover task={task}>
              <button
                type="button"
                className={cn(
                  "flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer hover:bg-accent/50 transition-colors duration-200 bg-muted/30 border border-transparent hover:border-border/50 text-muted-foreground w-full text-left",
                  getFlashClass("assignees"),
                )}
              >
                <Users className="h-4 w-4" />
                <div className="flex-1 min-w-0">
                  <AssigneeBadges task={task} className="gap-1" />
                </div>
              </button>
            </AssigneeManagementPopover>
          )}
        </div>
      </div>

      {/* Organization Section - Priority & Project */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          {/* Priority */}
          <PriorityPopover task={task}>
            <div
              className={cn(
                "flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer hover:bg-accent/50 transition-colors duration-200 bg-muted/30 border border-transparent hover:border-border/50",
                task.priority < 4 ? getPriorityTextColor(task.priority) : "text-muted-foreground",
                getFlashClass("priority"),
              )}
            >
              <Flag className="h-4 w-4" />
              <span className="text-sm font-medium">
                {task.priority < 4
                  ? `P${task.priority}`
                  : t("sidePanel.category.priority", "Priority")}
              </span>
            </div>
          </PriorityPopover>

          {/* Project */}
          <ProjectPopover task={task}>
            <div
              className={cn(
                "flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer hover:bg-accent/50 transition-all duration-200 bg-muted/30 border border-transparent hover-border-border/50 text-muted-foreground",
                getFlashClass("project"),
              )}
            >
              {(() => {
                const project = getTaskProject()
                return project ? (
                  <>
                    <Folder className="size-4" style={{ color: project.color }} />
                    <span className="text-sm font-medium truncate">{project.name}</span>
                  </>
                ) : (
                  <>
                    <Folder className="h-4 w-4" />
                    <span className="text-sm font-medium">
                      {t("sidePanel.category.project", "Project")}
                    </span>
                  </>
                )
              })()}
            </div>
          </ProjectPopover>

          {/* Task Reward (currency) */}
          {isPro() && (
            <div className="col-span-2">
              <CurrencyRewardPopover task={task}>
                <CurrencyRewardBadge task={task} />
              </CurrencyRewardPopover>
            </div>
          )}

          {/* Manual Time Log */}
          <div className="col-span-2">
            <button
              type="button"
              onClick={handleOpenNewTimeLog}
              className="flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer hover:bg-accent/50 transition-colors duration-200 bg-muted/30 border border-transparent hover:border-border/50 text-muted-foreground w-full text-left"
            >
              <Clock className="h-4 w-4" />
              <span className="text-sm font-medium">Log time to Calendar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Logged Time & Estimation Progress (isolated so 1s timer ticks don't re-render Notes/Subtasks) */}
      <TaskLoggedTimeSection
        task={task}
        use24HourTime={use24HourTime}
        openNewTrigger={openNewTimeLogCounter}
      />

      {/* Description Section (plain compact text) */}
      <div className="space-y-2">
        <h3 className="text-sm text-foreground font-bold">
          {t("sidePanel.description.title", "Description")}
        </h3>
        <EditableDiv
          data-testid="editable-div"
          value={task.description || ""}
          onChange={(value: string) =>
            updateTask({ updateRequest: { id: task.id, description: value } })
          }
          className="text-sm text-muted-foreground rounded-lg min-h-[44px] px-2.5 py-2 transition-colors duration-200 min-w-56 max-w-lg bg-muted/30 focus:border-1"
          placeholder={t("sidePanel.description.placeholder", "Add description...")}
          multiline={true}
          allowEmpty={true}
        />
      </div>

      {/* Notes Section (rich Markdown + inline images) */}
      <div
        className={cn(
          "space-y-2 rounded-lg transition-all",
          isNotesDragOver && "ring-2 ring-primary/50 bg-primary/5 p-1 -m-1",
        )}
        onPaste={(event) => {
          const imageFiles = extractImageFilesFromDataTransfer(event.clipboardData)
          if (imageFiles.length === 0) return
          event.preventDefault()
          event.stopPropagation()
          void handleUploadNotesImages(imageFiles)
        }}
        onDragEnter={(event) => {
          if (!hasFileDrag(event.dataTransfer)) return
          event.preventDefault()
          event.stopPropagation()
          setIsNotesDragOver(true)
        }}
        onDragOver={(event) => {
          if (!hasFileDrag(event.dataTransfer)) return
          event.preventDefault()
          event.stopPropagation()
          event.dataTransfer.dropEffect = "copy"
          if (!isNotesDragOver) setIsNotesDragOver(true)
        }}
        onDragLeave={(event) => {
          if (
            !(event.relatedTarget instanceof Node) ||
            !event.currentTarget.contains(event.relatedTarget)
          ) {
            setIsNotesDragOver(false)
          }
        }}
        onDrop={(event) => {
          setIsNotesDragOver(false)
          const imageFiles = extractImageFilesFromDataTransfer(event.dataTransfer)
          if (imageFiles.length === 0) return
          event.preventDefault()
          event.stopPropagation()
          void handleUploadNotesImages(imageFiles)
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm text-foreground font-bold">
            {t("sidePanel.notes.title", "Notes")}
          </h3>
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            disabled={isUploadingImage}
            aria-label="Insert image"
            title="Insert image"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
          >
            {isUploadingImage ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ImagePlus className="h-4 w-4" />
            )}
          </button>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            multiple
            data-testid="notes-image-input"
            className="hidden"
            onChange={(event) => {
              const selectedFiles = event.target.files ? Array.from(event.target.files) : []
              if (selectedFiles.length > 0) {
                void handleUploadNotesImages(selectedFiles)
              }
              event.target.value = ""
            }}
          />
        </div>
        <MarkdownEditableDiv
          data-testid="notes-editable-div"
          value={task.notes || ""}
          onChange={(value: string) => updateTask({ updateRequest: { id: task.id, notes: value } })}
          onImageUpload={handleUploadNotesImages}
          onImageClick={setPreviewImage}
          className="text-sm text-muted-foreground rounded-lg min-h-[72px] px-2.5 py-2 transition-colors duration-200 min-w-56 max-w-lg bg-muted/30 focus:border-1"
          placeholder={t("sidePanel.notes.placeholder", "Add notes or drop images...")}
          multiline={true}
          allowEmpty={true}
          markdownEnabled={markdownEnabled}
        />
      </div>

      {/* Full-size Image Lightbox */}
      <Dialog
        open={Boolean(previewImage)}
        onOpenChange={(open) => {
          if (!open) setPreviewImage(null)
        }}
      >
        <DialogContent className="max-w-4xl p-4">
          <DialogHeader>
            <DialogTitle className="truncate text-sm">
              {previewImage?.alt || "Image preview"}
            </DialogTitle>
          </DialogHeader>
          {previewImage && (
            <div className="flex items-center justify-center overflow-auto max-h-[80vh]">
              {/* eslint-disable-next-line @next/next/no-img-element -- dynamically served user upload */}
              <img
                src={previewImage.src}
                alt={previewImage.alt}
                className="max-w-full max-h-[75vh] rounded-md object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Task Completion History Section */}
      <TaskCompletionHistory task={task} />

      {/* Subtasks Section */}
      <div className="space-y-3">
        <h3 className="text-sm text-foreground font-bold">
          {t("sidePanel.subtasks.title", "Subtasks")}
        </h3>
        <SubtaskContent task={task} mode="inline" scrollToBottomKey={1} />
      </div>

      {/* Tags/Labels Section */}
      <div className="space-y-3">
        <h3 className="text-sm text-foreground font-bold">
          {t("sidePanel.labels.title", "Labels")}
        </h3>
        <LabelContent
          task={task}
          onAddLabel={onAddLabel}
          onRemoveLabel={onRemoveLabel}
          mode="inline"
        />
      </div>

      {/* Comments Section */}
      <div className="space-y-3">
        <h3 className="text-sm text-foreground font-bold">
          {t("sidePanel.comments.title", "Comments")}
        </h3>
        <CommentContent task={task} onAddComment={onAddComment} mode="inline" />
      </div>

      {/* Attachments feature removed */}

      {/* Keyboard Shortcuts Hint */}
      {!isMobile && (
        <div className="pt-4 mt-2 border-t border-border/50">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <div className="flex items-center gap-1">
              <kbd className="px-2 py-1 bg-muted/50 border border-border/50 rounded text-xs font-mono">
                Space
              </kbd>
              <span>{t("sidePanel.shortcuts.toggle", "Toggle")}</span>
            </div>
            <div className="flex items-center gap-1">
              <kbd className="px-2 py-1 bg-muted/50 border border-border/50 rounded text-xs font-mono">
                Esc
              </kbd>
              <span>{t("sidePanel.shortcuts.close", "Close")}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
})

interface TaskSidePanelProps {
  isOpen: boolean
  onClose: () => void
  variant?: "overlay" | "resizable"
}

export function TaskSidePanel({ isOpen, onClose, variant = "overlay" }: TaskSidePanelProps) {
  const isMobile = useIsMobile()
  const [isAutoSaving, setIsAutoSaving] = useState(false)
  const mobileSnapPoints = [0.9, 1]
  const [activeSnapPoint, setActiveSnapPoint] = useState<number | string | null>(0.9)
  const { t } = useTranslation("task")

  // Atom actions
  const updateTask = useSetAtom(updateTaskAtom)
  const toggleTask = useSetAtom(toggleTaskAtom)
  const addComment = useSetAtom(addCommentAtom)
  const addLabelAndWaitForRealId = useSetAtom(addLabelAndWaitForRealIdAtom)
  const deleteTask = useSetAtom(deleteTaskAtom)
  const focusTask = useSetAtom(focusTaskActionAtom)

  // Atom values
  const task = useAtomValue(selectedTaskAtom)
  const allLabels = useAtomValue(labelsAtom)
  const allProjects = useAtomValue(projectsAtom)
  const settings = useAtomValue(settingsAtom)

  // Context menu - always visible in side panel
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false)

  const handleArchiveToggle = useCallback(
    (archived: boolean) => {
      if (!task) return
      updateTask({ updateRequest: { id: task.id, archived } })
    },
    [task, updateTask],
  )

  // clean up states when side panel is closed
  useEffect(() => {
    if (!isOpen) {
      setActionsMenuOpen(false)
    }
  }, [isOpen])

  // Auto-save with per-taskId patch coalescing and flush on task switch / unmount
  const pendingSaveRef = useRef<{
    taskId: TaskId
    updates: Partial<Task>
  } | null>(null)

  const flushPendingSave = useCallback(() => {
    const pending = pendingSaveRef.current
    if (!pending) return
    pendingSaveRef.current = null
    log.debug(
      { module: "tasks", taskId: pending.taskId, updates: pending.updates },
      "Auto-saving task updates",
    )
    void updateTask({ updateRequest: { id: pending.taskId, ...pending.updates } })
    setIsAutoSaving(false)
  }, [updateTask])

  const debouncedFlush = useDebouncedCallback(flushPendingSave, 500)

  const autoSave = useCallback(
    (updates: Partial<Task>) => {
      if (!task) return
      if (pendingSaveRef.current && pendingSaveRef.current.taskId !== task.id) {
        flushPendingSave()
      }
      setIsAutoSaving(true)
      const existing = pendingSaveRef.current
      pendingSaveRef.current = {
        taskId: task.id,
        updates: {
          ...(existing?.updates ?? {}),
          ...updates,
        },
      }
      debouncedFlush()
    },
    [task, flushPendingSave, debouncedFlush],
  )

  useEffect(() => {
    if (pendingSaveRef.current && pendingSaveRef.current.taskId !== task?.id) {
      flushPendingSave()
    }
  }, [task?.id, flushPendingSave])

  useEffect(() => {
    return () => {
      flushPendingSave()
    }
  }, [flushPendingSave])

  // Get project information for this task
  const getTaskProject = useCallback(() => {
    if (!task?.projectId || !allProjects.length) return null
    return allProjects.find((project) => project.id === task.projectId) || null
  }, [task?.projectId, allProjects])

  // Handle adding labels
  const handleAddLabel = useCallback(
    async (labelName?: string) => {
      if (!task) return
      const labelToAdd = labelName?.trim()
      if (labelToAdd) {
        const existingLabel = allLabels.find(
          (label) => label.name.toLowerCase() === labelToAdd.toLowerCase(),
        )

        let labelId: LabelId | undefined
        if (!existingLabel) {
          const randomColor =
            DEFAULT_COLOR_PALETTE[Math.floor(Math.random() * DEFAULT_COLOR_PALETTE.length)]

          // Wait for the real label ID from the server
          labelId = await addLabelAndWaitForRealId({
            name: labelToAdd,
            color: randomColor,
          })
        } else {
          labelId = existingLabel.id
        }

        // Guard against undefined labelId
        if (!labelId) return

        if (!task.labels.includes(labelId)) {
          const updatedLabels = [...task.labels, labelId]
          autoSave({ labels: updatedLabels })
        }
      }
    },
    [task, allLabels, addLabelAndWaitForRealId, autoSave],
  )

  // Handle removing labels
  const handleRemoveLabel = useCallback(
    (labelIdToRemove: LabelId) => {
      if (!task) return
      const updatedLabels = task.labels.filter((labelId) => labelId !== labelIdToRemove)
      autoSave({ labels: updatedLabels })
    },
    [task, autoSave],
  )

  // Handle adding comments
  const handleAddComment = useCallback(
    (content: string) => {
      if (!task) return
      addComment({ taskId: task.id, content })
    },
    [task, addComment],
  )

  // Task panel shortcuts are now handled by the unified keyboard system
  // in main-layout-wrapper.tsx to ensure proper context management

  if (!isOpen || !task) return null

  // Mobile: Bottom drawer
  if (isMobile) {
    const isFullyExpanded = activeSnapPoint === 1

    return (
      <Drawer
        open={isOpen}
        onOpenChange={() => onClose()}
        direction="bottom"
        snapPoints={mobileSnapPoints}
        activeSnapPoint={activeSnapPoint}
        setActiveSnapPoint={setActiveSnapPoint}
        // Keep overlay visible even at the initial snap point
        fadeFromIndex={0}
      >
        <DrawerContent
          className={cn(
            "focus:outline-none [&>div:first-child]:cursor-grab [&>div:first-child]:active:cursor-grabbing",
            isFullyExpanded ? "!max-h-[95vh]" : "!max-h-[70vh]",
          )}
          thinHandle={isMobile}
        >
          <DrawerHeader className={cn("pb-3 text-center", "pt-0")}>
            <DrawerTitle className="sr-only">
              {t("sidePanel.title", "Task Details: {{- title}}", { title: task.title })}
            </DrawerTitle>
            <div className="flex items-center gap-1">
              <TaskCheckbox
                checked={task.completed}
                onCheckedChange={() => toggleTask(task.id)}
                hasDescription={Boolean(task.description?.trim() || task.notes?.trim())}
                className="flex-shrink-0"
              />
              <div className="flex-1 flex items-center gap-2 min-w-0 truncate">
                <EditableDiv
                  data-testid="editable-div"
                  value={task.title}
                  onChange={(value: string) => autoSave({ title: value })}
                  className={cn(
                    "text-lg font-medium w-fit max-w-xs hover:bg-accent px-2 py-1 rounded min-w-0",
                    task.completed ? "text-muted-foreground" : "text-foreground",
                  )}
                  placeholder={t("sidePanel.taskTitle.placeholder", "Task title...")}
                />
                {/* Favorite feature removed */}
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => focusTask(task.id)}
                  className="h-8 w-8 flex-shrink-0"
                  title="Focus on task in list"
                >
                  <Crosshair className="h-4 w-4" />
                </Button>
                <TaskActionsMenu
                  task={task}
                  isVisible={true}
                  onDeleteClick={() => deleteTask(task.id)}
                  onArchiveToggle={handleArchiveToggle}
                  isSubTask={false}
                  open={actionsMenuOpen}
                  onOpenChange={setActionsMenuOpen}
                />
              </div>
            </div>
          </DrawerHeader>

          <div
            className={cn(
              "flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-muted scrollbar-track-transparent",
              isFullyExpanded ? "" : "pb-2",
            )}
          >
            <div className="p-4">
              <TaskPanelContent
                task={task}
                onAddComment={handleAddComment}
                onAddLabel={handleAddLabel}
                onRemoveLabel={handleRemoveLabel}
                getTaskProject={getTaskProject}
                markdownEnabled={settings.general.markdownEnabled}
              />
            </div>
          </div>

          {/* Auto-save indicator for mobile */}
          {isAutoSaving && (
            <div className="flex-shrink-0 border-t border-border/50 bg-background/95 backdrop-blur-sm">
              <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground px-4 py-3">
                <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
                <span>{t("sidePanel.autoSave.saving", "Saving...")}</span>
              </div>
            </div>
          )}
        </DrawerContent>
      </Drawer>
    )
  }

  // Desktop: Right side panel (responsive width)
  return (
    <div
      className={cn(
        "bg-background/95 backdrop-blur-sm border-l border-border/50 flex flex-col transition-transform duration-300 ease-in-out",
        variant === "overlay"
          ? "absolute top-0 right-0 z-30 shadow-lg translate-x-0 h-full"
          : "w-full shadow-none h-full",
      )}
      style={variant === "overlay" ? { width: `${SIDE_PANEL_WIDTH}px` } : undefined}
    >
      {/* Fixed Header */}
      <div className="flex-shrink-0 border-b border-border/50 bg-background/95 backdrop-blur-sm">
        <div className="py-4 px-1">
          <div className="flex items-center gap-1">
            {/* Drag handle for desktop */}
            <SidePanelDragHandle taskId={task.id} taskTitle={task.title}>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 flex-shrink-0 cursor-grab hover:bg-muted/50"
                title="Drag task"
              >
                <GripVertical className="h-4 w-4" />
              </Button>
            </SidePanelDragHandle>
            <TaskCheckbox
              checked={task.completed}
              onCheckedChange={() => toggleTask(task.id)}
              hasDescription={Boolean(task.description?.trim() || task.notes?.trim())}
              className="flex-shrink-0"
            />
            <div className="flex-1 flex items-center gap-2 min-w-0 truncate">
              <EditableDiv
                data-testid="editable-div"
                value={task.title}
                onChange={(value: string) => autoSave({ title: value })}
                className={cn(
                  "text-lg font-medium w-fit max-w-xs hover:bg-accent px-2 py-1 rounded min-w-0",
                  task.completed ? "text-muted-foreground" : "text-foreground",
                )}
                placeholder="Task title..."
              />
              {/* Favorite feature removed */}
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => focusTask(task.id)}
                className="h-8 w-8 flex-shrink-0"
                title="Focus on task in list"
              >
                <Crosshair className="h-4 w-4" />
              </Button>
              <TaskActionsMenu
                task={task}
                isVisible={true}
                onDeleteClick={() => deleteTask(task.id)}
                onArchiveToggle={handleArchiveToggle}
                isSubTask={false}
                open={actionsMenuOpen}
                onOpenChange={setActionsMenuOpen}
              />
              <Button
                variant="ghost"
                size="icon"
                onClick={onClose}
                className="h-8 w-8 flex-shrink-0"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-muted scrollbar-track-transparent">
        <div className="p-3 pb-6">
          <TaskPanelContent
            task={task}
            onAddComment={handleAddComment}
            onAddLabel={handleAddLabel}
            onRemoveLabel={handleRemoveLabel}
            getTaskProject={getTaskProject}
            markdownEnabled={settings.general.markdownEnabled}
          />
        </div>
      </div>

      {/* Fixed Footer - Auto-save indicator */}
      {isAutoSaving && (
        <div className="flex-shrink-0 border-t border-border/50 bg-background/95 backdrop-blur-sm">
          <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground px-4 py-3">
            <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
            <span>Saving...</span>
          </div>
        </div>
      )}
    </div>
  )
}
