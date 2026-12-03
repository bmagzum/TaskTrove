# TaskTrove Quality Playbook (Vibe-Coding Safely with AI)

This guide explains how to keep **TaskTrove** reliable, clean, and bug-free when building features with AI—even if you have limited programming experience.

The core idea is simple: **don't rely on reading every line of code to catch mistakes. Turn your requirements into automated tests that the AI cannot cheat.**

---

## 1. The 5-Step AI + TDD Workflow

Every non-trivial feature follows five strict steps:

1. **Requirements & Architecture (`plans/PLAN-<feature>.md`):**
   Copy [plans/TEMPLATE.md](../plans/TEMPLATE.md). Describe _what_ you want in plain language and which layers of TaskTrove it touches. **Approve the plan before any code is written.**
2. **Generate Failing Tests First (with AI):**
   Ask the AI to write Unit and Integration tests directly from the approved plan. Run them and verify they **fail for the expected reason** (because the feature doesn't exist yet).
3. **Generate Code & Fix Until Green (with AI):**
   The AI writes production code until the new tests—and every existing test—pass.
4. **Phase A Refactor — Code Only (Tests Frozen):**
   Clean up duplication, naming, and complexity in production files **without touching a single test file**. If a test breaks, the refactor introduced a bug.
5. **Phase B Refactor — Tests Only (Code Frozen):**
   Clean up test helpers and readability **without touching production code**. All tests must stay green.

> **Why freeze tests?** The #1 failure mode in AI-assisted coding is an AI quietly weakening or deleting a test assertion so a broken feature looks "green." Freezing tests during implementation and Phase A refactoring makes that impossible.

---

## 2. The Four Test Layers (Plain-Language Guide)

| Layer                 | Style                                                    | What It Protects                                                                                                                                                      | TaskTrove Examples                                                                                      |
| --------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| **Unit Tests**        | **White-Box** (knows internal logic & edge cases)        | Pure helper functions, math, parsers, data migrations. Runs in milliseconds.                                                                                          | `packages/utils/src/time-estimation.test.ts`, `apps/web/lib/utils/migrate-task-notes.test.ts`           |
| **Integration Tests** | **Black-Box** (tests inputs → visible outputs)           | UI components + Jotai state + API routes working together without caring how internals are structured.                                                                | `apps/web/components/dialogs/quick-add-image-upload.test.tsx`, `apps/web/app/api/uploads/route.test.ts` |
| **Regression Tests**  | **Bug-to-Test Gate**                                     | Every bug you ever find gets a test that _reproduces the exact bug first_, then passes after the fix—so it can never come back silently.                              | Any bug-fix test co-located with the broken file                                                        |
| **Smoke Tests (E2E)** | **Black-Box** (real Chromium browser + production build) | Boots the real built app, signs in, creates a task, reloads to verify `data.json` persistence, opens the side panel, and completes the task with zero console errors. | `apps/web/e2e/login.e2e.ts`, `apps/web/e2e/smoke.e2e.ts`                                                |

---

## 3. Red Flags to Watch For When Reviewing AI Work

You don't need to understand every TypeScript line to catch bad AI habits. Watch for these five red flags:

1. **Weakening or deleting existing tests:** If the AI edits an existing `.test.ts(x)` file while fixing a bug or refactoring production code (without your explicit approval), stop it immediately.
2. **Type-safety shortcuts:** Watch for `as any`, `@ts-ignore`, `eslint-disable`, or `!` non-null assertions. TaskTrove forbids all of them in `CLAUDE.md`.
3. **Skipping the failing-test step:** For any bug fix, always ask: _"Show me the failing test output reproducing the bug before applying the fix."_
4. **Skipping `pnpm run check`:** Never accept "done" without passing `typecheck`, `lint`, and tests.
5. **Using `git commit --no-verify`:** Never bypass Husky pre-commit hooks.

---

## 4. Copy-Paste Prompts for Common Workflows

### Starting a New Feature

> Create `plans/PLAN-<feature>.md` using `plans/TEMPLATE.md`. List the requirements, architecture boundaries, white-box unit tests, black-box integration tests, and smoke test impact. Wait for my approval before writing any code or tests.

### Fixing a Bug (Regression-First)

> Before changing production code, write a failing regression test that reproduces `<describe bug>`. Run it and confirm it fails for the expected reason. Then implement the minimal fix, keep all existing tests frozen, and run `pnpm run check`.

### Two-Phase Refactor

> Let's do a two-phase refactor on `<files>`.
>
> - **Phase A:** Refactor only production code while keeping all test files untouched. Run `pnpm run check`.
> - **Phase B:** Once Phase A is green, refactor only test files while keeping production code untouched. Run `pnpm run check`.

---

## 5. GitHub CI/CD & Branch Protection Setup

TaskTrove's CI pipeline (`.github/workflows/ci.yml`) runs automatically on every push and pull request to `main`:

1. **`quality` job:** Runs `pnpm run check` (TypeScript typecheck + ESLint + full Vitest suite). On pull requests, also generates a non-blocking coverage summary against the `CLAUDE.md` targets (85% branch / 80% function / 90% line).
2. **`build-and-smoke` job:** Runs after `quality` passes. Builds the production Next.js app (`pnpm build`) and executes Playwright smoke tests (`pnpm --filter web test:e2e`) in headless Chromium. If anything fails, screenshots, videos, and Playwright traces are uploaded as downloadable GitHub Actions artifacts.

### Recommended One-Time GitHub Settings (Branch Protection)

To prevent broken code from ever merging into `main`:

1. Open your TaskTrove repo on GitHub → **Settings** → **Branches** → **Add branch ruleset** (or **Add classic branch protection rule**).
2. Target branch: `main`.
3. Enable **Require a pull request before merging** (optional for solo work, great for reviewing diffs).
4. Enable **Require status checks to pass before merging** and select:
   - `quality`
   - `build-and-smoke`
5. Save changes. From that point on, GitHub enforces your quality gate automatically.
