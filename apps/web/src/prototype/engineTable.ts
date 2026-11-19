/**
 * The real-engine adapter for the interactive demo (batch-03, timed in
 * batch-04).
 *
 * Holds a `GameState` from `@x-yard/game-core` and projects it into the
 * `PrototypeState` view the existing presentational components consume.
 * Rules are never re-implemented here: every submission goes through
 * `submitCommand`. Since batch-04 the adapter does NOT play bots itself —
 * `TimedDriver` schedules bot arrivals and window expiry in real time, so
 * the concurrent windows are felt (plan iteration 4, D8/D9).
 *
 * Smuggling jobs stay on the legacy path (plan D6): the engine view carries
 * none, and job commands are rejected by the caller.
 *
 * @module apps/web/prototype/engineTable
 */
import {
  chooseBotCommand,
  createYard,
  legalMovesForSeat,
  PROVISIONAL_YARD_AGENT_TICKETS,
  PROVISIONAL_YARD_FUGITIVE_TICKETS,
  submitCommand,
} from '@x-yard/game-core';
import type {
  CommandError,
  GameState,
  PrototypeLogEntry,
  PrototypeMoveOption,
  PrototypeSeat,
  PrototypeSetup,
  PrototypeState,
  SeatSetup,
  YardCommand,
  YardSetup,
} from '@x-yard/game-core';
import type { GeneratedMap } from '@x-yard/map-generator';

import type { EngineWindowOrder, PlaySide } from './demo';

const AGENT_NAMES = ['Falcon', 'Harrier', 'Osprey', 'Merlin', 'Kestrel', 'Shrike'] as const;

/** A submission outcome with the projected view, for the UI. */
export type TableResult =
  | { readonly ok: true; readonly state: PrototypeState }
  | { readonly ok: false; readonly reason: CommandError };

export interface EngineTable {
  /** A fresh Yard at its first window — the driver schedules the bots. */
  create(): PrototypeState;
  /** The current projected view. */
  view(): PrototypeState;
  /** A human command, through the engine's validation. */
  submitHuman(command: YardCommand): TableResult;
  /** A bot seat's command (driver-scheduled). A rejection is a bug: throws. */
  submitBot(seatId: string): void;
  /** Window expiry for one seat (driver-scheduled). A rejection is a bug. */
  submitTimeout(seatId: string): void;
  /** Legal choices for a seat, from the engine. */
  legal(seatId: string): readonly PrototypeMoveOption[];
  /** The raw engine state, for the HUD and the dev test hook. */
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
  // the last Fugitive action of that turn.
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

export function createEngineTable(
  map: GeneratedMap,
  setup: PrototypeSetup,
  side: PlaySide,
  windowOrder: EngineWindowOrder,
): EngineTable {
  const seats = seatsFor(map, side);
  const yardSetup = yardSetupFor(map, setup, windowOrder);
  let yard: GameState = createYard(map.graph, seats, yardSetup);

  return {
    create(): PrototypeState {
      yard = createYard(map.graph, seats, yardSetup);
      return projectView(yard);
    },
    view(): PrototypeState {
      return projectView(yard);
    },
    submitHuman(command: YardCommand): TableResult {
      const applied = submitCommand(yard, command);
      if (!applied.ok) return { ok: false, reason: applied.reason };
      yard = applied.state;
      return { ok: true, state: projectView(yard) };
    },
    submitBot(seatId: string): void {
      const applied = submitCommand(yard, chooseBotCommand(yard, seatId));
      if (!applied.ok) {
        throw new Error(
          `bot command rejected: ${applied.reason} (seed ${yard.seed}, seat ${seatId}, turn ${yard.turn})`,
        );
      }
      yard = applied.state;
    },
    submitTimeout(seatId: string): void {
      const applied = submitCommand(yard, { kind: 'timeout', seatId });
      if (!applied.ok) {
        throw new Error(
          `timeout rejected: ${applied.reason} (seed ${yard.seed}, seat ${seatId}, turn ${yard.turn})`,
        );
      }
      yard = applied.state;
    },
    legal(seatId: string): readonly PrototypeMoveOption[] {
      return legalMovesForSeat(yard, seatId);
    },
    yard(): GameState {
      return yard;
    },
  };
}
