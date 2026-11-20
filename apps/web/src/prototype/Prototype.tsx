import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  applyFugitiveCommand,
  chooseFugitiveCommand,
  createPrototypeGame,
  legalMoves,
  recentLog,
  resolveAgentPhase,
  revealAppearance,
} from '@x-yard/game-core';
import type {
  GameState,
  MobilityOption,
  PrototypeAgentMove,
  PrototypeAgentOrders,
  PrototypeCommand,
  PrototypeJobPickup,
  PrototypeLogEntry,
  PrototypeMoveOption,
  PrototypeSeat,
  PrototypeSetup,
  PrototypeState,
  YardCommand,
} from '@x-yard/game-core';
import type { GeneratedMap, NodeId } from '@x-yard/map-generator';

import { DemoSetup } from './DemoSetup';
import { createEngineTable } from './engineTable';
import { MapStage } from './MapStage';
import { SmugglingJobs } from './SmugglingJobs';
import { RevealTracker, TurnLog, TurnStrip } from './TurnHud';
import { TimedDriver } from './timedDriver';
import {
  defaultDemoConfig,
  loadDemoMap,
  mapLabelFor,
  setupFromConfig,
  type DemoConfig,
  type EngineWindowOrder,
  type PlaySide,
} from './demo';
import { DEFAULT_SKIN, SKIN_OPTIONS, isSkinId, type SkinId } from './skins';
import {
  HOLD_PAUSE_MS,
  MOVE_STYLE,
  REVEAL_HOLD_MS,
  STEP_GAP_MS,
  STEP_LEAD_MS,
  buildAgentSteps,
  buildFugitiveStep,
  stepTrail,
  type MoveStep,
  type PhaseBanner,
  type Trail,
} from './motion';
import './prototype.css';

const HUMAN_AGENT_ID = 'agent-1';
const BOT_MOVE_PAUSE_MS = 650;

const MODES: readonly { readonly mode: MobilityOption; readonly label: string }[] = [
  { mode: 'taxi', label: 'Taxi' },
  { mode: 'bus', label: 'Bus' },
  { mode: 'underground', label: 'Metro' },
  { mode: 'special', label: 'Special' },
  { mode: 'foot', label: 'Foot' },
];

/**
 * Developer skin preference: URL first (shareable), then localStorage, then the
 * original basic city. Never read by game logic.
 */
function initialSkin(): SkinId {
  const fromUrl = new URLSearchParams(window.location.search).get('skin');
  if (isSkinId(fromUrl)) return fromUrl;
  try {
    const stored = window.localStorage.getItem('xyard.skin');
    if (isSkinId(stored)) return stored;
  } catch {
    // A blocked storage API must not stop the prototype from starting.
  }
  return DEFAULT_SKIN;
}

function nodeMap(state: PrototypeState): Readonly<Record<string, NodeId>> {
  const nodes: Record<string, NodeId> = {};
  for (const seat of state.seats) nodes[seat.id] = seat.node;
  return nodes;
}

function countFor(seat: PrototypeSeat | undefined, mode: MobilityOption): number {
  if (seat === undefined) return 0;
  if (mode === 'foot') return seat.footSteps;
  return seat.tickets[mode];
}

function logRow(entry: PrototypeLogEntry): string {
  if (entry.kind === 'appearance') return `T${entry.turn} · VULTURE APPEARANCE · ${entry.node ?? '?'}`;
  if (entry.kind === 'pickup') return `T${entry.turn} · VULTURE · PICKUP · ${entry.node ?? '?'}`;
  if (entry.kind === 'result') return `T${entry.turn} · YARD OVER`;
  return `T${entry.turn} · VULTURE · ${entry.mode.toUpperCase()}`;
}

/** Landmarks are the public places where jobs may be collected. */
function jobPickupsForMap(map: GeneratedMap): readonly PrototypeJobPickup[] {
  const pickups: PrototypeJobPickup[] = [];
  const seen = new Set<string>();
  for (const landmark of map.city.landmarks) {
    let nearest = map.graph.nodes[0];
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const node of map.graph.nodes) {
      const distance = Math.hypot(node.x - landmark.at.x, node.y - landmark.at.y);
      if (
        distance < nearestDistance ||
        (distance === nearestDistance && nearest !== undefined && node.id.localeCompare(nearest.id) < 0)
      ) {
        nearest = node;
        nearestDistance = distance;
      }
    }
    if (nearest === undefined || seen.has(nearest.id)) continue;
    seen.add(nearest.id);
    pickups.push({ node: nearest.id, label: landmark.label });
  }
  return pickups;
}

interface PrototypeGameProps {
  readonly map: GeneratedMap;
  readonly mapLabel: string;
  readonly setup: PrototypeSetup;
  readonly side: PlaySide;
  readonly engine: boolean;
  readonly windowOrder: EngineWindowOrder;
  readonly windowSeconds: number;
  readonly skin: SkinId;
  readonly onSkinChange: (skin: SkinId) => void;
  readonly onSetup: () => void;
}

