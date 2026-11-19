/**
 * The real-engine adapter for the interactive demo (batch-03, dev toggle).
 *
 * Holds a `GameState` from `@x-yard/game-core` and projects it into the
 * `PrototypeState` view the existing presentational components consume, so
 * the map, HUD, station cards and ghost work unchanged. Rules are never
 * re-implemented here: human commands go through `submitCommand`, bots
 * through `advanceBots`, and the view is a pure projection.
 *
 * v1 limitations (recorded in the plan): moves commit immediately — no
 * cinematic playback; this turn's routes draw as static trails. Smuggling
 * jobs stay on the legacy path (plan D6): the engine view carries none.
 *
 * @module apps/web/prototype/engineTable
 */
import {
  advanceBots,
  createYard,
  legalMovesForSeat,
  PROVISIONAL_YARD_AGENT_TICKETS,
  PROVISIONAL_YARD_FUGITIVE_TICKETS,
  submitCommand,
} from '@x-yard/game-core';
import type {
  GameState,
  MoveOption,
  PrototypeAgentMove,
  PrototypeCommand,
  PrototypeCommandError,
  PrototypeCommandResult,
  PrototypeLogEntry,
  PrototypeMoveOption,
  PrototypeSeat,
  PrototypeSetup,
  PrototypeState,
  SeatSetup,
  YardCommand,
  YardEvent,
  YardSetup,
} from '@x-yard/game-core';
import type { GeneratedMap } from '@x-yard/map-generator';

import type { EngineWindowOrder, PlaySide } from './demo';

const AGENT_NAMES = ['Falcon', 'Harrier', 'Osprey', 'Merlin', 'Kestrel', 'Shrike'] as const;

export interface EngineTable {
  /** A fresh Yard, settled to the first human decision. */
  create(): PrototypeState;
  /** The current projected view. */
  view(): PrototypeState;
  /** The human Fugitive's command (jobs are legacy-only and rejected). */
  applyFugitive(command: PrototypeCommand): PrototypeCommandResult;
  /** The human Agent's orders, then the remaining bots resolve. */
  resolveAgents(orders: {
    readonly moves?: Readonly<Record<string, PrototypeMoveOption>>;
    readonly holds?: readonly string[];
  }): PrototypeCommandResult;
  /** Legal choices for a seat, from the engine. */
  legal(seatId: string): readonly PrototypeMoveOption[];
  /** The raw engine state, for the dev test hook. */
  yard(): GameState;
}

function seatsFor(map: GeneratedMap, side: PlaySide): readonly SeatSetup[] {
  const seats: SeatSetup[] = [
    {
      id: 'fugitive',
      name: 'Vulture',
      role: 'fugitive',
      node: map.starts.fugitive,
      controller: side === 'fugitive' ? 'human' : 'bot',
    },
  ];
  map.starts.agents.forEach((node, index) => {
    seats.push({
      id: `agent-${index + 1}`,
      name: AGENT_NAMES[index] ?? `Agent ${index + 1}`,
      role: 'agent',
      node,
      controller: side === 'agent' && index === 0 ? 'human' : 'bot',
    });
  });
  return seats;
}

function yardSetupFor(
  map: GeneratedMap,
  setup: PrototypeSetup,
  windowOrder: EngineWindowOrder,
): YardSetup {
  return {
    seed: map.seed,
    windowOrder: windowOrder === 'agents' ? ['agent', 'fugitive'] : ['fugitive', 'agent'],
    ...(setup.turnLimit !== undefined ? { turnLimit: setup.turnLimit } : {}),
    ...(setup.appearanceTurns !== undefined ? { appearanceTurns: setup.appearanceTurns } : {}),
    ...(setup.fugitiveTickets !== undefined
      ? { fugitiveTickets: { ...PROVISIONAL_YARD_FUGITIVE_TICKETS, ...setup.fugitiveTickets } }
      : {}),
    ...(setup.agentTickets !== undefined
      ? { agentTickets: { ...PROVISIONAL_YARD_AGENT_TICKETS, ...setup.agentTickets } }
      : {}),
    ...(setup.fugitiveFootSteps !== undefined ? { fugitiveFootSteps: setup.fugitiveFootSteps } : {}),
    ...(setup.agentFootSteps !== undefined ? { agentFootSteps: setup.agentFootSteps } : {}),
  };
}

