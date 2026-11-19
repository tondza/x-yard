/**
 * The real Yard state: seats, events, commands, and setup.
 *
 * This is the full `GameState` of docs/turn-machine-plan.md — the honest
 * replacement for `PrototypeState`, built concurrent-window-shaped from day
 * one (decisions 0012 and 0033). The engine owns no clock: a driver (the
 * local prototype today, the server later) reports timeouts as events, and
 * windows close when every seat of the active faction has acted.
 *
 * Everything here is JSON-serializable: no Map, Set, Date, class, function,
 * or `undefined` (AGENT_RULES.md §6). Arrival order is contract — the event
 * log records it and replay never re-sorts.
 *
 * @module @x-yard/game-core/state/types
 */
import type { RngState } from '../rng';
import type {
  MobilityOption,
  NodeId,
  Phase,
  PlayerId,
  Role,
  TicketBag,
  TicketLogEntry,
  TransitGraph,
  YardId,
  YardResult,
} from '../types';

/** Who drives a seat. Data, not a function: policies live outside state (E8). */
export type SeatController = 'human' | 'bot';

/** Captured Fugitives stay in the seat list for the record; they never act. */
export type SeatStatus = 'active' | 'captured';

/** One seat at the table: role, position, purse, controller. */
export interface Seat {
  readonly id: PlayerId;
  readonly name: string;
  readonly role: Role;
  readonly controller: SeatController;
  readonly node: NodeId;
  readonly tickets: TicketBag;
  readonly footSteps: number;
  readonly status: SeatStatus;
}

/** A seat as configured before the Yard starts. */
export interface SeatSetup {
  readonly id: PlayerId;
  readonly name: string;
  readonly role: Role;
  readonly node: NodeId;
  /** Defaults to `'bot'`; a human seat is the same command path (E8). */
  readonly controller?: SeatController;
}

/**
 * Everything a Yard is created with. Unstated numbers fall back to the
 * ratified constants or the `PROVISIONAL_YARD_*` defaults below.
 */
export interface YardSetup {
  readonly yardId?: YardId;
  readonly seed: number;
  /** Defaults to the ratified `YARD_TURN_LIMIT` (16). */
  readonly turnLimit?: number;
  /** Defaults to the ratified `APPEARANCE_TURNS` clipped to the turn limit. */
  readonly appearanceTurns?: readonly number[];
  /**
   * Which faction's window opens first each turn. Defaults to Agents then
   * Fugitives per decision 0012; kept as data so the director can playtest
   * the Fugitive-first prototype order without an engine rewrite (plan D1).
   */
  readonly windowOrder?: readonly [Role, Role];
  readonly fugitiveTickets?: TicketBag;
  readonly agentTickets?: TicketBag;
  readonly fugitiveFootSteps?: number;
  readonly agentFootSteps?: number;
}

/** One legal movement choice. `foot` spends a step, not a ticket (E2). */
export interface MoveOption {
  readonly mode: MobilityOption;
  readonly to: NodeId;
}

/**
 * What a driver asks the engine to do. Bots and humans submit the same
 * commands through the same validation (E8); `timeout` is the driver
 * reporting that a seat's window expired — the engine answers it with a
 * pure `chooseAutoMove`, never a wall clock (AGENT_RULES.md §6).
 */
export type YardCommand =
  | { readonly kind: 'move'; readonly seatId: PlayerId; readonly mode: MobilityOption; readonly to: NodeId }
  | { readonly kind: 'hold'; readonly seatId: PlayerId }
  | { readonly kind: 'timeout'; readonly seatId: PlayerId }
  | { readonly kind: 'set-controller'; readonly seatId: PlayerId; readonly controller: SeatController };

/**
 * The append-only record. `seq` and `turn` are assigned by the reducer
 * (their values on an input event are ignored), so replaying a stored log
 * reproduces it exactly. `command-timed-out` carries the auto-move the
 * engine computed, per the `CommandTimedOut` contract in AGENT_RULES.md §6;
 * `move: null` is a forced hold when no legal move exists.
 */
