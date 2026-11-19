/**
 * The concurrent-window turn machine (decision 0012, plan iteration 1).
 * Test names state the rule; rejections are asserted as values, not throws.
 */
import { describe, expect, it } from 'vitest';

import { createYard, submitCommand } from './engine';
import { act, lineGraph, lineYard, playTurn, standardSeats, timeOut } from './fixtures';
import type { GameState, Seat } from './types';

function seatOf(state: GameState, id: string): Seat {
  const seat = state.seats.find((candidate) => candidate.id === id);
  if (seat === undefined) throw new Error(`fixture has no seat ${id}`);
  return seat;
}

describe('Yard creation', () => {
  it('opens the Agent window first, the order decision 0012 rules', () => {
    const state = lineYard();
    expect(state.phase).toBe('agent-window');
    expect(state.windowOrder).toEqual(['agent', 'fugitive']);
    expect(state.turn).toBe(1);
    expect(state.turnLimit).toBe(16);
    expect(state.appearanceTurns).toEqual([5, 10, 15]);
    expect(state.outcome).toBeNull();
  });

  it('honours a Fugitive-first window order so the director can playtest both (plan D1)', () => {
    const state = lineYard({ windowOrder: ['fugitive', 'agent'] });
    expect(state.phase).toBe('fugitive-window');
  });

  it('rejects a window order that is not two distinct roles', () => {
    expect(() => lineYard({ windowOrder: ['agent', 'agent'] })).toThrow(/two distinct roles/);
  });

  it('clips the default appearances to a shorter Yard and accepts an explicit schedule', () => {
    expect(lineYard({ turnLimit: 8 }).appearanceTurns).toEqual([5]);
    expect(lineYard({ turnLimit: 8, appearanceTurns: [2, 4, 4] }).appearanceTurns).toEqual([2, 4]);
  });

  it('refuses starts closer than the ratified 3 edges (R15, all-pairs until D5 is ruled)', () => {
    const seats = standardSeats().map((seat) =>
      seat.id === 'agent-1' ? { ...seat, node: 'n2' } : seat,
    );
    expect(() => createYard(lineGraph(), seats, { seed: 42 })).toThrow(/R15/);
  });

  it('refuses duplicate seat ids, unknown start nodes, and a Yard without Fugitives', () => {
    const seats = standardSeats();
    const duplicated = [...seats, { ...seats[0]!, id: seats[1]!.id }];
    expect(() => createYard(lineGraph(), duplicated, { seed: 42 })).toThrow(/duplicate seat/);
    const unknown = seats.map((seat) => (seat.id === 'agent-1' ? { ...seat, node: 'n99' } : seat));
    expect(() => createYard(lineGraph(), unknown, { seed: 42 })).toThrow(/unknown start node/);
    const noFugitive = seats.filter((seat) => seat.role !== 'fugitive');
    expect(() => createYard(lineGraph(), noFugitive, { seed: 42 })).toThrow(/Fugitives/);
  });
});

