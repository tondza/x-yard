/**
 * The `state` module barrel: the real Yard engine (docs/turn-machine-plan.md).
 *
 * `PrototypeState` in ../prototype remains the local demo's engine until the
 * adapter batch lands; nothing here imports it.
 *
 * @module @x-yard/game-core/state
 */
export type {
  AppearanceRecord,
  CaptureRecord,
  CommandError,
  CommandResult,
  GameState,
  MoveOption,
  Seat,
  SeatController,
  SeatSetup,
  SeatStatus,
  YardCommand,
  YardEvent,
  YardOutcome,
  YardSetup,
} from './types';
export {
  PROVISIONAL_YARD_AGENT_FOOT_STEPS,
  PROVISIONAL_YARD_AGENT_TICKETS,
  PROVISIONAL_YARD_FUGITIVE_FOOT_STEPS,
  PROVISIONAL_YARD_FUGITIVE_TICKETS,
} from './types';
export {
  applyEvent,
  createYard,
  legalMovesForSeat,
  submitCommand,
} from './engine';
export { canonicalStringify, hashState, replay } from './replay';
export { chooseAutoMove, chooseBotCommand } from './bots';
export { advanceBots, runBotYard } from './driver';
export type { WindowStatus } from './timing';
export {
  botArrivalDelayMs,
  PROVISIONAL_BOT_ARRIVAL_MAX_FRACTION,
  PROVISIONAL_BOT_ARRIVAL_MIN_FRACTION,
  PROVISIONAL_WINDOW_SECONDS,
  windowStatus,
} from './timing';
