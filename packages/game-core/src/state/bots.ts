/**
 * Bot policies for the real Yard — ports of the playtested prototype bots.
 *
 * A bot is a seat that produces the same command a human produces, through
 * the same `submitCommand` validation (plan E8); that is what makes mid-Yard
 * human takeover possible later. Policies are pure and deterministic: BFS
 * over affordable edges, tie-breaks by sorted ids/modes, no randomness.
 *
 * Information discipline (plan D4 pending, batch-05 enforces on the wire):
 * an Agent bot reads only public information — the graph, Agent seats,
 * `lastKnown`, appearances and the ticket log — never a Fugitive's true
 * node. The Fugitive bot sees Agent positions, matching the prototype the
 * director has playtested.
 *
 * Multi-Fugitive extension (the prototype is single-Fugitive): Agent i
 * covers Fugitive `i mod F` and takes spread slot `floor(i / F)` around that
 * Fugitive's last-known node, so Agents surround rather than stack. A policy
 * choice, not a game number; tuning waits for the playable adapter.
 *
 * @module @x-yard/game-core/state/bots
 */
import { neighboursOf } from '../graph';
import {
  TRANSPORT_MODES,
  type NodeId,
  type PlayerId,
  type TransportMode,
} from '../types';
import { activeSeatsOfRole, legalMovesForSeat, seatById } from './rules';
import type { GameState, MoveOption, Seat, YardCommand } from './types';

const MODE_ORDER: readonly (TransportMode | 'foot')[] = [...TRANSPORT_MODES, 'foot'];

function modeRank(mode: TransportMode | 'foot'): number {
  return MODE_ORDER.indexOf(mode);
}

function incidentEdges(
  graph: GameState['graph'],
  node: NodeId,
): readonly { readonly mode: TransportMode; readonly other: NodeId }[] {
  const found: { mode: TransportMode; other: NodeId }[] = [];
  for (const edge of graph.edges) {
    if (edge.a === node) found.push({ mode: edge.mode, other: edge.b });
    else if (edge.b === node) found.push({ mode: edge.mode, other: edge.a });
  }
  return found;
}

/** Whether the seat can traverse an edge with its remaining budget. */
function canTraverse(seat: Seat, mode: TransportMode): boolean {
  if (mode === 'taxi') return seat.tickets.taxi > 0 || seat.footSteps > 0;
  return seat.tickets[mode] > 0;
}

function movementModeFor(seat: Seat, mode: TransportMode): TransportMode | 'foot' | null {
  if (mode === 'taxi') {
    if (seat.tickets.taxi > 0) return 'taxi';
    if (seat.footSteps > 0) return 'foot';
    return null;
  }
  return seat.tickets[mode] > 0 ? mode : null;
}

/**
 * The first hop of a deterministic BFS toward `target`, over edges the seat
 * can still pay for. Ported verbatim from the prototype (including the
 * neighbour/mode sort) so a playtest measures the same behaviour.
 */
function firstHopToward(graph: GameState['graph'], seat: Seat, target: NodeId): MoveOption | null {
  if (seat.node === target) return null;

  const previous = new Map<NodeId, { readonly from: NodeId; readonly mode: TransportMode }>();
  const seen = new Set<NodeId>([seat.node]);
  const queue: NodeId[] = [seat.node];

  while (queue.length > 0) {
    const current = queue.shift() as NodeId;
    const edges = [...incidentEdges(graph, current)].sort(
      (left, right) => left.other.localeCompare(right.other) || left.mode.localeCompare(right.mode),
    );
    for (const edge of edges) {
      if (seen.has(edge.other)) continue;
      if (!canTraverse(seat, edge.mode)) continue;
      seen.add(edge.other);
      previous.set(edge.other, { from: current, mode: edge.mode });
      if (edge.other === target) {
        queue.length = 0;
        break;
      }
      queue.push(edge.other);
    }
  }

  if (!seen.has(target)) return null;
  let cursor = target;
  let step = previous.get(cursor);
  while (step !== undefined && step.from !== seat.node) {
    cursor = step.from;
    step = previous.get(cursor);
  }
  if (step === undefined) return null;
  const mode = movementModeFor(seat, step.mode);
  if (mode === null) return null;
  return { mode, to: cursor };
}

