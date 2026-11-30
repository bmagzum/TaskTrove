"use client"

import { useAtomValue, useSetAtom } from "jotai"
import { useTranslation } from "@tasktrove/i18n"
import { Coffee, Pause, Play, CircleStop } from "lucide-react"
import dynamic from "next/dynamic"
import { Button } from "@/components/ui/button"
import { ContentPopover } from "@/components/ui/content-popover"
import {
  currentFocusTimerElapsedAtom,
  pauseFocusTimerAtom,
  startFocusTimerAtom,
  stopFocusTimerAtom,
} from "@tasktrove/atoms/ui/focus-timer"
import { updateTaskAtom } from "@tasktrove/atoms/core/tasks"
import { settingsAtom } from "@tasktrove/atoms/data/base/atoms"
import { toast } from "@/lib/toast"
import {
  buildTimerTaskUpdate,
  clampMinLogMinutes,
  formatLoggedDuration,
  timerMinLogMinutesAtom,
} from "@/lib/utils/timer-session-logger"
import { cn } from "@/lib/utils"
import { useFocusTimerDisplay } from "@/hooks/use-focus-timer-display"

interface FocusTimerDisplayProps {
  className?: string
}

function FocusTimerDetailsContent() {
  // Translation setup
  const { t } = useTranslation("task")

  const { activeTimer, status, task, displayTime } = useFocusTimerDisplay()
  const elapsedMs = useAtomValue(currentFocusTimerElapsedAtom)
  const pauseTimer = useSetAtom(pauseFocusTimerAtom)
  const resumeTimer = useSetAtom(startFocusTimerAtom)
  const stopTimer = useSetAtom(stopFocusTimerAtom)
  const updateTask = useSetAtom(updateTaskAtom)
  const settings = useAtomValue(settingsAtom)
  const use24HourTime = Boolean(settings.uiSettings.use24HourTime)
  const storedMinMinutes = useAtomValue(timerMinLogMinutesAtom)
  const minMinutes = clampMinLogMinutes(storedMinMinutes)

  if (!activeTimer) {
    return (
      <div className="p-4 text-center text-muted-foreground">
        <p className="text-sm">{t("focusTimer.noActiveTimer", "No active focus timer")}</p>
      </div>
    )
  }

  const handlePauseResume = () => {
    if (status === "running") {
      pauseTimer(activeTimer.taskId)
    } else if (status === "paused") {
      resumeTimer(activeTimer.taskId)
    }
  }

  const handleStop = () => {
    if (task) {
      const endedAt = new Date()
      const startedAt = new Date(endedAt.getTime() - Math.max(0, elapsedMs))
      const result = buildTimerTaskUpdate({
        task,
        startedAt,
        endedAt,
        durationSeconds: elapsedMs / 1000,
        minMinutes,
        source: "focus",
        use24HourTime,
      })
      if (result.skipped) {
        toast.info(`Session under ${result.minMinutes} min minimum — not logged to Calendar`)
      } else {
        void updateTask({ updateRequest: result.updateRequest })
        toast.success(
          `Logged ${formatLoggedDuration(result.loggedSeconds)} focus session (${result.timeSpanLabel})`,
        )
      }
    }
    stopTimer(activeTimer.taskId)
  }

  return (
    <div className="space-y-3 p-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Coffee className="h-4 w-4" />
          <span className="font-medium text-sm">{t("focusTimer.title", "Focus Timer")}</span>
        </div>
        <span className="text-xs text-muted-foreground">
          {status === "running"
            ? t("focusTimer.running", "Running")
            : status === "paused"
              ? t("focusTimer.paused", "Paused")
              : t("focusTimer.stopped", "Stopped")}
        </span>
      </div>

      {/* Timer Display */}
      <div className="text-center">
        {/* Task Info */}
        {task && (
          <div>
            <div className="border-b pb-3">
              <p className="text-sm text-foreground opacity-70 line-clamp-2">{task.title}</p>
            </div>
            <div className="pb-3"></div>
          </div>
        )}
        <div className="text-2xl font-mono font-medium text-foreground">{displayTime}</div>
        <div className="text-sm text-muted-foreground mt-1">
          {status === "running"
            ? t("focusTimer.running", "Running")
            : status === "paused"
              ? t("focusTimer.paused", "Paused")
              : t("focusTimer.stopped", "Stopped")}
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-2 pt-2">
        <Button
          variant="outline"
          size="sm"
          onClick={handlePauseResume}
          className="flex items-center gap-1"
        >
          {status === "running" ? (
            <>
              <Pause className="h-3 w-3" />
              {t("focusTimer.pause", "Pause")}
            </>
          ) : (
            <>
              <Play className="h-3 w-3" />
              {t("focusTimer.resume", "Resume")}
            </>
          )}
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={handleStop}
          className="flex items-center gap-1.5 hover:bg-red-50 hover:text-red-700 hover:border-red-200 cursor-pointer"
        >
          <CircleStop className="h-3.5 w-3.5" />
          {t("focusTimer.stopAndLog", "Stop & Log")}
        </Button>
      </div>
    </div>
  )
}

function FocusTimerDisplayInner({ className }: FocusTimerDisplayProps) {
  const { activeTimer, displayTime } = useFocusTimerDisplay()

  if (!activeTimer) {
    return null
  }

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <ContentPopover
        content={<FocusTimerDetailsContent />}
        className="w-80 p-0"
        align="end"
        side="top"
      >
        <Button
          variant="ghost"
          size="sm"
          className="flex items-center gap-2 h-auto px-2 py-1 hover:bg-transparent hover:text-foreground cursor-pointer"
        >
          <div className="flex items-center gap-1">
            <Coffee className={cn("size-4 text-foreground")} />
            <span className="font-mono font-medium text-foreground">{displayTime}</span>
          </div>
          {/* {task && ( */}
          {/*   <span className="text-xs max-w-32 truncate text-muted-foreground">{task.title}</span> */}
          {/* )} */}
        </Button>
      </ContentPopover>
    </div>
  )
}

// Use ClientOnly pattern to prevent hydration mismatches with localStorage
export const FocusTimerDisplay = dynamic(() => Promise.resolve(FocusTimerDisplayInner), {
  ssr: false, // Disable SSR to prevent hydration mismatch with localStorage
})
