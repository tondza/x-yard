/**
 * Camera state for the prototype viewport.
 *
 * Two modes share one camera. `play` frames the character you are watching —
 * the Fugitive, or the Agent whose move is currently being revealed. `map` is
 * free: the director's separate view for inspecting anywhere else on the board.
 *
 * Camera moves are eased over a few hundred milliseconds so a pan reads as a
 * camera move rather than a cut. The map itself is redrawn through an SVG
 * `viewBox`; the token/label overlay compensates for the scale separately.
 *
 * @module apps/web/prototype/useMapCamera
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { MapPoint } from '@x-yard/map-generator';

import {
  CAMERA_ANIMATION_MS,
  ZOOM_ANIMATION_MS,
  clamp,
  clampCamera,
  easeOutCubic,
  clampCameraToPlate,
  fitScale,
  framePoints,
  lerp,
  overviewCamera,
  panCameraBy,
  playScale,
  zoomCameraAt,
  type Camera,
  type StageSize,
  type ViewMode,
  type WorldBounds,
} from './camera';

export interface MapCameraOptions {
  readonly bounds: WorldBounds;
  readonly stage: StageSize;
  /** Points the play camera should keep in frame. Empty means the map centre. */
  readonly focusPoints: readonly MapPoint[];
  /** The projected city plate, used to keep the play view off the empty corners. */
  readonly playPlate?: readonly MapPoint[] | null;
}

export interface MapCamera {
  readonly camera: Camera;
  readonly viewMode: ViewMode;
  readonly followZoom: number;
  readonly playScale: number;
  readonly overviewScale: number;
  readonly setPlay: () => void;
  readonly openMap: () => void;
  readonly zoomIn: () => void;
  readonly zoomOut: () => void;
  readonly recentre: () => void;
  readonly panBy: (dxPixels: number, dyPixels: number) => void;
  readonly centerOn: (point: MapPoint) => void;
  readonly zoomAt: (factor: number, anchorX: number, anchorY: number, smooth?: boolean) => void;
}

function focusSignature(points: readonly MapPoint[]): string {
  return points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join('|');
}

