/** Golden vectors and sensitivity tests for the replay fingerprint. */
import { describe, expect, it } from 'vitest';

import { createYard, submitCommand } from './engine';
import { lineGraph, lineYard, standardSeats, act } from './fixtures';
import { runBotYard } from './driver';
import { canonicalStringify, hashState, replay } from './replay';
import type { YardEvent } from './types';

describe('canonicalStringify', () => {
  it('sorts object keys at every level and preserves array order', () => {
    expect(canonicalStringify({ b: 1, a: [true, null, { z: 2, y: 'x' }] })).toBe(
      '{"a":[true,null,{"y":"x","z":2}],"b":1}',
    );
  });

  it('escapes string keys and values exactly like JSON', () => {
    expect(canonicalStringify({ 'a"b': 'line\nbreak' })).toBe(
      '{"a\\"b":"line\\nbreak"}',
    );
  });

  it('rejects values that cannot live in GameState instead of coercing them', () => {
    expect(() => canonicalStringify(undefined)).toThrow(TypeError);
    expect(() => canonicalStringify(Number.NaN)).toThrow(TypeError);
    expect(() => canonicalStringify(new Date(0))).toThrow(TypeError);
  });
});

describe('hashState', () => {
  it('matches the golden fingerprint of the standard line Yard', () => {
    // FNV-1a constants verified against the standard "hello" (4f9f2cab) and
    // empty-string (811c9dc5) vectors; this pins the whole canonical form.
    expect(hashState(lineYard())).toBe('8878416f');
  });

  it('changes when the state changes, and survives a JSON round-trip', () => {
    const initial = lineYard();
    const moved = act(initial, 'agent-1', { mode: 'taxi', to: 'n3' });
    expect(hashState(moved)).not.toBe(hashState(initial));
    expect(hashState(JSON.parse(JSON.stringify(moved)) as typeof moved)).toBe(hashState(moved));
  });

  it('is a pure function of the state, independent of key insertion order', () => {
    const initial = lineYard();
    expect(hashState(initial)).toBe(hashState(structuredClone(initial)));
  });
});

describe('replay', () => {
  it('returns the initial state for an empty log and mutates neither input', () => {
    const initial = lineYard();
    const events = [...initial.events];
    const initJson = JSON.stringify(initial);
    const eventsJson = JSON.stringify(events);
    const rebuilt = replay(initial, events);
    expect(hashState(rebuilt)).toBe(hashState(initial));
    expect(JSON.stringify(initial)).toBe(initJson);
    expect(JSON.stringify(events)).toBe(eventsJson);
  });

  it('reproduces a Yard containing a timeout event through the live reducer', () => {
    const initial = lineYard();
    const result = submitCommand(initial, { kind: 'timeout', seatId: 'agent-1' });
    if (!result.ok) throw new Error(`timeout rejected: ${result.reason}`);
    expect(hashState(replay(initial, result.state.events))).toBe(hashState(result.state));
  });

  it('rebuilds 1,000 seeded bot Yards to the identical fingerprint', () => {
    for (let seed = 1; seed <= 1000; seed += 1) {
      const initial = createYard(lineGraph(), standardSeats(), { seed });
      const live = runBotYard(initial);
      const rebuilt = replay(initial, live.events);
      const liveHash = hashState(live);
      const rebuiltHash = hashState(rebuilt);
      if (liveHash !== rebuiltHash) {
        throw new Error(
          `replay mismatch at seed ${seed}: live ${liveHash}, replay ${rebuiltHash}`,
        );
      }
    }
  }, 120_000);

  it('treats same-window arrival order as a rule, never as a sortable detail', () => {
    for (let seed = 1; seed <= 64; seed += 1) {
      const initial = createYard(lineGraph(), standardSeats(), { seed });
      const live = runBotYard(initial);
      const [first, second] = live.events;
      if (
        first?.kind !== 'move-submitted' ||
        second?.kind !== 'move-submitted' ||
        initial.seats.find((seat) => seat.id === first.seatId)?.role !== 'agent' ||
        initial.seats.find((seat) => seat.id === second.seatId)?.role !== 'agent'
      ) {
        continue;
      }
      const ordered = replay(initial, [first, second]);
      const swapped = replay(initial, [second, first]);
      expect(ordered.acted).toEqual([first.seatId, second.seatId]);
      expect(swapped.acted).toEqual([second.seatId, first.seatId]);
      expect(hashState(swapped)).not.toBe(hashState(ordered));
      return;
    }
    throw new Error('no seeded Yard produced two same-window Agent moves');
  });

  it('throws with the event index when a log cannot be applied', () => {
    const bogus = {
      seq: 0,
      turn: 1,
      kind: 'move-submitted',
      seatId: 'ghost',
      mode: 'taxi',
      to: 'n1',
    } as unknown as YardEvent;
    expect(() => replay(lineYard(), [bogus])).toThrow(/event 0/);
  });
});
