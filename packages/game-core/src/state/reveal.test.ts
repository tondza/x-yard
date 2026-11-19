/**
 * Appearance scheduling (§2): the mandatory reveal fires exactly on the
 * configured turns, every living Fugitive appears, and nothing leaks between
 * appearances — `lastKnown` is the Agents' only positional information.
 */
import { describe, expect, it } from 'vitest';

import { createYard } from './engine';
import { lineGraph, lineYard, playTurn } from './fixtures';
import type { GameState } from './types';

/** Hold everyone still except the Fugitive, who moves on the given turns. */
function playToTurnLimit(
  state: GameState,
  fugitiveMoves: Readonly<Record<number, string>>,
): GameState {
  let next = state;
  while (next.outcome === null) {
    const target = fugitiveMoves[next.turn];
    next = playTurn(
      next,
      target === undefined ? {} : { 'fugitive-1': { mode: 'taxi', to: target } },
    );
  }
  return next;
}

describe('Appearance scheduling', () => {
  it('fires exactly on turns 5, 10, 15 of a 16-turn Yard, revealing the true node', () => {
    // The Fugitive steps to n1 on turn 2 and back to n0 on turn 7.
    const state = playToTurnLimit(lineYard(), { 2: 'n1', 7: 'n0' });
    expect(state.outcome?.result).toBe('fugitives-extracted');
    expect(state.appearances).toEqual([
      { turn: 5, fugitiveId: 'fugitive-1', node: 'n1' },
      { turn: 10, fugitiveId: 'fugitive-1', node: 'n0' },
      { turn: 15, fugitiveId: 'fugitive-1', node: 'n0' },
    ]);
    expect(state.lastKnown['fugitive-1']).toBe('n0');
  });

  it('reveals nothing between appearances — lastKnown stays at the last reveal', () => {
    let state = lineYard();
    state = playTurn(state, { 'fugitive-1': { mode: 'taxi', to: 'n1' } });
    state = playTurn(state);
    state = playTurn(state);
    expect(state.turn).toBe(4);
    expect(state.appearances).toEqual([]);
    // The Fugitive stands at n1, but the Agents' last public knowledge is n0.
    expect(state.lastKnown['fugitive-1']).toBe('n0');
  });

  it('honours an explicit appearance schedule for a short Yard', () => {
    const state = playToTurnLimit(lineYard({ turnLimit: 4, appearanceTurns: [2, 4] }), {});
    expect(state.appearances.map((record) => record.turn)).toEqual([2, 4]);
  });

  it('reveals every living Fugitive on a scheduled turn', () => {
    const seats = [
      { id: 'fugitive-1', name: 'Vulture', role: 'fugitive' as const, node: 'n0' },
      { id: 'fugitive-2', name: 'Condor', role: 'fugitive' as const, node: 'n2' },
      { id: 'agent-1', name: 'Falcon', role: 'agent' as const, node: 'n5' },
      { id: 'agent-2', name: 'Harrier', role: 'agent' as const, node: 'n8' },
      { id: 'agent-3', name: 'Osprey', role: 'agent' as const, node: 'n11' },
    ];
    let state = createYard(lineGraph(), seats, {
      seed: 42,
      turnLimit: 3,
      appearanceTurns: [3],
    });
    for (let turn = 0; turn < 3; turn += 1) state = playTurn(state);
    expect(state.appearances).toEqual([
      { turn: 3, fugitiveId: 'fugitive-1', node: 'n0' },
      { turn: 3, fugitiveId: 'fugitive-2', node: 'n2' },
    ]);
    expect(state.lastKnown).toEqual({ 'fugitive-1': 'n0', 'fugitive-2': 'n2' });
  });

  it('starts are public: lastKnown is initialised before the first Appearance', () => {
    expect(lineYard().lastKnown).toEqual({ 'fugitive-1': 'n0' });
  });
});
