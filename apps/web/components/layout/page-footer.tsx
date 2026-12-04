"use client"

import { useEffect, useMemo, useState } from "react"
import { useAtomValue, useSetAtom } from "jotai"
import { useRouter } from "next/navigation"
import { CheckCircle, Calendar, Timer, CircleStop } from "lucide-react"
import { taskListForViewAtom } from "@tasktrove/atoms/ui/task-counts"
import { settingsAtom } from "@tasktrove/atoms/data/base/atoms"
import { completedTasksTodayAtom, taskAtoms, updateTaskAtom } from "@tasktrove/atoms/core/tasks"
import { getViewStateAtom } from "@tasktrove/atoms/ui/views"
import { showPomodoroAtom } from "@tasktrove/atoms/ui/dialogs"
import {
  pomodoroTimerAtom,
  pausePomodoroAtom,
  resetPomodoroAtom,
} from "@tasktrove/atoms/ui/pomodoro"
import { toast } from "@/lib/toast"
import {
  buildTimerTaskUpdate,
  clampMinLogMinutes,
  formatLoggedDuration,
  timerMinLogMinutesAtom,
} from "@/lib/utils/timer-session-logger"
import type { ViewId } from "@tasktrove/types/id"
import { ContentPopover } from "@/components/ui/content-popover"
import { Button } from "@/components/ui/button"
import { TaskItem } from "@/components/task/task-item"
import type { Task } from "@tasktrove/types/core"
import { sortTasksByViewState } from "@tasktrove/atoms/utils/view-sorting"
import { FocusTimerDisplay } from "@/components/task/focus-timer-display"
import { useTranslation } from "@tasktrove/i18n"
import { TaskSortControls } from "@/components/task/task-sort-controls"
interface PageFooterProps {
  className?: string
}

function TaskListContent({
  tasks,
  title,
  icon,
  titleRoutePath,
  sortViewId,
}: {
  tasks: Task[]
  title: string
  icon: React.ReactNode
  titleRoutePath?: string
  sortViewId?: ViewId
}) {
  const router = useRouter()

  // Translation setup
  const { t } = useTranslation("layout")

  return (
    <div className="space-y-3 p-4">
      {/* Header - Similar to subtask popover */}
      <div className="flex items-center justify-between">
        {titleRoutePath ? (
          <button
            type="button"
            onClick={() => router.push(titleRoutePath)}
            aria-label={`${title} view`}
            className="inline-flex items-center gap-2 font-medium text-sm text-left underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
          >
            {icon}
            <span>{title}</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            {icon}
            <span className="font-medium text-sm">{title}</span>
          </div>
        )}
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>
            {tasks.length}{" "}
            {tasks.length === 1 ? t("footer.task", "task") : t("footer.tasks", "tasks")}
          </span>
          {sortViewId ? <TaskSortControls viewId={sortViewId} className="h-7 w-7" /> : null}
        </div>
      </div>

      {/* Tasks List */}
      {tasks.length > 0 ? (
        <div className="space-y-1 max-h-64 overflow-y-auto">
          {tasks.map((task) => (
            <TaskItem key={task.id} taskId={task.id} variant="minimal" />
          ))}
        </div>
      ) : (
        <div className="text-center text-muted-foreground py-4">
          <p className="text-sm">
            {t("footer.no", "No {{title}}", { title: title.toLowerCase() })}
          </p>
        </div>
      )}
    </div>
  )
}