export type YardEvent =
  | { readonly seq: number; readonly turn: number; readonly kind: 'move-submitted'; readonly seatId: PlayerId; readonly mode: MobilityOption; readonly to: NodeId }
  | { readonly seq: number; readonly turn: number; readonly kind: 'hold-submitted'; readonly seatId: PlayerId }
  | { readonly seq: number; readonly turn: number; readonly kind: 'command-timed-out'; readonly seatId: PlayerId; readonly move: MoveOption | null }
  | { readonly seq: number; readonly turn: number; readonly kind: 'controller-changed'; readonly seatId: PlayerId; readonly controller: SeatController };

/** Why a command was rejected. Ordinary conditions are values, not throws. */
export type CommandError =
  | 'yard-over'
  | 'no-such-seat'
  | 'seat-captured'
  | 'not-your-window'
  | 'already-acted'
  | 'illegal-move'
  | 'no-ticket'
  | 'no-foot-steps';

/** Result of submitting one command. */
export type CommandResult =
  | { readonly ok: true; readonly state: GameState; readonly event: YardEvent }
  | { readonly ok: false; readonly reason: CommandError };

/** One mandatory Appearance: a Fugitive's exact node became public (§2). */
export interface AppearanceRecord {
  readonly turn: number;
  readonly fugitiveId: PlayerId;
  readonly node: NodeId;
}

/** One arrest by occupation (§2, E5). */
export interface CaptureRecord {
  readonly turn: number;
  readonly fugitiveId: PlayerId;
  readonly agentId: PlayerId;
}

/** Terminal outcome of a Yard. */
export interface YardOutcome {
  readonly result: YardResult;
  readonly reason: 'capture' | 'turn-limit';
  readonly turn: number;
}

/**
 * The complete Yard. A pure value: `applyEvent` returns a new one, inputs
 * are never mutated, and `JSON.parse(JSON.stringify(state))` deep-equals it.
 */
export interface GameState {
  readonly yardId: YardId;
  /** The immutable board, carried so replay is self-contained. */
  readonly graph: TransitGraph;
  readonly seed: number;
  /** The only randomness source; bot policies draw from it (batch-02). */
  readonly rngState: RngState;
  readonly turnLimit: number;
  readonly appearanceTurns: readonly number[];
  readonly windowOrder: readonly [Role, Role];
  /** 1-based; the turn whose windows are open (or the last turn played). */
  readonly turn: number;
  readonly phase: Phase;
  /** Seats that have acted in the open window, in arrival order. */
  readonly acted: readonly PlayerId[];
  readonly seats: readonly Seat[];
  /** Append-only, seq-numbered; the authoritative record (0012). */
  readonly events: readonly YardEvent[];
  /** One public row per living Fugitive per turn, capture turn included (E3). */
  readonly ticketLog: readonly TicketLogEntry[];
  readonly appearances: readonly AppearanceRecord[];
  readonly captures: readonly CaptureRecord[];
  /** Each Fugitive's last publicly revealed node; starts are public. */
  readonly lastKnown: Readonly<Record<PlayerId, NodeId>>;
  readonly outcome: YardOutcome | null;
}

/*
 * PROVISIONAL (Q1 / appendix C.2): the brief states no ticket or step counts.
 * These are the MVP rules table the prototype has been playtesting (8/4/3/2
 * + 8 steps for a Fugitive, 10/5/3/0 + 6 for an Agent), adopted so the
 * engine-driven demo measures the same economy. The older
 * `PROVISIONAL_*_STARTING_TICKETS` in ../types predate the MVP re-scope and
 * remain for `startingTicketsFor`; ratifying Q1 must reconcile both.
 */
export const PROVISIONAL_YARD_FUGITIVE_TICKETS: TicketBag = {
  taxi: 8,
  bus: 4,
  underground: 3,
  special: 2,
};
export const PROVISIONAL_YARD_AGENT_TICKETS: TicketBag = {
  taxi: 10,
  bus: 5,
  underground: 3,
  special: 0,
};
export const PROVISIONAL_YARD_FUGITIVE_FOOT_STEPS = 8;
export const PROVISIONAL_YARD_AGENT_FOOT_STEPS = 6;
