/**
 * Test fixtures for the Yard engine — pure builders and command helpers.
 *
 * Not part of the public API (the root barrel does not export this file) and
 * not a shipped map: a taxi line with optional chords, small enough to reason
 * about exact distances, with the two facilities `validateGraph` requires.
 * Kept outside `.test.ts` so several suites can share it without re-running
 * each other's tests; it imports no test runner.
 *
 * @module @x-yard/game-core/state/fixtures
 */
import { createGraph } from '../graph';
import type { GraphEdge, GraphNode, NodeId, PlayerId, TransitGraph } from '../types';
import { createYard, submitCommand } from './engine';
import type { GameState, MoveOption, SeatSetup, YardCommand, YardSetup } from './types';

/**
 * A taxi line `n0 … n{count-1}` (100 units apart), plus optional taxi chords.
 * `n0` hosts the black market and the last node the safe house, so the graph
 * passes `validateGraph` with warnings only (degree heuristics).
 */
export function lineGraph(
  count = 12,
  chords: readonly (readonly [NodeId, NodeId])[] = [],
): TransitGraph {
  const nodes: GraphNode[] = [];
  for (let index = 0; index < count; index += 1) {
    const id = `n${index}`;
    nodes.push({
      id,
      class: 'street',
      modes: ['taxi'],
      district: 'line',
      facilities:
        index === 0 ? ['black-market'] : index === count - 1 ? ['safe-house'] : [],
      x: index * 100,
      y: 0,
    });
  }
  const edges: GraphEdge[] = [];
  const addEdge = (a: NodeId, b: NodeId): void => {
    edges.push({ id: `e-${a}-${b}`, a, b, mode: 'taxi', ticketCost: 1, symmetric: true });
  };
  for (let index = 1; index < count; index += 1) addEdge(`n${index - 1}`, `n${index}`);
  for (const [a, b] of chords) addEdge(a, b);
  return createGraph(nodes, edges, {
    mapId: 'line-fixture',
    world: { width: (count - 1) * 100, height: 100 },
  });
}

/** One Fugitive at n0 and four Agents at n4/n6/n8/n11 — all ≥ 3 edges away. */
export function standardSeats(): readonly SeatSetup[] {
  return [
    { id: 'fugitive-1', name: 'Vulture', role: 'fugitive', node: 'n0', controller: 'human' },
    { id: 'agent-1', name: 'Falcon', role: 'agent', node: 'n4' },
    { id: 'agent-2', name: 'Harrier', role: 'agent', node: 'n6' },
    { id: 'agent-3', name: 'Osprey', role: 'agent', node: 'n8' },
    { id: 'agent-4', name: 'Merlin', role: 'agent', node: 'n11' },
  ];
}

/** A standard Yard on the plain line, seed 42, with setup overrides. */
export function lineYard(setup: Partial<YardSetup> = {}, graph?: TransitGraph): GameState {
  return createYard(graph ?? lineGraph(), standardSeats(), { seed: 42, ...setup });
}

/** Submit one move or hold, failing the test loudly on an unexpected rejection. */
export function act(
  state: GameState,
  seatId: PlayerId,
  option: MoveOption | 'hold' = 'hold',
): GameState {
  const command: YardCommand =
    option === 'hold'
      ? { kind: 'hold', seatId }
      : { kind: 'move', seatId, mode: option.mode, to: option.to };
  const result = submitCommand(state, command);
  if (!result.ok) throw new Error(`command rejected for ${seatId}: ${result.reason}`);
  return result.state;
}

/** Report a seat's window as expired; the engine answers with its auto-move. */
export function timeOut(state: GameState, seatId: PlayerId): GameState {
  const result = submitCommand(state, { kind: 'timeout', seatId });
  if (!result.ok) throw new Error(`timeout rejected for ${seatId}: ${result.reason}`);
  return result.state;
}

/**
 * Play one full turn: every active seat acts in window order (seat order
 * within a faction), holding unless `choices` says otherwise.
 */
export function playTurn(
  state: GameState,
  choices: Readonly<Record<PlayerId, MoveOption | 'hold'>> = {},
): GameState {
  let next = state;
  for (const role of state.windowOrder) {
    for (const seat of state.seats) {
      if (seat.role !== role || seat.status !== 'active') continue;
      if (next.outcome !== null) return next;
      next = act(next, seat.id, choices[seat.id] ?? 'hold');
    }
  }
  return next;
}
