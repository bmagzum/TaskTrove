import { describe, it, expect } from "vitest";
import { buildTaskCreatePayload } from "../mutations/tasks";

describe("buildTaskCreatePayload", () => {
  it("preserves description and notes when creating a task", () => {
    const payload = buildTaskCreatePayload({
      title: "Smoke test task",
      description: "Short plain summary",
      notes: "Detailed **markdown** notes",
    });

    expect(payload.title).toBe("Smoke test task");
    expect(payload.description).toBe("Short plain summary");
    expect(payload.notes).toBe("Detailed **markdown** notes");
  });
});
