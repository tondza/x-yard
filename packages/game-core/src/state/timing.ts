/**
 * Window timing primitives — the *when* side of the concurrent windows.
 *
 * The engine never owns a clock (AGENT_RULES §6): these are pure helpers a
 * driver (the local demo today, the server later) uses to schedule bot
 * arrivals and window expiry. Bot delays are a seeded function of
 * (yard seed, turn, seat, window length) — never `Math.random`, never an
 * `rngState` draw — so the same seed reproduces the same arrival order and
 * replay-from-log stays exact (plan, "Determinism under timed windows").
 *
 * @module @x-yard/game-core/state/timing
 */
import type { GameState } from './types';
import type { Role } from '../types';

/**
 * PROVISIONAL (R25 / plan D8): decision 0012's starting value, confirmed by
 * the director 2026-11-19 as per-faction-window and explicitly tunable.
 * Lives in the driver; the engine never reads it.
 */
export const PROVISIONAL_WINDOW_SECONDS = 30;

/**
 * PROVISIONAL (R26 / plan D9): bot arrivals are seeded into the early part
 * of the window so a bot-only window closes naturally via early close after
 * a few seconds, keeping a 16-turn Yard inside the session target. The
 * director ruled out a separate compression mode; these fractions are the
 * pacing knob, to be tuned by playtest.
 */
export const PROVISIONAL_BOT_ARRIVAL_MIN_FRACTION = 0.05;
export const PROVISIONAL_BOT_ARRIVAL_MAX_FRACTION = 0.35;

/**
 * The delay before a bot seat submits inside its window. Pure and
 * deterministic: a splitmix-style avalanche over (seed, turn, seat id),
 * mapped into the provisional arrival fraction band. Different seats and
 * turns draw different delays; the same inputs always draw the same one.
 */
export function botArrivalDelayMs(
  seed: number,
  turn: number,
  seatId: string,
  windowMs: number,
): number {
  let hash = (seed ^ Math.imul(turn, 0x9e3779b1)) >>> 0;
  for (let index = 0; index < seatId.length; index += 1) {
    hash = Math.imul(hash ^ seatId.charCodeAt(index), 0x85ebca6b) >>> 0;
  }
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35) >>> 0;
  hash ^= hash >>> 16;
  const unit = (hash >>> 0) / 4294967296;
  const fraction =
    PROVISIONAL_BOT_ARRIVAL_MIN_FRACTION +
    unit * (PROVISIONAL_BOT_ARRIVAL_MAX_FRACTION - PROVISIONAL_BOT_ARRIVAL_MIN_FRACTION);
  return Math.round(fraction * windowMs);
}

/** What the HUD shows about the open window. `null` once the Yard is over. */
export interface WindowStatus {
  readonly faction: Role;
  readonly acted: number;
  readonly total: number;
  /** An Appearance is owed when this turn's Fugitive window closes. */
  readonly revealDue: boolean;
}

/** Derive the open window's public status from state — no clock involved. */
export function windowStatus(state: GameState): WindowStatus | null {
  if (state.outcome !== null || state.phase === 'yard-end') return null;
  const faction: Role = state.phase === 'agent-window' ? 'agent' : 'fugitive';
  const total = state.seats.filter(
    (seat) => seat.role === faction && seat.status === 'active',
  ).length;
  return {
    faction,
    acted: state.acted.length,
    total,
    revealDue: state.appearanceTurns.includes(state.turn),
  };
}
