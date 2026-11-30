# TaskTrove (Fork)

**Goal**: TickTick functionality on the base of abandoned TaskTrove.

---

## Changes

- Cleaned navigation and sidebar
- Added task grouping, filtering on calendar view
- Enhanced Pomodoro functionality
- Added logged time and minimum log cap
- And more ...

---

## Quick Start (Self-Hosted)

### Prerequisites

- Node.js (v20+)
- `pnpm` (v10+, or via `npx --yes pnpm@10.18.1`)

### Run Locally (Development)

```bash
# 1. Install dependencies
pnpm install

# 2. Start the local dev server (http://localhost:3000)
pnpm dev
```

On first launch, TaskTrove automatically initializes `apps/web/data/data.json` if it does not already exist.

### Production Build

```bash
pnpm install
pnpm build
pnpm start
```

---

## Data Storage & Backups

All tasks, projects, labels, settings, and `timeLogs` are stored locally in:

```text
apps/web/data/data.json
```

To back up your data at any time:

```bash
cp apps/web/data/data.json ~/tasktrove-backup-$(date +%Y%m%d).json
```

---

## Development Commands

- `pnpm typecheck` — Run TypeScript typechecking across all packages
- `pnpm lint` — Run ESLint across all packages
- `pnpm test` — Run test suites
- `pnpm run check` — Run full validation