/** The playable table, with sequential playback and a camera. */
function PrototypeGame({
  map,
  mapLabel,
  setup,
  side: initialSide,
  engine,
  windowOrder,
  windowSeconds,
  skin,
  onSkinChange,
  onSetup,
}: PrototypeGameProps): React.JSX.Element {
  const MAP = map;
  const side = initialSide;
  const jobPickups = useMemo(() => jobPickupsForMap(MAP), [MAP]);
  // The real-engine table (dev toggle). Its identity must stay stable across
  // re-renders — recreating it would reset the Yard — so `setup` is memoised
  // by the wrapper.
  const table = useMemo(
    () => (engine ? createEngineTable(MAP, setup, side, windowOrder) : null),
    [MAP, setup, side, engine, windowOrder],
  );
  const createGame = useCallback(
    (): PrototypeState =>
      engine && table !== null
        ? table.create()
        : createPrototypeGame(MAP.graph, MAP.starts, MAP.seed, { ...setup, jobPickups }),
    [MAP, setup, jobPickups, engine, table],
  );
  const [game, setGame] = useState<PrototypeState>(createGame);
  const [awaitingAgent, setAwaitingAgent] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [selectedMode, setSelectedMode] = useState<MobilityOption>('taxi');
  const [pending, setPending] = useState(false);
  const [banner, setBanner] = useState<PhaseBanner | null>(null);
  const [activeStep, setActiveStep] = useState<MoveStep | null>(null);
  const [trails, setTrails] = useState<readonly Trail[]>([]);
  const [seatNodes, setSeatNodes] = useState<Readonly<Record<string, NodeId>>>({});
  const [appearanceNode, setAppearanceNode] = useState<NodeId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [selectedStation, setSelectedStation] = useState<NodeId | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ readonly node: NodeId; readonly nonce: number } | null>(null);

  const runIdRef = useRef(0);
  const busyRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const finalRef = useRef<PrototypeState | null>(null);
  const allStepsRef = useRef<readonly MoveStep[]>([]);

  const humanSeatId = side === 'agent' ? HUMAN_AGENT_ID : 'fugitive';
  const humanSeat = game.seats.find((seat) => seat.id === humanSeatId);
  const moveSource = humanSeat?.node ?? game.lastKnown;
  // On the engine path the open window and the acted list are the truth:
  // the human may act only while their faction's window is open and they
  // have not acted yet. Bots trickle in on the driver's seeded schedule.
  const engineYard = engine && table !== null ? table.yard() : null;
  const humanActed = engineYard !== null && engineYard.acted.includes(humanSeatId);
  const canAct =
    side === 'fugitive'
      ? game.phase === 'fugitive' && !humanActed
      : side === 'agent' && game.phase === 'agents' && (engine ? !humanActed : awaitingAgent);

  // The map must not advertise the next move while a turn is being revealed.
  const legal = useMemo(
    () =>
      pending || game.result !== null || !canAct
        ? []
        : engine && table !== null
          ? table.legal(humanSeatId)
          : legalMoves(MAP.graph, game, humanSeatId),
    [canAct, game, humanSeatId, pending, engine, table],
  );
  const byMode = useMemo(() => {
    const map = new Map<MobilityOption, readonly PrototypeMoveOption[]>();
    for (const option of legal) {
      const current = map.get(option.mode) ?? [];
      map.set(option.mode, [...current, option]);
    }
    return map;
  }, [legal]);

  const displaySeats = useMemo<readonly PrototypeSeat[]>(
    () =>
      game.seats.map((seat) => {
        const override = seatNodes[seat.id];
        return override === undefined ? seat : { ...seat, node: override };
      }),
    [game.seats, seatNodes],
  );

  const clearTimer = useCallback((): void => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      clearTimer();
    };
  }, [clearTimer]);

  useEffect(() => {
    if (pending || game.result !== null || legal.length === 0) return;
    if (legal.some((option) => option.mode === selectedMode)) return;
    const first = legal[0]?.mode;
    if (first !== undefined) setSelectedMode(first);
  }, [game.result, legal, pending, selectedMode]);

  const alive = (runId: number): boolean => runIdRef.current === runId;

  const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      const id = window.setTimeout(() => {
        // A skipped timeline and the next turn can overlap; only the timer that
        // is still current may clear the slot.
        if (timerRef.current === id) timerRef.current = null;
        resolve();
      }, ms);
      timerRef.current = id;
    });

  const commitStep = useCallback((step: MoveStep): void => {
    setSeatNodes((previous) => ({ ...previous, [step.seatId]: step.to }));
  }, []);

  /**
   * Engine-path presentation (batch-05, D12): arrivals animate. The engine
   * state is already final; a presentation queue serializes the movers,
   * each token travels its route (`AnimatedToken`), and the displayed
   * position commits when the animation lands. Rules, windows and the
   * countdown never wait for an animation. The hidden bot Fugitive (Agent
   * Practice) animates nothing.
   */
  const driverRef = useRef<TimedDriver | null>(null);
  const lastSeqRef = useRef(0);
  const yardPosRef = useRef<Readonly<Record<string, NodeId>>>({});
  const displayPosRef = useRef<Readonly<Record<string, NodeId>>>({});
  const pendingSeatsRef = useRef<Set<string>>(new Set());
  const animQueueRef = useRef<{ readonly step: MoveStep; readonly turn: number }[]>([]);
  const animPlayingRef = useRef(false);
  const animTimerRef = useRef<number | null>(null);
  const lastAnimatedTurnRef = useRef(1);
  const enqueuedSeqsRef = useRef<Set<number>>(new Set());
  const lastWindowRef = useRef<string | null>(null);
  const lastAppearanceCountRef = useRef(0);
  const [logExpanded, setLogExpanded] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const clearAnimation = useCallback((): void => {
    if (animTimerRef.current !== null) {
      window.clearTimeout(animTimerRef.current);
      animTimerRef.current = null;
    }
    animQueueRef.current = [];
    pendingSeatsRef.current.clear();
    enqueuedSeqsRef.current.clear();
    animPlayingRef.current = false;
    setActiveStep(null);
    setBanner(null);
  }, []);

  /** Play the next queued arrival; commit its position and trail on landing. */
  const playNext = (): void => {
    if (animPlayingRef.current) return;
    const item = animQueueRef.current.shift();
    if (item === undefined) return;
    animPlayingRef.current = true;
    setActiveStep(item.step);
    setBanner(
      item.step.role === 'fugitive'
        ? { kind: 'fugitive', step: item.step }
        : { kind: 'agents', step: item.step, index: 0, total: 1 },
    );
    animTimerRef.current = window.setTimeout(() => {
      animTimerRef.current = null;
      pendingSeatsRef.current.delete(item.step.seatId);
      displayPosRef.current = { ...displayPosRef.current, [item.step.seatId]: item.step.to };
      setSeatNodes({ ...displayPosRef.current });
      if (item.turn !== lastAnimatedTurnRef.current) {
        lastAnimatedTurnRef.current = item.turn;
        setTrails([stepTrail(item.step)]);
      } else {
        setTrails((previous) => [...previous, stepTrail(item.step)]);
      }
      setActiveStep(null);
      setBanner(null);
      animPlayingRef.current = false;
      playNext();
    }, STEP_LEAD_MS + item.step.duration + STEP_GAP_MS);
  };

  const syncFromDriver = useCallback((): void => {
    if (table === null) return;
    const yard = table.yard();
    const view = table.view();
    setGame(view);
    setPending(false);
    setAppearanceNode(null);
    let revealNode: NodeId | null = null;

    const fresh = yard.events.slice(lastSeqRef.current);
    lastSeqRef.current = yard.events.length;
    for (const event of fresh) {
      let option: { mode: PrototypeMoveOption['mode']; to: NodeId } | null = null;
      if (event.kind === 'move-submitted') option = { mode: event.mode, to: event.to };
      else if (event.kind === 'command-timed-out') option = event.move;
      if (option === null) continue;
      const from = yardPosRef.current[event.seatId] ?? option.to;
      yardPosRef.current = { ...yardPosRef.current, [event.seatId]: option.to };
      const seat = yard.seats.find((candidate) => candidate.id === event.seatId);
      const isFugitive = seat?.role === 'fugitive';
      // The hidden bot Fugitive leaves no public trace at all.
      if (isFugitive && side === 'agent') continue;
      // The human's own move was queued by applyCommand with display positions.
      if (enqueuedSeqsRef.current.has(event.seq)) {
        enqueuedSeqsRef.current.delete(event.seq);
        continue;
      }
      if (event.turn !== yard.turn) {
        // A past-turn event (expiry chain): commit without animation.
        displayPosRef.current = { ...displayPosRef.current, [event.seatId]: option.to };
        continue;
      }
      const step = isFugitive
        ? buildFugitiveStep(
            MAP.graph,
            { ...view, seats: view.seats.map((s) => (s.id === event.seatId ? { ...s, node: from } : s)) },
            view,
            option,
          )
        : (buildAgentSteps(MAP.graph, view, [
            { seatId: event.seatId, from, to: option.to, mode: option.mode },
          ])[0] ?? null);
      if (step !== null) {
        animQueueRef.current.push({ step, turn: event.turn });
        pendingSeatsRef.current.add(event.seatId);
      } else {
        displayPosRef.current = { ...displayPosRef.current, [event.seatId]: option.to };
      }
    }

    // Seats not in flight snap to the engine truth; in-flight seats keep
    // their displayed position until their animation lands.
    const displayed = { ...displayPosRef.current };
    for (const seat of yard.seats) {
      if (!pendingSeatsRef.current.has(seat.id)) displayed[seat.id] = seat.node;
    }
    displayPosRef.current = displayed;
    setSeatNodes(displayed);

    // A new public appearance may pan to the revealed node so the player can
    // memorise it; at each window boundary the camera returns to the human
    // seat. The hidden bot never moves the camera: a reveal is already public.
    if (yard.appearances.length > lastAppearanceCountRef.current) {
      revealNode = yard.appearances[yard.appearances.length - 1]?.node ?? null;
    }
    lastAppearanceCountRef.current = yard.appearances.length;
    const windowKey = `${yard.turn}:${yard.phase}`;
    const windowChanged = lastWindowRef.current !== windowKey;
    lastWindowRef.current = windowKey;
    const ownNode =
      yard.seats.find((seat) => seat.id === humanSeatId)?.node ?? displayPosRef.current[humanSeatId];
    if (revealNode !== null) {
      const target = revealNode;
      setFocusRequest((previous) => ({ node: target, nonce: (previous?.nonce ?? 0) + 1 }));
    } else if (windowChanged && yard.phase !== 'yard-end' && ownNode !== undefined) {
      setFocusRequest((previous) => ({ node: ownNode, nonce: (previous?.nonce ?? 0) + 1 }));
    }

    if (yard.outcome !== null) {
      // The Yard is over: land everything so the board is final under the
      // result overlay.
      if (animTimerRef.current !== null) {
        window.clearTimeout(animTimerRef.current);
        animTimerRef.current = null;
      }
      const landed = { ...displayPosRef.current };
      for (const item of animQueueRef.current) landed[item.step.seatId] = item.step.to;
      displayPosRef.current = landed;
      setSeatNodes(landed);
      animQueueRef.current = [];
      pendingSeatsRef.current.clear();
      animPlayingRef.current = false;
      setActiveStep(null);
      setBanner(null);
      return;
    }

    // Idle and the turn has moved on: start the new turn with clean trails.
    if (
      !animPlayingRef.current &&
      animQueueRef.current.length === 0 &&
      yard.turn !== lastAnimatedTurnRef.current
    ) {
      lastAnimatedTurnRef.current = yard.turn;
      setTrails([]);
    }
    playNext();
  }, [MAP, table, side, humanSeatId]);

  useEffect(() => {
    if (!engine || table === null) return;
    const yard = table.yard();
    const positions = Object.fromEntries(yard.seats.map((seat) => [seat.id, seat.node]));
    yardPosRef.current = positions;
    displayPosRef.current = positions;
    lastSeqRef.current = yard.events.length;
    lastAnimatedTurnRef.current = yard.turn;
    lastWindowRef.current = null;
    lastAppearanceCountRef.current = yard.appearances.length;
    setSeatNodes(positions);
    const driver = new TimedDriver(table, windowSeconds * 1000, syncFromDriver);
    driverRef.current = driver;
    driver.start();
    return () => {
      driver.dispose();
      driverRef.current = null;
      clearAnimation();
    };
  }, [engine, table, windowSeconds, syncFromDriver, clearAnimation]);

  // The countdown ticker: wall clock is presentation here, never rules.
  useEffect(() => {
    if (!engine || game.result !== null) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [engine, game.result]);

  const deadline = driverRef.current?.getDeadline() ?? null;
  const remainingMs = deadline === null ? 0 : Math.max(0, deadline - now);

  const skipPlayback = useCallback((): void => {
    const final = finalRef.current;
    if (final === null) {
      // The bot Fugitive's hidden move is still unfolding. Let the effect start
      // it again rather than leaving the UI stuck in a pending frame.
      runIdRef.current += 1;
      busyRef.current = false;
      setPending(false);
      setBanner(null);
      return;
    }

    // Let the pending reveal wake up and see a stale run id; no timer is cleared
    // here because the suspended timeline must be able to unwind.
    runIdRef.current += 1;
    busyRef.current = false;
    setActiveStep(null);
    setAppearanceNode(null);
    setBanner(null);
    setTrails(allStepsRef.current.map(stepTrail));
    setSeatNodes(nodeMap(final));
    setGame(final);
    setAwaitingAgent(side === 'agent' && final.phase === 'agents');
    setPending(false);
  }, [side]);

  /**
   * Reveal a turn: the Fugitive's real route first, then any reveal, then each
   * Agent in the order the engine resolved them. The engine state itself is
   * already final — this is a presentation timeline, and it is skippable.
   */
  const runTurn = async (
    runId: number,
    applied: Extract<ReturnType<typeof applyFugitiveCommand>, { ok: true }>,
    resolved: Extract<ReturnType<typeof resolveAgentPhase>, { ok: true }>,
    fugitiveStep: MoveStep | null,
    agentSteps: readonly MoveStep[],
  ): Promise<void> => {
    if (fugitiveStep !== null) {
      setBanner({ kind: 'fugitive', step: fugitiveStep });
      setActiveStep(fugitiveStep);
      await sleep(STEP_LEAD_MS + fugitiveStep.duration);
      if (!alive(runId)) return;
      commitStep(fugitiveStep);
      setTrails((previous) => [...previous, stepTrail(fugitiveStep)]);
      await sleep(STEP_GAP_MS);
      if (!alive(runId)) return;
    } else {
      const lastLog = applied.state.log.at(-1);
      const delivered = game.activeJobId !== null && applied.state.activeJobId === null;
      if (lastLog?.kind === 'pickup' && lastLog.node !== null) {
        setBanner({ kind: 'pickup', node: lastLog.node });
        await sleep(HOLD_PAUSE_MS);
      } else if (delivered) {
        const prize = game.jobs.find((job) => job.id === game.activeJobId)?.prize ?? 0;
        setBanner({ kind: 'delivery', prize });
        await sleep(HOLD_PAUSE_MS);
      } else {
        setBanner({ kind: 'hold' });
        await sleep(HOLD_PAUSE_MS);
      }
      if (!alive(runId)) return;
    }

    // From here the tickets and the phase are committed; only positions animate.
    setGame(applied.state);

    const fugitiveNode =
      applied.state.seats.find((seat) => seat.role === 'fugitive')?.node ?? applied.state.lastKnown;

    if (applied.state.pendingAppearance) {
      setAppearanceNode(fugitiveNode);
      setBanner({ kind: 'reveal', node: fugitiveNode });
      await sleep(REVEAL_HOLD_MS);
      if (!alive(runId)) return;
      setAppearanceNode(null);
    }

    for (let index = 0; index < agentSteps.length; index += 1) {
      const step = agentSteps[index];
      if (step === undefined) continue;
      setBanner({ kind: 'agents', step, index, total: agentSteps.length });
      setActiveStep(step);
      await sleep(STEP_LEAD_MS + step.duration);
      if (!alive(runId)) return;
      commitStep(step);
      setTrails((previous) => [...previous, stepTrail(step)]);
      await sleep(STEP_GAP_MS);
      if (!alive(runId)) return;
    }

    setActiveStep(null);
    setAppearanceNode(null);
    setBanner(null);
    setSeatNodes(nodeMap(resolved.state));
    setGame(resolved.state);
    setPending(false);
    busyRef.current = false;
  };

  /** Reveal the Agent phase chosen by the engine, one Agent at a time. */
  const runAgentResolution = async (
    runId: number,
    resolved: Extract<ReturnType<typeof resolveAgentPhase>, { ok: true }>,
    agentSteps: readonly MoveStep[],
  ): Promise<void> => {
    for (let index = 0; index < agentSteps.length; index += 1) {
      const step = agentSteps[index];
      if (step === undefined) continue;
      setBanner({ kind: 'agents', step, index, total: agentSteps.length });
      setActiveStep(step);
      await sleep(STEP_LEAD_MS + step.duration);
      if (!alive(runId)) return;
      commitStep(step);
      setTrails((previous) => [...previous, stepTrail(step)]);
      await sleep(STEP_GAP_MS);
      if (!alive(runId)) return;
    }

    setActiveStep(null);
    setAppearanceNode(null);
    setBanner(null);
    setSeatNodes(nodeMap(resolved.state));
    setGame(resolved.state);
    setAwaitingAgent(false);
    setPending(false);
    busyRef.current = false;
  };

  /**
   * Agent Practice: the bot Fugitive moves first, hidden. Only an appearance
   * becomes public. The human Agent then gets the Agent phase and is allowed to
   * choose A1's move; the other Agents still resolve as bots.
   */
  const runBotFugitive = useCallback(async (): Promise<void> => {
    if (side !== 'agent' || busyRef.current || game.phase !== 'fugitive' || game.result !== null) return;
    busyRef.current = true;
    finalRef.current = null;
    allStepsRef.current = [];
    runIdRef.current += 1;
    const runId = runIdRef.current;

    setError(null);
    setPending(true);
    setAwaitingAgent(false);
    setActiveStep(null);
    setAppearanceNode(null);
    setBanner({ kind: 'hidden' });
    setTrails([]);
    setSeatNodes(nodeMap(game));
    setSelectedStation(null);

    await sleep(BOT_MOVE_PAUSE_MS);
    if (!alive(runId)) return;

    const command: PrototypeCommand = chooseFugitiveCommand(MAP.graph, game) ?? { kind: 'hold' };
    const applied = applyFugitiveCommand(MAP.graph, game, command);
    if (!applied.ok) {
      setError(applied.reason);
      setBanner(null);
      setPending(false);
      busyRef.current = false;
      return;
    }

    const fugitiveNode = applied.state.seats.find((seat) => seat.role === 'fugitive')?.node;
    let publicState = applied.state;

    if (applied.state.pendingAppearance && fugitiveNode !== undefined) {
      const revealed = revealAppearance(applied.state);
      if (!revealed.ok) {
        setError(revealed.reason);
        setBanner(null);
        setPending(false);
        busyRef.current = false;
        return;
      }
      publicState = revealed.state;
      finalRef.current = publicState;
      setGame(publicState);
      setAppearanceNode(fugitiveNode);
      setBanner({ kind: 'reveal', node: fugitiveNode });
      await sleep(REVEAL_HOLD_MS);
      if (!alive(runId)) return;
      setAppearanceNode(null);
    } else {
      finalRef.current = publicState;
      setGame(publicState);
    }

    setActiveStep(null);
    setAppearanceNode(null);
    setBanner(null);
    setSeatNodes(nodeMap(publicState));
    setAwaitingAgent(true);
    setPending(false);
    busyRef.current = false;
  }, [game, side]);

  const applyAgentOrders = useCallback(
    (orders: PrototypeAgentOrders): void => {
      if (side !== 'agent' || busyRef.current || game.result !== null) return;
      if (!engine && !awaitingAgent) return;
      if (engine && table !== null && driverRef.current !== null) {
        const move = orders.moves?.[HUMAN_AGENT_ID];
        const hold = orders.holds?.includes(HUMAN_AGENT_ID) ?? false;
        const yardCommand: YardCommand | null =
          move !== undefined
            ? { kind: 'move', seatId: HUMAN_AGENT_ID, mode: move.mode, to: move.to }
            : hold
              ? { kind: 'hold', seatId: HUMAN_AGENT_ID }
              : null;
        if (yardCommand === null) return;
        const result = driverRef.current.act(yardCommand);
        if (!result.ok) {
          setError(result.reason);
          return;
        }
        setError(null);
        return;
      }
      const resolved = resolveAgentPhase(MAP.graph, game, orders);
      if (!resolved.ok) {
        setError(resolved.reason);
        return;
      }

      setError(null);
      busyRef.current = true;
      finalRef.current = resolved.state;
      runIdRef.current += 1;
      const runId = runIdRef.current;
      const agentSteps = buildAgentSteps(MAP.graph, game, resolved.agentMoves);
      allStepsRef.current = agentSteps;

      setSeatNodes(nodeMap(game));
      setTrails([]);
      setAppearanceNode(null);
      setActiveStep(null);
      setSelectedStation(null);
      setAwaitingAgent(false);
      setPending(true);
      void runAgentResolution(runId, resolved, agentSteps);
    },
    [awaitingAgent, game, runAgentResolution, side, engine, table],
  );

  useEffect(() => {
    // On the engine path the bot Fugitive is driven by advanceBots inside the
    // adapter; this legacy playback effect must not run.
    if (engine) return;
    if (side !== 'agent' || pending || busyRef.current || game.result !== null || game.phase !== 'fugitive') {
      return;
    }
    const timer = window.setTimeout(() => {
      void runBotFugitive();
    }, 450);
    return () => window.clearTimeout(timer);
  }, [engine, game.phase, game.turn, pending, runBotFugitive, side]);

  const applyCommand = useCallback(
    (command: PrototypeCommand): void => {
      if (side !== 'fugitive' || busyRef.current || game.result !== null) return;
      if (engine && table !== null && driverRef.current !== null) {
        if (command.kind === 'collect-job' || command.kind === 'deliver-job') {
          setError('illegal-job');
          return;
        }
        const yardCommand: YardCommand =
          command.kind === 'move'
            ? { kind: 'move', seatId: 'fugitive', mode: command.mode, to: command.to }
            : { kind: 'hold', seatId: 'fugitive' };
        // Queue the human's own move for animation BEFORE acting: the act
        // advances the turn, and sync must not double-queue this event.
        let queuedSeq: number | null = null;
        if (command.kind === 'move') {
          const from = displayPosRef.current['fugitive'] ?? game.seats.find((s) => s.id === 'fugitive')?.node;
          if (from !== undefined && from !== command.to) {
            const beforeView = {
              ...game,
              seats: game.seats.map((s) => (s.id === 'fugitive' ? { ...s, node: from } : s)),
            };
            const afterView = {
              ...game,
              seats: game.seats.map((s) => (s.id === 'fugitive' ? { ...s, node: command.to } : s)),
            };
            const step = buildFugitiveStep(MAP.graph, beforeView, afterView, {
              mode: command.mode,
              to: command.to,
            });
            if (step !== null) {
              queuedSeq = table.yard().events.length;
              enqueuedSeqsRef.current.add(queuedSeq);
              animQueueRef.current.push({ step, turn: game.turn });
              pendingSeatsRef.current.add('fugitive');
            }
          }
        }
        const result = driverRef.current.act(yardCommand);
        if (!result.ok) {
          if (queuedSeq !== null) {
            enqueuedSeqsRef.current.delete(queuedSeq);
            animQueueRef.current.pop();
            pendingSeatsRef.current.delete('fugitive');
          }
          setError(result.reason);
          return;
        }
        setError(null);
        playNext();
        return;
      }
      const applied = applyFugitiveCommand(MAP.graph, game, command);
      if (!applied.ok) {
        setError(applied.reason);
        return;
      }

      const resolved = resolveAgentPhase(MAP.graph, applied.state);
      if (!resolved.ok) {
        setError(resolved.reason);
        return;
      }

      setError(null);
      busyRef.current = true;
      finalRef.current = resolved.state;
      runIdRef.current += 1;
      const runId = runIdRef.current;

      const fugitiveStep = buildFugitiveStep(MAP.graph, game, applied.state, applied.move);
      const agentSteps = buildAgentSteps(MAP.graph, applied.state, resolved.agentMoves);
      allStepsRef.current = fugitiveStep === null ? agentSteps : [fugitiveStep, ...agentSteps];

      setSeatNodes(nodeMap(game));
      setTrails([]);
      setAppearanceNode(null);
      setActiveStep(null);
      setSelectedStation(null);
      setPending(true);

      void runTurn(runId, applied, resolved, fugitiveStep, agentSteps);
    },
    [game, side, engine, table, MAP],
  );

  const handleMove = useCallback(
    (option: PrototypeMoveOption): void => {
      if (side === 'agent') {
        applyAgentOrders({ moves: { [HUMAN_AGENT_ID]: option } });
        return;
      }
      applyCommand({ kind: 'move', mode: option.mode, to: option.to });
    },
    [applyAgentOrders, applyCommand, side],
  );

  const handleHold = useCallback((): void => {
    if (side === 'agent') {
      applyAgentOrders({ holds: [HUMAN_AGENT_ID] });
      return;
    }
    applyCommand({ kind: 'hold' });
  }, [applyAgentOrders, applyCommand, side]);

  const handleCollectJob = useCallback(
    (jobId: string): void => {
      applyCommand({ kind: 'collect-job', jobId });
    },
    [applyCommand],
  );

  const handleDeliverJob = useCallback((): void => {
    applyCommand({ kind: 'deliver-job' });
  }, [applyCommand]);

  const resetTable = useCallback((): void => {
    runIdRef.current += 1;
    busyRef.current = false;
    finalRef.current = null;
    allStepsRef.current = [];
    setAwaitingAgent(false);
    setPending(false);
    setActiveStep(null);
    setAppearanceNode(null);
    setTrails([]);
    setSeatNodes({});
    setBanner(null);
    setError(null);
    setSelectedMode('taxi');
    setExpanded(false);
    setSelectedStation(null);
    setFocusRequest(null);
    if (engine && driverRef.current !== null && table !== null) {
      clearAnimation();
      driverRef.current.reset();
      const positions = Object.fromEntries(
        table.yard().seats.map((seat) => [seat.id, seat.node]),
      );
      yardPosRef.current = positions;
      displayPosRef.current = positions;
      lastSeqRef.current = 0;
      lastAnimatedTurnRef.current = 1;
      lastWindowRef.current = null;
      lastAppearanceCountRef.current = 0;
      setSeatNodes(positions);
      setTrails([]);
    } else {
      setGame(createGame());
    }
    setAwaitingAgent(false);
  }, [createGame, engine, side, table, clearAnimation]);

  const restart = useCallback((): void => {
    resetTable();
  }, [resetTable]);

  const toggleExpanded = useCallback((): void => {
    setExpanded((value) => !value);
  }, []);

  const inspectStation = useCallback(
    (node: NodeId): void => {
      if (pending) return;
      setSelectedStation((current) => (current === node ? null : node));
    },
    [pending],
  );

  const closeStation = useCallback((): void => {
    setSelectedStation(null);
  }, []);

  const focusMapNode = useCallback((node: NodeId): void => {
    setSelectedStation(node);
    setFocusRequest((previous) => ({ node, nonce: (previous?.nonce ?? 0) + 1 }));
  }, []);

  const focusLog = useCallback(
    (entry: PrototypeLogEntry): void => {
      if (entry.node !== null) {
        focusMapNode(entry.node);
        return;
      }
      if (entry.seatId === null) return;
      // A move row deliberately has no destination. In Agent Practice, centre
      // the last public position; in the Fugitive run the player knows their own.
      const seat = game.seats.find((candidate) => candidate.id === entry.seatId);
      const target = side === 'agent' ? game.lastKnown : seat?.node;
      if (target !== undefined) focusMapNode(target);
    },
    [focusMapNode, game.lastKnown, game.seats, side],
  );

  useEffect(() => {
    const scope = window as unknown as {
      __XYARD_PROTOTYPE__?: {
        state: PrototypeState;
        map: GeneratedMap;
        side: PlaySide | null;
        engine: boolean;
        yard: GameState | null;
        awaitingAgent: boolean;
        humanSeatId: string;
        chooseSide: (next: PlaySide) => void;
        seats: readonly PrototypeSeat[];
        legal: readonly PrototypeMoveOption[];
        pending: boolean;
        activeStep: { seatId: string; from: string; to: string; mode: string } | null;
        focusRequest: { node: NodeId; nonce: number } | null;
        trails: number;
        expanded: boolean;
        selectedStation: NodeId | null;
        lastAppearanceTurn: number | null;
        lastKnown: NodeId;
        move: (option: PrototypeMoveOption) => void;
        hold: () => void;
        skip: () => void;
        restart: () => void;
        setExpanded: (value: boolean) => void;
        inspectStation: (node: NodeId) => void;
        skin: SkinId;
        setSkin: (next: SkinId) => void;
      };
    };
    scope.__XYARD_PROTOTYPE__ = {
      state: game,
      map: MAP,
      side,
      engine,
      yard: table?.yard() ?? null,
      awaitingAgent,
      humanSeatId,
      chooseSide: onSetup,
      seats: displaySeats,
      legal,
      pending,
      activeStep:
        activeStep === null
          ? null
          : {
              seatId: activeStep.seatId,
              from: activeStep.from,
              to: activeStep.to,
              mode: activeStep.mode,
            },
      trails: trails.length,
      focusRequest,
      expanded,
      selectedStation,
      lastAppearanceTurn: game.lastAppearanceTurn,
      lastKnown: game.lastKnown,
      move: handleMove,
      hold: handleHold,
      skip: skipPlayback,
      restart,
      setExpanded,
      inspectStation,
      skin,
      setSkin: onSkinChange,
    };
    return () => {
      delete scope.__XYARD_PROTOTYPE__;
    };
  }, [
    activeStep,
    displaySeats,
    expanded,
    game,
    MAP,
    handleHold,
    handleMove,
    onSkinChange,
    inspectStation,
    legal,
    pending,
    restart,
    selectedStation,
    side,
    engine,
    table,
    awaitingAgent,
    humanSeatId,
    onSetup,
    skin,
    skipPlayback,
    trails.length,
  ]);

  const agents = displaySeats.slice(1);
  // The Agents' last-known node, shown as a ghost once it is no longer where the
  // real Fugitive is standing. Before the first appearance there is nothing to show.
  const ghostNode =
    side === 'agent'
      ? game.lastKnown
      : game.lastAppearanceTurn !== null && game.lastKnown !== displaySeats[0]?.node
        ? game.lastKnown
        : null;
  const logs = [...recentLog(game, 9)].reverse();
  const selectedOptions = byMode.get(selectedMode) ?? [];
  const selectedJob =
    game.jobs.find(
      (job) =>
        job.id === selectedJobId && (job.status === 'available' || job.status === 'active'),
    ) ?? game.jobs.find((job) => job.id === game.activeJobId && job.status === 'active');
  const effectiveSelectedJobId = selectedJob?.id ?? null;
  const showResult = game.result !== null && !pending;

  return (
    <div className={`proto skin-${skin}${expanded ? ' map-expanded' : ''}`}>
      <header className="proto-header">
        <div className="proto-brand">
          <span className="proto-eyebrow">X-YARD · INTERACTIVE DEMO</span>
          <strong>{mapLabel}</strong>
        </div>

        <div className="proto-turn">
          <span>TURN</span>
          <b>{String(game.turn).padStart(2, '0')}</b>
          <span>/ {game.turnLimit}</span>
        </div>

        <div className="proto-appearances">
          <span className="appearance-label">APPEARANCES</span>
          {game.appearanceTurns.map((turn) => (
            <span
              key={turn}
              className={`appearance-chip${game.turn === turn ? ' current' : ''}${game.turn > turn ? ' passed' : ''}`}
            >
              {turn}
            </span>
          ))}
        </div>

        <div className="proto-meta">
          <span className="proto-side">{side === 'agent' ? 'AGENT PRACTICE' : 'FUGITIVE RUN'}</span>
          {engine && (
            <span className="proto-engine-badge">
              REAL ENGINE · {windowOrder === 'agents' ? 'AGENTS FIRST' : 'FUGITIVE FIRST'}
            </span>
          )}
          <span>seed {game.seed}</span>
          <span>{MAP.stats.nodeCount} stations</span>
        </div>

        <label className="proto-skin" title="Developer skin — saved in this browser, not part of the game">
          <span>SKIN</span>
          <select
            aria-label="City skin"
            value={skin}
            onChange={(event) => onSkinChange(event.target.value as SkinId)}
          >
            {SKIN_OPTIONS.map((option) => (
              <option key={option.id} value={option.id} title={option.kicker}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <button className="proto-change-side" type="button" onClick={onSetup}>
          Setup
        </button>

        <button className="proto-restart" type="button" onClick={restart}>
          Restart
        </button>
      </header>

      <main className="proto-body">
        <MapStage
          map={MAP}
          skin={skin}
          playSide={side}
          followAgentSteps={!engine || side === 'fugitive'}
          focusSeatId={humanSeatId}
          showFugitive={side === 'fugitive'}
          moveSource={moveSource}
          focusRequest={focusRequest}
          ghostLabel={side === 'agent' && game.lastAppearanceTurn === null ? 'Vulture start' : 'Last appearance'}
          seats={displaySeats}
          turn={game.turn}
          selectedMode={selectedMode}
          legal={legal}
          onMove={handleMove}
          onInspectStation={inspectStation}
          appearanceNode={appearanceNode}
          activeStep={activeStep}
          trails={trails}
          banner={banner}
          pending={pending}
          onSkip={skipPlayback}
          expanded={expanded}
          onToggleExpanded={toggleExpanded}
          selectedStation={selectedStation}
          ghostNode={ghostNode}
          onCloseStation={closeStation}
          jobs={game.jobs}
          activeJobId={game.activeJobId}
          selectedJobId={effectiveSelectedJobId}
        />

        <aside className="proto-side">
          {engine && engineYard !== null && game.result === null && (
            <>
              <TurnStrip
                yard={engineYard}
                remainingMs={remainingMs}
                windowMs={windowSeconds * 1000}
              />
              <RevealTracker yard={engineYard} />
            </>
          )}
          <section className="side-section kit-section">
            <div className="side-heading">
              <span>{side === 'agent' ? 'Agent kit' : 'Fugitive kit'}</span>
              <span className="side-note">
                {humanSeat === undefined ? 'YOU' : `${humanSeat.name.toUpperCase()} · YOU`}
              </span>
            </div>

            <div className="mode-grid">
              {MODES.map(({ mode, label }) => {
                const count = countFor(humanSeat, mode);
                const options = byMode.get(mode) ?? [];
                const disabled = pending || game.result !== null || count <= 0 || options.length === 0;
                return (
                  <button
                    key={mode}
                    type="button"
                    className={`mode-tile${selectedMode === mode ? ' selected' : ''}${options.length > 0 ? ' legal' : ''}`}
                    style={{ '--mode-colour': MOVE_STYLE[mode].colour } as React.CSSProperties}
                    disabled={disabled}
                    onClick={() => setSelectedMode(mode)}
                  >
                    <span className="mode-name">{label}</span>
                    <span className="mode-count">{count}</span>
                    <span className="mode-legal">
                      {pending ? 'wait' : options.length > 0 ? `${options.length} legal` : 'no line'}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="now-line">
              {pending
                ? side === 'agent' && !canAct
                  ? 'The Fugitive is moving in secret…'
                  : 'Resolving the turn — watch each move, or skip.'
                : side === 'agent' && !canAct
                  ? 'The Fugitive is hidden. Public information only: appearance, ticket mode and log.'
                  : selectedOptions.length > 0
                    ? `${MODES.find((entry) => entry.mode === selectedMode)?.label} → ${selectedOptions
                        .map((option) => option.to)
                        .join(' · ')}`
                    : 'No legal move in this mode.'}
            </p>

            <button
              className="hold-button"
              type="button"
              onClick={handleHold}
              disabled={pending || game.result !== null}
            >
              {pending ? 'Resolving turn…' : side === 'agent' ? 'Hold A1' : 'Hold position'}
            </button>

            {error !== null && <p className="proto-error">{error}</p>}
          </section>

          {side === 'fugitive' && !engine && humanSeat !== undefined && (
            <SmugglingJobs
              jobs={game.jobs}
              activeJobId={game.activeJobId}
              selectedJobId={effectiveSelectedJobId}
              cash={game.cash}
              jobsDelivered={game.jobsDelivered}
              turn={game.turn}
              currentNode={humanSeat.node}
              disabled={pending || game.result !== null}
              onSelectJob={setSelectedJobId}
              onCollect={handleCollectJob}
              onDeliver={handleDeliverJob}
            />
          )}

          {engine && engineYard !== null ? (
            <TurnLog
              yard={engineYard}
              view={game}
              expanded={logExpanded}
              onToggleExpanded={() => setLogExpanded((value) => !value)}
              onFocusNode={focusMapNode}
            />
          ) : (
          <section className="side-section">
            <div className="side-heading">
              <span>Public log</span>
              <span className="side-note">MODE PUBLIC · ROUTE HIDDEN</span>
            </div>
            <div className="log-list">
              {side === 'agent' && (
                <button
                  type="button"
                  className="log-row kind-start"
                  onClick={() => focusMapNode(MAP.starts.fugitive)}
                  title="Reveal the Vulture's starting station"
                >
                  T1 · VULTURE START · {MAP.starts.fugitive}
                </button>
              )}
              {logs.map((entry, index) => (
                <button
                  key={`${entry.turn}-${entry.kind}-${index}`}
                  type="button"
                  className={`log-row kind-${entry.kind}`}
                  onClick={() => focusLog(entry)}
                  title="Centre this public event on the map"
                >
                  {logRow(entry)}
                </button>
              ))}
            </div>
          </section>
          )}

          <section className="side-section">
            <div className="side-heading">
              <span>Agents</span>
              <span className="side-note">{agents.length} IN THE QUARTER</span>
            </div>
            <div className="agent-list">
              {agents.map((agent, index) => (
                <button
                  key={agent.id}
                  type="button"
                  className={`agent-row${activeStep?.seatId === agent.id ? ' moving' : ''}${agent.id === humanSeatId ? ' human' : ''}`}
                  onClick={() => focusMapNode(agent.node)}
                  title={`Centre ${agent.name} at ${agent.node}`}
                >
                  <span className="agent-dot" />
                  <span>{agent.name}</span>
                  <b>{agent.id === humanSeatId ? 'YOU' : `A${index + 1}`}</b>
                  <span className="agent-node">{agent.node}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="side-section quiet">
            <div className="side-heading">
              <span>Rules reminder</span>
            </div>
            <p>
              {engine ? (
                windowOrder === 'agents' ? (
                  <>
                    Real engine: the Agents move first and you see their moves land before
                    you act. Capture is checked at the end of the turn, on exact nodes —
                    the Agents must predict you. Appearances on {game.appearanceTurns.join(', ')}.
                  </>
                ) : (
                  <>
                    Real engine: you move first and the Agents react to your ticket.
                    Appearances on {game.appearanceTurns.join(', ')} reveal your node before
                    the Agents move. Capture is checked at the end of the turn.
                  </>
                )
              ) : side === 'agent' ? (
                <>
                  The Fugitive moves first and stays hidden. You command Falcon; other
                  Agents move on their own. Appearances on {game.appearanceTurns.join(', ')}
                  reveal the exact node. Capture by ending the Agent phase on it.
                </>
              ) : (
                <>
                  You move first. The Fugitive appears on {game.appearanceTurns.join(', ')},
                  showing the exact node to the Agents before they move. Survive to turn{' '}
                  {game.turnLimit}.
                </>
              )}
            </p>
          </section>
        </aside>
      </main>

      {showResult && (
        <div className="result-overlay">
          <div className="result-card">
            <span className="result-kicker">
              {game.result?.winner === 'agents' ? 'CAPTURED' : 'SURVIVED'}
            </span>
            <h1>
              {game.result?.winner === 'agents' ? 'The Agents win' : 'The Fugitive survives'}
            </h1>
            <p>
              {game.result?.reason === 'capture'
                ? `${agents.find((agent) => agent.id === game.result?.capturedBy)?.name ?? 'An Agent'} ended the turn on Vulture's node.`
                : side === 'agent'
                  ? `${game.turnLimit} turns, and the Vulture stayed ahead of the badge.`
                  : `${game.turnLimit} turns, no Agent on your node.`}
            </p>
            {side === 'fugitive' && game.activeJobId !== null && (
              <p className="result-job">The shipment was lost.</p>
            )}
            <dl>
              <div>
                <dt>Turn</dt>
                <dd>{game.result?.turn} / {game.turnLimit}</dd>
              </div>
              <div>
                <dt>Seed</dt>
                <dd>{game.seed}</dd>
              </div>
              {side === 'fugitive' && !engine && (
                <>
                  <div>
                    <dt>Cash</dt>
                    <dd>£{game.cash}</dd>
                  </div>
                  <div>
                    <dt>Jobs</dt>
                    <dd>{game.jobsDelivered} delivered</dd>
                  </div>
                </>
              )}
            </dl>
            <button type="button" onClick={restart}>
              Play again
            </button>
            <button type="button" className="result-change-side" onClick={onSetup}>
              Change setup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * The interactive demo route: a setup screen, then a remounted playable table.
 * `?map=576` still selects the six-times rehearsal fixture as the initial map.
 */
export default function Prototype(): React.JSX.Element {
  const [config, setConfig] = useState<DemoConfig>(defaultDemoConfig);
  const [skin, setSkin] = useState<SkinId>(initialSkin);
  const [active, setActive] = useState<{
    readonly map: GeneratedMap;
    readonly config: DemoConfig;
    readonly key: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const buildRef = useRef(0);

  const changeSkin = useCallback((next: SkinId): void => {
    if (!isSkinId(next)) return;
    setSkin(next);
    try {
      window.localStorage.setItem('xyard.skin', next);
    } catch {
      // The URL still carries the choice if storage is unavailable.
    }
    const url = new URL(window.location.href);
    url.searchParams.set('skin', next);
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  const start = useCallback(async (): Promise<void> => {
    const run = buildRef.current + 1;
    buildRef.current = run;
    setLoading(true);
    setError(null);
    try {
      const map = await loadDemoMap(config);
      if (buildRef.current !== run) return;
      if (config.engine) {
        // Fail on the setup screen, not inside the table: the real engine
        // enforces R15 start separation, which some generated layouts may
        // not satisfy for the chosen Agent count.
        try {
          createEngineTable(map, setupFromConfig(config), config.side, config.windowOrder).create();
        } catch (caught) {
          setError(caught instanceof Error ? caught.message : String(caught));
          return;
        }
      }
      setActive({ map, config, key: run });
    } catch (caught) {
      if (buildRef.current === run) {
        setError(caught instanceof Error ? caught.message : String(caught));
      }
    } finally {
      if (buildRef.current === run) setLoading(false);
    }
  }, [config]);

  const activeSetup = useMemo(
    () => (active === null ? null : setupFromConfig(active.config)),
    [active],
  );

  if (active === null || activeSetup === null) {
    return (
      <DemoSetup
        config={config}
        skin={skin}
        loading={loading}
        error={error}
        onChange={setConfig}
        onSkinChange={changeSkin}
        onStart={() => {
          void start();
        }}
      />
    );
  }

  return (
    <PrototypeGame
      key={active.key}
      map={active.map}
      mapLabel={mapLabelFor(active.config)}
      setup={activeSetup}
      side={active.config.side}
      engine={active.config.engine}
      windowOrder={active.config.windowOrder}
      windowSeconds={active.config.windowSeconds}
      skin={skin}
      onSkinChange={changeSkin}
      onSetup={() => {
        setActive(null);
        setError(null);
      }}
    />
  );
}
