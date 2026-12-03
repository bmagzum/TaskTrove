import { atom } from "jotai";
import { atomFamily } from "jotai/utils";
import type { Task } from "@tasktrove/types/core";
import type { TaskId } from "@tasktrove/types/id";
import {
  createAtomWithStorage,
  deserializeWithDefaults,
} from "@tasktrove/atoms/utils/atom-helpers";

/**
 * Pomodoro & Stopwatch timer state atoms for TaskTrove
 *
 * Manages shared timer state (Focus, Short Break, Long Break, and count-up Stopwatch)
 * accessed by both the Pomodoro dialog and the page footer.
 */

// =============================================================================
// BASE POMODORO STATE ATOMS
// =============================================================================

export type PomodoroSessionType =
  | "work"
  | "short-break"
  | "long-break"
  | "stopwatch";

/**
 * Current pomodoro timer state
 */
export interface PomodoroTimerState {
  isRunning: boolean;
  elapsedTime: number; // in milliseconds for the active mode
  elapsedByMode: Record<PomodoroSessionType, number>; // preserved elapsed ms per tab
  sessionType: PomodoroSessionType;
  taskId: TaskId | null;
  taskTitle: string | null;
  workDuration: number; // in minutes
  shortBreakDuration: number; // in minutes
  longBreakDuration: number; // in minutes
  sessionsCompleted: number;
  startTime: number | null; // timestamp when timer started
}

const defaultElapsedByMode: Record<PomodoroSessionType, number> = {
  work: 0,
  "short-break": 0,
  "long-break": 0,
  stopwatch: 0,
};

/**
 * Default pomodoro timer state
 */
const defaultPomodoroState: PomodoroTimerState = {
  isRunning: false,
  elapsedTime: 0,
  elapsedByMode: { ...defaultElapsedByMode },
  sessionType: "work",
  taskId: null,
  taskTitle: null,
  workDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
  sessionsCompleted: 0,
  startTime: null,
};

/**
 * Main pomodoro timer state atom with localStorage persistence
 */
export const pomodoroTimerAtom = createAtomWithStorage<PomodoroTimerState>(
  "pomodoro-timer-state",
  defaultPomodoroState,
  {
    deserialize: (str) => {
      const parsed = deserializeWithDefaults(str, defaultPomodoroState, {
        label: "pomodoro timer state",
      });
      return {
        ...parsed,
        elapsedByMode: {
          ...defaultElapsedByMode,
          ...parsed.elapsedByMode,
        },
      };
    },
  },
);
pomodoroTimerAtom.debugLabel = "pomodoroTimerAtom";

// =============================================================================
// DERIVED READ ATOMS
// =============================================================================

/**
 * Get current elapsed time including running time
 */
export const currentElapsedTimeAtom = atom<number>((get) => {
  const state = get(pomodoroTimerAtom);
  if (state.isRunning && state.startTime) {
    return state.elapsedTime + Math.max(0, Date.now() - state.startTime);
  }
  return state.elapsedTime;
});
currentElapsedTimeAtom.debugLabel = "currentElapsedTimeAtom";

/**
 * Get remaining time for current countdown session (returns elapsed time for stopwatch)
 */
export const remainingTimeAtom = atom<number>((get) => {
  const state = get(pomodoroTimerAtom);
  const currentElapsed = get(currentElapsedTimeAtom);

  if (state.sessionType === "stopwatch") {
    return currentElapsed;
  }

  const sessionDuration =
    state.sessionType === "work"
      ? state.workDuration * 60 * 1000
      : state.sessionType === "short-break"
        ? state.shortBreakDuration * 60 * 1000
        : state.longBreakDuration * 60 * 1000;

  return Math.max(0, sessionDuration - currentElapsed);
});
remainingTimeAtom.debugLabel = "remainingTimeAtom";

/**
 * Format timer display as MM:SS (or H:MM:SS for long stopwatch sessions)
 */
export const timerDisplayAtom = atom<string>((get) => {
  const state = get(pomodoroTimerAtom);
  const ms = get(remainingTimeAtom);
  const totalSeconds =
    state.sessionType === "stopwatch"
      ? Math.floor(ms / 1000)
      : Math.ceil(Math.max(0, ms) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  }
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
});
timerDisplayAtom.debugLabel = "timerDisplayAtom";

