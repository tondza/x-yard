/**
 * Bot policies on the real command path (batch-02). The Agent policy must
 * act on public information only; the Fugitive policy flees; both submit
 * the same commands a human would (E8).
 */
import { describe, expect, it } from 'vitest';

import {
  chooseAgentMoveOption,
  chooseAutoMove,
  chooseBotCommand,
  chooseFugitiveMoveOption,
} from './bots';
import { runBotYard } from './driver';
import { createYard, legalMovesForSeat } from './engine';
import { act, lineGraph, lineYard } from './fixtures';
import type { GameState } from './types';

/** Turn 2, Agent window: the Fugitive moved to n1 on turn 1, lastKnown is n0. */
function publicViewFixture(): GameState {
  let state = lineYard({ windowOrder: ['fugitive', 'agent'] });
  state = act(state, 'fugitive-1', { mode: 'taxi', to: 'n1' });
  for (const id of ['agent-1', 'agent-2', 'agent-3', 'agent-4']) state = act(state, id);
  return state;
}

describe('Agent policy reads public information only', () => {
  it('returns the same command when only the hidden Fugitive position differs', () => {
    const view = publicViewFixture();
    const hiddenElsewhere: GameState = {
      ...view,
      seats: view.seats.map((seat) =>
        seat.id === 'fugitive-1' ? { ...seat, node: 'n2' } : seat,
      ),
    };
    for (const id of ['agent-1', 'agent-2', 'agent-3', 'agent-4']) {
      expect(chooseAgentMoveOption(hiddenElsewhere, id)).toEqual(
        chooseAgentMoveOption(view, id),
      );
    }
  });

  it('follows lastKnown, not the Fugitive truth — moving lastKnown moves the bot', () => {
    const view = publicViewFixture();
    const revealedElsewhere: GameState = {
      ...view,
      lastKnown: { 'fugitive-1': 'n11' },
    };
    // Toward n0 the first hop from n4 is n3; toward n11 it is n5.
    expect(chooseAgentMoveOption(view, 'agent-1')).toEqual({ mode: 'taxi', to: 'n3' });
    expect(chooseAgentMoveOption(revealedElsewhere, 'agent-1')).toEqual({
      mode: 'taxi',
      to: 'n5',
    });
  });

  it('spreads Agents around the last known node instead of stacking them', () => {
    const graph = lineGraph(20, [
      ['n0', 'n5'],
      ['n0', 'n6'],
    ]);
    const seats = [
      { id: 'fugitive-1', name: 'Vulture', role: 'fugitive' as const, node: 'n0' },
      { id: 'agent-1', name: 'Falcon', role: 'agent' as const, node: 'n8' },
      { id: 'agent-2', name: 'Harrier', role: 'agent' as const, node: 'n10' },
      { id: 'agent-3', name: 'Osprey', role: 'agent' as const, node: 'n12' },
      { id: 'agent-4', name: 'Merlin', role: 'agent' as const, node: 'n15' },
    ];
    const state = createYard(graph, seats, { seed: 42 });
    const destinations = ['agent-1', 'agent-2', 'agent-3', 'agent-4'].map((id) => {
      const option = chooseAgentMoveOption(state, id);
      expect(option, `no move for ${id}`).not.toBeNull();
      const legal = legalMovesForSeat(state, id);
      expect(legal).toContainEqual(option);
      return option?.to;
    });
    expect(new Set(destinations).size).toBe(4);
  });
});

describe('Fugitive policy', () => {
  it('moves to the node farthest from the nearest Agent', () => {
    const seats = [
      { id: 'fugitive-1', name: 'Vulture', role: 'fugitive' as const, node: 'n5' },
      { id: 'agent-1', name: 'Falcon', role: 'agent' as const, node: 'n0' },
      { id: 'agent-2', name: 'Harrier', role: 'agent' as const, node: 'n1' },
      { id: 'agent-3', name: 'Osprey', role: 'agent' as const, node: 'n2' },
    ];
    const state = createYard(lineGraph(), seats, {
      seed: 42,
      windowOrder: ['fugitive', 'agent'],
    });
    expect(chooseFugitiveMoveOption(state, 'fugitive-1')).toEqual({ mode: 'taxi', to: 'n6' });
  });

  it('holds rather than spend a ticket to move closer', () => {
    const state = lineYard({ windowOrder: ['fugitive', 'agent'] });
    // Cornered at n0 with the nearest Agent at n4: n1 is closer, so hold.
    expect(chooseFugitiveMoveOption(state, 'fugitive-1')).toBeNull();
    expect(chooseBotCommand(state, 'fugitive-1')).toEqual({ kind: 'hold', seatId: 'fugitive-1' });
  });
});

describe('bots drive the same command path as humans (E8)', () => {
  it('plays a 1+4 Yard to an outcome in both window orders, deterministically', () => {
    for (const windowOrder of [
      ['agent', 'fugitive'],
      ['fugitive', 'agent'],
    ] as const) {
      const finished = runBotYard(lineYard({ windowOrder }));
      expect(finished.outcome).not.toBeNull();
      expect(finished.outcome?.turn).toBeLessThanOrEqual(16);
      const again = runBotYard(lineYard({ windowOrder }));
      expect(JSON.stringify(again)).toBe(JSON.stringify(finished));
    }
  });

  it('a timeout resolves through the faction policy, not the first legal move', () => {
    const state: GameState = { ...lineYard(), lastKnown: { 'fugitive-1': 'n11' } };
    // The old picker took the lower neighbour (n3); the policy heads for n11.
    expect(chooseAutoMove(state, 'agent-1')).toEqual({ mode: 'taxi', to: 'n5' });
  });
});
