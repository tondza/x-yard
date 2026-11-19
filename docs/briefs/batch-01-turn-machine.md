# batch-01 — Turn machine: the engine spine (headless)

```yaml
batch: 01
title: Turn machine — engine spine
owner: maintainer
paths:
  - packages/game-core/src/state/**
  - packages/game-core/src/types.ts
  - packages/game-core/src/index.ts
  - packages/game-core/src/architecture.test.ts
  - packages/game-core/src/spec-alignment.test.ts
  - GAME_VISION.appendix.md
  - docs/turn-machine-plan.md
  - PROJECT_LOG.md
  - AGENT_RULES.md
  - README.md
  - docs/project-plan.md
  - docs/status.md
  - docs/setup.md
# The five living docs above carry mechanical count-claim updates forced by
# check:docs when the suite grew; the maintainer widened the lock for them
# (2026-11-19). Keep this list contiguous — the scope guard stops parsing at
# the first non-list line.
verify: pnpm test && pnpm verify
```

Epic plan: [`docs/turn-machine-plan.md`](../turn-machine-plan.md) (read it
first). Decision: [0033](../decisions/0033-concurrent-engine-prototype-first.md).
This is iteration 1 of 7: the real `GameState` proven **headless**, before
any UI or server depends on it. Later batches (bots/soak, replay oracle,
prototype adapter, projection, server, 20-seat Yard) are out of scope here.

## Objective

Produce the concurrent-window rules engine in `packages/game-core`: a pure,
deterministic, JSON-serializable `GameState` with an append-only event log,
a reducer (`applyEvent`), a validating command path (`submitCommand`),
window mechanics with early close, capture resolution, appearance
scheduling, the public-log invariant, end conditions, and a pure
`chooseAutoMove`. Consumed next by batch-02 (bots) and batch-04 (the local
prototype driver). No UI, no server, no timers, no bot policies in this
batch — tests drive scripted commands.

## Fixed inputs

| Input | Value / path | Why it is fixed |
| --- | --- | --- |
| Turn model | Decision 0012: two windows per turn, **Agents then Fugitives** (order as setup data, see D1 in the plan), moves apply on arrival, faction-internal positions visible, window closes when all seats acted or the driver reports timeouts | The director ruled simultaneity non-negotiable; arrival order changes outcomes and must be recorded, never re-sorted |
| Ratified numbers | `YARD_TURN_LIMIT = 16`, `APPEARANCE_TURNS = [5,10,15]`, `MAX_FUGITIVES_PER_YARD = 4`, `MAX_AGENTS_PER_YARD = 16`, `MIN_START_SEPARATION_EDGES = 3` in `packages/game-core/src/types.ts` | Director-ratified 2026-10-16; locked by `spec-alignment.test.ts`; do not change |
| Capture rule | End-position equality at turn end over all Agents × living Fugitives; co-occupancy legal, nodes uncapped, clean swap is not capture, appearance is not a capture moment | Plan E5, prototype criterion P5 |
| Log invariant | Exactly one public ticket-log row per living Fugitive per turn, appended unconditionally during the Fugitive window, capture turn included (`hold` is a `LoggedTransport`) | Plan E3 / appendix R18 — a validated hole in the old transcripts |
| Reuse | `graph.ts` (`neighboursOf`, `modesFrom`, `nodeById`, …), `tickets.ts` (`spend`, `affordableModes`, `ticketLogEntry`, …), `rng.ts` (`seedRngState`, `nextRandom`, …), vocabulary in `types.ts` | Never re-declare an existing union; the barrel `index.ts` is extended, not bypassed |
| Timeout contract | AGENT_RULES §6: a timeout is a `CommandTimedOut` event carrying a move computed by pure `chooseAutoMove(state)`; wall clock decides *when*, never *what* | Determinism contract |
| Purity | `"dependencies": {}` stays; no `Math.random`/`Date.now`/`performance.now`/`crypto`/fs/`process.env`/network; no mutating inputs; no `Map`/`Set`/`Date`/class/function/`undefined` in state; `GameState` survives `JSON.parse(JSON.stringify(...))` | `packages/game-core/AGENTS.md`, enforced by `architecture.test.ts` |
| Numbers | Every unratified number is a `PROVISIONAL_` export citing its appendix question; update `spec-alignment.test.ts` in the same change; add the new open questions (plan D1–D7, as far as this batch encodes them) to `GAME_VISION.appendix.md` C.2 | AGENT_RULES §4 — `grep -rn PROVISIONAL_` stays the complete inventory |