/**
 * Check if timer is running
 */
export const isTimerRunningAtom = atom<boolean>((get) => {
  return get(pomodoroTimerAtom).isRunning;
});
isTimerRunningAtom.debugLabel = "isTimerRunningAtom";

/**
 * Per-task boolean selector for whether this task has an active (running or paused) loggable timer.
 */
export const isTaskTimerActiveAtom = atomFamily((taskId: TaskId) =>
  atom((get) => {
    const state = get(pomodoroTimerAtom);
    const isLoggable =
      state.sessionType === "work" || state.sessionType === "stopwatch";
    return (
      state.taskId === taskId &&
      isLoggable &&
      (state.isRunning || state.elapsedTime > 0)
    );
  }),
);

/**
 * Get current task being worked on
 */
export const currentPomodoroTaskAtom = atom<{
  id: TaskId | null;
  title: string | null;
}>((get) => {
  const state = get(pomodoroTimerAtom);
  return {
    id: state.taskId,
    title: state.taskTitle,
  };
});
currentPomodoroTaskAtom.debugLabel = "currentPomodoroTaskAtom";

// =============================================================================
// WRITE-ONLY ACTION ATOMS
// =============================================================================

/**
 * Start pomodoro timer with a task
 */
export const startPomodoroAtom = atom(
  null,
  (
    get,
    set,
    params: {
      task?: Task;
      sessionType?: PomodoroSessionType;
    },
  ) => {
    const currentState = get(pomodoroTimerAtom);
    const now = Date.now();
    const nextType = params.sessionType ?? currentState.sessionType;

    set(pomodoroTimerAtom, {
      ...currentState,
      isRunning: true,
      startTime: now,
      sessionType: nextType,
      elapsedTime: currentState.elapsedByMode[nextType],
      taskId: params.task?.id ?? currentState.taskId,
      taskTitle: params.task?.title ?? currentState.taskTitle,
    });
  },
);
startPomodoroAtom.debugLabel = "startPomodoroAtom";

/**
 * Pause pomodoro timer
 */
export const pausePomodoroAtom = atom(null, (get, set) => {
  const currentState = get(pomodoroTimerAtom);
  if (!currentState.isRunning) return;

  const now = Date.now();
  const newElapsedTime =
    currentState.elapsedTime +
    (currentState.startTime ? Math.max(0, now - currentState.startTime) : 0);

  set(pomodoroTimerAtom, {
    ...currentState,
    isRunning: false,
    elapsedTime: newElapsedTime,
    elapsedByMode: {
      ...currentState.elapsedByMode,
      [currentState.sessionType]: newElapsedTime,
    },
    startTime: null,
  });
});
pausePomodoroAtom.debugLabel = "pausePomodoroAtom";

/**
 * Resume pomodoro timer
 */
export const resumePomodoroAtom = atom(null, (get, set) => {
  const currentState = get(pomodoroTimerAtom);
  if (currentState.isRunning) return;

  set(pomodoroTimerAtom, {
    ...currentState,
    isRunning: true,
    startTime: Date.now(),
  });
});
resumePomodoroAtom.debugLabel = "resumePomodoroAtom";

/**
 * Switch between Focus, Short Break, Long Break, and Stopwatch tabs while
 * pausing the active timer and preserving each tab's elapsed progress.
 */
export const switchPomodoroModeAtom = atom(
  null,
  (get, set, nextMode: PomodoroSessionType) => {
    const currentState = get(pomodoroTimerAtom);
    if (currentState.sessionType === nextMode) return;

    const now = Date.now();
    const frozenElapsed =
      currentState.isRunning && currentState.startTime
        ? currentState.elapsedTime + Math.max(0, now - currentState.startTime)
        : currentState.elapsedTime;

    const updatedElapsedByMode: Record<PomodoroSessionType, number> = {
      ...defaultElapsedByMode,
      ...currentState.elapsedByMode,
      [currentState.sessionType]: frozenElapsed,
    };

    set(pomodoroTimerAtom, {
      ...currentState,
      isRunning: false,
      startTime: null,
      sessionType: nextMode,
      elapsedTime: updatedElapsedByMode[nextMode],
      elapsedByMode: updatedElapsedByMode,
    });
  },
);
switchPomodoroModeAtom.debugLabel = "switchPomodoroModeAtom";

