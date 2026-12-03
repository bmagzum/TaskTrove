# agents.md

follow all architecture, typescript, testing, and git rules defined in `claude.md`.
for a plain-language guide to our testing layers and review workflow, see `docs/quality_playbook.md`.

## mandatory tdd & regression protocol

1. **requirements & architecture first (`plans/plan-<feature>.md`):** before writing code or tests for any new feature, copy `plans/template.md` to `plans/plan-<feature>.md` and document requirements (inputs, outputs, state transitions, edge cases), architecture boundaries, and the test plan. wait for user approval.
2. **failing tests before implementation:** generate tests directly from the approved plan before writing production code:
   - **white-box unit tests (`*.test.ts`)** for pure helpers, parsers, calculations, and migrations (covering edge cases and branches).
   - **black-box integration tests (`*.test.tsx` / api `route.test.ts`)** for ui components + jotai atoms and api route contracts.
     confirm the new tests fail for the expected reason before implementing production code.
3. **frozen-test rule:** never weaken, delete, or alter existing test assertions while implementing or refactoring production code unless the user explicitly approves a requirement change.
4. **two-phase refactor (ai + human):**
   - **phase a:** refactor production code while keeping all test files completely untouched. confirm tests stay green.
   - **phase b:** refactor test files while keeping all production code completely untouched. confirm tests stay green.
5. **bug-to-regression gate:** every bug fix requires a failing regression test reproducing the exact bug before applying the fix.
6. **smoke & final gate:**
   - run `pnpm run check` (`typecheck` + `lint` + full vitest suite) before finishing any task.
   - when changing auth, task crud, `data.json` persistence, or top-level navigation, verify `apps/web/e2e/smoke.e2e.ts` covers the flow and passes (`pnpm --filter web test:e2e` / ci `build-and-smoke` job).
