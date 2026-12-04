"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { Play, Pause, RotateCcw, CircleStop, Timer, Clock, SlidersHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import type { TaskId } from "@tasktrove/types/id"
import { settingsAtom, tasksAtom } from "@tasktrove/atoms/data/base/atoms"
import { taskAtoms, updateTaskAtom } from "@tasktrove/atoms/core/tasks"
import { toast } from "@/lib/toast"
import {
  buildTimerTaskUpdate,
  clampMinLogMinutes,
  formatDurationSummary,
  formatLoggedDuration,
  getTaskEstimationProgress,
  timerMinLogMinutesAtom,
} from "@/lib/utils/timer-session-logger"
import { ManualTimeLogDialog } from "@/components/dialogs/manual-time-log-dialog"
import {
  pomodoroTimerAtom,
  pausePomodoroAtom,
  resumePomodoroAtom,
  switchPomodoroModeAtom,
  resetPomodoroAtom,
  completePomodoroSessionAtom,
  updatePomodoroSettingsAtom,
  type PomodoroSessionType,
  type PomodoroTimerState,
} from "@tasktrove/atoms/ui/pomodoro"

interface PomodoroTimerProps {
  taskId?: string
  taskTitle?: string
  onSessionComplete?: (duration: number, type: "work" | "break") => void
}

const SESSION_MODES: Array<{ id: PomodoroSessionType; label: string }> = [
  { id: "work", label: "Focus" },
  { id: "short-break", label: "Short" },
  { id: "long-break", label: "Long" },
  { id: "stopwatch", label: "Timer" },
]

function getSessionDurationMs(state: PomodoroTimerState): number {
  if (state.sessionType === "work") return state.workDuration * 60 * 1000
  if (state.sessionType === "short-break") return state.shortBreakDuration * 60 * 1000
  if (state.sessionType === "long-break") return state.longBreakDuration * 60 * 1000
  return 0
}

function formatClock(ms: number, countUp: boolean): string {
  const totalSeconds = countUp
    ? Math.floor(Math.max(0, ms) / 1000)
    : Math.ceil(Math.max(0, ms) / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
  }
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
}

function clampDurationMinutes(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(180, Math.max(1, Math.round(value)))
}

