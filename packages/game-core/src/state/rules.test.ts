/**
 * Seeded soak runs (TESTING_STRATEGY.md §2): bounded, reproducible, and
 * asserting invariants — never golden values. Every failure prints its seed.
 */
import { describe, expect, it } from 'vitest';

import { runBotYard } from './driver';
import { createYard } from './engine';
import { lineGraph, standardSeats } from './fixtures';
import { isRngState } from '../rng';
import { TRANSPORT_MODES, type Role, type TransitGraph } from '../types';
import type { GameState, SeatSetup } from './types';

/** Bounded per TESTING_STRATEGY: the whole soak stays well under a minute. */
const SOAK_SEEDS = 30;
const BIG_SOAK_SEEDS = 5;

interface SoakConfig {
  readonly label: string;
  readonly graph: TransitGraph;
  readonly seats: readonly SeatSetup[];
  readonly orders: readonly (readonly [Role, Role])[];
}

const spreadSeats: readonly SeatSetup[] = [
  { id: 'fugitive-1', name: 'Vulture', role: 'fugitive', node: 'n0' },
  { id: 'agent-1', name: 'Falcon', role: 'agent', node: 'n8' },
  { id: 'agent-2', name: 'Harrier', role: 'agent', node: 'n10' },
  { id: 'agent-3', name: 'Osprey', role: 'agent', node: 'n12' },
  { id: 'agent-4', name: 'Merlin', role: 'agent', node: 'n15' },
];

const bigSeats: readonly SeatSetup[] = [
  ...[0, 1, 2, 3].map((index) => ({
    id: `fugitive-${index + 1}`,
    name: `Fugitive ${index + 1}`,
    role: 'fugitive' as const,
    node: `n${index}`,
  })),
  ...Array.from({ length: 16 }, (_, index) => ({
    id: `agent-${index + 1}`,
    name: `Agent ${index + 1}`,
    role: 'agent' as const,
    node: `n${6 + index * 2}`,
  })),
];

const CONFIGS: readonly SoakConfig[] = [
  {
    label: 'line-12',
    graph: lineGraph(12),
    seats: standardSeats(),
    orders: [
      ['agent', 'fugitive'],
      ['fugitive', 'agent'],
    ],
  },
  {
    label: 'chord-20',
    graph: lineGraph(20, [
      ['n0', 'n5'],
      ['n0', 'n6'],
    ]),
    seats: spreadSeats,
    orders: [
      ['agent', 'fugitive'],
      ['fugitive', 'agent'],
    ],
  },
];

/** The invariants every finished Yard must satisfy, whatever the seed. */
function assertInvariants(state: GameState, context: string): void {
  expect(state.outcome, `${context}: Yard ended`).not.toBeNull();
  const outcome = state.outcome;
  if (outcome === null) return;
  expect(outcome.turn, `${context}: turn limit respected`).toBeLessThanOrEqual(state.turnLimit);

  for (const seat of state.seats) {
    for (const mode of TRANSPORT_MODES) {
      expect(seat.tickets[mode], `${context}: ${seat.id} ${mode} tickets`).toBeGreaterThanOrEqual(0);
    }
    expect(seat.footSteps, `${context}: ${seat.id} foot steps`).toBeGreaterThanOrEqual(0);
  }

  // E3/R18: exactly one row per Fugitive living at that turn — a Fugitive
  // captured on turn t still logged on turn t; captured before t, it did not.
  for (let turn = 1; turn <= outcome.turn; turn += 1) {
    const living = state.seats.filter(
      (seat) =>
        seat.role === 'fugitive' &&
        !state.captures.some((capture) => capture.fugitiveId === seat.id && capture.turn < turn),
    );
    const rows = state.ticketLog.filter((row) => row.turn === turn);
    expect(rows.length, `${context}: log rows on turn ${turn}`).toBe(living.length);
    expect(rows.map((row) => row.fugitiveId).sort(), `${context}: row owners turn ${turn}`).toEqual(
      living.map((seat) => seat.id).sort(),
    );
  }

  // The event log is append-only and seq-numbered without gaps.
  state.events.forEach((event, index) => {
    expect(event.seq, `${context}: event seq`).toBe(index);
  });
  expect(isRngState(state.rngState), `${context}: rngState valid`).toBe(true);
}

describe('seeded soak: bot Yards keep every invariant', () => {
  for (const config of CONFIGS) {
    for (const order of config.orders) {
      it(`${config.label}, ${order[0]}-first: ${SOAK_SEEDS} seeded Yards`, () => {
        for (let seed = 1; seed <= SOAK_SEEDS; seed += 1) {
          const context = `${config.label} ${order[0]}-first seed ${seed}`;
          const initial = createYard(config.graph, config.seats, { seed, windowOrder: order });
          const finished = runBotYard(initial);
          assertInvariants(finished, context);
          if (seed % 10 === 0) {
            const again = runBotYard(
              createYard(config.graph, config.seats, { seed, windowOrder: order }),
            );
            expect(JSON.stringify(again), `${context}: determinism`).toBe(
              JSON.stringify(finished),
            );
          }
        }
      });
    }
  }

  it(`4 Fugitives + 16 Agents: ${BIG_SOAK_SEEDS} seeded Yards to an outcome`, () => {
    for (let seed = 1; seed <= BIG_SOAK_SEEDS; seed += 1) {
      const context = `big-yard seed ${seed}`;
      const finished = runBotYard(createYard(lineGraph(40), bigSeats, { seed }));
      assertInvariants(finished, context);
    }
  });
});
