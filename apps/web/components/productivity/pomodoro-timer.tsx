"use client"

import { useEffect, useState } from "react"
import { useAtom, useSetAtom } from "jotai"
import { Play, Pause, RotateCcw, SkipForward, Timer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { TaskId } from "@tasktrove/types/id"
import {
  pomodoroTimerAtom,
  pausePomodoroAtom,
  resumePomodoroAtom,
  resetPomodoroAtom,
  completePomodoroSessionAtom,
  type PomodoroTimerState,
} from "@tasktrove/atoms/ui/pomodoro"

interface PomodoroTimerProps {
  taskId?: string
  taskTitle?: string
  onSessionComplete?: (duration: number, type: "work" | "break") => void
}

type SessionType = PomodoroTimerState["sessionType"]

const SESSION_MODES: Array<{ id: SessionType; label: string }> = [
  { id: "work", label: "Focus" },
  { id: "short-break", label: "Short Break" },
  { id: "long-break", label: "Long Break" },
]

function getSessionDurationMs(state: PomodoroTimerState): number {
  if (state.sessionType === "work") return state.workDuration * 60 * 1000
  if (state.sessionType === "short-break") return state.shortBreakDuration * 60 * 1000
  return state.longBreakDuration * 60 * 1000
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
}

export function PomodoroTimer({ taskId, taskTitle, onSessionComplete }: PomodoroTimerProps) {
  const [state, setState] = useAtom(pomodoroTimerAtom)
  const pausePomodoro = useSetAtom(pausePomodoroAtom)
  const resumePomodoro = useSetAtom(resumePomodoroAtom)
  const resetPomodoro = useSetAtom(resetPomodoroAtom)
  const completeSession = useSetAtom(completePomodoroSessionAtom)
  const [now, setNow] = useState(() => Date.now())

  // Tick every 250ms while running so the countdown stays smooth and accurate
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
  const remainingMs = Math.max(0, totalMs - elapsedMs)
  const progressPct = totalMs > 0 ? Math.min(100, (elapsedMs / totalMs) * 100) : 0

  // Automatically complete session when countdown reaches 00:00
  useEffect(() => {
    if (!state.isRunning || remainingMs > 0) return
    const completedType = state.sessionType === "work" ? "work" : "break"
    completeSession()
    onSessionComplete?.(Math.round(totalMs / 1000), completedType)
  }, [state.isRunning, state.sessionType, remainingMs, totalMs, completeSession, onSessionComplete])

  const activeTaskTitle = taskTitle ?? state.taskTitle

  const handleToggleRun = () => {
    if (state.isRunning) {
      pausePomodoro()
      return
    }
    if (state.elapsedTime > 0) {
      resumePomodoro()
      return
    }
    setNow(Date.now())
    setState({
      ...state,
      isRunning: true,
      startTime: Date.now(),
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- taskId prop comes from Task["id"]
      taskId: (taskId as TaskId | undefined) ?? state.taskId,
      taskTitle: taskTitle ?? state.taskTitle,
    })
  }

  const handleSelectMode = (sessionType: SessionType) => {
    setState({
      ...state,
      sessionType,
      isRunning: false,
      elapsedTime: 0,
      startTime: null,
    })
  }

  return (
    <div className="w-[340px] sm:w-[380px] p-6 space-y-5 bg-card rounded-lg">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Timer className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold">Pomodoro Timer</span>
        </div>
        <span className="text-xs text-muted-foreground">
          {state.sessionsCompleted} {state.sessionsCompleted === 1 ? "session" : "sessions"} done
        </span>
      </div>

      {/* Mode Selector (25 / 5 / 15) */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-muted">
        {SESSION_MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            onClick={() => handleSelectMode(mode.id)}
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

      {/* Linked Task */}
      {activeTaskTitle && (
        <div className="text-center px-3 py-1.5 rounded-md bg-muted/60">
          <p className="text-xs text-muted-foreground truncate" title={activeTaskTitle}>
            Working on: <span className="font-medium text-foreground">{activeTaskTitle}</span>
          </p>
        </div>
      )}

      {/* Countdown Display */}
      <div className="text-center space-y-3 py-2">
        <div className="text-5xl font-mono font-semibold tracking-tight text-foreground">
          {formatCountdown(remainingMs)}
        </div>
        <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Controls */}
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
          className="min-w-[120px] gap-2 cursor-pointer"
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
          onClick={() => completeSession()}
          title="Skip to next session"
          aria-label="Skip to next session"
          className="cursor-pointer"
        >
          <SkipForward className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
