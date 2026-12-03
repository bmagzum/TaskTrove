import React from "react"
import { render, fireEvent } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { Provider, createStore } from "jotai"
import { createTaskId } from "@tasktrove/types/id"
import type { Task, TaskTimeLog } from "@tasktrove/types/core"
import { hoveredTaskIdAtom } from "@tasktrove/atoms/ui/selection"
import { PIXELS_PER_MINUTE, VISUAL_OVERLAP_GAP_PX } from "@/lib/calendar/time-grid"
import { layoutVisualOverlaps } from "@/lib/calendar/overlap-layout"
import { CalendarTimeTask } from "./calendar-time-task"

vi.mock("@/components/task/draggable-task-element", () => ({
  DraggableTaskElement: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="draggable-task-element">{children}</div>
  ),
}))

describe("CalendarTimeTask", () => {
  it("highlights all instances when a task is hovered", () => {
    const store = createStore()
    const taskId = createTaskId("123e4567-e89b-12d3-a456-426614174099")
    const task: Task = {
      id: taskId,
      title: "Shared Task",
      description: "",
      completed: false,
      archived: false,
      priority: 2,
      dueDate: new Date("2025-01-01T00:00:00.000Z"),
      dueTime: new Date("2025-01-01T09:00:00.000Z"),
      labels: [],
      subtasks: [],
      comments: [],
      createdAt: new Date("2025-01-01T00:00:00.000Z"),
      recurringMode: "dueDate",
    }

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    )

    const { container } = render(
      <>
        <CalendarTimeTask
          task={task}
          date={new Date("2025-01-01T00:00:00.000Z")}
          dayKey="2025-01-01"
          top={0}
          height={60}
          zIndex={1}
        />
        <CalendarTimeTask
          task={task}
          date={new Date("2025-01-01T00:00:00.000Z")}
          dayKey="2025-01-01"
          top={80}
          height={60}
          zIndex={2}
        />
      </>,
      { wrapper },
    )

    const taskItems = container.querySelectorAll(`[data-task-id="${taskId}"]`)
    expect(taskItems.length).toBe(2)
    taskItems.forEach((item) => expect(item).not.toHaveClass("bg-accent/50"))

    const firstItem = taskItems[0]
    if (!firstItem) {
      throw new Error("Expected a calendar task item to be rendered")
    }
    fireEvent.mouseEnter(firstItem)

    taskItems.forEach((item) => expect(item).toHaveClass("bg-accent/50"))

    fireEvent.mouseLeave(firstItem)
    expect(store.get(hoveredTaskIdAtom)).toBe(null)
  })

  describe("proportional heights, progressive label density & true-time overlaps", () => {
    const baseTask: Task = {
      id: createTaskId("123e4567-e89b-12d3-a456-426614174088"),
      title: "Focus Session",
      description: "",
      completed: false,
      archived: false,
      priority: 3,
      dueDate: new Date("2025-01-01T00:00:00.000Z"),
      labels: [],
      subtasks: [],
      comments: [],
      createdAt: new Date("2025-01-01T00:00:00.000Z"),
      recurringMode: "dueDate",
    }

    it("renders micro (< 15px), compact single-line (15–33px), and full (>= 34px) label densities proportionally with hover tooltips", () => {
      const store = createStore()
      const microLog: TaskTimeLog = {
        id: "micro-log",
        date: "2025-01-01",
        startTime: "17:39",
        endTime: "17:43",
        durationSeconds: 240, // 4m -> 4px at 60px/hr (micro), 16px at 240px/hr (compact)
        source: "pomodoro",
      }
      const fullLog: TaskTimeLog = {
        id: "full-log",
        date: "2025-01-01",
        startTime: "18:27",
        endTime: "19:16",
        durationSeconds: 2940, // 49m -> 49px at 60px/hr (full)
        source: "pomodoro",
      }

      const { container } = render(
        <Provider store={store}>
          {/* Micro bar at default 60px/hr (height 4px) */}
          <CalendarTimeTask
            task={baseTask}
            timeLog={microLog}
            date={new Date("2025-01-01T00:00:00.000Z")}
            dayKey="2025-01-01"
            top={1059}
            height={4}
            columnIndex={0}
            columnCount={1}
            zIndex={2}
            pixelsPerMinute={1}
          />
          {/* Same 4m log zoomed in to 240px/hr (height 16px -> compact single-line title) */}
          <CalendarTimeTask
            task={baseTask}
            timeLog={{ ...microLog, id: "compact-log" }}
            date={new Date("2025-01-01T00:00:00.000Z")}
            dayKey="2025-01-01"
            top={1059 * 4}
            height={16}
            columnIndex={0}
            columnCount={1}
            zIndex={2}
            pixelsPerMinute={4}
          />
          {/* Full card at 60px/hr (height 49px -> title + time range) */}
          <CalendarTimeTask
            task={baseTask}
            timeLog={fullLog}
            date={new Date("2025-01-01T00:00:00.000Z")}
            dayKey="2025-01-01"
            top={1107}
            height={49}
            columnIndex={0}
            columnCount={1}
            zIndex={2}
            pixelsPerMinute={1}
          />
        </Provider>,
      )

      const microCard = container.querySelector('[data-time-log-id="micro-log"]')
      const compactCard = container.querySelector('[data-time-log-id="compact-log"]')
      const fullCard = container.querySelector('[data-time-log-id="full-log"]')

      // Micro bar: proportional height (3px = 4px - 1px border gap), no text overflow, full hover tooltip
      expect(microCard).toHaveAttribute("data-density", "micro")
      expect(microCard?.textContent?.trim()).toBe("")
      expect(microCard?.getAttribute("title")).toContain("Focus Session")
      expect(microCard?.closest("div.absolute")).toHaveStyle({ height: "3px", width: "100%" })

      // Compact single-line bar: shows title only
      expect(compactCard).toHaveAttribute("data-density", "compact")
      expect(compactCard?.textContent).toContain("Focus Session")
      expect(compactCard?.closest("div.absolute")).toHaveStyle({ height: "15px", width: "100%" })

      // Full card: shows title + duration
      expect(fullCard).toHaveAttribute("data-density", "full")
      expect(fullCard?.textContent).toContain("Focus Session")
      expect(fullCard?.textContent).toContain("49m")
    })

    it("keeps sequential back-to-back logs full-width and splits genuinely overlapping logs with a 2px gutter", () => {
      const store = createStore()
      const onEditTimeLog = vi.fn()

      const sequential: TaskTimeLog[] = [
        {
          id: "seq-1",
          date: "2025-01-01",
          startTime: "17:39",
          endTime: "17:43",
          durationSeconds: 240,
          source: "pomodoro",
        },
        {
          id: "seq-2",
          date: "2025-01-01",
          startTime: "17:44",
          endTime: "17:56",
          durationSeconds: 720,
          source: "pomodoro",
        },
      ]

      const overlapping: TaskTimeLog[] = [
        {
          id: "ov-1",
          date: "2025-01-01",
          startTime: "10:00",
          endTime: "10:30",
          durationSeconds: 1800,
          source: "pomodoro",
        },
        {
          id: "ov-2",
          date: "2025-01-01",
          startTime: "10:15",
          endTime: "10:45",
          durationSeconds: 1800,
          source: "pomodoro",
        },
      ]

      const toPos = (log: TaskTimeLog, index: number) => {
        const [startH, startM] = log.startTime.split(":").map((part) => Number.parseInt(part, 10))
        const startMinutes = (startH ?? 0) * 60 + (startM ?? 0)
        const durationMinutes = Math.max(1, log.durationSeconds / 60)
        return {
          log,
          top: startMinutes * PIXELS_PER_MINUTE,
          height: durationMinutes * PIXELS_PER_MINUTE,
          startMinutes,
          endMinutes: startMinutes + durationMinutes,
          columnIndex: 0,
          columnCount: 1,
          zIndex: index + 2,
        }
      }

      const laidOut = layoutVisualOverlaps([...sequential, ...overlapping].map(toPos))

      const { container } = render(
        <Provider store={store}>
          {laidOut.map((pos) => (
            <CalendarTimeTask
              key={pos.log.id}
              task={baseTask}
              timeLog={pos.log}
              onEditTimeLog={onEditTimeLog}
              date={new Date("2025-01-01T00:00:00.000Z")}
              dayKey="2025-01-01"
              top={pos.top}
              height={pos.height}
              columnIndex={pos.columnIndex}
              columnCount={pos.columnCount}
              zIndex={pos.zIndex}
            />
          ))}
        </Provider>,
      )

      // Sequential logs stay 100% width with no right gutter
      const seq1Wrapper = container
        .querySelector('[data-time-log-id="seq-1"]')
        ?.closest("div.absolute")
      const seq2Wrapper = container
        .querySelector('[data-time-log-id="seq-2"]')
        ?.closest("div.absolute")
      expect(seq1Wrapper).toHaveStyle({ left: "0%", width: "100%" })
      expect(seq2Wrapper).toHaveStyle({ left: "0%", width: "100%" })

      // Overlapping logs split 50% / 50% with 2px gutter
      const ov1Wrapper = container
        .querySelector('[data-time-log-id="ov-1"]')
        ?.closest("div.absolute")
      const ov2Wrapper = container
        .querySelector('[data-time-log-id="ov-2"]')
        ?.closest("div.absolute")
      expect(ov1Wrapper).toHaveStyle({
        left: "0%",
        width: "50%",
        paddingRight: `${VISUAL_OVERLAP_GAP_PX}px`,
      })
      expect(ov2Wrapper).toHaveStyle({
        left: "50%",
        width: "50%",
        paddingRight: `${VISUAL_OVERLAP_GAP_PX}px`,
      })
    })
  })
})