export function PomodoroTimer({ taskId, taskTitle, onSessionComplete }: PomodoroTimerProps) {
  const [state, setState] = useAtom(pomodoroTimerAtom)
  const pausePomodoro = useSetAtom(pausePomodoroAtom)
  const resumePomodoro = useSetAtom(resumePomodoroAtom)
  const switchPomodoroMode = useSetAtom(switchPomodoroModeAtom)
  const resetPomodoro = useSetAtom(resetPomodoroAtom)
  const completeSession = useSetAtom(completePomodoroSessionAtom)
  const updatePomodoroSettings = useSetAtom(updatePomodoroSettingsAtom)
  const allTasks = useAtomValue(tasksAtom)
  const settings = useAtomValue(settingsAtom)
  const use24HourTime = Boolean(settings.uiSettings.use24HourTime)
  const taskById = useAtomValue(taskAtoms.derived.taskById)
  const updateTask = useSetAtom(updateTaskAtom)
  const storedMinMinutes = useAtomValue(timerMinLogMinutesAtom)
  const minMinutes = clampMinLogMinutes(storedMinMinutes)

  const [showDurations, setShowDurations] = useState(false)
  const [manualLogOpen, setManualLogOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const lastSyncedPropTaskIdRef = useRef<string | undefined>(undefined)

  const activeTaskId = state.taskId ?? null
  const linkedTask = activeTaskId
    ? (taskById.get(activeTaskId) ?? allTasks.find((t) => t.id === activeTaskId))
    : undefined
  const isStopwatch = state.sessionType === "stopwatch"
  const isLoggableMode = state.sessionType === "work" || isStopwatch

  const selectableTasks = useMemo(
    () => allTasks.filter((t) => !t.archived && (!t.completed || t.id === activeTaskId)),
    [allTasks, activeTaskId],
  )

  // Sync incoming taskId prop ONLY when the prop itself changes (e.g. launched from task menu/panel)
  // so selecting a different task (or "No task") in the dropdown is never overwritten back.
  useEffect(() => {
    if (taskId && taskId !== lastSyncedPropTaskIdRef.current) {
      lastSyncedPropTaskIdRef.current = taskId
      setState((prev) => ({
        ...prev,
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- taskId prop comes from Task["id"]
        taskId: taskId as TaskId,
        taskTitle: taskTitle ?? prev.taskTitle,
      }))
    } else if (!taskId) {
      lastSyncedPropTaskIdRef.current = undefined
    }
  }, [taskId, taskTitle, setState])

  const handleSelectTask = (value: string) => {
    if (value === "__none__") {
      setState((prev) => ({
        ...prev,
        taskId: null,
        taskTitle: null,
      }))
      return
    }
    const chosen = allTasks.find((t) => t.id === value)
    if (!chosen) return
    setState((prev) => ({
      ...prev,
      taskId: chosen.id,
      taskTitle: chosen.title,
    }))
  }

  const logSessionToTask = useCallback(
    (durationSeconds: number) => {
      if (!isLoggableMode || !linkedTask) return false
      const endedAt = new Date()
      const startedAt = new Date(endedAt.getTime() - Math.max(0, durationSeconds * 1000))
      const result = buildTimerTaskUpdate({
        task: linkedTask,
        startedAt,
        endedAt,
        durationSeconds,
        minMinutes,
        source: isStopwatch ? "stopwatch" : "pomodoro",
        use24HourTime,
      })
      if (result.skipped) {
        toast.info(`Session under ${result.minMinutes} min minimum — not logged to Calendar`)
        return true
      }
      void updateTask({ updateRequest: result.updateRequest })
      const modeLabel = isStopwatch ? "Timer" : "Pomodoro"
      toast.success(
        `Logged ${formatLoggedDuration(result.loggedSeconds)} ${modeLabel} (${result.timeSpanLabel})`,
      )
      return true
    },
    [isLoggableMode, isStopwatch, linkedTask, minMinutes, updateTask, use24HourTime],
  )

  // Tick every 250ms while running so the clock stays smooth and accurate
  useEffect(() => {
    if (!state.isRunning) return
    setNow(Date.now())
    const interval = window.setInterval(() => {
      setNow(Date.now())
    }, 250)
    return () => window.clearInterval(interval)
  }, [state.isRunning])

  const totalMs = getSessionDurationMs(state)
  const elapsedMs =
    state.isRunning && state.startTime
      ? state.elapsedTime + Math.max(0, now - state.startTime)
      : state.elapsedTime
  const remainingMs = isStopwatch ? elapsedMs : Math.max(0, totalMs - elapsedMs)
  const progressPct = !isStopwatch && totalMs > 0 ? Math.min(100, (elapsedMs / totalMs) * 100) : 0

  // Automatically complete countdown sessions when they reach 00:00
  useEffect(() => {
    if (isStopwatch || !state.isRunning || remainingMs > 0) return
    const completedType = state.sessionType === "work" ? "work" : "break"
    const durationSeconds = Math.round(totalMs / 1000)
    if (completedType === "work") {
      if (!linkedTask) {
        pausePomodoro()
        toast.info("Please select a task first to log this session to Calendar")
        return
      }
      logSessionToTask(durationSeconds)
    }
    completeSession()
    onSessionComplete?.(durationSeconds, completedType)
  }, [
    isStopwatch,
    state.isRunning,
    state.sessionType,
    remainingMs,
    totalMs,
    linkedTask,
    pausePomodoro,
    completeSession,
    logSessionToTask,
    onSessionComplete,
  ])

  const handleToggleRun = () => {
    if (state.isRunning) {
      pausePomodoro()
      return
    }
    if (state.elapsedTime > 0) {
      resumePomodoro()
      return
    }
    const nowMs = Date.now()
    setNow(nowMs)
    setState((prev) => ({
      ...prev,
      isRunning: true,
      startTime: nowMs,
      taskId: prev.taskId ?? activeTaskId,
      taskTitle: linkedTask?.title ?? taskTitle ?? prev.taskTitle,
    }))
  }

  const handleStopAndLog = () => {
    if (!linkedTask) {
      pausePomodoro()
      toast.info("Please select a task first to log this session to Calendar")
      return
    }
    const durationSeconds = elapsedMs / 1000
    logSessionToTask(durationSeconds)
    resetPomodoro()
  }

  const canStopAndLog = isLoggableMode && (state.isRunning || state.elapsedTime > 0)

  const liveElapsedSeconds = isLoggableMode ? elapsedMs / 1000 : 0
  const estimateProgress = linkedTask
    ? getTaskEstimationProgress(linkedTask, liveElapsedSeconds)
    : null
  const savedEstimateProgress = linkedTask ? getTaskEstimationProgress(linkedTask, 0) : null
  const quickSelectMinutes =
    savedEstimateProgress?.hasEstimate &&
    savedEstimateProgress.remainingMinutes > 0 &&
    savedEstimateProgress.remainingMinutes <= 180
      ? savedEstimateProgress.remainingMinutes
      : null

  const handleUseEstimateDuration = () => {
    if (!quickSelectMinutes) return
    const nextDuration = clampDurationMinutes(quickSelectMinutes, 25)
    updatePomodoroSettings({ workDuration: nextDuration })
    if (state.sessionType === "work" && state.elapsedTime > 0) {
      resetPomodoro()
    }
    toast.success(`Focus timer set to ${formatDurationSummary(nextDuration * 60)}`)
  }

  return (
    <div className="w-full max-w-[calc(100vw-1rem)] sm:w-[390px] p-4 sm:p-6 space-y-5 bg-card rounded-lg">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Timer className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold">
            {isStopwatch ? "Focus Timer" : "Pomodoro Timer"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {state.sessionsCompleted} {state.sessionsCompleted === 1 ? "session" : "sessions"}
          </span>
          <Button
            type="button"
            variant={showDurations ? "secondary" : "ghost"}
            size="icon"
            className="h-7 w-7 cursor-pointer"
            onClick={() => setShowDurations((v) => !v)}
            title="Customize Pomodoro minutes"
            aria-label="Customize Pomodoro minutes"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Mode Selector (Focus / Short / Long / Timer) — preserves progress across switches */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-md bg-muted">
        {SESSION_MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            onClick={() => switchPomodoroMode(mode.id)}
            className={cn(
              "text-xs font-medium py-1.5 px-2 rounded-sm transition-colors cursor-pointer",
              state.sessionType === mode.id
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {mode.label}
          </button>
        ))}
      </div>

      {/* Collapsible Custom Minutes Editor */}
      {showDurations && (
        <div className="grid grid-cols-3 gap-2 p-3 rounded-md bg-muted/50 border border-border">
          <label className="space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground block">Focus (m)</span>
            <Input
              type="number"
              min={1}
              max={180}
              value={state.workDuration}
              onChange={(e) =>
                updatePomodoroSettings({
                  workDuration: clampDurationMinutes(Number(e.target.value), 25),
                })
              }
              className="h-7 px-2 text-xs text-center"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground block">Short (m)</span>
            <Input
              type="number"
              min={1}
              max={180}
              value={state.shortBreakDuration}
              onChange={(e) =>
                updatePomodoroSettings({
                  shortBreakDuration: clampDurationMinutes(Number(e.target.value), 5),
                })
              }
              className="h-7 px-2 text-xs text-center"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground block">Long (m)</span>
            <Input
              type="number"
              min={1}
              max={180}
              value={state.longBreakDuration}
              onChange={(e) =>
                updatePomodoroSettings({
                  longBreakDuration: clampDurationMinutes(Number(e.target.value), 15),
                })
              }
              className="h-7 px-2 text-xs text-center"
            />
          </label>
        </div>
      )}

      {/* Task Selector */}
      <div className="w-full min-w-0 space-y-2">
        <Select value={activeTaskId ?? "__none__"} onValueChange={handleSelectTask}>
          <SelectTrigger
            className="h-8 w-full max-w-full min-w-0 overflow-hidden text-xs bg-muted/40"
            aria-label="Select task for timer"
            title={linkedTask?.title}
          >
            <span className="block min-w-0 flex-1 truncate text-left">
              <SelectValue placeholder="Select a task..." />
            </span>
          </SelectTrigger>
          <SelectContent className="w-[var(--radix-select-trigger-width)] max-w-full">
            <SelectItem value="__none__">No task selected</SelectItem>
            {selectableTasks.map((t) => (
              <SelectItem key={t.id} value={t.id} className="min-w-0" title={t.title}>
                <span className="block min-w-0 truncate">{t.title}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Live Progress Against Task Estimate */}
        {estimateProgress &&
          (estimateProgress.hasEstimate || estimateProgress.totalSeconds > 0) && (
            <div className="rounded-md bg-muted/40 border border-border/60 px-3 py-2 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-foreground">
                  {estimateProgress.hasEstimate
                    ? `${formatDurationSummary(estimateProgress.totalSeconds)} / ${formatDurationSummary(estimateProgress.estimatedSeconds)}`
                    : `Logged: ${formatDurationSummary(estimateProgress.totalSeconds)}`}
                </span>
                {estimateProgress.hasEstimate && (
                  <span
                    className={cn(
                      "font-medium",
                      estimateProgress.isOverEstimate
                        ? "text-amber-600 dark:text-amber-400"
                        : estimateProgress.remainingSeconds === 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-muted-foreground",
                    )}
                  >
                    {estimateProgress.isOverEstimate
                      ? `+${formatDurationSummary(estimateProgress.overSeconds)} over`
                      : estimateProgress.remainingSeconds === 0
                        ? "Estimate met"
                        : `${formatDurationSummary(estimateProgress.remainingSeconds)} left`}
                  </span>
                )}
              </div>

              {estimateProgress.hasEstimate && (
                <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                  <div
                    className={cn(
                      "h-full transition-all duration-300",
                      estimateProgress.isOverEstimate
                        ? "bg-amber-500"
                        : estimateProgress.remainingSeconds === 0
                          ? "bg-emerald-500"
                          : "bg-primary",
                    )}
                    style={{ width: `${estimateProgress.percent}%` }}
                  />
                </div>
              )}

              {state.sessionType === "work" &&
                !state.isRunning &&
                quickSelectMinutes !== null &&
                quickSelectMinutes !== state.workDuration && (
                  <div className="pt-0.5 flex justify-end">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleUseEstimateDuration}
                      className="h-6 px-2 text-[11px] cursor-pointer"
                    >
                      {savedEstimateProgress && savedEstimateProgress.loggedSeconds > 0
                        ? `Use remaining (${formatDurationSummary(quickSelectMinutes * 60)})`
                        : `Use estimate (${formatDurationSummary(quickSelectMinutes * 60)})`}
                    </Button>
                  </div>
                )}
            </div>
          )}
      </div>

      {/* Clock Display */}
      <div className="text-center space-y-3 py-2">
        <div className="text-5xl font-mono font-semibold tracking-tight text-foreground">
          {formatClock(remainingMs, isStopwatch)}
        </div>
        {!isStopwatch && (
          <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>

      {/* Main Controls: Reset | Start/Pause | Stop & Log */}
      <div className="flex items-center justify-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => resetPomodoro()}
          title="Reset timer"
          aria-label="Reset timer"
          className="cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
        </Button>

        <Button
          type="button"
          size="default"
          onClick={handleToggleRun}
          className="min-w-[116px] gap-2 cursor-pointer"
        >
          {state.isRunning ? (
            <>
              <Pause className="h-4 w-4" />
              Pause
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              {state.elapsedTime > 0 ? "Resume" : "Start"}
            </>
          )}
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled={!canStopAndLog}
          onClick={handleStopAndLog}
          title="Stop & Log to Calendar"
          aria-label="Stop & Log to Calendar"
          className="hover:bg-red-50 hover:text-red-700 hover:border-red-200 cursor-pointer"
        >
          <CircleStop className="h-4 w-4" />
        </Button>
      </div>

      {/* Footer row: Manual Time Entry */}
      <div className="flex justify-center pt-3 border-t border-border">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setManualLogOpen(true)}
          className="h-7 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <Clock className="h-3.5 w-3.5" />
          Log time manually
        </Button>
      </div>

      <ManualTimeLogDialog
        open={manualLogOpen}
        onOpenChange={setManualLogOpen}
        defaultTaskId={activeTaskId}
      />
    </div>
  )
}
