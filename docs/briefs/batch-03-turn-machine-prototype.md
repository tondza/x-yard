# batch-03 — Turn machine: the prototype adapter (first playable)

```yaml
batch: 03
title: Turn machine — prototype adapter
owner: maintainer
paths:
  - packages/game-core/src/state/**
  - packages/game-core/src/index.ts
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

Epic plan: [`docs/turn-machine-plan.md`](../turn-machine-plan.md), iteration 3
(brought forward for earliest playable feedback). Builds on batch-01/02
(merged): the headless engine, bots, and `runBotYard`. The living docs at the
end of the lock carry mechanical test-count updates; keep the list contiguous.

## Objective

A **dev toggle** in the interactive demo runs the real engine on the existing
96-station board (and any fixture/generated map the setup offers), for both
the Fugitive run and Agent Practice, with a **window-order switch**
(Agents-first per 0012 vs Fugitive-first prototype practice, plan D1). The
legacy `PrototypeState` path stays the default and untouched in behaviour;
the engine path is opt-in (`?engine=1` or the setup control). This is the
director's first playable checkpoint for the turn machine.

## Fixed inputs

| Input | Value / path | Why it is fixed |
| --- | --- | --- |
| Legacy path | `createPrototypeGame` / `applyFugitiveCommand` / `resolveAgentPhase` flow in `apps/web/src/prototype/Prototype.tsx` | The director's current playable must not change behaviour in this batch; parity is judged against it. |
| Engine | `createYard` / `submitCommand` / `advanceBots` / `chooseBotCommand` in `game-core/state` | One rules engine; the adapter projects, never re-implements rules. |
| View contract | `PrototypeState` shape consumed by `MapStage` / HUD | Reusing the presentational components unchanged is what makes this batch reviewable. The adapter projects `GameState` → `PrototypeState`. |
| Jobs | Smuggling jobs stay on the legacy path (plan D6) | The engine path shows no jobs panel; no job commands. |
| Presentation v1 | Moves commit immediately (no cinematic playback on the engine path); this turn's routes draw as static trails; arrival animation is later polish | Keeps the first playable small; the plan's arrival-animation goal is recorded as follow-up, not dropped. |
| Purity | Engine additions stay pure/deterministic/JSON-safe; the adapter lives in `apps/web` | Architecture boundary. |

## The delta

| Unit | Varies | Output path |
| --- | --- | --- |
| Event turns | `YardEvent` variants carry `turn` (assigned by the reducer) so a public log can be projected without re-simulation | `game-core/src/state/types.ts`, `engine.ts` |
| Bot advance | `advanceBots(state)`: play bot seats in the open window (seat order), cross closed windows, stop when a human seat is pending or the Yard ends | `game-core/src/state/driver.ts` + tests |
| Adapter | `createEngineTable(map, setup, side, windowOrder)`: holds the `GameState`, projects the view, maps human commands, collects `agentMoves` for trails | `apps/web/src/prototype/engineTable.ts` |
| Setup | `DemoConfig.engine` + `windowOrder`; setup controls; `?engine=1` | `apps/web/src/prototype/demo.ts`, `DemoSetup.tsx` |
| Wiring | Engine branches in `Prototype.tsx` (create/legal/command/orders/reset), jobs panel hidden, engine badge, test hook exposes the yard | `apps/web/src/prototype/Prototype.tsx` |

## Constraints

- The three non-negotiables, restated: full `pnpm test` before done; zero
  dependencies in `game-core`; TypeScript strict stays on.
- No rule or number changes; no new game numbers without `PROVISIONAL_`.
- The legacy path's behaviour, playback, and jobs are untouched.
- Hidden information: the projected view for Agent Practice must not leak
  the Fugitive's true node into log rows (move rows carry mode only, as the
  legacy view does); the true token is not rendered (existing `showFugitive`
  logic).
- If a required change falls outside the scope lock, stop and report.

## Verification

```bash
pnpm install && pnpm typecheck && pnpm test && pnpm build && pnpm check:docs
```

Plus a real browser run (dev server, Codespaces URL):

1. Legacy demo still plays (regression): start a Fugitive run, move, watch
   the sequential reveal, restart.
2. Engine Fugitive run, both window orders: play ≥ 3 turns; the yard's event
   log, turn counter and ticket spends agree with the UI; an appearance on
   turn 5 updates the ghost; capture or turn-limit ends the Yard.
3. Engine Agent Practice: human Falcon move + hold; bot Fugitive stays
   hidden; log rows show modes only.
4. Determinism: same seed + same commands → identical yard (test hook).

## Report back

One message: what was wired, the playable URL, what was verified in the
browser (with the actual checks), known v1 limitations, anything surprising.
