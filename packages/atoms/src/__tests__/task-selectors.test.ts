import { describe, it, expect, vi } from "vitest";
import { atom, createStore } from "jotai";
import { createTaskId } from "@tasktrove/types/id";
import type { Task } from "@tasktrove/types/core";

vi.mock("../data/base/atoms", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../data/base/atoms")>();
  return {
    ...actual,
    tasksAtom: atom<Task[]>([]),
  };
});

import { tasksAtom } from "../data/base/atoms";
import {
  hoveredTaskIdAtom,
  isTaskCheckedAtom,
  isTaskHoveredAtom,
  isTaskSelectedAtom,
  selectedTaskIdAtom,
  selectedTasksAtom,
  taskByIdAtom,
} from "../ui/selection";
import { isTaskTimerActiveAtom, pomodoroTimerAtom } from "../ui/pomodoro";

function makeTask(id: string, title: string): Task {
  return {
    id: createTaskId(id),
    title,
    description: "",
    completed: false,
    priority: 4,
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: new Date("2026-01-01T00:00:00Z"),
    recurringMode: "dueDate",
  };
}

describe("scoped per-task selector atoms", () => {
  const idA = createTaskId("123e4567-e89b-12d3-a456-426614174001");
  const idB = createTaskId("123e4567-e89b-12d3-a456-426614174002");
  const idC = createTaskId("123e4567-e89b-12d3-a456-426614174003");

  it("taskByIdAtom only notifies subscribers of the modified task", () => {
    const store = createStore();
    const taskA = makeTask(idA, "Task A");
    const taskB = makeTask(idB, "Task B");
    store.set(tasksAtom, [taskA, taskB]);

    const onAChange = vi.fn();
    const onBChange = vi.fn();
    store.sub(taskByIdAtom(idA), onAChange);
    store.sub(taskByIdAtom(idB), onBChange);

    // Replace tasksAtom with an updated taskA and the exact same taskB reference
    store.set(tasksAtom, [{ ...taskA, title: "Task A updated" }, taskB]);

    expect(onAChange).toHaveBeenCalledTimes(1);
    expect(onBChange).not.toHaveBeenCalled();
    expect(store.get(taskByIdAtom(idA))?.title).toBe("Task A updated");
    expect(store.get(taskByIdAtom(idB))?.title).toBe("Task B");
  });

  it("isTaskHoveredAtom only notifies the hovered and unhovered tasks", () => {
    const store = createStore();
    const onA = vi.fn();
    const onB = vi.fn();
    const onC = vi.fn();

    store.sub(isTaskHoveredAtom(idA), onA);
    store.sub(isTaskHoveredAtom(idB), onB);
    store.sub(isTaskHoveredAtom(idC), onC);

    store.set(hoveredTaskIdAtom, idA);
    expect(onA).toHaveBeenCalledTimes(1);
    expect(onB).not.toHaveBeenCalled();
    expect(onC).not.toHaveBeenCalled();

    store.set(hoveredTaskIdAtom, idB);
    expect(onA).toHaveBeenCalledTimes(2);
    expect(onB).toHaveBeenCalledTimes(1);
    expect(onC).not.toHaveBeenCalled();
  });

  it("isTaskSelectedAtom and isTaskCheckedAtom only notify affected tasks", () => {
    const store = createStore();
    const onSelA = vi.fn();
    const onSelB = vi.fn();
    const onChkA = vi.fn();
    const onChkB = vi.fn();

    store.sub(isTaskSelectedAtom(idA), onSelA);
    store.sub(isTaskSelectedAtom(idB), onSelB);
    store.sub(isTaskCheckedAtom(idA), onChkA);
    store.sub(isTaskCheckedAtom(idB), onChkB);

    store.set(selectedTaskIdAtom, idA);
    store.set(selectedTasksAtom, [idA]);

    expect(onSelA).toHaveBeenCalledTimes(1);
    expect(onSelB).not.toHaveBeenCalled();
    expect(onChkA).toHaveBeenCalledTimes(1);
    expect(onChkB).not.toHaveBeenCalled();
  });

  it("isTaskTimerActiveAtom only notifies the task whose active timer state changes", () => {
    const store = createStore();
    const onTimerA = vi.fn();
    const onTimerB = vi.fn();

    store.sub(isTaskTimerActiveAtom(idA), onTimerA);
    store.sub(isTaskTimerActiveAtom(idB), onTimerB);

    const current = store.get(pomodoroTimerAtom);
    store.set(pomodoroTimerAtom, {
      ...current,
      sessionType: "work",
      isRunning: true,
      startTime: Date.now(),
      taskId: idA,
      taskTitle: "Task A",
    });

    expect(onTimerA).toHaveBeenCalledTimes(1);
    expect(onTimerB).not.toHaveBeenCalled();
    expect(store.get(isTaskTimerActiveAtom(idA))).toBe(true);
    expect(store.get(isTaskTimerActiveAtom(idB))).toBe(false);
  });
});
