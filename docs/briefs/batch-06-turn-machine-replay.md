# batch-06 — Replay oracle (`hashState` + `replay`)

```yaml
batch: 06
title: Replay oracle for the real Yard engine
owner: maintainer
paths:
  - packages/game-core/src/state/
  - packages/game-core/src/architecture.test.ts
  - packages/game-core/src/index.ts
  - README.md
  - AGENT_RULES.md
  - docs/status.md
  - docs/project-plan.md
  - docs/setup.md
  - docs/turn-machine-plan.md
  - docs/briefs/backlog.md
  - PROJECT_LOG.md
verify: pnpm test && pnpm verify && pnpm check:docs
```

Epic plan: [`docs/turn-machine-plan.md`](../turn-machine-plan.md), iteration 6.
Builds on batches 01–05. No rules, numbers, events or UI change: this batch
makes the existing append-only event log verifiable and reusable. The server
(batch-08) needs it for reconnect; bug reports need it for reproducibility.

## Objective

1. **Canonical fingerprint.** `hashState(state)` produces a stable, dependency-free
   digest of a `GameState` via a canonical sorted-key stringify. It is a
   fingerprint for equality and golden vectors, not a cryptographic hash.
2. **Rebuild from the log.** `replay(init, events)` folds the recorded events,
   in their recorded order, through the same pure `applyEvent` reducer live play
   uses. It never re-sorts: arrival order is a rule (0012).
3. **Oracle soak.** `hashState(replay(init, log)) === hashState(live)` across
   1,000 seeded bot Yards (bounded run), with golden vectors for the hash and
   deterministic failure messages carrying the seed.
4. **Guard upgrade.** The architecture guard's JSON round-trip test becomes a
   hash-equality check over the round-trip; the JSON-safe property stays tested,
   and the new test name states the rule.

## Fixed inputs

| Input | Value / path | Why it is fixed |
| --- | --- | --- |
| Engine boundary | Pure functions in `packages/game-core/src/state/`; zero dependencies, no clock, no I/O | Non-negotiable §2 and the package `AGENTS.md`. |
| Reducer | `applyEvent(state, event)` in `state/engine.ts` | Live and replay must share one reducer, or the oracle proves nothing. |
| Event order | Append-only, `seq`-numbered `GameState.events`; no re-sorting | Decision 0012. |
| State shape | JSON round-trip deep-equals the state; no `Map`/`Set`/`Date`/`undefined` in state | Makes canonical stringify unambiguous. |
| Soak source | Seeded `runBotYard` / `createYard` from `state/driver.ts`, `state/fixtures.ts` | Deterministic, headless, no real timers. |
| Golden vectors | One small, hand-pinned state/event pair with exact `hashState` output | Protects the canonical form from silent drift. |

## The delta

| Unit | Varies | Output path |
| --- | --- | --- |
| Canonical form + digest | Sorted object keys, arrays in order, finite numbers only | `state/replay.ts` |
| Rebuild helper | Fold `applyEvent` over a readonly event list | `state/replay.ts` |
| Golden + soak suites | Digest vectors, 1,000-Yard equality, order-sensitivity proof, invalid-event behaviour | `state/replay.test.ts` |
| Architecture guard | Hash equality over JSON round-trip replaces the old name/assertion | `architecture.test.ts` |
| Barrels | Export the two new functions from the state barrel | `state/index.ts`, root `index.ts` if needed |

## Constraints

- The three non-negotiables: full `pnpm test` before done; `game-core` keeps
  `"dependencies": {}`; TypeScript strict stays on.
- No design numbers or vocabulary change; no new `PROVISIONAL_` constant is
  needed — nothing here is an unratified game value.
- No new dependency (not even a hash library); no Node or browser API.
- Never mutate inputs; `replay` must not alter `init` or the event array.
- Soak stays under one minute; if 1,000 full bot Yards exceed that, report the
  measured time and shrink only with an explicit note in the log, never silently.
- Follow the repo's count-claim rule: adding test files changes the suite totals,
  so every living doc with a current count claim must be updated in this change
  (and listed in the scope lock above). Historical log entries are exempt.

## Verification

```bash
pnpm install && pnpm typecheck && pnpm test && pnpm test:report && pnpm build && pnpm check:docs
```

Plus the batch's own diff audit: `git diff --name-only main...HEAD` must stay
inside the scope lock. The CI scope guard's `origin/main` comparison is expected
to fail while local batches are ahead of origin; check the local diff instead.

## Report back

One message: what changed, the measured soak time and test totals, the exact
commands run, anything surprising, and the remaining open questions.
