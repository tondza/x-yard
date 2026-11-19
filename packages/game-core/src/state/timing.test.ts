/**
 * Window timing primitives: seeded bot arrival delays and the HUD's window
 * status. Pure — no clock, no rngState draws (plan, iteration 4).
 */
import { describe, expect, it } from 'vitest';

import { submitCommand } from './engine';
import { lineYard } from './fixtures';
import {
  PROVISIONAL_BOT_ARRIVAL_MAX_FRACTION,
  PROVISIONAL_BOT_ARRIVAL_MIN_FRACTION,
  PROVISIONAL_WINDOW_SECONDS,
  botArrivalDelayMs,
  windowStatus,
} from './timing';

describe('bot arrival delays', () => {
  it('are deterministic: the same seed, turn and seat always draw the same delay', () => {
    const first = botArrivalDelayMs(42, 3, 'agent-2', 30000);
    for (let run = 0; run < 5; run += 1) {
      expect(botArrivalDelayMs(42, 3, 'agent-2', 30000)).toBe(first);
    }
  });

  it('stay inside the provisional arrival band of the window', () => {
    const windowMs = PROVISIONAL_WINDOW_SECONDS * 1000;
    for (let seed = 1; seed <= 20; seed += 1) {
      for (let turn = 1; turn <= 16; turn += 1) {
        for (const seatId of ['fugitive', 'agent-1', 'agent-2', 'agent-3', 'agent-4']) {
          const delay = botArrivalDelayMs(seed, turn, seatId, windowMs);
          expect(delay, `seed ${seed} turn ${turn} ${seatId}`).toBeGreaterThanOrEqual(
            Math.floor(PROVISIONAL_BOT_ARRIVAL_MIN_FRACTION * windowMs),
          );
          expect(delay, `seed ${seed} turn ${turn} ${seatId}`).toBeLessThanOrEqual(
            Math.ceil(PROVISIONAL_BOT_ARRIVAL_MAX_FRACTION * windowMs),
          );
        }
      }
    }
  });

  it('spread seats and turns across the band rather than stacking them', () => {
    const delays = ['agent-1', 'agent-2', 'agent-3', 'agent-4'].map((seatId) =>
      botArrivalDelayMs(42, 1, seatId, 30000),
    );
    expect(new Set(delays).size).toBeGreaterThan(1);
    expect(botArrivalDelayMs(42, 1, 'agent-1', 30000)).not.toBe(
      botArrivalDelayMs(42, 2, 'agent-1', 30000),
    );
    expect(botArrivalDelayMs(42, 1, 'agent-1', 30000)).not.toBe(
      botArrivalDelayMs(7, 1, 'agent-1', 30000),
    );
  });

  it('scale with the configured window length', () => {
    const short = botArrivalDelayMs(42, 1, 'agent-1', 10000);
    const long = botArrivalDelayMs(42, 1, 'agent-1', 30000);
    expect(long).toBeGreaterThan(short);
  });
});

describe('window status for the HUD', () => {
  it('reports the open faction, acted count and reveal property', () => {
    const state = lineYard();
    expect(windowStatus(state)).toEqual({
      faction: 'agent',
      acted: 0,
      total: 4,
      revealDue: false,
    });
    const acted = submitCommand(state, { kind: 'hold', seatId: 'agent-1' });
    expect(acted.ok).toBe(true);
    if (!acted.ok) return;
    expect(windowStatus(acted.state)).toEqual({
      faction: 'agent',
      acted: 1,
      total: 4,
      revealDue: false,
    });
  });

  it('marks reveal turns and follows the window into the Fugitive faction', () => {
    let state = lineYard({ turnLimit: 5, appearanceTurns: [5] });
    for (const id of ['agent-1', 'agent-2', 'agent-3', 'agent-4']) {
      const acted = submitCommand(state, { kind: 'hold', seatId: id });
      if (!acted.ok) throw new Error(acted.reason);
      state = acted.state;
    }
    expect(windowStatus(state)).toEqual({
      faction: 'fugitive',
      acted: 0,
      total: 1,
      revealDue: false,
    });
    for (let turn = 0; turn < 4; turn += 1) {
      const acted = submitCommand(state, { kind: 'hold', seatId: 'fugitive-1' });
      if (!acted.ok) throw new Error(acted.reason);
      state = acted.state;
      for (const id of ['agent-1', 'agent-2', 'agent-3', 'agent-4']) {
        const next = submitCommand(state, { kind: 'hold', seatId: id });
        if (!next.ok) throw new Error(next.reason);
        state = next.state;
      }
    }
    // Turn 5, Agent window: the reveal is owed this turn.
    expect(state.turn).toBe(5);
    expect(windowStatus(state)?.revealDue).toBe(true);
  });

  it('is null once the Yard is over', () => {
    const state = lineYard({ turnLimit: 1 });
    let next = state;
    for (const id of ['agent-1', 'agent-2', 'agent-3', 'agent-4', 'fugitive-1']) {
      const acted = submitCommand(next, { kind: 'hold', seatId: id });
      if (!acted.ok) throw new Error(acted.reason);
      next = acted.state;
    }
    expect(next.outcome).not.toBeNull();
    expect(windowStatus(next)).toBeNull();
  });
});