export function useMapCamera({ bounds, stage, focusPoints, playPlate = null }: MapCameraOptions): MapCamera {
  const [camera, setCamera] = useState<Camera>(() => ({
    x: bounds.width / 2,
    y: bounds.height / 2,
    scale: 1,
  }));
  const [viewMode, setViewMode] = useState<ViewMode>('play');
  const [followZoom, setFollowZoom] = useState(1);

  const cameraRef = useRef(camera);
  const animationRef = useRef<number | null>(null);
  const initializedRef = useRef(false);

  const stopAnimation = useCallback((): void => {
    if (animationRef.current !== null) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
  }, []);

  useEffect(() => stopAnimation, [stopAnimation]);

  const commit = useCallback(
    (next: Camera): void => {
      const clamped = clampCamera(next, bounds, stage);
      cameraRef.current = clamped;
      setCamera(clamped);
    },
    [bounds, stage],
  );

  const animateTo = useCallback(
    (next: Camera, duration = CAMERA_ANIMATION_MS): void => {
      stopAnimation();
      const target = clampCamera(next, bounds, stage);
      const from = cameraRef.current;

      if (duration <= 0) {
        commit(target);
        return;
      }

      const started = performance.now();
      const tick = (now: number): void => {
        const t = Math.min(1, (now - started) / duration);
        const eased = easeOutCubic(t);
        commit({
          x: lerp(from.x, target.x, eased),
          y: lerp(from.y, target.y, eased),
          scale: lerp(from.scale, target.scale, eased),
        });
        if (t < 1) {
          animationRef.current = requestAnimationFrame(tick);
        } else {
          animationRef.current = null;
        }
      };
      animationRef.current = requestAnimationFrame(tick);
    },
    [bounds, commit, stage, stopAnimation],
  );

  /*
   * Push the play camera off the plate's empty corners, but never so far that a
   * framed focus (the Fugitive or a legal destination) falls under the HUD edge.
   * Try the full correction first, then progressively softer ones.
   */
  const clampPlay = useCallback(
    (target: Camera): Camera => {
      if (playPlate === null || playPlate.length < 3) return target;
      // On a phone the map frame is small and the motion banner covers the top
      // of it; clamping there can push the Fugitive under the banner. Keep the
      // follow framing there, and fill the frame only where it is safe.
      if (stage.width < 720 || stage.height < 480) return target;
      const margin = 54;
      for (const strength of [1, 0.85, 0.7, 0.55, 0.4, 0.25, 0]) {
        const next = clampCameraToPlate(target, playPlate, stage, strength);
        const halfWidth = (stage.width - margin * 2) / (2 * next.scale);
        const halfHeight = (stage.height - margin * 2) / (2 * next.scale);
        if (halfWidth <= 0 || halfHeight <= 0) return target;
        const fits = focusPoints.every(
          (point) => Math.abs(point.x - next.x) <= halfWidth && Math.abs(point.y - next.y) <= halfHeight,
        );
        if (fits) return next;
      }
      return target;
    },
    [focusPoints, playPlate, stage],
  );

  const playTarget = useMemo(
    () =>
      clampPlay(
        framePoints(focusPoints, bounds, stage, {
          paddingPx: 104,
          maxScale: playScale(bounds, stage) * followZoom,
          minScale: Math.max(fitScale(bounds, stage), 0.05),
        }),
      ),
    [bounds, clampPlay, focusPoints, followZoom, stage],
  );

  // Follow every new focus — the Fugitive after a move, the active Agent during
  // its reveal. The first measured frame snaps; later changes ease.
  const signature = focusSignature(focusPoints);
  // focusPoints is rebuilt on every render (and playTarget is a fresh object),
  // so following playTarget's identity would re-frame on unrelated renders —
  // notably every bot arrival. Follow the value signature instead.
  const playTargetRef = useRef(playTarget);
  useEffect(() => {
    playTargetRef.current = playTarget;
  });
  useEffect(() => {
    if (viewMode !== 'play' || stage.width <= 0 || stage.height <= 0) return;
    if (!initializedRef.current) {
      commit(playTargetRef.current);
      initializedRef.current = true;
      return;
    }
    animateTo(playTargetRef.current);
    // `signature` stands in for focusPoints, which is a fresh array each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, signature, stage.width, stage.height, followZoom, commit, animateTo]);

  // A resize in free view must not leave the camera outside the city.
  useEffect(() => {
    if (viewMode !== 'map' || stage.width <= 0 || stage.height <= 0) return;
    commit(cameraRef.current);
  }, [viewMode, stage.width, stage.height, commit]);

  const setPlay = useCallback((): void => {
    setViewMode('play');
  }, []);

  const openMap = useCallback((): void => {
    setViewMode('map');
    animateTo(overviewCamera(bounds, stage, focusPoints[0]));
  }, [animateTo, bounds, focusPoints, stage]);

  const recentre = useCallback((): void => {
    setFollowZoom(1);
    setViewMode('play');
    animateTo(
      clampPlay(
        framePoints(focusPoints, bounds, stage, {
          paddingPx: 104,
          maxScale: playScale(bounds, stage),
          minScale: Math.max(fitScale(bounds, stage), 0.05),
        }),
      ),
    );
  }, [animateTo, bounds, clampPlay, focusPoints, stage]);

  const zoomIn = useCallback((): void => {
    if (viewMode === 'play') {
      setFollowZoom((value) => clamp(value * 1.22, 0.75, 2.3));
      return;
    }
    animateTo(
      zoomCameraAt(cameraRef.current, 1.25, stage.width / 2, stage.height / 2, bounds, stage),
    );
  }, [animateTo, bounds, stage, viewMode]);

  const zoomOut = useCallback((): void => {
    if (viewMode === 'play') {
      setFollowZoom((value) => clamp(value / 1.22, 0.75, 2.3));
      return;
    }
    animateTo(
      zoomCameraAt(cameraRef.current, 1 / 1.25, stage.width / 2, stage.height / 2, bounds, stage),
    );
  }, [animateTo, bounds, stage, viewMode]);

  /** A drag or wheel is a request to look around: leave the follow camera. */
  const enterFree = useCallback((): void => {
    stopAnimation();
    setViewMode('map');
  }, [stopAnimation]);

  const panBy = useCallback(
    (dxPixels: number, dyPixels: number): void => {
      enterFree();
      commit(panCameraBy(cameraRef.current, dxPixels, dyPixels, bounds, stage));
    },
    [bounds, commit, enterFree, stage],
  );

  /** One-shot inspection centre; does not change play/free mode. */
  const centerOn = useCallback(
    (point: MapPoint): void => {
      animateTo({ x: point.x, y: point.y, scale: cameraRef.current.scale });
    },
    [animateTo],
  );

  const zoomAt = useCallback(
    (factor: number, anchorX: number, anchorY: number, smooth = true): void => {
      enterFree();
      const next = zoomCameraAt(cameraRef.current, factor, anchorX, anchorY, bounds, stage);
      if (smooth) animateTo(next, ZOOM_ANIMATION_MS);
      else commit(next);
    },
    [animateTo, bounds, commit, enterFree, stage],
  );

  return {
    camera,
    viewMode,
    followZoom,
    playScale: playScale(bounds, stage),
    overviewScale: Math.max(fitScale(bounds, stage), 0.05),
    setPlay,
    openMap,
    zoomIn,
    zoomOut,
    recentre,
    panBy,
    centerOn,
    zoomAt,
  };
}

/** Exported for the HUD: the zoom multiple relative to the full-city fit. */
export function zoomLabel(camera: Camera, bounds: WorldBounds, stage: StageSize): string {
  const fit = fitScale(bounds, stage);
  if (fit <= 0) return '1.0×';
  return `${(camera.scale / fit).toFixed(1)}×`;
}

