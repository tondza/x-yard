# docs/turn-machine-plan.md — the real turn machine, iteratively

**Status:** plan of record for the backlog epic *The real turn machine*.
Written 2026-11-19 on branch `batch-01-turn-machine`. Derived from
[decision 0012](decisions/0012-timed-concurrent-turn-windows.md) (timed
concurrent windows — the director confirmed simultaneous turns are
non-negotiable for production), [decision 0033](decisions/0033-concurrent-engine-prototype-first.md)
(concurrent core from day one, prototype as first consumer), and
[`project-plan.md`](project-plan.md) Part 2 (M3–M7). Where this plan and an
accepted decision disagree, the decision wins; where it and the brief
disagree, the brief wins.

**Progress.** Iteration 1 (the headless engine spine) is implemented on
`batch-01-turn-machine`: `src/state/` with `GameState`, the event log,
`createYard` / `submitCommand` / `applyEvent`, window mechanics, capture,
appearances, and the JSON round-trip oracle. Pacing chosen by the maintainer
(2026-11-19): **earliest playable** — the prototype adapter comes right after
bots (iteration 3), the replay oracle follows (iteration 4). D1 default
chosen: window order switchable, Agents-first until playtested.
Iteration 2 (bots + soak) landed the same day on `batch-02-turn-machine-bots`:
the playtested policies ported to `state/bots.ts` (public-information
discipline tested), policy-based timeouts, the `runBotYard` headless driver,
and 125 seeded soak Yards including 4+16 seats. Both batches are merged to
`main`; next is iteration 3, the first playable engine-driven demo.
Iteration 3 (the prototype adapter) landed on `batch-03-turn-machine-prototype`:
a dev toggle (`?engine=1` or the setup control) runs the real engine on any
demo map, both sides, with the D1 window-order switch; 23/23 browser checks
passed. **v1 limitation:** moves commit immediately with static trails —
the arrival animation is follow-up polish, and the director playtest
(including both window orders) is pending.
**Iteration 4 inserted 2026-11-19 at the director's request: timed turn
windows + the turn HUD** (30 s configurable window timer, seeded random bot
arrival times, countdown / faction / acted-count / reveal properties in the
HUD, and a turn-summary log replacing the per-move detail). The replay
oracle and everything after it shift one number down.
Iteration 4 landed on `batch-04-turn-windows-hud`: the timed driver, seeded
bot arrivals, the turn strip / reveal tracker / summary log, and the
window-seconds setup control; 24/24 browser checks passed (D8/D9/D10 as
ruled). The director playtest of the window feel — and the D1 turn-order
verdict — is pending.
**Iteration 5 inserted 2026-11-19 from the director's first playtest
feedback:** the turn log shows the Fugitive's ticket mode on every turn row
(nothing on hold turns), agent transport modes are removed from the log, and
movement is conveyed by **animated route paths** (the deferred arrival
animation, promoted). Director follow-up 2026-11-20 (D13): the camera must stay
on the player during their own window, follow Agent arrivals only for the
Fugitive side, pan to public appearances, and recentre on the player at each
window start. The replay oracle and everything after shift one number down.

**The goal.** Replace `PrototypeState` with the real `GameState`: a pure,
deterministic, JSON-serializable, event-sourced state machine in
`packages/game-core` that runs the ruled **concurrent turn windows**
(0012), supports **4 Fugitives + up to 16 Agents**, and is usable unchanged
by the local prototype today and the authoritative server later.

**Not the goal.** Missions/gadgets/skills as rules (separate epic), the
candidate-set solver (Balance epic), the mobile UI rework (Interface epic),
art. This plan leaves seams for them, nothing more.

---

## 1. Architecture — one engine, two drivers

The engine never owns a clock. A turn is **two windows** (Agents then
Fugitives per 0012, order configurable until confirmed — see D1). Inside a
window every seat of the active faction may act; each move **applies on
arrival** and is visible to the rest of the faction immediately; the window
closes when every seat has acted or the driver reports the remaining seats
timed out. Arrival order is part of the contract: the append-only event log
records it and replay never re-sorts (0012).