/**
 * Reset pomodoro timer for the active mode
 */
export const resetPomodoroAtom = atom(null, (get, set) => {
  const currentState = get(pomodoroTimerAtom);
  set(pomodoroTimerAtom, {
    ...currentState,
    isRunning: false,
    elapsedTime: 0,
    elapsedByMode: {
      ...defaultElapsedByMode,
      ...currentState.elapsedByMode,
      [currentState.sessionType]: 0,
    },
    startTime: null,
  });
});
resetPomodoroAtom.debugLabel = "resetPomodoroAtom";

/**
 * Stop pomodoro timer completely (reset everything while preserving custom durations)
 */
export const stopPomodoroAtom = atom(null, (get, set) => {
  const currentState = get(pomodoroTimerAtom);
  set(pomodoroTimerAtom, {
    ...defaultPomodoroState,
    workDuration: currentState.workDuration,
    shortBreakDuration: currentState.shortBreakDuration,
    longBreakDuration: currentState.longBreakDuration,
    elapsedByMode: { ...defaultElapsedByMode },
  });
});
stopPomodoroAtom.debugLabel = "stopPomodoroAtom";

/**
 * Complete current pomodoro session
 */
export const completePomodoroSessionAtom = atom(null, (get, set) => {
  const currentState = get(pomodoroTimerAtom);

  let nextSessionType: PomodoroSessionType = "work";
  let newSessionsCompleted = currentState.sessionsCompleted;

  if (currentState.sessionType === "work") {
    newSessionsCompleted += 1;
    nextSessionType =
      newSessionsCompleted % 4 === 0 ? "long-break" : "short-break";
  } else if (currentState.sessionType === "stopwatch") {
    nextSessionType = "stopwatch";
  } else {
    nextSessionType = "work";
  }

  const updatedElapsedByMode: Record<PomodoroSessionType, number> = {
    ...defaultElapsedByMode,
    ...currentState.elapsedByMode,
    [currentState.sessionType]: 0,
  };

  set(pomodoroTimerAtom, {
    ...currentState,
    isRunning: false,
    elapsedTime: updatedElapsedByMode[nextSessionType],
    elapsedByMode: updatedElapsedByMode,
    startTime: null,
    sessionType: nextSessionType,
    sessionsCompleted: newSessionsCompleted,
  });
});
completePomodoroSessionAtom.debugLabel = "completePomodoroSessionAtom";

/**
 * Update pomodoro custom durations (persisted via pomodoroTimerAtom storage)
 */
export const updatePomodoroSettingsAtom = atom(
  null,
  (
    get,
    set,
    updates: Partial<
      Pick<
        PomodoroTimerState,
        "workDuration" | "shortBreakDuration" | "longBreakDuration"
      >
    >,
  ) => {
    const currentState = get(pomodoroTimerAtom);
    set(pomodoroTimerAtom, {
      ...currentState,
      ...updates,
    });
  },
);
updatePomodoroSettingsAtom.debugLabel = "updatePomodoroSettingsAtom";

// =============================================================================
// EXPORTED COLLECTIONS
// =============================================================================

/**
 * All pomodoro state atoms
 */
export const pomodoroAtoms = {
  // Base state
  timer: pomodoroTimerAtom,

  // Derived state
  currentElapsedTime: currentElapsedTimeAtom,
  remainingTime: remainingTimeAtom,
  timerDisplay: timerDisplayAtom,
  isRunning: isTimerRunningAtom,
  currentTask: currentPomodoroTaskAtom,

  // Actions
  start: startPomodoroAtom,
  pause: pausePomodoroAtom,
  resume: resumePomodoroAtom,
  switchMode: switchPomodoroModeAtom,
  reset: resetPomodoroAtom,
  stop: stopPomodoroAtom,
  complete: completePomodoroSessionAtom,
  updateSettings: updatePomodoroSettingsAtom,
} as const;
