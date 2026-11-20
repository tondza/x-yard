/**
 * Canonical state hashing — the fingerprint half of the replay oracle.
 *
 * `GameState` is a JSON-safe value (no `Map`/`Set`/`Date`/class/function/
 * `undefined`), so it has exactly one canonical JSON form once object keys are
 * sorted. `hashState` digests that form with FNV-1a: a short, stable,
 * dependency-free fingerprint for equality checks and golden vectors — not a
 * cryptographic signature. The digest is deliberately over the canonical form,
 * not `JSON.stringify`, so key insertion order can never change a hash.
 *
 * @module @x-yard/game-core/state/replay
 */
import { applyEvent } from './engine';
import type { GameState, YardEvent } from './types';

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/**
 * JSON with object keys sorted at every level; arrays keep their order.
 * Values that cannot appear in `GameState` are rejected rather than silently
 * coerced: a hash that maps `undefined` and `null` to the same string would
 * make the oracle blind to an invalid state.
 */
export function canonicalStringify(value: unknown): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new TypeError('cannot canonicalize a non-finite number');
    }
    return JSON.stringify(value) as string;
  }
  if (typeof value === 'string' || typeof value === 'boolean' || value === null) {
    return JSON.stringify(value) as string;
  }
  if (typeof value !== 'object') {
    throw new TypeError(`cannot canonicalize ${typeof value}`);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const prototype = Object.getPrototypeOf(value) as object | null;
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError('cannot canonicalize a non-plain object');
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${canonicalStringify(record[key])}`)
    .join(',')}}`;
}

/**
 * Rebuild a Yard by folding its recorded events through the live reducer.
 *
 * The array order is the contract (0012): events are never sorted and their
 * stored `seq`/`turn` values are not trusted — `applyEvent` restamps both from
 * the state it is given, exactly as it does during live play. An event that
 * cannot be applied is a programming error, so it throws with its array index
 * for diagnosis instead of being skipped.
 */
export function replay(init: GameState, events: readonly YardEvent[]): GameState {
  let state = init;
  for (let index = 0; index < events.length; index += 1) {
    const event = events[index] as YardEvent;
    try {
      state = applyEvent(state, event);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(
        `replay failed at event ${index} (recorded seq ${event.seq}, turn ${event.turn}): ${detail}`,
      );
    }
  }
  return state;
}

/** Stable 8-hex-digit fingerprint of a state's canonical form. */
export function hashState(state: GameState): string {
  const text = canonicalStringify(state);
  let hash = FNV_OFFSET_BASIS;
  // UTF-16 code units keep the digest identical in every JS runtime.
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ (text.charCodeAt(index) & 0xffff), FNV_PRIME) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