```
GameState (JSON-safe value)
  ├─ seats[]        role, node, tickets, footSteps, controller: 'human'|'bot'
  ├─ turn, window   which faction's window is open, who has acted
  ├─ events[]       append-only, seq-numbered; the authoritative record
  ├─ ticketLog[]    one public row per living Fugitive per turn (E3)
  ├─ rngState       injected xorshift128+; the only randomness
  └─ result | null

applyEvent(state, event) → state          pure reducer; live == replay
submitCommand(state, cmd) → result|events  validation returns values
chooseAutoMove(state, seatId) → move       pure; used for timeouts
```

- **Events** are commands and driver facts: `MoveSubmitted`, `HoldSubmitted`,
  `CommandTimedOut` (carrying the move computed by `chooseAutoMove`, per
  AGENT_RULES §6), `SeatControllerChanged` (bot takeover), window/turn
  advancement derived by the reducer. Exact union is batch-01's design work.
- **Drivers own time.** The local prototype driver (iteration 4) simulates
  windows in-process; the server driver (iteration 6) runs the real 30 s
  timer (a `PROVISIONAL_` server constant) and emits `CommandTimedOut`.
  The engine cannot tell them apart — that is what makes the prototype a
  real rehearsal for production, not a throwaway.
- **Bots are seats, not a special path** (E8): a pure policy produces the
  same command a human produces, through the same validation. Mid-Yard
  human takeover is a `SeatControllerChanged` event, nothing more.
- **Capture** at turn end: end-position equality over all Agents × living
  Fugitives; co-occupancy legal, nodes uncapped, a clean swap is not a
  capture, the appearance is not a capture moment (E5). Mid-window
  crossings resolve naturally by arrival order (D3).
- **Appearance** on turns 5/10/15 of 16, recommended at the end of the
  Fugitive window so the next Agent window acts on fresh information (D2).
- **End conditions:** all Fugitives captured → `agents-win`; turn limit →
  `fugitives-extracted` (Q12 default: a capture removes one Fugitive, the
  Yard continues).
- **Layout:** new engine modules land nested (`src/state/…`) per the brief
  cited in `packages/game-core/AGENTS.md`; the flat legacy modules are not
  moved in batch-01 (a later mechanical batch can finish the migration).

## 2. Iterations — each one batch, scope-locked, independently green

Every iteration is a `batch-NN` branch + brief per
[`collaboration.md`](collaboration.md) §3, ends with the full verification
gate, and updates [`briefs/backlog.md`](briefs/backlog.md). Sizes are
session estimates, not commitments.

