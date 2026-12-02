import { describe, it, expect } from "vitest";
import type { Task } from "@tasktrove/types/core";
import { createSubtaskId, createTaskId } from "@tasktrove/types/id";
import {
  formatTime,
  getEffectiveEstimation,
  getSubtasksEstimation,
  getTaskTotalEstimation,
} from "./time-estimation";

function createTestTask(overrides: Partial<Task> = {}): Task {
  return {
    id: createTaskId("11111111-1111-4111-8111-111111111111"),
    title: "Parent Task",
    completed: false,
    priority: 4,
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: new Date("2026-01-01T00:00:00Z"),
    recurringMode: "dueDate",
    ...overrides,
  };
}

describe("time-estimation utilities", () => {
  it("returns parent task's own estimation when there are no subtasks", () => {
    const task = createTestTask({ estimation: 1800 }); // 30m

    expect(getSubtasksEstimation(task)).toBe(0);
    expect(getTaskTotalEstimation(task)).toBe(1800);
    expect(getEffectiveEstimation(task)).toEqual({
      estimation: 1800,
      ownEstimation: 1800,
      subtasksEstimation: 0,
      isFromSubtasks: false,
    });
    expect(formatTime(1800)).toBe("30m");
  });

  it("sums subtask estimations when parent task has no direct estimation", () => {
    const task = createTestTask({
      subtasks: [
        {
          id: createSubtaskId("22222222-2222-4222-8222-222222222221"),
          title: "Subtask 1",
          completed: false,
          estimation: 900, // 15m
        },
        {
          id: createSubtaskId("22222222-2222-4222-8222-222222222222"),
          title: "Subtask 2",
          completed: true,
          estimation: 1800, // 30m
        },
        {
          id: createSubtaskId("22222222-2222-4222-8222-222222222223"),
          title: "Subtask without estimate",
          completed: false,
        },
      ],
    });

    expect(getSubtasksEstimation(task)).toBe(2700);
    expect(getTaskTotalEstimation(task)).toBe(2700);
    expect(getEffectiveEstimation(task)).toEqual({
      estimation: 2700,
      ownEstimation: 0,
      subtasksEstimation: 2700,
      isFromSubtasks: true,
    });
    expect(formatTime(2700)).toBe("45m");
  });

  it("adds parent task estimation and subtask estimations together without mutating task.estimation", () => {
    const task = createTestTask({
      estimation: 1800, // 30m own
      subtasks: [
        {
          id: createSubtaskId("22222222-2222-4222-8222-222222222224"),
          title: "Subtask A",
          completed: false,
          estimation: 1200, // 20m
        },
        {
          id: createSubtaskId("22222222-2222-4222-8222-222222222225"),
          title: "Subtask B",
          completed: false,
          estimation: 2400, // 40m
        },
      ],
    });

    expect(getSubtasksEstimation(task)).toBe(3600); // 1h
    expect(getTaskTotalEstimation(task)).toBe(5400); // 1h 30m
    expect(getEffectiveEstimation(task)).toEqual({
      estimation: 5400,
      ownEstimation: 1800,
      subtasksEstimation: 3600,
      isFromSubtasks: true,
    });
    expect(task.estimation).toBe(1800);
    expect(formatTime(5400)).toBe("1h 30m");
  });
});
