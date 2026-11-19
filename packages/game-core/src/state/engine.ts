/**
 * The command path and the window reducer.
 *
 * `submitCommand` validates a driver's request and returns values for every
 * ordinary rejection; `applyEvent` is the pure reducer both the live path
 * and (from batch-03) replay share. Windows close when every active seat of
 * the faction has acted — early close is deterministic and needs no timer
 * (plan D7); the driver's clock only decides *when* a `timeout` command
 * arrives, never *what* happens (AGENT_RULES.md §6).
 *
 * @module @x-yard/game-core/state/engine
 */
import { seedRngState } from '../rng';
import { createTicketBag } from '../tickets';
import {
  APPEARANCE_TURNS,
  MAX_AGENTS_PER_YARD,
  MAX_FUGITIVES_PER_YARD,
  YARD_TURN_LIMIT,
  type NodeId,
  type Role,
  type TransitGraph,
} from '../types';
import { chooseAutoMove } from './bots';
import {
  fugitiveLogRow,
  legalMovesForSeat,
  moveRejection,
  movedSeat,
  resolveAppearance,
  resolveTurnEnd,
  seatById,
  startSeparationError,
  windowPhase,
  withLogRow,
} from './rules';
import {
  PROVISIONAL_YARD_AGENT_FOOT_STEPS,
  PROVISIONAL_YARD_AGENT_TICKETS,
  PROVISIONAL_YARD_FUGITIVE_FOOT_STEPS,
  PROVISIONAL_YARD_FUGITIVE_TICKETS,
  type CommandResult,
  type GameState,
  type Seat,
  type SeatSetup,
  type YardCommand,
  type YardEvent,
  type YardSetup,
} from './types';

/** The default window order: Agents then Fugitives (decision 0012, plan D1). */
const DEFAULT_WINDOW_ORDER: readonly [Role, Role] = ['agent', 'fugitive'];

function positiveInteger(value: number, label: string): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`${label} must be a positive integer, received ${String(value)}`);
  }
  return value;
}

