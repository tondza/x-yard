# 0033 — Concurrent-window engine core from day one; the prototype is its first consumer

**Status:** accepted (2026-11-19)

## Context

The backlog epic *The real turn machine* replaces `PrototypeState` with the
full `GameState`. Decision [0012](0012-timed-concurrent-turn-windows.md)
already ruled the production turn model: two timed windows per turn, all
faction members moving concurrently, each move visible as it lands, arrival
order recorded because it changes outcomes. The director confirmed
(2026-11-19) that simultaneous turns are non-negotiable for production, and
asked for an iterative path that starts on the prototype but ends usable by
the real game. The prototype today is sequential (Fugitive move, then a
post-hoc Agent-phase reveal), local, and 1 Fugitive vs 4 bots.

## Decision

Build the real engine **event-sourced and concurrent-window-shaped from the
first commit** — no sequential interim machine. The engine owns no clock:
windows close on "every seat acted" or on `CommandTimedOut` events from a
driver. Iterate headless first (spine → bots/soak → replay oracle), then
make the **local prototype the engine's first consumer** through a driver
that simulates windows in-process, then projection, then the server driver
with the real timer. `PrototypeState` stays behind a dev toggle until the
adapter reaches parity, then retires to `archive/`. The full iteration plan
is [`docs/turn-machine-plan.md`](../turn-machine-plan.md).

## Rejected alternatives

- **Sequential engine first, migrate to concurrency later.** Arrival order
  changes outcomes (0012), so concurrency is not a scheduling layer on top
  of a sequential reducer — it is the reducer's semantics. Retrofitting it
  would rewrite the command path, invalidate every stored replay and golden
  vector, and re-test the whole engine twice.
- **Big-bang replacement** (engine + prototype UI + server in one change).
  Unreviewable in one sitting, couples UI parity to engine correctness, and
  violates the batch protocol's one-seam rule. The headless iterations prove
  the rules before any pixel depends on them.
- **Keep `PrototypeState` permanently as the local mode.** Two rule engines
  drift; bot takeover, projection and replay would never be exercised by
  the surface the director actually plays, and the prototype would stop
  being a rehearsal for production.

## Consequences

- The prototype's presentation changes at iteration 4: moves animate **as
  they arrive** instead of a post-hoc sequential reveal. Decision 0015's
  camera/trace work carries over as arrival animation; its reveal ordering
  is superseded when the adapter lands.
- Smuggling jobs (decision 0032) stay on the legacy path until the Missions
  epic gives them real command kinds — the adapter's first scope excludes
  them, explicitly.
- Open design questions from 0012 (window order confirmation, timeout
  policy, appearance placement, Fugitive-side Agent visibility, crossings,
  multi-Fugitive separation) are encoded as setup defaults and
  `PROVISIONAL_` constants, tracked as D1–D7 in the plan, and must be
  settled before the server ships.
- The engine's window order is setup data, so the director can playtest
  Agents-first (0012) against Fugitive-first (prototype practice) without
  an engine rewrite.
