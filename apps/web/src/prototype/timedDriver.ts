/**
 * The real-time window driver (plan iteration 4, D8/D9).
 *
 * Owns the clock the engine must never own: each open window gets a deadline
 * (configurable, default 30 s) and every bot seat a seeded arrival delay
 * inside it. Expiry submits `timeout` commands for the seats still pending;
 * early close needs no timer at all — the engine closes the window when the
 * last seat acts, and the driver simply schedules the next one.
 *
 * Wall clock decides *when*, never *what*: bot delays come from the pure
 * `botArrivalDelayMs`, so the same seed reproduces the same arrival order.
 *
 * @module apps/web/prototype/timedDriver
 */
import { botArrivalDelayMs } from '@x-yard/game-core';
import type { Role, YardCommand } from '@x-yard/game-core';

import type { EngineTable, TableResult } from './engineTable';

export class TimedDriver {
  private timers: number[] = [];
  private windowKey = '';
  private disposed = false;
  private deadline: number | null = null;

  constructor(
    private readonly table: EngineTable,
    readonly windowMs: number,
    private readonly onUpdate: () => void,
  ) {}

  /** Schedule the yard's current window and paint. */
  start(): void {
    this.scheduleWindow();
    this.onUpdate();
  }

  /** A fresh yard, then schedule its first window. */
  reset(): void {
    this.table.create();
    this.scheduleWindow();
    this.onUpdate();
  }

  dispose(): void {
    this.disposed = true;
    this.clearTimers();
    this.deadline = null;
  }

  /** Wall-clock deadline of the open window, for the HUD countdown. */
  getDeadline(): number | null {
    return this.deadline;
  }

  /** A human command interjects into the open window. */
  act(command: YardCommand): TableResult {
    const result = this.table.submitHuman(command);
    if (result.ok) this.afterChange();
    return result;
  }

  private clearTimers(): void {
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers = [];
  }

  private factionOf(yard: ReturnType<EngineTable['yard']>): Role {
    return yard.phase === 'agent-window' ? 'agent' : 'fugitive';
  }

  private scheduleWindow(): void {
    this.clearTimers();
    const yard = this.table.yard();
    if (yard.outcome !== null) {
      this.windowKey = '';
      this.deadline = null;
      return;
    }
    this.windowKey = `${yard.turn}:${yard.phase}`;
    this.deadline = Date.now() + this.windowMs;
    const faction = this.factionOf(yard);
    for (const seat of yard.seats) {
      if (
        seat.role !== faction ||
        seat.status !== 'active' ||
        seat.controller !== 'bot' ||
        yard.acted.includes(seat.id)
      ) {
        continue;
      }
      const delay = botArrivalDelayMs(yard.seed, yard.turn, seat.id, this.windowMs);
      const key = this.windowKey;
      this.timers.push(
        window.setTimeout(() => {
          if (this.disposed || key !== this.windowKey) return;
          this.table.submitBot(seat.id);
          this.afterChange();
        }, delay),
      );
    }
    const key = this.windowKey;
    this.timers.push(
      window.setTimeout(() => {
        if (this.disposed || key !== this.windowKey) return;
        this.expireWindow(key);
      }, this.windowMs),
    );
  }

  /** Expiry: auto-move every seat still pending in this window (R20/D11). */
  private expireWindow(key: string): void {
    for (;;) {
      const yard = this.table.yard();
      if (`${yard.turn}:${yard.phase}` !== key || yard.outcome !== null) break;
      const faction = this.factionOf(yard);
      const pending = yard.seats.find(
        (seat) =>
          seat.role === faction && seat.status === 'active' && !yard.acted.includes(seat.id),
      );
      if (pending === undefined) break;
      this.table.submitTimeout(pending.id);
    }
    this.afterChange();
  }

  private afterChange(): void {
    const yard = this.table.yard();
    const key = yard.outcome !== null ? '' : `${yard.turn}:${yard.phase}`;
    if (key !== this.windowKey) this.scheduleWindow();
    this.onUpdate();
  }
}