function nonNegativeInteger(value: number, label: string): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative integer, received ${String(value)}`);
  }
  return value;
}

function normaliseWindowOrder(order: readonly [Role, Role] | undefined): readonly [Role, Role] {
  const resolved = order ?? DEFAULT_WINDOW_ORDER;
  const [first, second] = resolved;
  if (
    (first !== 'agent' && first !== 'fugitive') ||
    (second !== 'agent' && second !== 'fugitive') ||
    first === second
  ) {
    throw new Error(`windowOrder must be two distinct roles, received [${String(first)}, ${String(second)}]`);
  }
  return [first, second];
}

function normaliseAppearances(
  turnLimit: number,
  appearances: readonly number[] | undefined,
): readonly number[] {
  const source = appearances ?? APPEARANCE_TURNS.filter((turn) => turn <= turnLimit);
  const cleaned: number[] = [];
  for (const turn of source) {
    if (!Number.isInteger(turn) || turn < 1 || turn > turnLimit) {
      throw new RangeError(`appearance turn ${String(turn)} must be an integer in [1, ${turnLimit}]`);
    }
    if (!cleaned.includes(turn)) cleaned.push(turn);
  }
  return cleaned.sort((left, right) => left - right);
}

/**
 * Build the initial Yard. Throws only on programming errors (malformed
 * setup, unknown nodes, illegal starts) — ordinary play never throws.
 *
 * Start separation enforces R15 with the strict all-pairs reading for
 * multiple Fugitives until plan D5 is ruled.
 */
export function createYard(
  graph: TransitGraph,
  seatSetups: readonly SeatSetup[],
  setup: YardSetup,
): GameState {
  const turnLimit = positiveInteger(setup.turnLimit ?? YARD_TURN_LIMIT, 'turnLimit');
  const windowOrder = normaliseWindowOrder(setup.windowOrder);
  const appearanceTurns = normaliseAppearances(turnLimit, setup.appearanceTurns);

  const nodeIds = new Set<NodeId>(graph.nodes.map((node) => node.id));
  const seenIds = new Set<string>();
  let fugitiveCount = 0;
  let agentCount = 0;
  for (const seat of seatSetups) {
    if (seenIds.has(seat.id)) throw new Error(`duplicate seat id: ${seat.id}`);
    seenIds.add(seat.id);
    if (!nodeIds.has(seat.node)) throw new Error(`unknown start node ${seat.node} for seat ${seat.id}`);
    if (seat.role === 'fugitive') fugitiveCount += 1;
    else if (seat.role === 'agent') agentCount += 1;
    else throw new Error(`unknown role for seat ${seat.id}: ${String(seat.role)}`);
  }
  if (fugitiveCount < 1 || fugitiveCount > MAX_FUGITIVES_PER_YARD) {
    throw new Error(`a Yard seats 1–${MAX_FUGITIVES_PER_YARD} Fugitives, received ${fugitiveCount}`);
  }
  if (agentCount < 1 || agentCount > MAX_AGENTS_PER_YARD) {
    throw new Error(`a Yard seats 1–${MAX_AGENTS_PER_YARD} Agents, received ${agentCount}`);
  }
  const separationError = startSeparationError(graph, seatSetups);
  if (separationError !== null) throw new Error(separationError);

  const fugitiveTickets = createTicketBag(setup.fugitiveTickets ?? PROVISIONAL_YARD_FUGITIVE_TICKETS);
  const agentTickets = createTicketBag(setup.agentTickets ?? PROVISIONAL_YARD_AGENT_TICKETS);
  const fugitiveFootSteps = nonNegativeInteger(
    setup.fugitiveFootSteps ?? PROVISIONAL_YARD_FUGITIVE_FOOT_STEPS,
    'fugitiveFootSteps',
  );
  const agentFootSteps = nonNegativeInteger(
    setup.agentFootSteps ?? PROVISIONAL_YARD_AGENT_FOOT_STEPS,
    'agentFootSteps',
  );

  const seats: Seat[] = seatSetups.map((seat) => ({
    id: seat.id,
    name: seat.name,
    role: seat.role,
    controller: seat.controller ?? 'bot',
    node: seat.node,
    tickets: seat.role === 'fugitive' ? fugitiveTickets : agentTickets,
    footSteps: seat.role === 'fugitive' ? fugitiveFootSteps : agentFootSteps,
    status: 'active',
  }));

  const lastKnown: Record<string, NodeId> = {};
  for (const seat of seats) {
    if (seat.role === 'fugitive') lastKnown[seat.id] = seat.node;
  }

  return {
    yardId: setup.yardId ?? 'yard-local',
    graph,
    seed: setup.seed,
    rngState: seedRngState(setup.seed),
    turnLimit,
    appearanceTurns,
    windowOrder,
    turn: 1,
    phase: windowPhase(windowOrder[0]),
    acted: [],
    seats,
    events: [],
    ticketLog: [],
    appearances: [],
    captures: [],
    lastKnown,
    outcome: null,
  };
}

/**
 * Validate one command and apply it. Every ordinary rejection is a value;
 * only a malformed command (unknown kind) is a programming error.
 */
export function submitCommand(state: GameState, command: YardCommand): CommandResult {
  if (state.outcome !== null) return { ok: false, reason: 'yard-over' };
  const seat = seatById(state, command.seatId);
  if (seat === undefined) return { ok: false, reason: 'no-such-seat' };

  if (command.kind === 'set-controller') {
    const event: YardEvent = {
      seq: state.events.length,
      turn: state.turn,
      kind: 'controller-changed',
      seatId: command.seatId,
      controller: command.controller,
    };
    return { ok: true, state: applyEvent(state, event), event };
  }

  if (seat.status !== 'active') return { ok: false, reason: 'seat-captured' };
  if (state.phase !== windowPhase(seat.role)) return { ok: false, reason: 'not-your-window' };
  if (state.acted.includes(seat.id)) return { ok: false, reason: 'already-acted' };

  if (command.kind === 'move') {
    const rejection = moveRejection(state, seat, { mode: command.mode, to: command.to });
    if (rejection !== null) return { ok: false, reason: rejection };
    const event: YardEvent = {
      seq: state.events.length,
      turn: state.turn,
      kind: 'move-submitted',
      seatId: seat.id,
      mode: command.mode,
      to: command.to,
    };
    return { ok: true, state: applyEvent(state, event), event };
  }

  if (command.kind === 'hold') {
    const event: YardEvent = {
      seq: state.events.length,
      turn: state.turn,
      kind: 'hold-submitted',
      seatId: seat.id,
    };
    return { ok: true, state: applyEvent(state, event), event };
  }

  if (command.kind === 'timeout') {
    // The driver reports *when*; the engine decides *what* (AGENT_RULES §6).
    const event: YardEvent = {
      seq: state.events.length,
      turn: state.turn,
      kind: 'command-timed-out',
      seatId: seat.id,
      move: chooseAutoMove(state, seat.id),
    };
    return { ok: true, state: applyEvent(state, event), event };
  }

  throw new Error(`unknown command kind: ${String((command as { kind?: unknown }).kind)}`);
}

/**
 * The pure reducer. Live play and replay share it, so a Yard is reproducible
 * from its initial state plus its event log. The stored `seq` is assigned
 * here (an input event's `seq` is ignored), which is what makes re-playing a
 * stored log byte-identical. Applying an event the live path would reject is
 * a programming error and throws.
 */
export function applyEvent(state: GameState, event: YardEvent): GameState {
  if (state.outcome !== null) throw new Error('cannot apply an event to a finished Yard');
  const seat = seatById(state, event.seatId);
  if (seat === undefined) throw new Error(`event references unknown seat: ${event.seatId}`);
  const stored: YardEvent = { ...event, seq: state.events.length, turn: state.turn };

  if (stored.kind === 'controller-changed') {
    return {
      ...state,
      seats: state.seats.map((candidate) =>
        candidate.id === seat.id ? { ...candidate, controller: stored.controller } : candidate,
      ),
      events: [...state.events, stored],
    };
  }

  if (seat.status !== 'active') throw new Error(`captured seat cannot act: ${seat.id}`);
  if (state.phase !== windowPhase(seat.role)) throw new Error(`event outside its window: ${seat.id}`);
  if (state.acted.includes(seat.id)) throw new Error(`seat already acted this window: ${seat.id}`);

  let nextSeat = seat;
  if (stored.kind === 'move-submitted') {
    const option = { mode: stored.mode, to: stored.to };
    const rejection = moveRejection(state, seat, option);
    if (rejection !== null) throw new Error(`illegal move applied: ${seat.id} (${rejection})`);
    nextSeat = movedSeat(seat, option);
  } else if (stored.kind === 'command-timed-out' && stored.move !== null) {
    const rejection = moveRejection(state, seat, stored.move);
    if (rejection !== null) throw new Error(`illegal auto-move applied: ${seat.id} (${rejection})`);
    nextSeat = movedSeat(seat, stored.move);
  }

  let next: GameState = {
    ...state,
    seats: state.seats.map((candidate) => (candidate.id === seat.id ? nextSeat : candidate)),
    acted: [...state.acted, seat.id],
    events: [...state.events, stored],
  };
  // E3: exactly one public row per living Fugitive per turn, unconditional —
  // the capture turn is reconstructible because the row exists before resolution.
  if (seat.role === 'fugitive') {
    next = withLogRow(next, fugitiveLogRow(state.turn, seat.id, stored));
  }
  return closeWindowIfComplete(next);
}

/**
 * Early close (plan D7): when every active seat of the open window's faction
 * has acted, the window closes with no timer involved. The Fugitive window
 * closes into the Appearance (when scheduled); the second window of the turn
 * closes into capture resolution and the end check.
 */
function closeWindowIfComplete(state: GameState): GameState {
  const role: Role = state.phase === 'agent-window' ? 'agent' : 'fugitive';
  const pending = state.seats.some(
    (seat) => seat.role === role && seat.status === 'active' && !state.acted.includes(seat.id),
  );
  if (pending) return state;

  let next = state;
  if (role === 'fugitive') next = resolveAppearance(next);
  if (role === state.windowOrder[1]) return resolveTurnEnd(next);
  const other: Role = role === 'agent' ? 'fugitive' : 'agent';
  return { ...next, phase: windowPhase(other), acted: [] };
}

/** Re-exported for drivers and tests: the legal choices for one seat. */
export { legalMovesForSeat, chooseAutoMove };
