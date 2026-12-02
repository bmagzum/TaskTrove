import type { Task } from "@tasktrove/types/core";

/**
 * Formats time in seconds to human readable format (e.g., "1h", "30m", "1h 30m")
 */
export function formatTime(seconds: number): string {
  if (seconds === 0) return "";

  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);

  if (h === 0) {
    return `${m}m`;
  } else if (m === 0) {
    return `${h}h`;
  } else {
    return `${h}h ${m}m`;
  }
}

/**
 * Sums positive estimation durations (in seconds) across a task's subtasks.
 */
export function getSubtasksEstimation(task: Task): number {
  return task.subtasks.reduce(
    (total, subtask) => total + Math.max(0, subtask.estimation ?? 0),
    0,
  );
}

/**
 * Returns the combined estimation (in seconds) of a task's own direct estimation
 * plus all of its subtasks' estimations.
 */
export function getTaskTotalEstimation(task: Task): number {
  const ownEstimation = Math.max(0, task.estimation ?? 0);
  return ownEstimation + getSubtasksEstimation(task);
}

/**
 * Gets the effective estimation for a task, combining its direct estimation
 * with the sum of its subtasks' estimations while preserving the breakdown.
 */
export function getEffectiveEstimation(task: Task): {
  estimation: number;
  ownEstimation: number;
  subtasksEstimation: number;
  isFromSubtasks: boolean;
} {
  const ownEstimation = Math.max(0, task.estimation ?? 0);
  const subtasksEstimation = getSubtasksEstimation(task);
  const estimation = ownEstimation + subtasksEstimation;
  const isFromSubtasks = subtasksEstimation > 0;

  return {
    estimation,
    ownEstimation,
    subtasksEstimation,
    isFromSubtasks,
  };
}
