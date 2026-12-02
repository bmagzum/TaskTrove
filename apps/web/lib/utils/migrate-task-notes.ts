const MARKDOWN_IMAGE_PATTERN = /!\[[^\]]*\]\([^)]+\)/

export function taskDescriptionHasMarkdownImage(description: string | undefined): boolean {
  return Boolean(description && MARKDOWN_IMAGE_PATTERN.test(description))
}

/**
 * Idempotently moves any task's `description` containing Markdown images (`![...](...)`)
 * into `task.notes` and clears `task.description` to `""`, leaving plain-text-only
 * descriptions and tasks that already have `notes` untouched.
 */
export function migrateTaskDescriptionImagesToNotes<
  T extends { description?: string; notes?: string },
>(tasks: T[]): { tasks: T[]; migratedCount: number } {
  let migratedCount = 0

  const migratedTasks = tasks.map((task) => {
    if (!taskDescriptionHasMarkdownImage(task.description)) {
      return task
    }
    if (task.notes && task.notes.trim().length > 0) {
      return task
    }

    migratedCount += 1
    return {
      ...task,
      notes: task.description?.trim() ?? "",
      description: "",
    }
  })

  return { tasks: migratedTasks, migratedCount }
}