/**
 * Agent policy: head for the covered Fugitive's last known node, or one of
 * its neighbours by spread slot, so Agents surround rather than stack.
 * Reads no hidden Fugitive information.
 */
export function chooseAgentMoveOption(state: GameState, agentId: PlayerId): MoveOption | null {
  const agent = seatById(state, agentId);
  if (agent === undefined || agent.role !== 'agent' || agent.status !== 'active') return null;

  const fugitives = activeSeatsOfRole(state, 'fugitive');
  if (fugitives.length === 0) return null;
  const agents = activeSeatsOfRole(state, 'agent');
  const index = agents.findIndex((seat) => seat.id === agent.id);
  const covered = fugitives[index % fugitives.length];
  if (covered === undefined) return null;
  const known = state.lastKnown[covered.id];
  if (known === undefined) return null;

  const slot = Math.floor(index / fugitives.length);
  const neighbours = neighboursOf(state.graph, known);
  const target =
    slot <= 0
      ? known
      : (neighbours[(slot - 1) % Math.max(1, neighbours.length)] ?? known);
  return firstHopToward(state.graph, agent, target);
}

/** Multi-source BFS distance from every node to the nearest Agent, all edges. */
function distanceToAgents(
  graph: GameState['graph'],
  agents: readonly Seat[],
): ReadonlyMap<NodeId, number> {
  const distance = new Map<NodeId, number>();
  const queue: NodeId[] = [];
  for (const agent of agents) {
    if (!distance.has(agent.node)) {
      distance.set(agent.node, 0);
      queue.push(agent.node);
    }
  }
  while (queue.length > 0) {
    const current = queue.shift() as NodeId;
    const nextDistance = (distance.get(current) ?? 0) + 1;
    for (const neighbour of neighboursOf(graph, current)) {
      if (distance.has(neighbour)) continue;
      distance.set(neighbour, nextDistance);
      queue.push(neighbour);
    }
  }
  return distance;
}

/**
 * Fugitive policy: move to the node farthest from the nearest Agent, or hold
 * when no move improves the distance — never spend a ticket to move closer.
 * Ported from the prototype's Agent Practice bot (jobs are not ported; they
 * stay on the legacy path until the Missions epic, plan D6).
 */
export function chooseFugitiveMoveOption(state: GameState, fugitiveId: PlayerId): MoveOption | null {
  const fugitive = seatById(state, fugitiveId);
  if (fugitive === undefined || fugitive.role !== 'fugitive' || fugitive.status !== 'active') {
    return null;
  }
  const options = legalMovesForSeat(state, fugitive.id);
  if (options.length === 0) return null;

  const distance = distanceToAgents(state.graph, activeSeatsOfRole(state, 'agent'));
  const current = distance.get(fugitive.node) ?? 0;
  let best: MoveOption | null = null;
  let bestDistance = current;
  for (const option of options) {
    const score = distance.get(option.to) ?? 0;
    if (
      score > bestDistance ||
      (score === bestDistance &&
        best !== null &&
        (modeRank(option.mode) < modeRank(best.mode) ||
          (option.mode === best.mode && option.to.localeCompare(best.to) < 0)))
    ) {
      best = option;
      bestDistance = score;
    }
  }
  return bestDistance > current ? best : null;
}

/** The command a bot seat submits — the same path a human command takes. */
export function chooseBotCommand(state: GameState, seatId: PlayerId): YardCommand {
  const seat = seatById(state, seatId);
  if (seat === undefined) throw new Error(`bot command for unknown seat: ${seatId}`);
  const option =
    seat.role === 'agent'
      ? chooseAgentMoveOption(state, seatId)
      : chooseFugitiveMoveOption(state, seatId);
  if (option === null) return { kind: 'hold', seatId };
  return { kind: 'move', seatId, mode: option.mode, to: option.to };
}

/**
 * The move a timed-out seat makes (AGENT_RULES §6). Since batch-02 this is
 * the faction policy, so a timeout behaves exactly like the seat's bot;
 * `null` means the policy holds (at target, or no improving/legal move).
 */
export function chooseAutoMove(state: GameState, seatId: PlayerId): MoveOption | null {
  const command = chooseBotCommand(state, seatId);
  return command.kind === 'move' ? { mode: command.mode, to: command.to } : null;
}
