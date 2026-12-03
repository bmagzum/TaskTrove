import { describe, it, expect, beforeEach, vi } from "vitest";
import { createStore } from "jotai";
import { QueryClient } from "@tanstack/react-query";
import type { Project, Task } from "@tasktrove/types/core";
import {
  createGroupId,
  createProjectId,
  createTaskId,
} from "@tasktrove/types/id";
import { PROJECTS_QUERY_KEY, TASKS_QUERY_KEY } from "@tasktrove/constants";
import { queryClientAtom } from "../data/base/query";
import { addCommentAtom } from "../core/tasks";
import {
  buildTaskUpdatePayloads,
  updateTasksMutationAtom,
} from "../mutations/tasks";

describe("inline comment section preservation", () => {
  const projectAId = createProjectId("123e4567-e89b-12d3-a456-426614174011");
  const projectBId = createProjectId("123e4567-e89b-12d3-a456-426614174012");

  const defaultSectionA = createGroupId("123e4567-e89b-12d3-a456-426614174101");
  const customSectionA = createGroupId("123e4567-e89b-12d3-a456-426614174102");
  const defaultSectionB = createGroupId("123e4567-e89b-12d3-a456-426614174201");
  const customSectionB = createGroupId("123e4567-e89b-12d3-a456-426614174202");

  const taskAId = createTaskId("123e4567-e89b-12d3-a456-426614174301");
  const taskBId = createTaskId("123e4567-e89b-12d3-a456-426614174302");

  let projects: Project[];
  let tasks: Task[];

  beforeEach(() => {
    projects = [
      {
        id: projectAId,
        name: "Project A",
        color: "#000000",
        sections: [
          {
            id: defaultSectionA,
            type: "section",
            name: "Default",
            color: "#000000",
            items: [],
          },
          {
            id: customSectionA,
            type: "section",
            name: "In Progress",
            color: "#000000",
            items: [taskAId],
          },
        ],
      },
      {
        id: projectBId,
        name: "Project B",
        color: "#111111",
        sections: [
          {
            id: defaultSectionB,
            type: "section",
            name: "Default",
            color: "#111111",
            items: [],
          },
          {
            id: customSectionB,
            type: "section",
            name: "Review",
            color: "#111111",
            items: [taskBId],
          },
        ],
      },
    ];

    tasks = [
      {
        id: taskAId,
        title: "Task A",
        description: "",
        completed: false,
        priority: 4,
        projectId: projectAId,
        labels: [],
        subtasks: [],
        comments: [],
        createdAt: new Date("2026-01-01T00:00:00Z"),
        recurringMode: "dueDate",
      },
      {
        id: taskBId,
        title: "Task B",
        description: "",
        completed: false,
        priority: 4,
        projectId: projectBId,
        labels: [],
        subtasks: [],
        comments: [],
        createdAt: new Date("2026-01-01T00:00:00Z"),
        recurringMode: "dueDate",
      },
    ];
  });

  it("preserves currentSectionId in buildTaskUpdatePayloads when projectId is unchanged and sectionId is omitted", () => {
    const { updates } = buildTaskUpdatePayloads(
      [{ id: taskAId, projectId: projectAId, comments: [] }],
      tasks,
      projects,
    );

    expect(updates).toHaveLength(1);
    expect(updates[0]?.sectionId).toBe(customSectionA);
  });

  it("appends comment via addCommentAtom without moving any task across any project to Default", async () => {
    const store = createStore();
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    store.set(queryClientAtom, queryClient);
    queryClient.setQueryData(PROJECTS_QUERY_KEY, projects);
    queryClient.setQueryData(TASKS_QUERY_KEY, tasks);

    vi.stubEnv("NODE_ENV", "development");
    Object.defineProperty(global, "window", { value: {}, writable: true });

    const fetchSpy = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({ success: true, taskIds: [taskAId], message: "ok" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    global.fetch = fetchSpy;

    // Trigger addCommentAtom
    await store.set(addCommentAtom, {
      taskId: taskAId,
      content: "Inline comment",
    });
    // Wait for async mutation queue
    await vi.waitFor(() => {
      const cached = queryClient.getQueryData<Task[]>(TASKS_QUERY_KEY);
      expect(cached?.find((t) => t.id === taskAId)?.comments).toHaveLength(1);
    });

    // Verify projects cache still has both tasks in their custom non-default sections
    const cachedProjects =
      queryClient.getQueryData<Project[]>(PROJECTS_QUERY_KEY);
    const projA = cachedProjects?.find((p) => p.id === projectAId);
    const projB = cachedProjects?.find((p) => p.id === projectBId);

    expect(
      projA?.sections.find((s) => s.id === customSectionA)?.items,
    ).toContain(taskAId);
    expect(
      projA?.sections.find((s) => s.id === defaultSectionA)?.items,
    ).not.toContain(taskAId);
    expect(
      projB?.sections.find((s) => s.id === customSectionB)?.items,
    ).toContain(taskBId);
    expect(
      projB?.sections.find((s) => s.id === defaultSectionB)?.items,
    ).not.toContain(taskBId);

    // Verify no PATCH /api/v1/projects was called to move tasks to Default,
    // and PATCH /api/v1/tasks only sent the single target task
    const projectPatchCalls = fetchSpy.mock.calls.filter(([url]) =>
      String(url).includes("/api/v1/projects"),
    );
    expect(projectPatchCalls).toHaveLength(0);

    const taskPatchCall = fetchSpy.mock.calls.find(([url]) =>
      String(url).includes("/api/v1/tasks"),
    );
    expect(taskPatchCall).toBeDefined();
    const sentBody = JSON.parse(String(taskPatchCall?.[1]?.body ?? "[]"));
    expect(Array.isArray(sentBody)).toBe(true);
    expect(sentBody).toHaveLength(1);
    expect(sentBody[0]?.id).toBe(taskAId);

    // Keep updateTasksMutationAtom referenced
    expect(updateTasksMutationAtom).toBeDefined();

    vi.unstubAllEnvs();
  });
});
