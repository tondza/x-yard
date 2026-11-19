/**
 * Pure rules steps: legal moves, the timeout auto-move, start separation,
 * Appearance scheduling, and turn-end capture resolution.
 *
 * Split from the command path so each rule is testable on its own
 * (TESTING_STRATEGY.md: whatever a pure function can decide is unit-tested
 * here). Transient Map/Set usage below is working memory, not state — the
 * JSON-only ban applies to `GameState`, not to local computation.
 *
 * @module @x-yard/game-core/state/rules
 */
import { hasRoute } from '../graph';
import { appendTicketLog, spend, ticketLogEntry } from '../tickets';
import {
  MIN_START_SEPARATION_EDGES,
  TRANSPORT_MODES,
  type LoggedTransport,
  type MobilityOption,
  type NodeId,
  type PlayerId,
  type Role,
  type TransitGraph,
} from '../types';
import type { GameState, MoveOption, Seat, YardEvent } from './types';

const MODE_ORDER: readonly MobilityOption[] = [...TRANSPORT_MODES, 'foot'];

function modeRank(mode: MobilityOption): number {
  return MODE_ORDER.indexOf(mode);
}

export function seatById(state: GameState, id: PlayerId): Seat | undefined {
  return state.seats.find((seat) => seat.id === id);
}

/** Seats of one faction that may still act. Captured Fugitives never act. */
export function activeSeatsOfRole(state: GameState, role: Role): readonly Seat[] {
  return state.seats.filter((seat) => seat.role === role && seat.status === 'active');
}

/**
 * Every move a seat may choose right now: incident edges it can pay for,
 * plus a foot step along any taxi edge. Deterministic order — mode rank,
 * then destination id — so a seed reproduces the exact same Yard.
 */
export function legalMovesForSeat(state: GameState, seatId: PlayerId): readonly MoveOption[] {
  const seat = seatById(state, seatId);
  if (seat === undefined || seat.status !== 'active' || state.outcome !== null) return [];

  const options: MoveOption[] = [];
  for (const edge of state.graph.edges) {
    const other = edge.a === seat.node ? edge.b : edge.b === seat.node ? edge.a : null;
    if (other === null) continue;
    if (seat.tickets[edge.mode] > 0) options.push({ mode: edge.mode, to: other });
    if (edge.mode === 'taxi' && seat.footSteps > 0) options.push({ mode: 'foot', to: other });
  }
  return options.sort(
    (left, right) =>
      modeRank(left.mode) - modeRank(right.mode) || left.to.localeCompare(right.to),
  );
}

/**
 * The move a timed-out seat makes (AGENT_RULES.md §6: a timeout produces a
 * `CommandTimedOut` event carrying a move computed by a pure function).
 *
 * Batch-01 ships the minimal deterministic picker — the first legal move in
 * sorted order. Batch-02 replaces it with the faction bot policies; the
 * contract (pure, deterministic, never sees hidden information) does not
 * change. `null` means no legal move exists: the seat is forced to hold.
 */
export function chooseAutoMove(state: GameState, seatId: PlayerId): MoveOption | null {
  return legalMovesForSeat(state, seatId)[0] ?? null;
}

/** Shortest edge distance over all modes, or `null` when unreachable. */
export function edgeDistance(graph: TransitGraph, from: NodeId, to: NodeId): number | null {
  if (from === to) return 0;
  const adjacency = new Map<NodeId, NodeId[]>();
  for (const node of graph.nodes) adjacency.set(node.id, []);
  for (const edge of graph.edges) {
    adjacency.get(edge.a)?.push(edge.b);
    adjacency.get(edge.b)?.push(edge.a);
  }
  const seen = new Set<NodeId>([from]);
  let frontier: NodeId[] = [from];
  let distance = 0;
  while (frontier.length > 0) {
    distance += 1;
    const next: NodeId[] = [];
    for (const current of frontier) {
      for (const neighbour of adjacency.get(current) ?? []) {
        if (seen.has(neighbour)) continue;
        if (neighbour === to) return distance;
        seen.add(neighbour);
        next.push(neighbour);
      }
    }
    frontier = next;
  }
  return null;
}

/**
 * R15: every Agent start is at least `MIN_START_SEPARATION_EDGES` from the
 * Fugitive start. With several Fugitives the ruling is singular; until the
 * director answers plan D5 the engine enforces the strictest reading —
 * every Agent start against *every* Fugitive start.
 *
 * @returns an error message, or `null` when the starts are legal
 */
export function startSeparationError(
  graph: TransitGraph,
  seats: readonly { readonly role: Role; readonly node: NodeId }[],
): string | null {
  const fugitives = seats.filter((seat) => seat.role === 'fugitive');
  const agents = seats.filter((seat) => seat.role === 'agent');
  for (const agent of agents) {
    for (const fugitive of fugitives) {
      const distance = edgeDistance(graph, agent.node, fugitive.node);
      if (distance === null || distance < MIN_START_SEPARATION_EDGES) {
        return (
          `Agent start ${agent.node} is ${distance === null ? 'unreachable from' : `${distance} edges from`} ` +
          `Fugitive start ${fugitive.node}; R15 requires at least ${MIN_START_SEPARATION_EDGES}`
        );
      }
    }
  }
  return null;
}

