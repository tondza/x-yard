# batch-02 — Turn machine: bots on the real command path + soak

```yaml
batch: 02
title: Turn machine — bots and soak runs
owner: maintainer
paths:
  - packages/game-core/src/state/**
  - packages/game-core/src/index.ts
  - packages/game-core/src/spec-alignment.test.ts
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

Epic plan: [`docs/turn-machine-plan.md`](../turn-machine-plan.md), iteration 2.
Builds on batch-01 (merged): the headless engine spine in
`packages/game-core/src/state/`. The five living docs at the end of the lock
carry the mechanical test-count updates `check:docs` forces when the suite
grows; keep the list contiguous (the scope guard stops at a non-list line).

## Objective

Port the prototype's two bot policies onto the real engine so a Yard can be
played headless by bots alone, through the **same command path a human
uses** (E8) — the prerequisite for mid-Yard takeover and for the prototype
adapter (batch-03). Deliver seeded soak runs proving the engine's invariants
at scale. Consumed next by batch-03's local driver.

## Fixed inputs

| Input | Value / path | Why it is fixed |
| --- | --- | --- |
| Policies to port | `chooseAgentMove` / `firstHopToward` and `chooseFugitiveMove` / `distanceToAgents` in `packages/game-core/src/prototype/engine.ts` | The director has playtested these behaviours; batch-02 ports them, it does not redesign them. Tuning comes after the adapter is playable. |
| Public-information discipline | An Agent bot may read: the graph, Agent seats, `lastKnown`, `appearances`, `ticketLog`, setup. It may NOT read a Fugitive's `seat.node`, the raw event log's Fugitive destinations, or `rngState` of another seat. The Fugitive bot sees Agent positions (prototype practice, plan D4 pending). | Hidden information is projected out, never merely unused by convention; batch-05's `projectState` will enforce it on the wire. A test must prove the Agent policy is invariant to the hidden Fugitive position. |
| Command path | `submitCommand` in `state/engine.ts`; bots return `YardCommand` values | E8: a bot is a seat producing the same command a human produces. No private apply path. |
| Determinism | No `Math.random`/clocks; tie-breaks by sorted ids/modes exactly as the prototype; any randomness only from `state.rngState` | AGENT_RULES §6; the ported policies are BFS-based and draw no randomness. |
| Purity | Zero dependencies, no mutation, JSON-only state, values not throws | `packages/game-core/AGENTS.md` |
| Soak bounds | Bounded case count, well under a minute; every case seeded; seed printed on failure; invariant assertions, never golden values | TESTING_STRATEGY §2 fuzzing rules |

## The delta

| Unit | Varies | Output path |
| --- | --- | --- |
| Bot policies | `chooseAgentCommand`, `chooseFugitiveCommand`, `chooseBotCommand`, and the policy-based `chooseAutoMove` (replaces batch-01's minimal picker; timeouts now behave like the faction bot) | `src/state/bots.ts` |
| Headless driver | `runBotYard(state)`: drives every seat through `submitCommand` until the Yard ends; the pattern batch-03's local adapter reuses | `src/state/driver.ts` |
| Soak suite | Seeded Yards across seeds, both window orders, 1+4 and 4+16 seats, line and chord fixtures: termination, non-negative tickets/steps, the per-turn log invariant, determinism (same seed → identical state) | `src/state/rules.test.ts` |
| Policy tests | Last-known targeting invariant to hidden truth; Agent spread; Fugitive flee/hold; timeout uses the policy | `src/state/bots.test.ts` |

Multi-Fugitive extension of the Agent policy (the prototype is single-
Fugitive): Agent *i* covers Fugitive *i mod F*, spread slot `floor(i / F)`
around that Fugitive's last-known node — deterministic, documented in the
module header, a policy choice not a game number.

## Constraints

- The three non-negotiables, restated: full `pnpm test` from the repo root
  before done; zero dependencies in `game-core`; TypeScript strict stays on.
- Do not touch `src/prototype/**`, `apps/**`, `shared-types`, `map-generator`.
  Jobs are NOT ported (plan D6: they stay on the legacy path until the
  Missions epic).
- No new game numbers without a `PROVISIONAL_` constant + appendix citation;
  policy tie-break arithmetic is not a game number.
- Ordinary rejections stay values; a bot command rejected by `submitCommand`
  in a soak run is a bug — fail loudly with the seed.
- If a required change falls outside the scope lock, stop and report.

## Verification

```bash
pnpm install && pnpm typecheck && pnpm test && pnpm build && pnpm check:docs
```

Success additionally means, demonstrated by tests:

1. A 1+4 and a 4+16 all-bot Yard run to an outcome headless, in both window
   orders, without a single rejected command.
2. The Agent policy returns the same command for two states differing only
   in the hidden Fugitive position (public view identical).
3. Soak invariants hold over the bounded seeded set; a re-run of the same
   seed produces a byte-identical state.
4. A timed-out seat resolves through the faction policy, not the old
   first-legal-move picker.
5. The existing suites stay green, unweakened; documented counts updated.

## Report back

One message: modules added, policy decisions made (multi-Fugitive targeting),
soak size and runtime, exact verification output, anything surprising.
