import { describe, expect, it } from "vitest"
import type { Label, Project, Task } from "@tasktrove/types/core"
import { createGroupId, createLabelId, createProjectId, createTaskId } from "@tasktrove/types/id"
import { INBOX_PROJECT_ID } from "@tasktrove/types/constants"
import { groupTasks } from "./task-grouping"

const PROJECT_WORK = createProjectId("11111111-1111-4111-8111-111111111111")
const LABEL_URGENT = createLabelId("22222222-2222-4222-8222-222222222222")
const LABEL_HOME = createLabelId("33333333-3333-4333-8333-333333333333")

const projects: Project[] = [
  {
    id: INBOX_PROJECT_ID,
    name: "Inbox",
    color: "#6b7280",
    sections: [
      {
        id: createGroupId("44444444-4444-4444-8444-444444444441"),
        name: "Default",
        color: "#6b7280",
        type: "section",
        items: [],
      },
    ],
  },
  {
    id: PROJECT_WORK,
    name: "Work",
    color: "#3b82f6",
    sections: [
      {
        id: createGroupId("44444444-4444-4444-8444-444444444442"),
        name: "Default",
        color: "#3b82f6",
        type: "section",
        items: [],
      },
    ],
  },
]

const labels: Label[] = [
  { id: LABEL_URGENT, name: "urgent", color: "#ef4444" },
  { id: LABEL_HOME, name: "home", color: "#10b981" },
]

function makeTask(idSuffix: string, overrides: Partial<Task> = {}): Task {
  return {
    id: createTaskId(`aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa${idSuffix}`),
    title: `Task ${idSuffix}`,
    completed: false,
    priority: 4,
    labels: [],
    subtasks: [],
    comments: [],
    createdAt: new Date("2026-01-01T10:00:00Z"),
    recurringMode: "dueDate",
    ...overrides,
  }
}

describe("groupTasks", () => {
  it("returns empty array when groupBy is none", () => {
    expect(groupTasks([makeTask("1")], "none", projects, labels)).toEqual([])
  })

  it("groups tasks by project with Inbox first", () => {
    const tasks = [
      makeTask("1", { projectId: PROJECT_WORK }),
      makeTask("2", { projectId: undefined }),
    ]
    const groups = groupTasks(tasks, "project", projects, labels)
    expect(groups.map((g) => g.title)).toEqual(["Inbox", "Work"])
    expect(groups[0]?.tasks).toHaveLength(1)
    expect(groups[1]?.tasks).toHaveLength(1)
  })

  it("groups tasks by priority from P1 to P4 and omits empty groups", () => {
    const tasks = [
      makeTask("1", { priority: 4 }),
      makeTask("2", { priority: 1 }),
      makeTask("3", { priority: 1 }),
    ]
    const groups = groupTasks(tasks, "priority", projects, labels)
    expect(groups.map((g) => g.title)).toEqual(["High Priority", "No Priority"])
    expect(groups[0]?.tasks).toHaveLength(2)
    expect(groups[1]?.tasks).toHaveLength(1)
  })

  it("groups tasks by due date buckets", () => {
    const now = new Date(2026, 4, 10, 12, 0) // May 10, 2026
    const tasks = [
      makeTask("1", { dueDate: new Date(2026, 4, 9) }), // Overdue
      makeTask("2", { dueDate: new Date(2026, 4, 10) }), // Today
      makeTask("3", { dueDate: new Date(2026, 4, 11) }), // Tomorrow
      makeTask("4", { dueDate: new Date(2026, 4, 15) }), // Next 7 Days
      makeTask("5", { dueDate: new Date(2026, 5, 1) }), // Later
      makeTask("6", { dueDate: undefined }), // No Due Date
    ]
    const groups = groupTasks(tasks, "dueDate", projects, labels, now)
    expect(groups.map((g) => g.title)).toEqual([
      "Overdue",
      "Today",
      "Tomorrow",
      "Next 7 Days",
      "Later",
      "No Due Date",
    ])
  })

  it("groups tasks by label and puts unlabeled tasks in No Label", () => {
    const tasks = [
      makeTask("1", { labels: [LABEL_URGENT, LABEL_HOME] }),
      makeTask("2", { labels: [] }),
    ]
    const groups = groupTasks(tasks, "label", projects, labels)
    expect(groups.map((g) => g.title)).toEqual(["urgent", "home", "No Label"])
  })
})
