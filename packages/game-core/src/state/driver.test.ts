/**
 * The bot-advance driver: the local adapter's heartbeat. Bots play through
 * the same command path; the table settles at the next human decision.
 */
import { describe, expect, it } from 'vitest';

import { advanceBots, runBotYard } from './driver';
import { createYard, submitCommand } from './engine';
import { lineGraph, lineYard, standardSeats } from './fixtures';
import type { SeatSetup } from './types';

const practiceSeats: readonly SeatSetup[] = [
  { id: 'fugitive', name: 'Vulture', role: 'fugitive', node: 'n0', controller: 'bot' },
  { id: 'agent-1', name: 'Falcon', role: 'agent', node: 'n4', controller: 'human' },
  { id: 'agent-2', name: 'Harrier', role: 'agent', node: 'n6', controller: 'bot' },
  { id: 'agent-3', name: 'Osprey', role: 'agent', node: 'n8', controller: 'bot' },
  { id: 'agent-4', name: 'Merlin', role: 'agent', node: 'n11', controller: 'bot' },
];

describe('advanceBots', () => {
  it('plays the Agent window and stops at the human Fugitive (Agents-first)', () => {
    const settled = advanceBots(lineYard());
    expect(settled.phase).toBe('fugitive-window');
    expect(settled.turn).toBe(1);
    expect(settled.events).toHaveLength(4);
    expect(settled.events.every((event) => event.turn === 1)).toBe(true);
  });

  it('opens on the human Fugitive immediately in Fugitive-first order', () => {
    const settled = advanceBots(lineYard({ windowOrder: ['fugitive', 'agent'] }));
    expect(settled.phase).toBe('fugitive-window');
    expect(settled.events).toHaveLength(0);
  });

  it('Agent Practice: bot Agents move, then it waits for the human Agent', () => {
    const settled = advanceBots(createYard(lineGraph(), practiceSeats, { seed: 42 }));
    expect(settled.phase).toBe('agent-window');
    expect(settled.acted).toEqual(['agent-2', 'agent-3', 'agent-4']);
    expect(settled.events).toHaveLength(3);
  });

  it('after the human acts, settles to the next human turn', () => {
    let state = advanceBots(lineYard());
    const acted = submitCommand(state, { kind: 'hold', seatId: 'fugitive-1' });
    expect(acted.ok).toBe(true);
    if (!acted.ok) return;
    state = advanceBots(acted.state);
    expect(state.turn).toBe(2);
    expect(state.phase).toBe('fugitive-window');
    // 4 Agents + 1 Fugitive on turn 1, then 4 Agents on turn 2.
    expect(state.events).toHaveLength(9);
    expect(state.ticketLog.map((row) => row.turn)).toEqual([1]);
  });

  it('with all-bot seats plays the whole Yard, identical to runBotYard', () => {
    const seats = standardSeats().map((seat) => ({ ...seat, controller: 'bot' as const }));
    const initial = createYard(lineGraph(), seats, { seed: 42 });
    expect(JSON.stringify(advanceBots(initial))).toBe(JSON.stringify(runBotYard(initial)));
  });

  it('never mutates the state it was given', () => {
    const state = lineYard();
    const snapshot = JSON.stringify(state);
    advanceBots(state);
    expect(JSON.stringify(state)).toBe(snapshot);
  });
});