function reasonFor(reason: string): PrototypeCommandError {
  switch (reason) {
    case 'yard-over':
    case 'seat-captured':
      return 'game-over';
    case 'not-your-window':
    case 'already-acted':
      return 'not-fugitive-phase';
    case 'no-such-seat':
      return 'no-such-seat';
    case 'illegal-job':
      return 'illegal-job';
    default:
      return 'illegal-move';
  }
}

/**
 * Project the engine state into the legacy view contract. Move rows carry
 * the mode only (never a destination), so Agent Practice leaks nothing the
 * legacy view did not already show; the true Fugitive token is hidden by the
 * existing `showFugitive` prop, not here.
 */
function projectView(yard: GameState): PrototypeState {
  const seats: PrototypeSeat[] = yard.seats.map((seat) => ({
    id: seat.id,
    name: seat.name,
    role: seat.role,
    node: seat.node,
    tickets: seat.tickets,
    footSteps: seat.footSteps,
  }));

  const fugitiveIds = new Set(yard.seats.filter((seat) => seat.role === 'fugitive').map((seat) => seat.id));
  // An Appearance fires when the Fugitive window closes: its log rows follow
  // the last Fugitive action of that turn (which, Agents-first, is the last
  // action of the turn).
  const lastFugitiveEventOfTurn = new Map<number, number>();
  yard.events.forEach((event, index) => {
    if (fugitiveIds.has(event.seatId) && event.kind !== 'controller-changed') {
      lastFugitiveEventOfTurn.set(event.turn, index);
    }
  });
  const appearancesByTurn = new Map<number, PrototypeLogEntry[]>();
  for (const record of yard.appearances) {
    const rows = appearancesByTurn.get(record.turn) ?? [];
    rows.push({
      turn: record.turn,
      seatId: record.fugitiveId,
      kind: 'appearance',
      mode: 'unknown',
      node: record.node,
    });
    appearancesByTurn.set(record.turn, rows);
  }

  const log: PrototypeLogEntry[] = [];
  yard.events.forEach((event, index) => {
    if (event.kind === 'controller-changed') return;
    let mode: PrototypeLogEntry['mode'] = 'hold';
    if (event.kind === 'move-submitted') mode = event.mode;
    else if (event.kind === 'command-timed-out' && event.move !== null) mode = event.move.mode;
    log.push({ turn: event.turn, seatId: event.seatId, kind: 'move', mode, node: null });
    if (lastFugitiveEventOfTurn.get(event.turn) === index) {
      log.push(...(appearancesByTurn.get(event.turn) ?? []));
    }
  });
  if (yard.outcome !== null) {
    log.push({ turn: yard.outcome.turn, seatId: null, kind: 'result', mode: 'unknown', node: null });
  }

  const lastAppearance = yard.appearances.at(-1);
  const lastCapture = yard.captures.at(-1);
  const fugitiveId = yard.seats.find((seat) => seat.role === 'fugitive')?.id ?? 'fugitive';

  return {
    seed: yard.seed,
    turn: yard.turn,
    turnLimit: yard.turnLimit,
    appearanceTurns: yard.appearanceTurns,
    phase:
      yard.phase === 'agent-window' ? 'agents' : yard.phase === 'fugitive-window' ? 'fugitive' : 'result',
    seats,
    jobPickups: [],
    jobs: [],
    activeJobId: null,
    cash: 0,
    jobsDelivered: 0,
    lastKnown: yard.lastKnown[fugitiveId] ?? yard.seats[0]?.node ?? '',
    lastAppearanceTurn: lastAppearance?.turn ?? null,
    pendingAppearance: false,
    log,
    result:
      yard.outcome === null
        ? null
        : {
            winner: yard.outcome.result === 'agents-win' ? 'agents' : 'fugitives',
            reason: yard.outcome.reason === 'capture' ? 'capture' : 'survived',
            turn: yard.outcome.turn,
            capturedBy: lastCapture?.agentId ?? null,
          },
  };
}

