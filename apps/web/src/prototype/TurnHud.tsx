/**
 * The turn-focused HUD for the real-engine path (plan iteration 4, D8–D11).
 *
 * Three pieces, all pure views over the engine state:
 *  - TurnStrip: turn number, window faction, countdown, acted count, and the
 *    turn's properties (REVEAL badge on appearance turns).
 *  - RevealTracker: how many turns since the last Appearance and until the
 *    next — the deduction clock the director asked to foreground.
 *  - TurnLog: one summary row per turn (faction identity, reveal marker,
 *    auto-move tag), with the per-move detail behind an expand control
 *    (D10: the ticket trail stays available for Agent Practice).
 *
 * @module apps/web/prototype/TurnHud
 */
import { windowStatus } from '@x-yard/game-core';
import type { GameState, LoggedTransport, PrototypeLogEntry, PrototypeState } from '@x-yard/game-core';
import type { NodeId } from '@x-yard/map-generator';

import { MOVE_STYLE } from './motion';

function formatCountdown(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function TurnStrip({
  yard,
  remainingMs,
  windowMs,
}: {
  readonly yard: GameState;
  readonly remainingMs: number;
  readonly windowMs: number;
}): React.JSX.Element | null {
  const status = windowStatus(yard);
  if (status === null) return null;
  const fraction = Math.max(0, Math.min(1, remainingMs / windowMs));
  const urgent = remainingMs <= 5000;
  return (
    <section className={`side-section turn-strip faction-${status.faction}`}>
      <div className="turn-strip-top">
        <span className="turn-nr">
          TURN {yard.turn}
          <small>/{yard.turnLimit}</small>
        </span>
        <span className="window-faction">
          {status.faction === 'agent' ? 'AGENT WINDOW' : 'FUGITIVE WINDOW'}
        </span>
        {status.revealDue && <span className="reveal-badge">REVEAL</span>}
      </div>
      <div className="turn-strip-bottom">
        <span className={`countdown${urgent ? ' urgent' : ''}`} aria-label="Window time remaining">
          {formatCountdown(remainingMs)}
        </span>
        <span className="window-progress" aria-hidden="true">
          <span className="window-progress-fill" style={{ width: `${fraction * 100}%` }} />
        </span>
        <span className="acted-count">
          {status.acted}/{status.total} moved
        </span>
      </div>
    </section>
  );
}

export function RevealTracker({ yard }: { readonly yard: GameState }): React.JSX.Element {
  const fired = [...new Set(yard.appearances.map((record) => record.turn))].sort((a, b) => a - b);
  const last = fired.at(-1);
  const next = yard.appearanceTurns.find((turn) => !fired.includes(turn));
  const ago = last === undefined ? null : yard.turn - last;
  const until = next === undefined ? null : next - yard.turn;
  return (
    <section className="side-section reveal-tracker">
      <span className="tracker-item">
        {last === undefined ? (
          <>no reveal yet</>
        ) : (
          <>
            last reveal <b>T{last}</b> · {ago === 0 ? 'this turn' : `${ago} ago`}
          </>
        )}
      </span>
      <span className="tracker-item">
        {next === undefined ? (
          <>all reveals done</>
        ) : (
          <>
            next <b>T{next}</b> · {until === 0 ? 'THIS TURN' : `in ${until}`}
          </>
        )}
      </span>
    </section>
  );
}

function moveText(entry: PrototypeLogEntry, view: PrototypeState): string {
  if (entry.kind === 'appearance') return `VULTURE APPEARANCE · ${entry.node ?? '?'}`;
  if (entry.kind === 'result') return 'YARD OVER';
  const seat = view.seats.find((candidate) => candidate.id === entry.seatId);
  const name = seat?.name ?? entry.seatId ?? 'YARD';
  return `${name.toUpperCase()} · ${entry.mode.toUpperCase()}`;
}

/**
 * The Fugitive's public ticket mode for a turn (D10 refined): always on the
 * turn row, nothing when the Fugitive held. Agent modes are deliberately
 * absent — movement is conveyed by the animated paths instead (D12).
 */
function fugitiveModeChip(yard: GameState, turn: number): React.JSX.Element | null {
  const rows = yard.ticketLog.filter((row) => row.turn === turn && row.mode !== 'hold');
  if (rows.length === 0) return null;
  return (
    <>
      {rows.map((row) => {
        const mode = row.mode as LoggedTransport;
        const style = mode === 'unknown' || mode === 'hold' ? undefined : MOVE_STYLE[mode];
        return (
          <span
            key={row.fugitiveId}
            className="fugitive-mode"
            style={{ color: style?.colour ?? '#6d5b3d' }}
            title={`Fugitive ticket: ${style?.label ?? 'unknown'}`}
          >
            {(style?.label ?? 'Unknown').toUpperCase()}
          </span>
        );
      })}
    </>
  );
}

export function TurnLog({
  yard,
  view,
  expanded,
  onToggleExpanded,
  onFocusNode,
}: {
  readonly yard: GameState;
  readonly view: PrototypeState;
  readonly expanded: boolean;
  readonly onToggleExpanded: () => void;
  readonly onFocusNode: (node: NodeId) => void;
}): React.JSX.Element {
  const turns: number[] = [];
  for (let turn = yard.turn; turn >= 1; turn -= 1) turns.push(turn);
  const status = windowStatus(yard);
  return (
    <section className="side-section">
      <div className="side-heading">
        <span>Turn log</span>
        <button type="button" className="log-expand" onClick={onToggleExpanded}>
          {expanded ? 'hide details' : 'details'}
        </button>
      </div>
      <div className="log-list turn-log">
        {turns.map((turn) => {
          const reveal = yard.appearances.find((record) => record.turn === turn);
          const auto = yard.events.some((event) => event.turn === turn && event.kind === 'command-timed-out');
          const current = turn === yard.turn && yard.outcome === null;
          // Expanded detail keeps the public reveals and the result only;
          // the Fugitive's mode is already on the row, agent moves are shown
          // by the animated paths (D10 refined / D12).
          const rows = expanded
            ? view.log.filter(
                (entry) => entry.turn === turn && (entry.kind === 'appearance' || entry.kind === 'result'),
              )
            : [];
          return (
            <div key={turn} className={`turn-row${current ? ' current' : ''}`}>
              <button
                type="button"
                className="turn-row-main"
                onClick={() => {
                  if (reveal !== undefined) onFocusNode(reveal.node);
                }}
                title={reveal !== undefined ? `Centre the reveal at ${reveal.node}` : `Turn ${turn}`}
              >
                <span className="turn-row-nr">T{turn}</span>
                <span
                  className={`faction-chip agent${current && status?.faction === 'agent' ? ' open' : ''}`}
                >
                  A
                </span>
                <span
                  className={`faction-chip fugitive${current && status?.faction === 'fugitive' ? ' open' : ''}`}
                >
                  F
                </span>
                {fugitiveModeChip(yard, turn)}
                {reveal !== undefined && (
                  <span className="reveal-star" title={`Reveal at ${reveal.node}`}>
                    ★
                  </span>
                )}
                {current && status?.revealDue && reveal === undefined && (
                  <span className="reveal-star due" title="Reveal owed this turn">
                    ☆
                  </span>
                )}
                {auto && <span className="auto-tag">auto</span>}
                {current && status !== null && (
                  <span className="turn-row-live">
                    {status.acted}/{status.total}
                  </span>
                )}
              </button>
              {expanded && rows.length > 0 && (
                <div className="turn-moves">
                  {rows.map((entry, index) => (
                    <button
                      type="button"
                      key={`${turn}-${index}`}
                      className={`turn-move kind-${entry.kind}`}
                      onClick={() => {
                        if (entry.node !== null) onFocusNode(entry.node);
                      }}
                    >
                      {moveText(entry, view)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
