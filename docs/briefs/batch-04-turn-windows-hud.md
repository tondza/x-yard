# batch-04 — Timed turn windows & the turn HUD

```yaml
batch: 04
title: Timed turn windows and the turn HUD
owner: maintainer
paths:
  - packages/game-core/src/state/**
  - packages/game-core/src/index.ts
  - packages/game-core/src/spec-alignment.test.ts
  - apps/web/src/prototype/**
  - GAME_VISION.appendix.md
  - docs/turn-machine-plan.md
  - PROJECT_LOG.md
  - AGENT_RULES.md
  - README.md
  - docs/project-plan.md
  - docs/status.md
  - docs/setup.md
verify: pnpm test && pnpm verify
```

Epic plan: [`docs/turn-machine-plan.md`](../turn-machine-plan.md), iteration 4
(director request 2026-11-19; D8/D9/D10 ruled, recorded in appendix C.3
R25–R27). Builds on batch-03's adapter. The living docs at the end of the
lock carry mechanical test-count updates; keep the list contiguous.

## Objective

Make the concurrent windows *felt*: a configurable per-window timer (default
30 s) with a HUD countdown, bots arriving at seeded random times inside the
window, expiry auto-moving pending seats, and a turn-focused HUD — window
faction, acted count ("4/4 moved"), reveal properties, a reveal tracker
(turns since last / until next), and a per-turn summary log with expandable
per-move detail. Engine path only; the legacy demo is untouched.

## Fixed inputs

| Input | Value / path | Why it is fixed |
| --- | --- | --- |
| Rulings | D8: 30 s **per faction window**, configurable. D9: **no compression mode** — early close when every seat of the faction acted; bot arrivals seeded into the early part of the window. D10: summary log rows primary, per-move detail behind an expand control. | Director answers 2026-11-19 (plan §3, appendix R25–R27). |
| Clock boundary | The engine stays clock-free (AGENT_RULES §6). The timer lives in the web driver; expiry reaches the engine as the existing `timeout` command → `CommandTimedOut` with `chooseAutoMove`. | Determinism contract; the server reuses the same event shape later. |
| Bot timing | Delays are a **pure seeded function** of (yard seed, turn, seat id, window ms) — never `Math.random`, no `rngState` mutation — so the same seed reproduces the same arrival order. | Replay-from-log stays exact; live human timing is the only nondeterminism, inherent to 0012. |
| Provisional numbers | `PROVISIONAL_WINDOW_SECONDS = 30` (0012 starting value, director expects tuning), `PROVISIONAL_BOT_ARRIVAL_MIN_FRACTION`, `PROVISIONAL_BOT_ARRIVAL_MAX_FRACTION` (early-part bounds, R26). All exported, cited, and added to `spec-alignment.test.ts`. | AGENT_RULES §4. |
| Legacy path | Untouched: no timer, old log, old playback. | Batch discipline; the director's fallback stays playable. |
| View contract | Existing `PrototypeState` projection and presentational components; new HUD pieces are additive. | Keeps the batch reviewable. |

## The delta

| Unit | Varies | Output path |
| --- | --- | --- |
| Timing primitives | `PROVISIONAL_WINDOW_SECONDS`, arrival fractions, pure `botArrivalDelayMs`, `windowStatus(state)` (faction, acted, total, revealDue) | `game-core/src/state/timing.ts`, `rules.ts`, barrels, tests |
| Timed driver | `TimedDriver`: schedules bot submissions at seeded delays and window expiry; early close reschedules; human commands interleave; dispose/reset clear timers | `apps/web/src/prototype/timedDriver.ts` |
| Adapter split | `engineTable`: `create()` no longer pre-plays bots; `submitHuman` / `submitBot` / `submitTimeout` replace the synchronous settle | `apps/web/src/prototype/engineTable.ts` |
| HUD | Turn strip (turn nr, faction colour, countdown with final-seconds pulse, acted x/y, REVEAL badge), reveal tracker, per-turn summary log + expand toggle; setup window-seconds control | `Prototype.tsx`, new `TurnHud.tsx`, `demo.ts`, `DemoSetup.tsx`, `prototype.css` |

## Constraints

- The three non-negotiables, restated: full `pnpm test` before done; zero
  dependencies in `game-core`; TypeScript strict stays on.
- No `Date.now`/`performance.now`/timers in `game-core` — the architecture
  guard scans the new files too. Driver wall-clock use is allowed and is
  strictly *when*, never *what*.
- No rule changes: capture, appearances, log invariant, early close are
  batch-01 semantics, untouched.
- Hidden information: summary rows and the tracker expose only what the
  legacy view exposed (reveal nodes, modes); no Fugitive destination leaks.
- If a required change falls outside the scope lock, stop and report.

## Verification

```bash
pnpm install && pnpm typecheck && pnpm test && pnpm build && pnpm check:docs
```

Plus a real browser run (L6 tooling, gitignored script + renders):

1. Countdown visible and decreasing; window faction and acted count match
   the engine; bots arrive spread over time (events grow without input).
2. A bot-only window closes early (before expiry) once all bots landed.
3. Expiry: with a short configured window and no human input, a
   `command-timed-out` event auto-moves the pending seat and the turn advances.
4. Reveal tracker shows turns-since / turns-until correctly across turn 5.
5. Turn log: one summary row per turn with faction identity and reveal
   marker; expand control reveals per-move detail; legacy log unchanged.
6. Agent Practice and Fugitive-first still play; phone viewport smoke; zero
   page/console errors.

## Report back

One message: what was wired, the playable URL, browser checks actually run,
provisional constants added, known limitations, anything surprising.
