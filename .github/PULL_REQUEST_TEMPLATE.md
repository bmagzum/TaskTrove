## Summary

<!-- Plain-language description of what changed and why -->

## Specification

- Plan file: `plans/PLAN-...md` (or `N/A — small bug fix / chore`)

## Quality & TDD Checklist

- [ ] Requirements & architecture boundaries defined before coding (for new features)
- [ ] White-box unit tests (`*.test.ts`) and/or black-box integration tests (`*.test.tsx` / API route tests) written before implementation
- [ ] Bug fixes include a regression test reproducing the bug first
- [ ] **Frozen-Test Rule:** Existing test assertions were not weakened or deleted without explicit approval
- [ ] **Two-Phase Refactor** followed if refactoring was performed (Phase A: code with tests frozen; Phase B: tests with code frozen)
- [ ] `pnpm run check` passed locally (`typecheck` + `lint` + full test suite)
- [ ] Smoke E2E impact checked (`apps/web/e2e/smoke.e2e.ts` passes in CI)
