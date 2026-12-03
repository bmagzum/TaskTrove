# PLAN: <Feature or Change Title>

> Copy this file to `plans/PLAN-<short-kebab-name>.md` before writing any tests or production code.
> Wait for human review and approval before moving to implementation.

## 1. Requirements (Black-Box Specification)

Describe **what** the user should experience—without tying it to internal code details.

- **Goal:** One or two plain sentences explaining why this change exists.
- **Inputs:** What the user clicks, types, pastes, drops, or sends to an API.
- **Outputs:** What the UI displays, what gets saved to `data.json` / disk, and what API responses return.
- **State Transitions:** How state moves from initial → in-progress → saved/completed → cleared/deleted.
- **Edge Cases & Error Handling:** Empty values, invalid files/inputs, mobile viewports (`< 640px`), page reloads, existing data migration.
- **Out of Scope (Non-Goals):** Explicitly list what this change will _not_ touch.

---

## 2. Architecture & Module Boundaries

Map each requirement to the exact TaskTrove layer that owns it:

| Layer                  | Package / Path                                       | Responsibility                                            |
| ---------------------- | ---------------------------------------------------- | --------------------------------------------------------- |
| **Schema & Types**     | `packages/types/src/...`                             | Zod schema + inferred TS types (single source of truth)   |
| **Pure Logic / Utils** | `packages/utils/src/...` or `apps/web/lib/utils/...` | Pure, side-effect-free helpers & migrations               |
| **State (Atoms)**      | `packages/atoms/src/...`                             | Jotai read/write/derived atoms                            |
| **API / Persistence**  | `apps/web/app/api/...`                               | Request validation, auth (`withAuthentication`), file I/O |
| **UI Components**      | `apps/web/components/...`                            | React components consuming atoms (no prop drilling)       |

---

## 3. Test Plan (Written Before Production Code)

### 3.1 White-Box Unit Tests (`*.test.ts`)

Test pure functions, branches, and internal edge cases directly:

- [ ] `<path/to/helper.test.ts>`: Happy path, boundary values, empty/nullish inputs, idempotency.

### 3.2 Black-Box Integration Tests (`*.test.tsx` / API `route.test.ts`)

Test components + Jotai atoms or HTTP route handlers from the outside (inputs → visible outputs / persisted data):

- [ ] `<path/to/component.test.tsx>`: User interactions, state persistence, clearing values, error states.
- [ ] `<path/to/route.test.ts>`: Valid payload (`200`/`201`), invalid payload (`400`), auth rejection (`401`).

### 3.3 Regression Tests (Must Not Break)

- [ ] List existing behaviors or previously fixed bugs that must stay green.
- [ ] Confirm existing test assertions remain **frozen** during implementation and Phase A refactoring.

### 3.4 Smoke / E2E Test (`apps/web/e2e/*.e2e.ts`)

- [ ] Required if this change touches auth, task CRUD, persistence (`data.json`), or top-level navigation.
- [ ] Otherwise note: _"Covered by existing `smoke.e2e.ts` + manual verification in `pnpm dev`."_

---

## 4. Acceptance Criteria & Verification Commands

- [ ] New tests written first and confirmed **failing** for the expected reason.
- [ ] Production code implemented until all new and existing tests pass.
- [ ] Two-Phase Refactor completed (Phase A: code with tests frozen; Phase B: tests with code frozen).
- [ ] `pnpm run check` passes (`typecheck` + `lint` + full unit/integration test suite).
- [ ] `pnpm --filter web test:e2e` passes (or verified in CI `build-and-smoke` job).
- [ ] Manual spot-check completed in `pnpm dev`.