/** The public ticket-log row one Fugitive action produces (E3: always one). */
export function fugitiveLogRow(
  turn: number,
  fugitiveId: PlayerId,
  event: YardEvent,
): ReturnType<typeof ticketLogEntry> {
  let mode: LoggedTransport = 'hold';
  if (event.kind === 'move-submitted') mode = event.mode;
  else if (event.kind === 'command-timed-out' && event.move !== null) mode = event.move.mode;
  if (mode === 'foot' || mode === 'hold') return { turn, fugitiveId, mode };
  // Paid tiers go through the single log-semantics owner (gadgets later).
  return ticketLogEntry(turn, fugitiveId, mode);
}

/**
 * The mandatory Appearance (§2): on a scheduled turn, every living
 * Fugitive's exact node becomes public. Runs when the Fugitive window
 * closes — before the Agent window in Fugitive-first order, before capture
 * resolution in Agents-first order (plan D2 default). The Appearance is
 * never a capture moment; capture stays end-position equality at turn end.
 */
export function resolveAppearance(state: GameState): GameState {
  if (!state.appearanceTurns.includes(state.turn)) return state;
  const living = activeSeatsOfRole(state, 'fugitive');
  const appearances = [
    ...state.appearances,
    ...living.map((seat) => ({ turn: state.turn, fugitiveId: seat.id, node: seat.node })),
  ];
  const lastKnown = { ...state.lastKnown };
  for (const seat of living) lastKnown[seat.id] = seat.node;
  return { ...state, appearances, lastKnown };
}

/**
 * Turn end: capture by end-position equality (E5), then the end conditions.
 * Co-occupancy is legal and nodes are uncapped; a clean swap is not a
 * capture; the first Agent in seat order is credited. A capture removes one
 * Fugitive and the Yard continues (Q12 default) until none are left or the
 * turn limit is reached.
 */
export function resolveTurnEnd(state: GameState): GameState {
  const agents = activeSeatsOfRole(state, 'agent');
  let seats = state.seats;
  const captures = [...state.captures];
  for (const fugitive of activeSeatsOfRole(state, 'fugitive')) {
    const captor = agents.find((agent) => agent.node === fugitive.node);
    if (captor === undefined) continue;
    seats = seats.map((seat) =>
      seat.id === fugitive.id ? { ...seat, status: 'captured' as const } : seat,
    );
    captures.push({ turn: state.turn, fugitiveId: fugitive.id, agentId: captor.id });
  }

  const livingFugitives = seats.filter((seat) => seat.role === 'fugitive' && seat.status === 'active');
  if (livingFugitives.length === 0) {
    return {
      ...state,
      seats,
      captures,
      phase: 'yard-end',
      acted: [],
      outcome: { result: 'agents-win', reason: 'capture', turn: state.turn },
    };
  }
  if (state.turn >= state.turnLimit) {
    return {
      ...state,
      seats,
      captures,
      phase: 'yard-end',
      acted: [],
      outcome: { result: 'fugitives-extracted', reason: 'turn-limit', turn: state.turn },
    };
  }
  return {
    ...state,
    seats,
    captures,
    turn: state.turn + 1,
    phase: windowPhase(state.windowOrder[0]),
    acted: [],
  };
}

/** The resting phase for a faction's open window. */
export function windowPhase(role: Role): 'agent-window' | 'fugitive-window' {
  return role === 'agent' ? 'agent-window' : 'fugitive-window';
}

/** Pay for one move, returning the moved seat. Throws only on a bug. */
export function movedSeat(seat: Seat, option: MoveOption): Seat {
  if (option.mode === 'foot') {
    if (seat.footSteps <= 0) throw new Error(`foot move with no steps: ${seat.id}`);
    return { ...seat, node: option.to, footSteps: seat.footSteps - 1 };
  }
  const paid = spend(seat.tickets, option.mode);
  if (!paid.ok) throw new Error(`unaffordable move applied: ${seat.id} (${option.mode})`);
  return { ...seat, node: option.to, tickets: paid.bag };
}

/** Whether a move option is legal for a seat right now (edge + payment). */
export function moveRejection(
  state: GameState,
  seat: Seat,
  option: MoveOption,
): 'illegal-move' | 'no-ticket' | 'no-foot-steps' | null {
  const edgeMode = option.mode === 'foot' ? 'taxi' : option.mode;
  if (!hasRoute(state.graph, seat.node, option.to, edgeMode)) return 'illegal-move';
  if (option.mode === 'foot') return seat.footSteps > 0 ? null : 'no-foot-steps';
  return seat.tickets[option.mode] > 0 ? null : 'no-ticket';
}

/** Append one public row, keeping the log immutable. */
export function withLogRow(
  state: GameState,
  row: ReturnType<typeof ticketLogEntry>,
): GameState {
  return { ...state, ticketLog: appendTicketLog(state.ticketLog, row) };
}