/** Collect the Agent moves (with from/to) among the events new since `seqStart`. */
function agentMovesSince(
  before: GameState,
  after: GameState,
): { readonly agentMoves: readonly PrototypeAgentMove[]; readonly fugitiveMove: PrototypeMoveOption | null } {
  const positions = new Map(before.seats.map((seat) => [seat.id, seat.node]));
  const agentMoves: PrototypeAgentMove[] = [];
  let fugitiveMove: PrototypeMoveOption | null = null;
  const roleOf = new Map(before.seats.map((seat) => [seat.id, seat.role]));
  for (const event of after.events.slice(before.events.length)) {
    let option: MoveOption | null = null;
    if (event.kind === 'move-submitted') option = { mode: event.mode, to: event.to };
    else if (event.kind === 'command-timed-out') option = event.move;
    if (option === null) continue;
    const from = positions.get(event.seatId) ?? option.to;
    positions.set(event.seatId, option.to);
    if (roleOf.get(event.seatId) === 'agent') {
      agentMoves.push({ seatId: event.seatId, from, to: option.to, mode: option.mode });
    } else {
      fugitiveMove = { mode: option.mode, to: option.to };
    }
  }
  return { agentMoves, fugitiveMove };
}

export function createEngineTable(
  map: GeneratedMap,
  setup: PrototypeSetup,
  side: PlaySide,
  windowOrder: EngineWindowOrder,
): EngineTable {
  const seats = seatsFor(map, side);
  const yardSetup = yardSetupFor(map, setup, windowOrder);
  let yard: GameState = advanceBots(createYard(map.graph, seats, yardSetup));

  const settle = (before: GameState, next: GameState): PrototypeCommandResult => {
    yard = advanceBots(next);
    const { agentMoves } = agentMovesSince(before, yard);
    return { ok: true, state: projectView(yard), move: null, agentMoves };
  };

  return {
    create(): PrototypeState {
      yard = advanceBots(createYard(map.graph, seats, yardSetup));
      return projectView(yard);
    },
    view(): PrototypeState {
      return projectView(yard);
    },
    applyFugitive(command: PrototypeCommand): PrototypeCommandResult {
      if (command.kind === 'collect-job' || command.kind === 'deliver-job') {
        return { ok: false, reason: 'illegal-job' };
      }
      const yardCommand: YardCommand =
        command.kind === 'move'
          ? { kind: 'move', seatId: 'fugitive', mode: command.mode, to: command.to }
          : { kind: 'hold', seatId: 'fugitive' };
      const before = yard;
      const applied = submitCommand(yard, yardCommand);
      if (!applied.ok) return { ok: false, reason: reasonFor(applied.reason) };
      const result = settle(before, applied.state);
      if (!result.ok) return result;
      const { fugitiveMove } = agentMovesSince(before, yard);
      return { ...result, move: command.kind === 'move' ? fugitiveMove : null };
    },
    resolveAgents(orders): PrototypeCommandResult {
      const before = yard;
      const move = orders.moves?.['agent-1'];
      const hold = orders.holds?.includes('agent-1') ?? false;
      let next = yard;
      if (move !== undefined) {
        const applied = submitCommand(yard, {
          kind: 'move',
          seatId: 'agent-1',
          mode: move.mode,
          to: move.to,
        });
        if (!applied.ok) return { ok: false, reason: reasonFor(applied.reason) };
        next = applied.state;
      } else if (hold) {
        const applied = submitCommand(yard, { kind: 'hold', seatId: 'agent-1' });
        if (!applied.ok) return { ok: false, reason: reasonFor(applied.reason) };
        next = applied.state;
      }
      return settle(before, next);
    },
    legal(seatId: string): readonly PrototypeMoveOption[] {
      return legalMovesForSeat(yard, seatId);
    },
    yard(): GameState {
      return yard;
    },
  };
}

/** Re-exported for the test hook's typing. */
export type { YardEvent };
