import { describe, it, expect, vi } from "vitest";
import { createStore } from "jotai";
import { QueryClient } from "@tanstack/react-query";
import { createTaskId } from "@tasktrove/types/id";
import { TASKS_QUERY_KEY } from "@tasktrove/constants";
import { queryClientAtom, tasksQueryAtom } from "../data/base/query";
import { taskByIdAtom } from "../ui/selection";

function makeSerializedTask(id: string, title: string) {
  return {
    id: createTaskId(id),
    title,
    description: "Description",
    completed: false,
    priority: 4,
    dueDate: "2026-12-10",
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    recurringMode: "dueDate",
  };
}

describe("tasksQueryAtom structural sharing across refetches", () => {
  it("preserves exact object references for unchanged tasks with new Date instances so taskByIdAtom does not fire", async () => {
    const idA = createTaskId("123e4567-e89b-12d3-a456-426614174701");
    const idB = createTaskId("123e4567-e89b-12d3-a456-426614174702");

    const initialA = makeSerializedTask(idA, "Task A");
    const initialB = makeSerializedTask(idB, "Task B");

    const store = createStore();
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
    store.set(queryClientAtom, queryClient);

    vi.stubEnv("NODE_ENV", "development");
    Object.defineProperty(global, "window", {
      value: {},
      writable: true,
    });

    // Seed initial tasks via fetchQuery using tasksQueryAtom's query options
    let serverTasks = [initialA, initialB];
    global.fetch = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          tasks: serverTasks,
          meta: {
            count: serverTasks.length,
            version: "1.0.0",
            timestamp: new Date().toISOString(),
          },
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    });

    // Subscribe to tasksQueryAtom so TanStack Query observer is active
    const unsubQuery = store.sub(tasksQueryAtom, () => {});
    store.get(tasksQueryAtom);
    await vi.waitFor(() => {
      expect(store.get(taskByIdAtom(idA))?.title).toBe("Task A");
    });

    const spyA = vi.fn();
    const spyB = vi.fn();
    const unsubA = store.sub(taskByIdAtom(idA), spyA);
    const unsubB = store.sub(taskByIdAtom(idB), spyB);

    // Now simulate Task B changing on server while Task A is completely unchanged
    // (the API returns fresh JSON -> TaskSchema.parse creates new Date instances for Task A too)
    serverTasks = [
      makeSerializedTask(idA, "Task A"),
      makeSerializedTask(idB, "Task B updated"),
    ];

    await queryClient.invalidateQueries({ queryKey: TASKS_QUERY_KEY });
    await vi.waitFor(() => {
      expect(store.get(taskByIdAtom(idB))?.title).toBe("Task B updated");
    });

    // Task B changed -> spyB MUST be called
    expect(spyB).toHaveBeenCalledTimes(1);
    // Task A is unchanged (same timestamps, same fields) -> spyA MUST NOT be called!
    expect(spyA).not.toHaveBeenCalled();

    unsubA();
    unsubB();
    unsubQuery();
    vi.unstubAllEnvs();
  });
});
