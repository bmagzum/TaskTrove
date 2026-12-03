import type { Task, TaskTimeLog } from "@tasktrove/types/core"

type TaskWithTimeLogs = Pick<
  Task,
  "id" | "completed" | "completedAt" | "dueDate" | "createdAt" | "timeLogs"
>

function toTimestamp(value: Date | string | undefined): number {
  if (!value) return Number.POSITIVE_INFINITY
  const date = value instanceof Date ? value : new Date(value)
  const time = date.getTime()
  return Number.isFinite(time) ? time : Number.POSITIVE_INFINITY
}

/**
 * Compares two tasks to determine which task is the canonical (earliest completed)
 * owner of a shared `timeLog.id`.
 * Returns a negative number if `candidate` should take ownership over `current`.
 */
function compareCanonicalOwner(candidate: TaskWithTimeLogs, current: TaskWithTimeLogs): number {
  if (candidate.completed !== current.completed) {
    return candidate.completed ? -1 : 1
  }

  const candidateCompleted = toTimestamp(candidate.completedAt)
  const currentCompleted = toTimestamp(current.completedAt)
  if (candidateCompleted !== currentCompleted) {
    return candidateCompleted - currentCompleted
  }

  const candidateDue = toTimestamp(candidate.dueDate)
  const currentDue = toTimestamp(current.dueDate)
  if (candidateDue !== currentDue) {
    return candidateDue - currentDue
  }

  return toTimestamp(candidate.createdAt) - toTimestamp(current.createdAt)
}

/**
 * Builds a map from each `timeLog.id` to its canonical owner `task.id`.
 * When legacy recurring completions duplicated the same `timeLog.id` onto both an
 * earlier completed occurrence and a newer/active occurrence, the earliest completed
 * occurrence is chosen as the canonical owner.
 */
export function resolveCanonicalTimeLogOwners(
  tasks: readonly TaskWithTimeLogs[],
): Map<string, string> {
  const ownerByLogId = new Map<string, TaskWithTimeLogs>()

  for (const task of tasks) {
    if (!task.timeLogs || task.timeLogs.length === 0) continue
    for (const log of task.timeLogs) {
      const currentOwner = ownerByLogId.get(log.id)
      if (!currentOwner || compareCanonicalOwner(task, currentOwner) < 0) {
        ownerByLogId.set(log.id, task)
      }
    }
  }

  const ownerIdByLogId = new Map<string, string>()
  ownerByLogId.forEach((owner, logId) => {
    ownerIdByLogId.set(logId, owner.id)
  })
  return ownerIdByLogId
}

/**
 * Idempotently removes stale duplicate `timeLog.id` entries from newer/active
 * recurring task occurrences while preserving every historical log on its earliest
 * completed owner.
 */
export function migrateDuplicateRecurringTimeLogs<
  T extends TaskWithTimeLogs & { timeLogs?: TaskTimeLog[] },
>(tasks: T[]): { tasks: T[]; migratedCount: number } {
  const ownerIdByLogId = resolveCanonicalTimeLogOwners(tasks)
  let migratedCount = 0

  const migratedTasks = tasks.map((task) => {
    if (!task.timeLogs || task.timeLogs.length === 0) {
      return task
    }

    const filteredLogs = task.timeLogs.filter((log) => ownerIdByLogId.get(log.id) === task.id)
    if (filteredLogs.length === task.timeLogs.length) {
      return task
    }

    migratedCount += 1
    return {
      ...task,
      timeLogs: filteredLogs,
    }
  })

  return { tasks: migratedTasks, migratedCount }
}
