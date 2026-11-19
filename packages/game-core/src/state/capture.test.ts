/**
 * Capture resolution (E5): end-position equality at turn end, co-occupancy
 * legal, a clean swap is not a catch, and the capture turn stays
 * reconstructible (E3/R18).
 */
import { describe, expect, it } from 'vitest';

import { createYard } from './engine';
import { act, lineGraph, lineYard, playTurn } from './fixtures';
import type { GameState, Seat } from './types';

function seatOf(state: GameState, id: string): Seat {
  const seat = state.seats.find((candidate) => candidate.id === id);
  if (seat === undefined) throw new Error(`fixture has no seat ${id}`);
  return seat;
}

/** Falcon walks n4 → n0 while the Fugitive holds; the catch lands on turn 4. */
function walkDown(state: GameState, turns: number): GameState {
  let next = state;
  for (let turn = 0; turn < turns; turn += 1) {
    const falcon = seatOf(next, 'agent-1');
    const target = `n${Number(falcon.node.slice(1)) - 1}`;
    next = playTurn(next, { 'agent-1': { mode: 'taxi', to: target } });
  }
  return next;
}

describe('capture by occupation', () => {
  it('captures when an Agent ends the turn on the Fugitive node, and ends the Yard', () => {
    const state = walkDown(lineYard(), 4);
    expect(seatOf(state, 'fugitive-1').status).toBe('captured');
    expect(state.captures).toEqual([
      { turn: 4, fugitiveId: 'fugitive-1', agentId: 'agent-1' },
    ]);
    expect(state.outcome).toEqual({ result: 'agents-win', reason: 'capture', turn: 4 });
    expect(state.phase).toBe('yard-end');
  });

  it('does not capture before the turn ends — the Fugitive may still step away (Agents-first, D1)', () => {
    let state = lineYard();
    // Turns 1–3: Falcon approaches to n1; the Fugitive holds at n0.
    state = walkDown(state, 3);
    // Turn 4, Agent window: Falcon lands on n0; the other Agents hold.
    state = act(state, 'agent-1', { mode: 'taxi', to: 'n0' });
    for (const id of ['agent-2', 'agent-3', 'agent-4']) state = act(state, id);
    expect(state.phase).toBe('fugitive-window');
    expect(seatOf(state, 'fugitive-1').status).toBe('active');
    expect(state.captures).toEqual([]);
    // The Fugitive steps away; turn end finds no equality.
    state = act(state, 'fugitive-1', { mode: 'taxi', to: 'n1' });
    expect(state.outcome).toBeNull();
    expect(state.captures).toEqual([]);
    expect(state.turn).toBe(5);
  });

  it('a clean swap is not a capture (E5)', () => {
    // The n1–n3 chord lets the two pass each other on turn 2.
    const graph = lineGraph(12, [['n1', 'n3']]);
    let state = lineYard({ windowOrder: ['fugitive', 'agent'] }, graph);
    state = playTurn(state, {
      'fugitive-1': { mode: 'taxi', to: 'n1' },
      'agent-1': { mode: 'taxi', to: 'n3' },
    });
    expect(seatOf(state, 'fugitive-1').node).toBe('n1');
    expect(seatOf(state, 'agent-1').node).toBe('n3');
    state = playTurn(state, {
      'fugitive-1': { mode: 'taxi', to: 'n3' },
      'agent-1': { mode: 'taxi', to: 'n1' },
    });
    expect(seatOf(state, 'fugitive-1').node).toBe('n3');
    expect(seatOf(state, 'agent-1').node).toBe('n1');
    expect(state.captures).toEqual([]);
    expect(state.outcome).toBeNull();
  });

  it('the capture turn still emits the Fugitive log row (E3/R18)', () => {
    const state = walkDown(lineYard(), 4);
    const captureRows = state.ticketLog.filter((row) => row.turn === 4);
    expect(captureRows).toEqual([{ turn: 4, fugitiveId: 'fugitive-1', mode: 'hold' }]);
    expect(state.ticketLog).toHaveLength(4);
  });

  it('a capture removes one Fugitive and the Yard continues (Q12 default)', () => {
    const seats = [
      { id: 'fugitive-1', name: 'Vulture', role: 'fugitive' as const, node: 'n0' },
      { id: 'fugitive-2', name: 'Condor', role: 'fugitive' as const, node: 'n2' },
      { id: 'agent-1', name: 'Falcon', role: 'agent' as const, node: 'n5' },
      { id: 'agent-2', name: 'Harrier', role: 'agent' as const, node: 'n8' },
      { id: 'agent-3', name: 'Osprey', role: 'agent' as const, node: 'n11' },
    ];
    let state = createYard(lineGraph(), seats, { seed: 42 });
    // Falcon walks n5 → n2 and catches the second Fugitive on turn 3.
    for (const target of ['n4', 'n3', 'n2']) {
      state = playTurn(state, { 'agent-1': { mode: 'taxi', to: target } });
    }
    expect(state.captures).toEqual([
      { turn: 3, fugitiveId: 'fugitive-2', agentId: 'agent-1' },
    ]);
    expect(seatOf(state, 'fugitive-1').status).toBe('active');
    expect(state.outcome).toBeNull();
    expect(state.turn).toBe(4);
    // The captured Fugitive no longer acts or logs.
    const rowsTurn4 = state.ticketLog.filter((row) => row.turn === 4);
    expect(rowsTurn4).toEqual([]);
    state = playTurn(state);
    expect(state.ticketLog.filter((row) => row.turn === 4)).toEqual([
      { turn: 4, fugitiveId: 'fugitive-1', mode: 'hold' },
    ]);
  });

  it('extracts the Fugitives when the turn limit is reached', () => {
    let state = lineYard({ turnLimit: 3 });
    for (let turn = 0; turn < 3; turn += 1) state = playTurn(state);
    expect(state.outcome).toEqual({
      result: 'fugitives-extracted',
      reason: 'turn-limit',
      turn: 3,
    });
    expect(state.phase).toBe('yard-end');
    expect(seatOf(state, 'fugitive-1').status).toBe('active');
  });
});
