import { describe, it, expect, vi } from "vitest";
import { atom, createStore } from "jotai";
import type { Label, Project, Task } from "@tasktrove/types/core";
import {
  createLabelId,
  createProjectId,
  createTaskId,
} from "@tasktrove/types/id";

vi.mock("../data/base/atoms", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../data/base/atoms")>();
  return {
    ...actual,
    tasksAtom: atom<Task[]>([]),
    projectsAtom: atom<Project[]>([]),
    labelsAtom: atom<Label[]>([]),
  };
});

import { labelsAtom, projectsAtom, tasksAtom } from "../data/base/atoms";
import {
  labelTaskCountsAtom,
  projectTaskCountsAtom,
  taskCountsAtom,
} from "../ui/task-counts";

function makeTask(
  id: string,
  projectId: Project["id"],
  labelId: Label["id"],
): Task {
  return {
    id: createTaskId(id),
    title: "Initial title",
    description: "Initial description",
    notes: "Initial notes",
    completed: false,
    priority: 4,
    projectId,
    labels: [labelId],
    subtasks: [],
    comments: [],
    createdAt: new Date("2026-01-01T00:00:00Z"),
    recurringMode: "dueDate",
  };
}

describe("sidebar task count atom memoization", () => {
  it("does not notify taskCountsAtom, projectTaskCountsAtom, or labelTaskCountsAtom when editing title, description, or notes", () => {
    const store = createStore();
    const projectId = createProjectId("123e4567-e89b-12d3-a456-426614174010");
    const labelId = createLabelId("123e4567-e89b-12d3-a456-426614174020");

    store.set(projectsAtom, [
      {
        id: projectId,
        name: "Work",
        color: "#000000",
        sections: [],
      },
    ]);
    store.set(labelsAtom, [
      {
        id: labelId,
        name: "urgent",
        color: "#ff0000",
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ]);

    const task = makeTask(
      "123e4567-e89b-12d3-a456-426614174001",
      projectId,
      labelId,
    );
    store.set(tasksAtom, [task]);

    // Read initial values before subscribing
    expect(store.get(projectTaskCountsAtom)[projectId]).toBe(1);
    expect(store.get(labelTaskCountsAtom)[labelId]).toBe(1);
    expect(store.get(taskCountsAtom).all).toBe(1);

    const taskCountsSpy = vi.fn();
    const projectCountsSpy = vi.fn();
    const labelCountsSpy = vi.fn();

    const unsub1 = store.sub(taskCountsAtom, taskCountsSpy);
    const unsub2 = store.sub(projectTaskCountsAtom, projectCountsSpy);
    const unsub3 = store.sub(labelTaskCountsAtom, labelCountsSpy);

    // Edit title, description, and notes without changing counts
    store.set(tasksAtom, [
      {
        ...task,
        title: "Updated title",
        description: "Updated description",
        notes: "Updated notes",
      },
    ]);

    expect(taskCountsSpy).not.toHaveBeenCalled();
    expect(projectCountsSpy).not.toHaveBeenCalled();
    expect(labelCountsSpy).not.toHaveBeenCalled();

    // Completing the task DOES change counts and MUST notify
    store.set(tasksAtom, [{ ...task, completed: true }]);
    expect(taskCountsSpy).toHaveBeenCalledTimes(1);
    expect(projectCountsSpy).toHaveBeenCalledTimes(1);
    expect(labelCountsSpy).toHaveBeenCalledTimes(1);
    expect(store.get(projectTaskCountsAtom)[projectId]).toBe(0);
    expect(store.get(labelTaskCountsAtom)[labelId]).toBe(0);
    expect(store.get(taskCountsAtom).active).toBe(0);

    unsub1();
    unsub2();
    unsub3();
  });
});
