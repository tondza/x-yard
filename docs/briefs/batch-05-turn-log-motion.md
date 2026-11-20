# batch-05 — Turn log refinement + arrival animation

```yaml
batch: 05
title: Turn log refinement and arrival animation
owner: maintainer
paths:
  - apps/web/src/prototype/**
  - GAME_VISION.appendix.md
  - docs/turn-machine-plan.md
  - PROJECT_LOG.md
  - docs/status.md
verify: pnpm test && pnpm verify
```

Epic plan: [`docs/turn-machine-plan.md`](../turn-machine-plan.md), iteration 5
(director playtest feedback 2026-11-19; D10 refined, D12 ruled — appendix
R27/R28). Builds on batch-04's timed windows. No engine changes expected:
this is presentation over the existing state and event log.

## Objective

1. **Turn log:** the Fugitive's ticket mode is visible on every turn row
   (coloured mode chip); a held turn shows nothing. Agent transport modes
   are removed from the log entirely. Expanded detail keeps reveals and the
   result only.
2. **Arrival animation:** every visible move animates the mover's token
   along its route (reuse `AnimatedToken` / `MoveStep`), a banner names the
   mover, the displayed position commits when the animation lands, and the
   trail stays for the turn. Overlapping arrivals serialize through a
   presentation queue. The hidden bot Fugitive (Agent Practice) animates
   nothing.
3. **Camera policy (D13, director 2026-11-20):** no camera movement for other
   seats during the player's own window; the Fugitive side follows Agent
   arrivals during the Agent window; a public appearance may pan to the revealed
   node; each window start recentres on the player; the hidden bot Fugitive
   never moves the camera.

## Fixed inputs

| Input | Value / path | Why it is fixed |
| --- | --- | --- |
| Rulings | D10 refined + D12 (plan §3, appendix R27/R28) | Director playtest answers. |
| Animation machinery | `AnimatedToken`, `MoveStep`, `buildAgentSteps`, `buildFugitiveStep`, `stepTrail`, `STEP_LEAD_MS`/`STEP_GAP_MS` in `motion.ts` / `PrototypeMap.tsx` | The legacy playback already animates routes correctly; reuse, don't reinvent. |
| Engine boundary | Presentation only: engine state, window timers and countdowns never wait for an animation. The queue delays *displayed positions*, not rules. | Determinism + the driver contract (batch-04). |
| Hidden information | Agent Practice: no token, trail, banner or log destination for the bot Fugitive; its ticket mode stays public (the deduction surface). | Existing projection contract. |
| Camera | D13 (plan §3, appendix R29): follow only the player's own step, plus Agent steps when playing the Fugitive; one-shot `focusRequest` for reveals and window starts; follow effect keyed on focus *values*, not object identity. | Director request 2026-11-20; presentation only. |
| Legacy path | Untouched (legacy keeps its old follow behaviour). | Batch discipline. |

## The delta

| Unit | Varies | Output path |
| --- | --- | --- |
| Turn log | Mode chip per turn row from `yard.ticketLog` (skip `hold`); expanded rows = reveals/result only; toggle relabelled "details" | `TurnHud.tsx`, `prototype.css` |
| Arrival queue | Display-position ref vs engine-position ref; enqueue steps for current-turn arrivals and the human's own move; serialize playback; commit + trail on landing; restart/unmount clear timers and queue | `Prototype.tsx` |
| Camera | `followAgentSteps` prop; window/reveal recentre; signature-keyed follow effect; `data-viewbox` for browser assertions | `Prototype.tsx`, `MapStage.tsx`, `useMapCamera.ts` |

## Constraints

- The three non-negotiables, restated: full `pnpm test` before done; zero
  dependencies in `game-core`; TypeScript strict stays on.
- No rule, number or event-shape changes; no new engine exports unless a
  pure helper genuinely needs unit tests (then `state/**` + guards join the
  lock via a scope amendment, reported not silent).
- Animations must not block input: the human can act while the queue drains.
- If a required change falls outside the scope lock, stop and report.

## Verification

```bash
pnpm install && pnpm typecheck && pnpm test && pnpm build && pnpm check:docs
```

Plus a real browser run (L6 tooling, gitignored script + renders):

1. After a Fugitive move, the turn row shows the mode chip; after a hold,
   no chip. Agent modes appear nowhere in the log.
2. A bot arrival sets `activeStep` (hook) and the token animates; the
   displayed position commits only after the duration; a trail remains.
3. The human's own move animates too; input is never blocked by the queue.
4. Agent Practice: no fugitive animation/trail; mode chips still public.
5. Restart clears queue/timers cleanly; legacy playback regression; phone
   smoke; zero page/console errors.
6. Camera: the Fugitive side's viewBox changes during Agent arrivals; the Agent
   side's stays fixed while bot Agents animate; window starts focus the player's
   seat; a public appearance focuses the revealed node (short-Yard run).

## Report back

One message: what changed, the playable URL, browser checks actually run,
known limitations, anything surprising.