describe('window mechanics', () => {
  it('rejects a Fugitive command while the Agent window is open', () => {
    const result = submitCommand(lineYard(), {
      kind: 'move',
      seatId: 'fugitive-1',
      mode: 'taxi',
      to: 'n1',
    });
    expect(result).toEqual({ ok: false, reason: 'not-your-window' });
  });

  it('rejects a second action by the same seat in one window', () => {
    const state = act(lineYard(), 'agent-1', { mode: 'taxi', to: 'n3' });
    const result = submitCommand(state, { kind: 'hold', seatId: 'agent-1' });
    expect(result).toEqual({ ok: false, reason: 'already-acted' });
  });

  it('rejects an unknown seat as a value, not a throw', () => {
    expect(submitCommand(lineYard(), { kind: 'hold', seatId: 'nobody' })).toEqual({
      ok: false,
      reason: 'no-such-seat',
    });
  });

  it('separates illegal moves from unaffordable ones in the rejection reason', () => {
    const state = lineYard();
    expect(
      submitCommand(state, { kind: 'move', seatId: 'agent-1', mode: 'taxi', to: 'n9' }),
    ).toEqual({ ok: false, reason: 'illegal-move' });
    const broke = lineYard({
      agentTickets: { taxi: 0, bus: 0, underground: 0, special: 0 },
      agentFootSteps: 0,
    });
    expect(
      submitCommand(broke, { kind: 'move', seatId: 'agent-1', mode: 'taxi', to: 'n3' }),
    ).toEqual({ ok: false, reason: 'no-ticket' });
    expect(
      submitCommand(broke, { kind: 'move', seatId: 'agent-1', mode: 'foot', to: 'n3' }),
    ).toEqual({ ok: false, reason: 'no-foot-steps' });
  });

  it('closes the Agent window early once every Agent has acted — no timer involved (D7)', () => {
    let state = lineYard();
    for (const id of ['agent-1', 'agent-2', 'agent-3', 'agent-4']) state = act(state, id);
    expect(state.phase).toBe('fugitive-window');
    expect(state.acted).toEqual([]);
    expect(state.turn).toBe(1);
  });

  it('answers a timeout with a pure auto-move and records it as a CommandTimedOut event', () => {
    const result = submitCommand(lineYard(), { kind: 'timeout', seatId: 'agent-1' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.event.kind).toBe('command-timed-out');
    if (result.event.kind !== 'command-timed-out') return;
    // First legal move in deterministic order: taxi to the lower neighbour.
    expect(result.event.move).toEqual({ mode: 'taxi', to: 'n3' });
    expect(seatOf(result.state, 'agent-1').node).toBe('n3');
    expect(result.state.events).toHaveLength(1);
  });

  it('forces a hold when a timed-out seat has no legal move at all', () => {
    const broke = lineYard({
      agentTickets: { taxi: 0, bus: 0, underground: 0, special: 0 },
      agentFootSteps: 0,
    });
    const result = submitCommand(broke, { kind: 'timeout', seatId: 'agent-1' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.event.kind).toBe('command-timed-out');
    if (result.event.kind !== 'command-timed-out') return;
    expect(result.event.move).toBeNull();
    expect(seatOf(result.state, 'agent-1').node).toBe('n4');
  });

  it('advances to turn 2 after both windows close, resetting acted', () => {
    const state = playTurn(lineYard());
    expect(state.turn).toBe(2);
    expect(state.phase).toBe('agent-window');
    expect(state.acted).toEqual([]);
    expect(state.events).toHaveLength(5);
  });

  it('records arrival order in the event log — the same moves in another order are another Yard (0012)', () => {
    const forward = act(act(lineYard(), 'agent-1', { mode: 'taxi', to: 'n3' }), 'agent-2', {
      mode: 'taxi',
      to: 'n5',
    });
    const reversed = act(act(lineYard(), 'agent-2', { mode: 'taxi', to: 'n5' }), 'agent-1', {
      mode: 'taxi',
      to: 'n3',
    });
    expect(forward.events.map((event) => event.seatId)).toEqual(['agent-1', 'agent-2']);
    expect(reversed.events.map((event) => event.seatId)).toEqual(['agent-2', 'agent-1']);
    expect(forward.events.map((event) => event.seq)).toEqual([0, 1]);
    expect(JSON.stringify(forward)).not.toBe(JSON.stringify(reversed));
  });

  it('lets a human take over a bot seat mid-window without touching position or purse (E8)', () => {
    const state = act(lineYard(), 'agent-1', { mode: 'taxi', to: 'n3' });
    const result = submitCommand(state, {
      kind: 'set-controller',
      seatId: 'agent-2',
      controller: 'human',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const seat = seatOf(result.state, 'agent-2');
    expect(seat.controller).toBe('human');
    expect(seat.node).toBe('n6');
    expect(seat.tickets).toEqual(seatOf(state, 'agent-2').tickets);
    expect(result.state.phase).toBe('agent-window');
  });

  it('keeps exactly one public log row per living Fugitive per turn (E3)', () => {
    let state = lineYard();
    for (let turn = 0; turn < 3; turn += 1) state = playTurn(state);
    expect(state.ticketLog).toHaveLength(3);
    expect(state.ticketLog.map((row) => row.turn)).toEqual([1, 2, 3]);
    expect(state.ticketLog.every((row) => row.fugitiveId === 'fugitive-1')).toBe(true);
    expect(state.ticketLog.every((row) => row.mode === 'hold')).toBe(true);
  });

  it('spends a ticket for a paid move and a step for a foot move, never both', () => {
    const state = lineYard({ windowOrder: ['fugitive', 'agent'] });
    let moved = act(state, 'fugitive-1', { mode: 'taxi', to: 'n1' });
    // Close the Agent window so turn 2 opens the Fugitive window again.
    for (const id of ['agent-1', 'agent-2', 'agent-3', 'agent-4']) moved = act(moved, id);
    expect(moved.turn).toBe(2);
    expect(seatOf(moved, 'fugitive-1').tickets.taxi).toBe(7);
    expect(seatOf(moved, 'fugitive-1').footSteps).toBe(8);
    const walked = act(moved, 'fugitive-1', { mode: 'foot', to: 'n2' });
    expect(seatOf(walked, 'fugitive-1').tickets.taxi).toBe(7);
    expect(seatOf(walked, 'fugitive-1').footSteps).toBe(7);
    expect(walked.ticketLog.map((row) => row.mode)).toEqual(['taxi', 'foot']);
  });

  it('rejects every command once the Yard is over', () => {
    let state = lineYard({ turnLimit: 1 });
    state = playTurn(state);
    expect(state.outcome).not.toBeNull();
    expect(submitCommand(state, { kind: 'hold', seatId: 'agent-1' })).toEqual({
      ok: false,
      reason: 'yard-over',
    });
  });

  it('never mutates the state it was given', () => {
    const state = lineYard();
    const snapshot = JSON.stringify(state);
    act(state, 'agent-1', { mode: 'taxi', to: 'n3' });
    timeOut(state, 'agent-2');
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it('runs a 4-Fugitive + 16-Agent Yard headless to the turn limit', () => {
    const seats = [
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
    let state = createYard(lineGraph(40), seats, { seed: 7 });
    expect(state.seats).toHaveLength(20);
    while (state.outcome === null) state = playTurn(state);
    expect(state.outcome).toEqual({
      result: 'fugitives-extracted',
      reason: 'turn-limit',
      turn: 16,
    });
    // One row per living Fugitive per turn: 4 × 16, and 4 reveals × 3 turns.
    expect(state.ticketLog).toHaveLength(64);
    expect(state.appearances).toHaveLength(12);
    expect(state.events).toHaveLength(20 * 16);
  });
});
