"use client"

import { useEffect, useMemo, useState } from "react"
import { useAtomValue, useSetAtom } from "jotai"
import { Clock } from "lucide-react"
import { settingsAtom, tasksAtom } from "@tasktrove/atoms/data/base/atoms"
import { updateTaskAtom } from "@tasktrove/atoms/core/tasks"
import type { TaskTimeLog } from "@tasktrove/types/core"
import type { TaskId } from "@tasktrove/types/id"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "@/lib/toast"
import {
  buildTimerTaskUpdate,
  buildUpdateTimeLogRequest,
  clampMinLogMinutes,
  formatLocalDateString,
  formatLocalTimeString,
  formatLoggedDuration,
  formatTimeSpan,
  minutesToTimeString,
  timerMinLogMinutesAtom,
  timeStringToMinutes,
} from "@/lib/utils/timer-session-logger"

interface ManualTimeLogDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultTaskId?: TaskId | null
  editingLog?: TaskTimeLog | null
}

const MAX_MINUTE_OF_DAY = 23 * 60 + 59

interface TimeFieldInputProps {
  id: string
  value: string // always stored internally as "HH:mm"
  onChange: (nextHHmm: string) => void
  use24HourTime: boolean
}

function to12HourParts(hhmm: string): { text: string; period: "AM" | "PM" } {
  const mins = timeStringToMinutes(hhmm)
  if (mins === null) return { text: "12:00", period: "AM" }
  const hours24 = Math.floor(mins / 60)
  const minutes = (mins % 60).toString().padStart(2, "0")
  const period: "AM" | "PM" = hours24 >= 12 ? "PM" : "AM"
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12
  return { text: `${hours12}:${minutes}`, period }
}

function parseFlexibleTime(
  raw: string,
  use24HourTime: boolean,
  period: "AM" | "PM",
): string | null {
  const trimmed = raw.trim()
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed)
  if (!match) return null
  const hourNum = Number.parseInt(match[1] ?? "", 10)
  const minNum = Number.parseInt(match[2] ?? "", 10)
  if (!Number.isFinite(hourNum) || !Number.isFinite(minNum) || minNum < 0 || minNum > 59) {
    return null
  }
  if (use24HourTime) {
    if (hourNum < 0 || hourNum > 23) return null
    return `${hourNum.toString().padStart(2, "0")}:${minNum.toString().padStart(2, "0")}`
  }
  if (hourNum < 1 || hourNum > 12) return null
  let hour24 = hourNum % 12
  if (period === "PM") hour24 += 12
  return `${hour24.toString().padStart(2, "0")}:${minNum.toString().padStart(2, "0")}`
}

/**
 * Custom time input that strictly follows the app's 12h / 24h setting instead of
 * relying on <input type="time">, which forces the browser/OS locale (often AM/PM).
 */
function TimeFieldInput({ id, value, onChange, use24HourTime }: TimeFieldInputProps) {
  const parts12 = to12HourParts(value)
  const [draft, setDraft] = useState<string>(use24HourTime ? value : parts12.text)
  const [period, setPeriod] = useState<"AM" | "PM">(parts12.period)

  useEffect(() => {
    if (use24HourTime) {
      setDraft(value)
    } else {
      const next = to12HourParts(value)
      setDraft(next.text)
      setPeriod(next.period)
    }
  }, [value, use24HourTime])

  const handleTextChange = (nextText: string) => {
    setDraft(nextText)
    const parsed = parseFlexibleTime(nextText, use24HourTime, period)
    if (parsed) {
      onChange(parsed)
    }
  }

  const handleBlur = () => {
    const parsed = parseFlexibleTime(draft, use24HourTime, period)
    if (parsed) {
      onChange(parsed)
      setDraft(use24HourTime ? parsed : to12HourParts(parsed).text)
    } else {
      setDraft(use24HourTime ? value : to12HourParts(value).text)
    }
  }

  const handleTogglePeriod = () => {
    const nextPeriod: "AM" | "PM" = period === "AM" ? "PM" : "AM"
    setPeriod(nextPeriod)
    const parsed = parseFlexibleTime(draft, false, nextPeriod)
    if (parsed) {
      onChange(parsed)
    }
  }

  if (use24HourTime) {
    return (
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        placeholder="17:00"
        maxLength={5}
        value={draft}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={handleBlur}
        className="font-mono"
        required
      />
    )
  }

  return (
    <div className="flex items-center gap-1.5">
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        placeholder="5:00"
        maxLength={5}
        value={draft}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={handleBlur}
        className="font-mono"
        required
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleTogglePeriod}
        className="px-2.5 font-mono text-xs cursor-pointer flex-shrink-0"
      >
        {period}
      </Button>
    </div>
  )
}