| # | Batch | Deliverable | Exit criterion |
| --- | --- | --- | --- |
| 1 | `batch-01-turn-machine` | **Engine spine, headless.** `GameState`, seat model, event union, `applyEvent`/`submitCommand`, window mechanics with early close, capture, appearance scheduling, log invariant, end conditions, `chooseAutoMove`. `Phase` union reworked to the window model. JSON round-trip oracle replaces the "still owed" guard in `architecture.test.ts`. | New unit suites (turn machine, capture, reveal) green per TESTING_STRATEGY; scripted-command Yards run 1+4 and 4+16 seats headless; `pnpm test` green. Brief: [`batch-01-turn-machine.md`](briefs/batch-01-turn-machine.md). |
| 2 | `batch-02-turn-machine-bots` | **Bots + soak.** Prototype Agent/Fugitive policies ported to pure `chooseCommand` over public information only, through the real command path. Seeded fuzz/soak Yards (bounded, < 1 min). | Invariants hold over seeded runs: no negative tickets, every Yard terminates, one log row per living Fugitive per turn incl. capture turn, no illegal move applied. Arrival-order sensitivity test: re-ordering two same-window moves changes the outcome (proves order is contract). |
| 3 | `batch-03-turn-machine-prototype` | **Prototype adapter.** A local driver in `apps/web` runs the real engine for the 1+4 table (Fugitive run and Agent Practice): bots submit at window open in seeded order, the human acts inside the window, windows close early. Presentation animates moves **as they arrive** (0015's camera/trace work becomes arrival animation; the post-hoc sequential reveal retires). Setup screen maps to engine setup, including the window-order switch (D1). Legacy `PrototypeState` path stays behind a dev toggle until parity. | Existing demo interaction checks pass on the engine-driven path at 1440×900 and 390×844; the same seed + command sequence produces an identical Yard; director playtest sign-off, including both window orders. **Smuggling jobs stay on the legacy path** until the Missions epic gives them a rules home (D6). |
| 4 | `batch-04-turn-windows-hud` | **Timed windows & the turn HUD (director request, 2026-11-19).** The local driver runs a real window clock (engine stays clock-free): a configurable window timer (default 30 s, `PROVISIONAL_`), bots submitting at **seeded random arrival delays** within the window (pure helper in `game-core`, reproducible from the yard seed), expiry → `CommandTimedOut` through the existing command path, early close preserved. HUD: a turn strip showing turn number, window faction (agent blue / fugitive red), countdown, acted count ("4/10 moved"), and turn properties (REVEAL badge on appearance turns); a reveal tracker ("last reveal T5 · 2 ago — next T10 · in 3"); the public log becomes **per-turn summary rows** (turn nr, faction identity, reveal marker) with the per-move detail secondary (D10). Setup gains the window-seconds control and the bot-window pace choice (D9). | A Yard plays with visible countdowns; bot arrivals are spread within the window and identical for the same seed; expiry auto-moves the pending seat; the HUD strip and turn log match the engine state at every step; browser checks at 1440×900 + 390×844; legacy path untouched. |
| 5 | `batch-05-turn-log-motion` | **Turn log refinement + arrival animation (director playtest, 2026-11-19).** Turn rows carry the Fugitive's ticket mode always (nothing on hold); agent modes leave the log; expanded detail keeps reveals/result only. Arrivals animate: the mover's token travels its route (`AnimatedToken` reuse), a banner names the mover, the position commits when the animation lands, and the trail stays for the turn. A presentation queue serializes overlapping arrivals; the engine and countdown are unaffected (presentation only). | Browser checks: mode chip visible after a Fugitive move, absent on hold; no agent modes in the log; tokens animate on bot arrivals and the human move; positions/trails correct after the queue drains; restart clears cleanly; legacy untouched. |
| 6 | `batch-06-turn-machine-replay` | **`hashState` + `replay`** (pulls the Replay epic forward — the server needs it for reconnect). Canonical sorted-key stringify; `replay(init, events)`. | `hashState(replay(init, log)) === hashState(live)` over 1,000 seeded Yards (bounded run); golden vectors for the hash; architecture guard fully replaced. |
| 7 | `batch-07-project-state` | **`projectState`** (the Secret projection epic): per viewer **and per Fugitive**. The security gate — until it lands no server may send state. | Projection tests: a serialized Agent view contains no unrevealed Fugitive position, inventory or `rngState`; Fugitive views contain only what D4 settles; hostile-input rejection is value-based. |
| 8 | `batch-08-server-yards` | **Authoritative server** (the Online PoC epic): Yard rooms, the real window timer (`PROVISIONAL_` 30 s), timeouts → `CommandTimedOut` via `chooseAutoMove`, per-viewer projected broadcasts, seat join + bot takeover, reconnect from `lastEventSeq` via replay. | `fastify.inject()` + in-process Socket.io integration suite green; a 5-seat networked Yard plays to result; reconnect resumes with no duplicated/missing events; booted-server route exercise per AGENTS.md. |
| 9 | `batch-09-full-yard` | **The 20-seat Yard.** 4 Fugitives + 16 Agents soak; multi-Fugitive separation (D5) and the ticket economy at scale (Q1) put to the director with measured evidence; countdown / "waiting for others" UI states (feeds the HUD + Mobile epics). | A seeded 20-seat Yard terminates correctly headless and over the server; balance evidence written up for the director; `PrototypeState` retired to `archive/` with `WHY_SUPERSEDED.md` once the adapter has parity. |

Iteration 6 was implemented on `batch-06-turn-machine-replay` (2026-11-20):
`hashState` is a 32-bit FNV-1a digest of a canonical sorted-key JSON form — an
engineering choice for a compact fingerprint, not a design ruling or a new
game number. Golden vectors pin the format; replay never re-sorts events.

Dependency order is 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9, but 7 may start right
after 1 (it only needs the state shape), and **3 is the first iteration the
director can play** — brought forward from the original ordering so feedback
arrives early (maintainer's pacing choice, 2026-11-19). Iteration 4 builds
directly on 3's adapter and is the director's next requested step.
Iterations 1–2 are invisible to the demo by design: the engine is proven
headless before any UI depends on it.

**Determinism under timed windows (iteration 4).** Bot arrival delays are
drawn from a pure seeded function of (yard seed, turn, seat) — never
`Math.random` — so the same seed produces the same arrival order. The human
acts in real time, so a *live* Yard's event order depends on when the human
clicked; that is inherent to 0012 (arrival order changes outcomes). The
contract stays: the recorded event log is authoritative, and replaying it
reproduces the Yard exactly (iteration 6 formalizes this). The engine never
learns what a second is.

## 3. Open design questions — defaults encoded, director confirms

None blocks iterations 1–3: each lands as an appendix C.2 entry plus a
`PROVISIONAL_` constant (numbers) or a setup default (choices), per
AGENT_RULES §4. They must be settled before the server ships (iteration 6).

| # | Question | Recommended default | Authority tension |
| --- | --- | --- | --- |
| D1 | Window order and capture timing. 0012 rules **Agents then Fugitives**; the prototype plays Fugitive-first, and `status.md` still lists the order as needing confirmation. With Agents-first and turn-end capture, a Fugitive that sees Agents move can always step away — Agents must anticipate, not react. | **Chosen 2026-11-19:** implement 0012 as ruled (Agents → Fugitives, capture at turn end), order as setup data; playtest both in the adapter before confirming. | 0012 vs prototype practice; **director confirmation requested**. |
| D2 | Where the Appearance sits in the window model. | End of the Fugitive window on turns 5/10/15; next Agent window acts on it. | Undefined in 0012. |
| D3 | Timeout behaviour and concurrent collisions. | Timeout → `chooseAutoMove` (0012's lean), never a silent `hold`. Crossings resolve by arrival order; capture stays end-position equality (E5). Two Agents on one node is legal (uncapped). | 0012 consequences list both as undefined. |
| D4 | Do Fugitives see Agent positions? 0012 says cross-faction positions stay hidden; the director-played prototype shows Agents to the Fugitive (§1.6 called it "proposal, pending playtest"). | Keep prototype practice (Agents visible to Fugitives) and amend 0012's wording — but this is the director's call, not an engineering one. | 0012 text vs demonstrated prototype intent. |
| D5 | Start separation with 4 Fugitives: ≥ 3 edges from every Agent start to *every* Fugitive start, or to the nearest? | All pairs (strictest reading of R15). | `project-plan.md` §2.5.1. |
| D6 | Smuggling jobs in the engine-driven demo. | Defer to the Missions epic; jobs remain on the legacy prototype path until then. Alternative (adapter-side jobs) needs turn-consuming command kinds, i.e. real rules work. | Decision 0032 is prototype-scoped. |
| D7 | Early window close. | Close when every seat of the faction has acted; the timer is only the driver's upper bound. Required for the 5–10 min session target (0012). | 0012 requires early close, mechanics unspecified. |
| D8 | Timer scope: 30 s **per faction window** (two per turn, 0012's wording) or 30 s **per whole turn**? | **RULED 2026-11-19 (director):** 30 s per faction window, configurable; the seconds value stays `PROVISIONAL_` because the director expects to tune it. | Confirms 0012's wording. |
| D9 | Bot-only window pacing in the local demo. Real-time 30 s bot windows make a 16-turn Yard up to ~16 min. | **RULED 2026-11-19 (director):** no compression mode — the window ends early when every seat of the faction has moved (D7). Bot arrivals are seeded into the early part of the window (`PROVISIONAL_BOT_ARRIVAL_*_FRACTION`), so bot-only windows close naturally after a few seconds. | Director answer supersedes the compressed/full-pace proposal. |
| D10 | Turn log detail. The director wants per-turn summary rows (turn nr, faction identity, reveal marker), not per-move rows; ticket modes remain the Agents' deduction surface in Agent Practice. | **RULED 2026-11-19 (director):** summary rows primary; per-move detail behind a small expand control. **Refined by playtest the same day:** the Fugitive's ticket mode sits on the turn row itself, always visible (nothing on hold turns); agent modes are removed from the log entirely; expanded detail keeps reveals/result. Engine path only; legacy log untouched. | Director answer + playtest refinement. |
| D11 | Timeout UX. What the player sees as their window expires. | Countdown pulses in the final seconds; expiry auto-moves the seat via the faction policy (R20) and the log/strip shows it was an auto-move. | R20 default; presentation unruled. |
| D12 | How movement is conveyed. The director wants animated movement paths ("who moved where") rather than agent log detail. | **RULED 2026-11-19 (playtest):** arrivals animate the mover's token along its route with a naming banner; positions commit on landing; trails persist for the turn. Presentation-only queue; engine state and timers unaffected. The hidden bot Fugitive (Agent Practice) still animates nothing. | Director playtest request; promotes the deferred arrival animation. |
| D13 | Camera behaviour while other seats animate. It is distracting to have the camera pan/zoom mid-decision. | **RULED 2026-11-20:** during the player's own window the camera stays on the player (only their own move is followed); the Fugitive side follows Agent arrivals during the Agent window; a public appearance may pan to the revealed node; each window start recentres on the player; other Fugitives and the hidden bot Fugitive never move the camera. | Director request; appendix R29. |

## 4. Invariants every iteration must keep

- `game-core` keeps `"dependencies": {}`; no banned API (AGENT_RULES §6);
  no `Map`/`Set`/`Date`/class/function/`undefined` in state; transitions
  never mutate inputs; ordinary conditions are values, not throws.
- Determinism: same seed + same event sequence ⇒ identical state, in any
  driver, in any runtime. Replay never re-sorts events.
- Exactly one public ticket-log row per living Fugitive per turn,
  unconditional, capture turn included (E3/R18).
- Every unratified number is a `PROVISIONAL_` export citing its question;
  `spec-alignment.test.ts` updated in the same change.
- No withdrawn vocabulary; no re-declared unions; `Phase` rework happens
  once, in batch-01, and `shared-types` keeps its own lifecycle enum.
- Full gate before any batch is declared done: `pnpm install`,
  `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm check:docs`.

## 5. Risks

- **D1 is a real gameplay fork.** Agents-first + turn-end capture makes
  capture a prediction game, not a reaction game. The engine treats order
  as data precisely so the director can playtest both without a rewrite.
- **Prototype parity (iteration 3) is the expensive step**, not the engine:
  the demo's reveal, camera, jobs and Agent Practice all assume the old
  loop. The dev toggle keeps the old path playable until parity, and jobs
  are explicitly out of the adapter's first scope.
- **Timed windows (iteration 4) change the determinism story for live
  play**: arrival order now depends on real human timing. Replay-from-log
  (iteration 5) is the contract that keeps bug reports reproducible; the
  seeded bot delays keep bot behaviour itself reproducible.
- **Two engines drift** if `PrototypeState` lives too long. Iteration 9
  retires it to `archive/` with a `WHY_SUPERSEDED.md`; until then the
  adapter, not a fork, is the only consumer of new rules work.
