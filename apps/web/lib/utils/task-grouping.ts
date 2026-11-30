import type { Label, Project, Task, TaskGroupBy } from "@tasktrove/types/core"
import { INBOX_PROJECT_ID } from "@tasktrove/types/constants"
import { IMPORT_PRIORITY_COLORS } from "@tasktrove/constants"

export interface TaskGroup {
  id: string
  title: string
  color?: string
  tasks: Task[]
}

function startOfLocalDay(date: Date): Date {
  const normalized = new Date(date)
  normalized.setHours(0, 0, 0, 0)
  return normalized
}

/**
 * Groups an already-filtered/sorted task array into ordered display groups.
 * Returns only non-empty groups so the UI stays uncluttered.
 */
export function groupTasks(
  tasks: Task[],
  groupBy: TaskGroupBy,
  projects: Project[],
  labels: Label[],
  now: Date = new Date(),
): TaskGroup[] {
  if (groupBy === "none" || tasks.length === 0) {
    return []
  }

  switch (groupBy) {
    case "project": {
      const projectById = new Map(projects.map((p) => [p.id, p]))
      const buckets = new Map<string, TaskGroup>()

      for (const task of tasks) {
        const pid = task.projectId ?? INBOX_PROJECT_ID
        const project = projectById.get(pid)
        const id = pid === INBOX_PROJECT_ID ? "inbox" : pid
        const existing = buckets.get(id)
        if (existing) {
          existing.tasks.push(task)
        } else {
          buckets.set(id, {
            id,
            title: project?.name ?? "Inbox",
            color: project?.color ?? "#6b7280",
            tasks: [task],
          })
        }
      }

      // Put Inbox first, then projects in their existing order
      const ordered: TaskGroup[] = []
      const inboxBucket = buckets.get("inbox")
      if (inboxBucket) {
        ordered.push(inboxBucket)
        buckets.delete("inbox")
      }
      for (const project of projects) {
        const bucket = buckets.get(project.id)
        if (bucket) {
          ordered.push(bucket)
          buckets.delete(project.id)
        }
      }
      for (const remaining of buckets.values()) {
        ordered.push(remaining)
      }
      return ordered
    }

    case "priority": {
      const priorityDefs: Array<{ priority: 1 | 2 | 3 | 4; title: string; color: string }> = [
        { priority: 1, title: "High Priority", color: IMPORT_PRIORITY_COLORS[1] },
        { priority: 2, title: "Medium Priority", color: IMPORT_PRIORITY_COLORS[2] },
        { priority: 3, title: "Low Priority", color: IMPORT_PRIORITY_COLORS[3] },
        { priority: 4, title: "No Priority", color: IMPORT_PRIORITY_COLORS[4] },
      ]

      return priorityDefs
        .map(({ priority, title, color }) => ({
          id: `priority-${priority}`,
          title,
          color,
          tasks: tasks.filter((task) => task.priority === priority),
        }))
        .filter((group) => group.tasks.length > 0)
    }

    case "dueDate": {
      const today = startOfLocalDay(now)
      const tomorrow = new Date(today)
      tomorrow.setDate(today.getDate() + 1)
      const nextWeekEnd = new Date(today)
      nextWeekEnd.setDate(today.getDate() + 7)

      const overdue: TaskGroup = {
        id: "due-overdue",
        title: "Overdue",
        color: "#ef4444",
        tasks: [],
      }
      const todayBucket: TaskGroup = {
        id: "due-today",
        title: "Today",
        color: "#10b981",
        tasks: [],
      }
      const tomorrowBucket: TaskGroup = {
        id: "due-tomorrow",
        title: "Tomorrow",
        color: "#3b82f6",
        tasks: [],
      }
      const next7Days: TaskGroup = {
        id: "due-next-7-days",
        title: "Next 7 Days",
        color: "#8b5cf6",
        tasks: [],
      }
      const later: TaskGroup = { id: "due-later", title: "Later", color: "#6b7280", tasks: [] }
      const noDate: TaskGroup = {
        id: "due-none",
        title: "No Due Date",
        color: "#9ca3af",
        tasks: [],
      }

      for (const task of tasks) {
        if (!task.dueDate) {
          noDate.tasks.push(task)
          continue
        }
        const rawDate = task.dueDate instanceof Date ? task.dueDate : new Date(task.dueDate)
        if (Number.isNaN(rawDate.getTime())) {
          noDate.tasks.push(task)
          continue
        }
        const dueDay = startOfLocalDay(rawDate)
        if (dueDay.getTime() < today.getTime()) {
          overdue.tasks.push(task)
        } else if (dueDay.getTime() === today.getTime()) {
          todayBucket.tasks.push(task)
        } else if (dueDay.getTime() === tomorrow.getTime()) {
          tomorrowBucket.tasks.push(task)
        } else if (dueDay.getTime() <= nextWeekEnd.getTime()) {
          next7Days.tasks.push(task)
        } else {
          later.tasks.push(task)
        }
      }

      return [overdue, todayBucket, tomorrowBucket, next7Days, later, noDate].filter(
        (group) => group.tasks.length > 0,
      )
    }

    case "label": {
      const labelById = new Map(labels.map((l) => [l.id, l]))
      const buckets = new Map<string, TaskGroup>()
      const unlabeled: Task[] = []

      for (const task of tasks) {
        if (task.labels.length === 0) {
          unlabeled.push(task)
          continue
        }
        for (const labelId of task.labels) {
          const label = labelById.get(labelId)
          const existing = buckets.get(labelId)
          if (existing) {
            existing.tasks.push(task)
          } else {
            buckets.set(labelId, {
              id: `label-${labelId}`,
              title: label?.name ?? "Unknown Label",
              color: label?.color ?? "#6b7280",
              tasks: [task],
            })
          }
        }
      }

      const ordered: TaskGroup[] = []
      for (const label of labels) {
        const bucket = buckets.get(label.id)
        if (bucket) {
          ordered.push(bucket)
          buckets.delete(label.id)
        }
      }
      for (const remaining of buckets.values()) {
        ordered.push(remaining)
      }
      if (unlabeled.length > 0) {
        ordered.push({
          id: "label-none",
          title: "No Label",
          color: "#9ca3af",
          tasks: unlabeled,
        })
      }
      return ordered
    }
  }
}
