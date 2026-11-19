/**
 * The headless all-bot driver.
 *
 * `runBotYard` plays a Yard to its outcome by submitting every seat's bot
 * command through `submitCommand` — no clock, no network, no special apply
 * path. This is the pattern batch-03's local prototype adapter reuses with a
 * human seat interleaved, and the soak suite's engine. Controllers are
 * ignored here deliberately: a soak run drives every seat as a bot.
 *
 * @module @x-yard/game-core/state/driver
 */
import { chooseBotCommand } from './bots';
import { submitCommand } from './engine';
import type { GameState } from './types';
import type { Role } from '../types';

/**
 * Play every bot seat that can act, crossing windows as they close, and stop
 * when a human seat is pending (or the Yard ends). This is the local
 * adapter's heartbeat: after each human command, `advanceBots` settles the
 * table back to the next human decision. With all-bot seats it plays the
 * whole Yard, exactly like {@link runBotYard}.
 */
export function advanceBots(state: GameState): GameState {
  let next = state;
  const guardLimit = next.turnLimit * next.seats.length * 2 + next.seats.length;
  let steps = 0;
  while (next.outcome === null) {
    steps += 1;
    if (steps > guardLimit) {
      throw new Error(`bot advance did not settle (seed ${next.seed}, yard ${next.yardId})`);
    }
    const role: Role = next.phase === 'agent-window' ? 'agent' : 'fugitive';
    const bot = next.seats.find(
      (candidate) =>
        candidate.role === role &&
        candidate.status === 'active' &&
        candidate.controller === 'bot' &&
        !next.acted.includes(candidate.id),
    );
    if (bot === undefined) return next;
    const result = submitCommand(next, chooseBotCommand(next, bot.id));
    if (!result.ok) {
      throw new Error(
        `bot command rejected: ${result.reason} (seed ${next.seed}, seat ${bot.id}, turn ${next.turn})`,
      );
    }
    next = result.state;
  }
  return next;
}

/**
 * Play until the Yard ends. A rejected bot command or a stalled window is a
 * bug, not a game condition — it throws with the seed so the case replays.
 */
export function runBotYard(state: GameState): GameState {
  let next = state;
  // Every turn needs at most one action per seat; 2x is a runaway guard.
  const guardLimit = next.turnLimit * next.seats.length * 2 + next.seats.length;
  let steps = 0;
  while (next.outcome === null) {
    steps += 1;
    if (steps > guardLimit) {
      throw new Error(`bot Yard did not terminate (seed ${next.seed}, yard ${next.yardId})`);
    }
    const role: Role = next.phase === 'agent-window' ? 'agent' : 'fugitive';
    const seat = next.seats.find(
      (candidate) =>
        candidate.role === role &&
        candidate.status === 'active' &&
        !next.acted.includes(candidate.id),
    );
    if (seat === undefined) {
      throw new Error(`window stalled with no seat able to act (seed ${next.seed})`);
    }
    const result = submitCommand(next, chooseBotCommand(next, seat.id));
    if (!result.ok) {
      throw new Error(
        `bot command rejected: ${result.reason} (seed ${next.seed}, seat ${seat.id}, turn ${next.turn})`,
      );
    }
    next = result.state;
  }
  return next;
}
