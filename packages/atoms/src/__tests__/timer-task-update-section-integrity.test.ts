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
import { updateTaskAtom } from "../core/tasks";
import { buildTaskUpdatePayloads } from "../mutations/tasks";

describe("timer task update section integrity", () => {
  const projectId = createProjectId("123e4567-e89b-12d3-a456-426614174511");
  const defaultSection = createGroupId("123e4567-e89b-12d3-a456-426614174601");
  const customSection = createGroupId("123e4567-e89b-12d3-a456-426614174602");
  const taskId = createTaskId("123e4567-e89b-12d3-a456-426614174701");
  const otherTaskId = createTaskId("123e4567-e89b-12d3-a456-426614174702");

  let projects: Project[];
  let tasks: Task[];

  beforeEach(() => {
    projects = [
      {
        id: projectId,
        name: "Work",
        color: "#000000",
        sections: [
          {
            id: defaultSection,
            type: "section",
            name: "Default",
            color: "#000000",
            items: [otherTaskId],
          },
          {
            id: customSection,
            type: "section",
            name: "Doing",
            color: "#000000",
            items: [taskId],
          },
        ],
      },
    ];
    tasks = [
      {
        id: taskId,
        title: "Timed task",
        description: "",
        completed: false,
        priority: 4,
        projectId,
        labels: [],
        subtasks: [],
        comments: [],
        createdAt: new Date("2026-01-01T00:00:00Z"),
        recurringMode: "dueDate",
      },
      {
        id: otherTaskId,
        title: "Other",
        description: "",
        completed: false,
        priority: 4,
        projectId,
        labels: [],
        subtasks: [],
        comments: [],
        createdAt: new Date("2026-01-01T00:00:00Z"),
        recurringMode: "dueDate",
      },
    ];
  });

  it("keeps projectId and sectionId in the payload when logging a timer session", () => {
    const { updates } = buildTaskUpdatePayloads(
      [
        {
          id: taskId,
          timeLogs: [
            {
              id: "log-1",
              date: "2026-01-01",
              startTime: "10:00",
              endTime: "10:25",
              durationSeconds: 1500,
              source: "pomodoro",
            },
          ],
        },
      ],
      tasks,
      projects,
    );

    expect(updates[0]?.projectId).toBe(projectId);
    expect(updates[0]?.sectionId).toBe(customSection);
  });

  it("does not orphan the task or touch project sections after a timer log update", async () => {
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
        JSON.stringify({ success: true, taskIds: [taskId], message: "ok" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    global.fetch = fetchSpy;

    await store.set(updateTaskAtom, {
      updateRequest: {
        id: taskId,
        timeLogs: [
          {
            id: "log-1",
            date: "2026-01-01",
            startTime: "10:00",
            endTime: "10:25",
            durationSeconds: 1500,
            source: "pomodoro",
          },
        ],
      },
    });

    await vi.waitFor(() => {
      const cached = queryClient.getQueryData<Task[]>(TASKS_QUERY_KEY);
      expect(cached?.find((t) => t.id === taskId)?.timeLogs).toHaveLength(1);
    });

    const cachedTasks = queryClient.getQueryData<Task[]>(TASKS_QUERY_KEY) ?? [];
    const cachedProjects =
      queryClient.getQueryData<Project[]>(PROJECTS_QUERY_KEY) ?? [];
    const updatedTask = cachedTasks.find((t) => t.id === taskId);
    const project = cachedProjects.find((p) => p.id === projectId);

    expect(updatedTask?.projectId).toBe(projectId);
    const owningSections = project?.sections.filter((s) =>
      s.items.includes(taskId),
    );
    expect(owningSections).toHaveLength(1);
    expect(owningSections?.[0]?.id).toBe(customSection);

    const projectPatchCalls = fetchSpy.mock.calls.filter(([url]) =>
      String(url).includes("/api/v1/projects"),
    );
    expect(projectPatchCalls).toHaveLength(0);

    vi.unstubAllEnvs();
  });

  it("repairs an orphaned project task into the project's default section on timer/task update", async () => {
    const orphanedProjects: Project[] = [
      {
        id: projectId,
        name: "Work",
        color: "#000000",
        sections: [
          {
            id: defaultSection,
            type: "section",
            name: "Default",
            color: "#000000",
            items: [otherTaskId],
          },
          {
            id: customSection,
            type: "section",
            name: "Doing",
            color: "#000000",
            items: [],
          },
        ],
      },
    ];

    const { updates } = buildTaskUpdatePayloads(
      [{ id: taskId, title: "Updated orphaned task" }],
      tasks,
      orphanedProjects,
    );
    expect(updates[0]?.sectionId).toBe(defaultSection);

    const store = createStore();
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    store.set(queryClientAtom, queryClient);
    queryClient.setQueryData(PROJECTS_QUERY_KEY, orphanedProjects);
    queryClient.setQueryData(TASKS_QUERY_KEY, tasks);

    vi.stubEnv("NODE_ENV", "development");
    Object.defineProperty(global, "window", { value: {}, writable: true });

    const fetchSpy = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({ success: true, taskIds: [taskId], message: "ok" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    global.fetch = fetchSpy;

    await store.set(updateTaskAtom, {
      updateRequest: { id: taskId, title: "Updated orphaned task" },
    });

    await vi.waitFor(() => {
      const cachedProjects =
        queryClient.getQueryData<Project[]>(PROJECTS_QUERY_KEY) ?? [];
      const proj = cachedProjects.find((p) => p.id === projectId);
      expect(
        proj?.sections.find((s) => s.id === defaultSection)?.items,
      ).toContain(taskId);
    });

    vi.unstubAllEnvs();
  });
});