export function ManualTimeLogDialog({
  open,
  onOpenChange,
  defaultTaskId,
  editingLog = null,
}: ManualTimeLogDialogProps) {
  const allTasks = useAtomValue(tasksAtom)
  const safeAllTasks = useMemo(() => (Array.isArray(allTasks) ? allTasks : []), [allTasks])
  const settings = useAtomValue(settingsAtom)
  const use24HourTime = Boolean(settings.uiSettings.use24HourTime)
  const updateTask = useSetAtom(updateTaskAtom)
  const storedMinMinutes = useAtomValue(timerMinLogMinutesAtom)
  const minMinutes = clampMinLogMinutes(storedMinMinutes)
  const isEditing = Boolean(editingLog)

  const selectableTasks = useMemo(
    () => safeAllTasks.filter((t) => !t.archived && (!t.completed || t.id === defaultTaskId)),
    [safeAllTasks, defaultTaskId],
  )

  const [selectedTaskId, setSelectedTaskId] = useState<string>("")
  const [dateStr, setDateStr] = useState<string>(() => formatLocalDateString(new Date()))
  const [startTimeStr, setStartTimeStr] = useState<string>(() => formatLocalTimeString(new Date()))
  const [endTimeStr, setEndTimeStr] = useState<string>(() => {
    const now = new Date()
    const startMins = now.getHours() * 60 + now.getMinutes()
    return minutesToTimeString(Math.min(MAX_MINUTE_OF_DAY, startMins + 25))
  })
  const [durationMinutes, setDurationMinutes] = useState<string>("25")

  useEffect(() => {
    if (!open) return

    if (editingLog) {
      setDateStr(editingLog.date)
      setStartTimeStr(editingLog.startTime)
      setEndTimeStr(editingLog.endTime)
      const mins = Math.max(1, Math.round(editingLog.durationSeconds / 60))
      setDurationMinutes(String(mins))
      if (defaultTaskId) {
        setSelectedTaskId(defaultTaskId)
      }
      return
    }

    const now = new Date()
    const defaultDuration = Math.max(25, minMinutes)
    const startMins = now.getHours() * 60 + now.getMinutes()
    const endMins = Math.min(MAX_MINUTE_OF_DAY, startMins + defaultDuration)
    const actualDuration = Math.max(1, endMins - startMins)

    setDateStr(formatLocalDateString(now))
    setStartTimeStr(minutesToTimeString(startMins))
    setEndTimeStr(minutesToTimeString(endMins))
    setDurationMinutes(String(actualDuration))
    if (defaultTaskId) {
      setSelectedTaskId(defaultTaskId)
    } else if (selectableTasks[0]) {
      setSelectedTaskId(selectableTasks[0].id)
    }
  }, [open, defaultTaskId, editingLog, minMinutes, selectableTasks])

  const handleStartTimeChange = (nextStart: string) => {
    setStartTimeStr(nextStart)
    const startMins = timeStringToMinutes(nextStart)
    const parsedDuration = Number(durationMinutes)
    if (startMins !== null && Number.isFinite(parsedDuration) && parsedDuration > 0) {
      const nextEndMins = Math.min(MAX_MINUTE_OF_DAY, startMins + Math.round(parsedDuration))
      setEndTimeStr(minutesToTimeString(nextEndMins))
    }
  }

  const handleEndTimeChange = (nextEnd: string) => {
    setEndTimeStr(nextEnd)
    const startMins = timeStringToMinutes(startTimeStr)
    const endMins = timeStringToMinutes(nextEnd)
    if (startMins !== null && endMins !== null && endMins > startMins) {
      setDurationMinutes(String(endMins - startMins))
    }
  }

  const handleDurationChange = (nextDuration: string) => {
    setDurationMinutes(nextDuration)
    const startMins = timeStringToMinutes(startTimeStr)
    const parsedDuration = Number(nextDuration)
    if (startMins !== null && Number.isFinite(parsedDuration) && parsedDuration > 0) {
      const nextEndMins = Math.min(MAX_MINUTE_OF_DAY, startMins + Math.round(parsedDuration))
      setEndTimeStr(minutesToTimeString(nextEndMins))
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    const task = allTasks.find((t) => t.id === selectedTaskId)
    if (!task) {
      toast.error("Please select a task to log time for")
      return
    }

    const startMins = timeStringToMinutes(startTimeStr)
    const endMins = timeStringToMinutes(endTimeStr)
    const [yearStr, monthStr, dayStr] = dateStr.split("-")
    const year = Number(yearStr)
    const month = Number(monthStr)
    const day = Number(dayStr)

    if (
      !Number.isFinite(year) ||
      !Number.isFinite(month) ||
      !Number.isFinite(day) ||
      startMins === null ||
      endMins === null
    ) {
      toast.error("Please enter a valid date, start time, and end time")
      return
    }

    if (endMins <= startMins) {
      toast.info("End time must be after start time")
      return
    }

    const computedMinutes = endMins - startMins
    if (computedMinutes < minMinutes) {
      toast.info(`Duration must be at least ${minMinutes} min`)
      return
    }

    const durationSeconds = computedMinutes * 60

    if (editingLog) {
      const updatedLog: TaskTimeLog = {
        ...editingLog,
        date: dateStr,
        startTime: minutesToTimeString(startMins),
        endTime: minutesToTimeString(endMins),
        durationSeconds,
      }
      const updateRequest = buildUpdateTimeLogRequest(task, updatedLog)
      void updateTask({ updateRequest })
      toast.success(
        `Updated logged time (${formatTimeSpan(updatedLog.startTime, updatedLog.endTime, use24HourTime)} · ${formatLoggedDuration(durationSeconds)})`,
      )
      onOpenChange(false)
      return
    }

    const startedAt = new Date(year, month - 1, day, Math.floor(startMins / 60), startMins % 60)
    const endedAt = new Date(year, month - 1, day, Math.floor(endMins / 60), endMins % 60)
    const result = buildTimerTaskUpdate({
      task,
      startedAt,
      endedAt,
      durationSeconds,
      minMinutes,
      source: "manual",
      use24HourTime,
    })

    if (result.skipped) {
      toast.info(`Session under ${result.minMinutes} min minimum — not logged to Calendar`)
      return
    }

    void updateTask({ updateRequest: result.updateRequest })
    toast.success(
      `Logged ${formatLoggedDuration(result.loggedSeconds)} to Calendar (${result.timeSpanLabel})`,
    )
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            {isEditing ? "Edit Logged Time" : "Log Time Manually"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Adjust the date, start time, end time, or duration for this logged session."
              : "Add a time block directly onto your Calendar for a task."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="manual-log-task">Task</Label>
            <Select value={selectedTaskId} onValueChange={setSelectedTaskId} disabled={isEditing}>
              <SelectTrigger id="manual-log-task">
                <SelectValue placeholder="Choose a task..." />
              </SelectTrigger>
              <SelectContent>
                {selectableTasks.map((task) => (
                  <SelectItem key={task.id} value={task.id}>
                    {task.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="manual-log-date">Date</Label>
            <Input
              id="manual-log-date"
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="manual-log-start">Start Time</Label>
              <TimeFieldInput
                id="manual-log-start"
                value={startTimeStr}
                onChange={handleStartTimeChange}
                use24HourTime={use24HourTime}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="manual-log-end">End Time</Label>
              <TimeFieldInput
                id="manual-log-end"
                value={endTimeStr}
                onChange={handleEndTimeChange}
                use24HourTime={use24HourTime}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="manual-log-duration">Duration (minutes)</Label>
            <Input
              id="manual-log-duration"
              type="number"
              min={minMinutes}
              max={1440}
              value={durationMinutes}
              onChange={(e) => handleDurationChange(e.target.value)}
              required
            />
            <p className="text-xs text-muted-foreground">
              Changing Start/End time or Duration automatically updates the other (min: {minMinutes}{" "}
              min).
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button type="submit" className="cursor-pointer">
              {isEditing ? "Save Changes" : "Save to Calendar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