## The delta

New nested modules under `packages/game-core/src/state/` (the brief's nested
layout starts here; do **not** move the flat legacy modules in this batch):

| Unit | Varies | Output path |
| --- | --- | --- |
| State + events | `GameState`, `Seat` (controller is data: `'human' \| 'bot'`), event union with seq numbers, `applyEvent`, `submitCommand`, window/turn advancement, early close | `src/state/types.ts`, `src/state/events.ts`, `src/state/reducer.ts` (names may vary; keep them nested) |
| Rules steps | capture resolution, appearance scheduling, end conditions, log invariant, `chooseAutoMove`, legal-move enumeration for a seat | `src/state/rules.ts` (or sibling modules) |
| Phase rework | `Phase` in `src/types.ts` reworked to the window model (it is exported but unused outside the barrel today — verify with typecheck) | `src/types.ts`, `src/index.ts` |
| Oracle | Replace the "has no GameState yet … still owed" test in `architecture.test.ts` with the real serialization check: representative states deep-equal their JSON round-trip. (`hashState`/`replay` hash-equality is batch-03.) | `src/architecture.test.ts` |
| Tests | Turn-machine, capture, reveal-scheduling suites per TESTING_STRATEGY §2: seeded, value-based assertions, rule-stating names, no whole-state snapshots, no timers/fs/network | `src/state/*.test.ts` |

Design judgement calls that belong to this batch (record them in the plan
or the log, do not delegate them): the exact event union, the window
representation in state, setup shape (seat counts, window order, seed,
ticket budgets via existing `PROVISIONAL_` defaults), and which of D1–D7
become setup defaults vs `PROVISIONAL_` constants now.

## Constraints

- The three non-negotiables, restated: **full `pnpm test` from the repo root
  before done**; **zero dependencies in `game-core`**; **TypeScript strict
  stays on** — fix code, never weaken `tsconfig.base.json`.
- Ordinary game conditions are returned as values (`{ ok: false, reason }`);
  throw only for programming errors. No `console.log` in `game-core`.
- Vocabulary: `fugitive`, `agent`, `turn`, `Yard`, `underground`, `special`,
  `Appearance`. Never a withdrawn term (appendix B); the guard test fails on
  reappearance.
- Do not touch `src/prototype/**`, `apps/**`, `packages/shared-types/**`,
  `packages/map-generator/**` — the prototype keeps running on
  `PrototypeState` until batch-04. If a required change falls outside the
  scope lock, **stop and report**; do not widen scope.
- No bot policies in this batch (batch-02). `chooseAutoMove` may be a minimal
  legal-move picker; it must be pure and deterministic.
- Do not invent game numbers: brief-stated or `PROVISIONAL_` + appendix
  cross-reference, nothing else.

## Verification

```bash
pnpm install        # exit 0, no ERR_PNPM_IGNORED_BUILDS
pnpm typecheck      # every workspace
pnpm test           # every workspace — the mandated gate
pnpm build
pnpm check:docs     # links resolve, documented counts match reality
```

Success additionally means, demonstrated by tests not asserted in prose:

1. A scripted 1-Fugitive + 4-Agent Yard and a 4 + 16 Yard run headless to
   both end conditions (capture and turn limit).
2. Two same-window moves applied in opposite arrival orders produce
   different states where the order matters (order is contract).
3. A `CommandTimedOut` event resolves a seat via `chooseAutoMove` without
   any clock in the engine.
4. The log invariant holds on every turn of a seeded multi-Yard run,
   including the capture turn.
5. Representative `GameState` values deep-equal their JSON round-trip
   (the replaced architecture guard).
6. The existing engine and prototype suites stay green, unweakened.

## Report back

One message: what was produced (module list, event union shape, new
`PROVISIONAL_` constants and appendix entries), what was verified (exact
commands + test counts), which design calls were made and where recorded,
anything surprising. Not a transcript.