function PomodoroFooterTrigger() {
  const pomodoro = useAtomValue(pomodoroTimerAtom)
  const setShowPomodoro = useSetAtom(showPomodoroAtom)
  const pausePomodoro = useSetAtom(pausePomodoroAtom)
  const resetPomodoro = useSetAtom(resetPomodoroAtom)
  const taskById = useAtomValue(taskAtoms.derived.taskById)
  const settings = useAtomValue(settingsAtom)
  const use24HourTime = Boolean(settings.uiSettings.use24HourTime)
  const updateTask = useSetAtom(updateTaskAtom)
  const storedMinMinutes = useAtomValue(timerMinLogMinutesAtom)
  const minMinutes = clampMinLogMinutes(storedMinMinutes)
  const [now, setNow] = useState(() => Date.now())

  const isRunning = pomodoro.isRunning
  const isStopwatch = pomodoro.sessionType === "stopwatch"
  const isLoggableMode = pomodoro.sessionType === "work" || isStopwatch
  const hasElapsedOrRunning = isRunning || pomodoro.elapsedTime > 0

  useEffect(() => {
    if (!isRunning) return
    setNow(Date.now())
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [isRunning])

  const elapsedMs =
    pomodoro.isRunning && pomodoro.startTime
      ? pomodoro.elapsedTime + Math.max(0, now - pomodoro.startTime)
      : pomodoro.elapsedTime

  const getClockLabel = () => {
    if (!hasElapsedOrRunning) {
      return "Pomodoro"
    }

    if (isStopwatch) {
      const totalSeconds = Math.floor(Math.max(0, elapsedMs) / 1000)
      const hours = Math.floor(totalSeconds / 3600)
      const minutes = Math.floor((totalSeconds % 3600) / 60)
      const seconds = totalSeconds % 60
      if (hours > 0) {
        return `${hours}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
      }
      return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
    }

    const durationMin =
      pomodoro.sessionType === "work"
        ? pomodoro.workDuration
        : pomodoro.sessionType === "short-break"
          ? pomodoro.shortBreakDuration
          : pomodoro.longBreakDuration
    const totalMs = durationMin * 60 * 1000
    const remainingSec = Math.ceil(Math.max(0, totalMs - elapsedMs) / 1000)
    const minutes = Math.floor(remainingSec / 60)
    const seconds = remainingSec % 60
    return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
  }

  const handleInlineStopAndLog = () => {
    const linkedTask = pomodoro.taskId ? taskById.get(pomodoro.taskId) : undefined
    if (!linkedTask) {
      pausePomodoro()
      setShowPomodoro(true)
      toast.info("Please select a task first to log this session to Calendar")
      return
    }
    const durationSeconds = elapsedMs / 1000
    const endedAt = new Date()
    const startedAt = new Date(endedAt.getTime() - Math.max(0, elapsedMs))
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
    } else {
      void updateTask({ updateRequest: result.updateRequest })
      const modeLabel = isStopwatch ? "Timer" : "Pomodoro"
      toast.success(
        `Logged ${formatLoggedDuration(result.loggedSeconds)} ${modeLabel} (${result.timeSpanLabel})`,
      )
    }
    resetPomodoro()
  }

  return (
    <div className="flex items-center gap-1 shrink-0">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setShowPomodoro(true)}
        aria-label="Open Pomodoro Timer"
        title="Open Pomodoro Timer (Ctrl/Cmd + Shift + P)"
        className="flex items-center gap-1.5 h-auto px-2 py-1 hover:bg-transparent hover:text-foreground text-muted-foreground whitespace-nowrap cursor-pointer"
      >
        <Timer className={isRunning ? "size-4 text-primary" : "size-4"} />
        <span
          className={
            hasElapsedOrRunning ? "font-mono font-medium text-foreground" : "text-xs font-medium"
          }
        >
          {getClockLabel()}
        </span>
      </Button>

      {isLoggableMode && hasElapsedOrRunning && (
        <Button
          variant="ghost"
          size="icon"
          onClick={handleInlineStopAndLog}
          aria-label="Stop & Log to Calendar"
          title="Stop & Log to Calendar"
          className="h-6 w-6 text-muted-foreground hover:text-red-600 cursor-pointer"
        >
          <CircleStop className="size-3.5" />
        </Button>
      )}
    </div>
  )
}

export function PageFooter({ className }: PageFooterProps) {
  // Task counts - using the same filtered atom as the "today" view for consistency
  const completedTasksToday = useAtomValue(completedTasksTodayAtom)
  const todayTasks = useAtomValue(taskListForViewAtom("today"))
  const todayViewStateAtom = useMemo(() => getViewStateAtom("today"), [])
  const todayViewState = useAtomValue(todayViewStateAtom)
  const dueTodayCount = todayTasks.length
  const sortedTodayTasks = sortTasksByViewState([...todayTasks], todayViewState)

  // Translation setup
  const { t } = useTranslation("layout")

  const todayRouteContext = {
    pathname: "/today",
    viewId: "today",
    routeType: "standard",
  } as const

  return (
    <div
      className={`bg-background border-t border-muted-foreground/60 px-2 sm:px-4 py-2 flex items-center justify-between gap-2 text-xs sm:text-sm min-w-0 overflow-x-hidden ${className ?? ""}`}
    >
      {/* Left: Task counts */}
      <div className="flex items-center gap-2 sm:gap-4 text-muted-foreground min-w-0 flex-1">
        <ContentPopover
          content={
            <TaskListContent
              tasks={Array.isArray(completedTasksToday) ? completedTasksToday : []}
              title={t("footer.completedToday", "Completed Today")}
              icon={<CheckCircle className="h-4 w-4" />}
            />
          }
          className="w-80 p-0"
          align="start"
          side="top"
          exclusive={false}
        >
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("footer.completedToday", "Completed Today")}
            className="flex items-center gap-1 h-auto px-0 py-0 hover:bg-transparent hover:text-foreground cursor-pointer min-w-0"
          >
            <CheckCircle className="size-4 shrink-0" />
            <span className="font-medium text-foreground shrink-0">
              {Array.isArray(completedTasksToday) ? completedTasksToday.length : 0}
            </span>{" "}
            <span className="truncate">{t("footer.completedTodayLabel", "completed today")}</span>
          </Button>
        </ContentPopover>

        <ContentPopover
          content={
            <TaskListContent
              tasks={sortedTodayTasks}
              title={t("footer.dueToday", "Due Today")}
              icon={<Calendar className="h-4 w-4" />}
              titleRoutePath={todayRouteContext.pathname}
              sortViewId={todayRouteContext.viewId}
            />
          }
          className="w-80 p-0"
          align="start"
          side="top"
          exclusive={false}
        >
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("footer.dueToday", "Due Today")}
            className="flex items-center gap-1 h-auto px-0 py-0 hover:bg-transparent hover:text-foreground cursor-pointer min-w-0"
          >
            <Calendar className="size-4 shrink-0" />
            <span className="font-medium text-foreground shrink-0">{dueTodayCount}</span>{" "}
            <span className="truncate">{t("footer.dueTodayLabel", "due today")}</span>
          </Button>
        </ContentPopover>
      </div>

      {/* Right: Pomodoro & Focus timers */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        <PomodoroFooterTrigger />
        <FocusTimerDisplay />
      </div>
    </div>
  )
}
