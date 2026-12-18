/**
 * Architectural drawing primitives for landmarks, ported from the approved
 * stylebook (`design/moodboard/stylebook/index.html`, cards 1–3).
 *
 * The model stays authoritative: this module only paints the declared landmark
 * kinds. Everything is deterministic and derived from `RtsTheme`; no map data,
 * game rules or random state is involved. The painter order is the point —
 * unified gable walls, back-to-front roof slopes, and saddle joins mean a tower
 * never slices across a pitched roof.
 *
 * @module apps/web/prototype/landmarkArt
 */

import type { RtsTheme } from '../lab/rts/rtsTheme';

/* Kept equal to CanvasCity's projection; the overlay uses the same values. */
const ISO_X = 0.9;
const ISO_Y = 0.5;

interface Point {
  readonly x: number;
  readonly y: number;
}

/** A point in the stylebook's local world coordinates: [x, y, z]. */
type WorldPoint = readonly [number, number, number];

function wp(x: number, y: number, z = 0): WorldPoint {
  return [x, y, z];
}

interface WallPalettePlus {
  readonly light: string;
  readonly mid: string;
  readonly dark: string;
  readonly plinth: string;
}

interface RoofPalette {
  readonly top: string;
  readonly edge: string;
  readonly dark: string;
  readonly ridge: string;
}

interface GlassPalette {
  readonly top: string;
  readonly edge: string;
  readonly arch: string;
}

interface Palette {
  readonly stone: WallPalettePlus;
  readonly greyStone: WallPalettePlus;
  readonly warm: WallPalettePlus;
  readonly brick: WallPalettePlus;
  readonly ochre: string;
  readonly slate: RoofPalette;
  readonly copper: RoofPalette;
  readonly clay: RoofPalette;
  readonly terracotta: RoofPalette;
  readonly glazing: GlassPalette;
  readonly glassRib: string;
  readonly roseGlass: string;
  readonly window: string;
  readonly windowLit: string;
  readonly water: string;
  readonly waterEdge: string;
  readonly waterLight: string;
  readonly face: string;
  readonly rust: string;
  readonly accent: string;
  readonly glass: string;
  readonly ink: string;
  readonly dark: string;
  readonly park: string;
  readonly parkEdge: string;
  readonly tree: string;
  readonly treeLight: string;
  readonly street: string;
  readonly padEdge: string;
}

export interface Art {
  readonly ctx: CanvasRenderingContext2D;
  readonly ox: number;
  readonly oy: number;
  readonly lineWidth: number;
  readonly palette: Palette;
}

interface HallOptions {
  readonly overhang?: number;
  readonly plinth?: number;
  /** Suppress the SE gable verge trim on split volumes whose end is capped by a nearer wing. */
  readonly verge?: boolean;
  readonly windowsSW?: (art: Art, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, rise?: number) => void;
  readonly windowsSE?: (art: Art, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, rise?: number) => void;
}

interface TowerOptions {
  readonly belfry?: boolean;
  readonly clockZ?: number;
  readonly clockR?: number;
  readonly spireH?: number;
  readonly cap?: 'spire' | 'cupola';
  readonly cross?: boolean;
  readonly pinnacles?: boolean;
}

/**
 * Build a palette from the active skin. The Board and Vintage skins share the
 * same shapes; only the theme's tones differ, so the network stays the only
 * saturated layer in either skin.
 */
function palette(theme: RtsTheme): Palette {
  const stoneWall = theme.walls[1] ?? theme.walls[0];
  const greyWall = theme.walls[5] ?? theme.walls[1] ?? theme.walls[0];
  const stone: WallPalettePlus = {
    light: stoneWall?.light ?? '#f2dfba',
    mid: stoneWall?.mid ?? '#e2c997',
    dark: stoneWall?.dark ?? '#bfa16f',
    plinth: greyWall?.dark ?? stoneWall?.dark ?? '#bfa16f',
  };
  const greyStone: WallPalettePlus = { ...stone, plinth: stone.plinth };
  const warmWall = theme.walls[4] ?? theme.walls[2] ?? stoneWall;
  const warm: WallPalettePlus = {
    light: warmWall?.light ?? stone.light,
    mid: warmWall?.mid ?? stone.mid,
    dark: warmWall?.dark ?? stone.dark,
    plinth: warmWall?.dark ?? stone.plinth,
  };
  const ochreWall = theme.walls[2] ?? warmWall;
  const ochre = ochreWall?.light ?? warm.light;
  const slateWall = theme.roofs[3] ?? theme.roofs[0];
  const copperWall = theme.roofs[4] ?? theme.roofs[0] ?? slateWall;
  const slate: RoofPalette = {
    top: slateWall?.top ?? '#7f8c94',
    edge: slateWall?.edge ?? '#5b666e',
    dark: slateWall?.edge ?? '#5b666e',
    ridge: theme.stationPad ?? slateWall?.top ?? '#f9f0da',
  };
  const copper: RoofPalette = {
    top: copperWall?.top ?? slate.top,
    edge: copperWall?.edge ?? slate.edge,
    dark: copperWall?.edge ?? slate.edge,
    ridge: slate.ridge,
  };
  const clayWall = theme.roofs[2] ?? theme.roofs[0];
  const clay: RoofPalette = {
    top: clayWall?.top ?? slate.top,
    edge: clayWall?.edge ?? slate.edge,
    dark: clayWall?.edge ?? slate.edge,
    ridge: slate.ridge,
  };
  const terracottaWall = theme.roofs[0] ?? slateWall;
  const terracotta: RoofPalette = {
    top: terracottaWall?.top ?? slate.top,
    edge: terracottaWall?.edge ?? slate.edge,
    dark: terracottaWall?.edge ?? slate.edge,
    ridge: slate.ridge,
  };
  const brickWall = theme.walls[2] ?? warmWall;
  const brick: WallPalettePlus = {
    light: brickWall?.light ?? stone.light,
    mid: brickWall?.mid ?? stone.mid,
    dark: brickWall?.dark ?? stone.dark,
    plinth: brickWall?.dark ?? stone.plinth,
  };
  const glassWall = theme.roofs[5] ?? slateWall;
  const glazing: GlassPalette = {
    top: glassWall?.top ?? slate.top,
    edge: glassWall?.edge ?? slate.edge,
    arch: theme.steel,
  };
  return {
    stone: { ...stone, plinth: greyWall?.dark ?? stone.plinth },
    greyStone,
    warm,
    brick,
    ochre,
    slate,
    copper,
    clay,
    terracotta,
    glazing,
    glassRib: theme.steel,
    roseGlass: theme.fugitive,
    window: theme.window,
    windowLit: theme.windowLit,
    water: theme.water ?? '#5c93ad',
    waterEdge: theme.waterEdge ?? '#3f6c82',
    waterLight: theme.windowLit ?? '#9bb2bd',
    face: theme.stationPad ?? '#f9f0da',
    rust: theme.rust,
    accent: theme.accent,
    glass: theme.windowLit,
    ink: theme.outline ?? theme.shadow,
    dark: theme.shadow,
    park: theme.park,
    parkEdge: theme.parkEdge,
    tree: theme.tree,
    treeLight: theme.treeLight,
    street: theme.sidewalk,
    padEdge: theme.blockEdge,
  };
}

/** Place a study's centre-at-origin coordinates onto the landmark's world spot. */
export function artFor(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  x: number,
  y: number,
  theme: RtsTheme,
  lineWidth: number,
): Art {
  return {
    ctx,
    ox: offsetX + (x - y) * ISO_X,
    oy: (x + y) * ISO_Y,
    lineWidth,
    palette: palette(theme),
  };
}

function project(art: Art, x: number, y: number, z = 0): Point {
  return { x: (x - y) * ISO_X + art.ox, y: (x + y) * ISO_Y - z + art.oy };
}

function path(ctx: CanvasRenderingContext2D, points: readonly Point[]): void {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0]!.x, points[0]!.y);
  for (let index = 1; index < points.length; index += 1) ctx.lineTo(points[index]!.x, points[index]!.y);
}

function poly(art: Art, points: readonly WorldPoint[], fill: string, stroke = art.palette.ink, lineWidth = art.lineWidth): void {
  const screen = points.map((point) => project(art, point[0], point[1], point[2]));
  path(art.ctx, screen);
  art.ctx.closePath();
  art.ctx.fillStyle = fill;
  art.ctx.fill();
  if (stroke !== '') {
    art.ctx.strokeStyle = stroke;
    art.ctx.lineWidth = lineWidth;
    art.ctx.stroke();
  }
}

function seg(art: Art, a: WorldPoint, b: WorldPoint, stroke = art.palette.ink, lineWidth = art.lineWidth): void {
  const from = project(art, a[0], a[1], a[2]);
  const to = project(art, b[0], b[1], b[2]);
  art.ctx.beginPath();
  art.ctx.moveTo(from.x, from.y);
  art.ctx.lineTo(to.x, to.y);
  art.ctx.strokeStyle = stroke;
  art.ctx.lineWidth = lineWidth;
  art.ctx.stroke();
}

function lineWorld(art: Art, points: readonly WorldPoint[], stroke: string, lineWidth: number): void {
  path(art.ctx, points.map((point) => project(art, point[0], point[1], point[2])));
  art.ctx.strokeStyle = stroke;
  art.ctx.lineWidth = lineWidth;
  art.ctx.stroke();
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function rawPrism(
  art: Art,
  x0: number,
  y0: number,
  w: number,
  h: number,
  z0: number,
  z1: number,
  pal: WallPalettePlus,
  roofTop: string | null = null,
  lineWidth = art.lineWidth,
): void {
  const x1 = x0 + w;
  const y1 = y0 + h;
  poly(art, [wp(x0, y1, z0), wp(x1, y1, z0), wp(x1, y1, z1), wp(x0, y1, z1)], pal.light, art.palette.ink, lineWidth);
  poly(art, [wp(x1, y0, z0), wp(x1, y1, z0), wp(x1, y1, z1), wp(x1, y0, z1)], pal.dark, art.palette.ink, lineWidth);
  if (roofTop !== null) {
    poly(art, [wp(x0, y0, z1), wp(x1, y0, z1), wp(x1, y1, z1), wp(x0, y1, z1)], roofTop, art.palette.ink, lineWidth);
  }
}

/** Flat world-space ellipse, for plaza paving and fountain basins. */
function disc(
  art: Art,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  z: number,
  fill: string,
  stroke: string,
  lineWidth: number,
): void {
  const points: WorldPoint[] = [];
  for (let index = 0; index < 32; index += 1) {
    const angle = (index / 32) * Math.PI * 2;
    points.push(wp(cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry, z));
  }
  poly(art, points, fill, stroke, lineWidth);
}

/** Tapered shaft with a pyramidion, for the Old Square obelisk. */
function obelisk(
  art: Art,
  cx: number,
  cy: number,
  h0: number,
  h1: number,
  z0: number,
  z1: number,
  tipZ: number,
  pal: WallPalettePlus,
  roof: RoofPalette,
  lineWidth: number,
): void {
  const p = (dx: number, dy: number, z: number, h: number): WorldPoint => wp(cx + dx * h, cy + dy * h, z);
  poly(art, [p(-1, 1, z0, h0), p(1, 1, z0, h0), p(1, 1, z1, h1), p(-1, 1, z1, h1)], pal.light, art.palette.ink, lineWidth);
  poly(art, [p(1, -1, z0, h0), p(1, 1, z0, h0), p(1, 1, z1, h1), p(1, -1, z1, h1)], pal.dark, art.palette.ink, lineWidth);
  const apex = wp(cx, cy, tipZ);
  poly(art, [p(-1, 1, z1, h1), p(1, 1, z1, h1), apex], roof.top, art.palette.ink, lineWidth * 0.9);
  poly(art, [p(1, 1, z1, h1), p(1, -1, z1, h1), apex], roof.edge, art.palette.ink, lineWidth * 0.9);
}

/** Windows skewed onto a wall plane from (xA,yA) to (xB,yB), z0 to z1. */
function isoWindowGrid(
  art: Art,
  xA: number,
  yA: number,
  xB: number,
  yB: number,
  z0: number,
  z1: number,
  cols: number,
  rows: number,
  colour: string,
  arched = false,
): void {
  for (let row = 0; row < rows; row += 1) {
    const v0 = 0.18 + (row / rows) * 0.68;
    const v1 = v0 + (0.68 / rows) * 0.62;
    const zb = lerp(z0, z1, v0);
    const zt = lerp(z0, z1, v1);
    for (let col = 0; col < cols; col += 1) {
      const u0 = 0.08 + ((col + 0.18) / cols) * 0.84;
      const u1 = u0 + (0.84 / cols) * 0.55;
      const um = (u0 + u1) / 2;
      const px0 = lerp(xA, xB, u0);
      const py0 = lerp(yA, yB, u0);
      const px1 = lerp(xA, xB, u1);
      const py1 = lerp(yA, yB, u1);
      const pxm = lerp(xA, xB, um);
      const pym = lerp(yA, yB, um);
      if (arched && row === rows - 1) {
        const archZ = zt + (zt - zb) * 0.32;
        poly(art, [wp(px0, py0, zb), wp(px1, py1, zb), wp(px1, py1, zt), wp(pxm, pym, archZ), wp(px0, py0, zt)], colour, art.palette.ink, art.lineWidth * 0.45);
      } else {
        poly(art, [wp(px0, py0, zb), wp(px1, py1, zb), wp(px1, py1, zt), wp(px0, py0, zt)], colour, art.palette.ink, art.lineWidth * 0.45);
      }
    }
  }
}

function isoArchedWindows(
  art: Art,
  xA: number,
  yA: number,
  xB: number,
  yB: number,
  z0: number,
  z1: number,
  cols: number,
  colour: string,
): void {
  isoWindowGrid(art, xA, yA, xB, yB, z0, z1, cols, 1, colour, true);
}

/** A clock face skewed onto the visible SW or SE wall plane. */
function isoClock(art: Art, x: number, y: number, z: number, radius: number, face: 'sw' | 'se'): void {
  const steps = 20;
  const points: WorldPoint[] = [];
  for (let index = 0; index < steps; index += 1) {
    const angle = (index / steps) * Math.PI * 2;
    const dx = Math.cos(angle) * radius;
    const dz = Math.sin(angle) * radius;
    points.push(face === 'sw' ? wp(x + dx, y, z + dz) : wp(x, y - dx, z + dz));
  }
  poly(art, points, art.palette.face, art.palette.dark, art.lineWidth * 0.95);
  seg(art, wp(x, y, z), face === 'sw' ? wp(x, y, z + radius * 0.65) : wp(x, y, z + radius * 0.65), art.palette.dark, art.lineWidth * 0.9);
  seg(art, wp(x, y, z), face === 'sw' ? wp(x + radius * 0.5, y, z) : wp(x, y - radius * 0.5, z), art.palette.dark, art.lineWidth * 0.8);
}

/** Faceted roof cap with optional finial cross and corner pinnacles. */
function spireCap(
  art: Art,
  cx: number,
  cy: number,
  half: number,
  baseZ: number,
  height: number,
  roof: RoofPalette,
  cross = false,
  pinnacles = false,
  pal: WallPalettePlus = art.palette.stone,
): void {
  const a = wp(cx - half, cy - half, baseZ);
  const b = wp(cx + half, cy - half, baseZ);
  const c = wp(cx + half, cy + half, baseZ);
  const d = wp(cx - half, cy + half, baseZ);
  const xm = wp(cx, cy + half, baseZ);
  const ym = wp(cx + half, cy, baseZ);
  const apex = wp(cx, cy, baseZ + height);
  poly(art, [d, xm, apex], roof.top, art.palette.ink, art.lineWidth * 0.95);
  poly(art, [xm, c, apex], roof.edge, art.palette.ink, art.lineWidth * 0.95);
  poly(art, [c, ym, apex], roof.edge, art.palette.ink, art.lineWidth * 0.95);
  poly(art, [ym, b, apex], roof.dark, art.palette.ink, art.lineWidth * 0.95);
  if (pinnacles) {
    const pw = 1.8;
    const ph = 3.6;
    for (const [px, py] of [
      [cx - half + 0.6, cy + half - 0.6],
      [cx + half - 0.6, cy + half - 0.6],
      [cx + half - 0.6, cy - half + 0.6],
    ] as const) {
      rawPrism(art, px - pw / 2, py - pw / 2, pw, pw, baseZ, baseZ + ph, pal, roof.edge, art.lineWidth * 0.65);
    }
  }
  const tipZ = baseZ + height + (cross ? 5.5 : 3.5);
  seg(art, wp(cx, cy, baseZ + height), wp(cx, cy, tipZ), art.palette.dark, art.lineWidth * 1.15);
  if (cross) {
    const crossZ = lerp(baseZ + height, tipZ, 0.62);
    seg(art, wp(cx - 2.8, cy, crossZ), wp(cx + 2.8, cy, crossZ), art.palette.dark, art.lineWidth * 1.05);
  }
}

/** Faceted roof cap with a rectangular base (hip roof), optional cross/pinnacles. */
function spireCapRect(
  art: Art,
  cx: number,
  cy: number,
  hx: number,
  hy: number,
  baseZ: number,
  height: number,
  roof: RoofPalette,
  cross = false,
  pinnacles = false,
  pal: WallPalettePlus = art.palette.stone,
): void {
  const b = wp(cx + hx, cy - hy, baseZ);
  const c = wp(cx + hx, cy + hy, baseZ);
  const d = wp(cx - hx, cy + hy, baseZ);
  const xm = wp(cx, cy + hy, baseZ);
  const ym = wp(cx + hx, cy, baseZ);
  const apex = wp(cx, cy, baseZ + height);
  poly(art, [d, xm, apex], roof.top, art.palette.ink, art.lineWidth * 0.95);
  poly(art, [xm, c, apex], roof.edge, art.palette.ink, art.lineWidth * 0.95);
  poly(art, [c, ym, apex], roof.edge, art.palette.ink, art.lineWidth * 0.95);
  poly(art, [ym, b, apex], roof.dark, art.palette.ink, art.lineWidth * 0.95);
  if (pinnacles) {
    const pw = 1.8;
    const ph = 3.6;
    for (const [px, py] of [
      [cx - hx + 0.6, cy + hy - 0.6],
      [cx + hx - 0.6, cy + hy - 0.6],
      [cx + hx - 0.6, cy - hy + 0.6],
    ] as const) {
      rawPrism(art, px - pw / 2, py - pw / 2, pw, pw, baseZ, baseZ + ph, pal, roof.edge, art.lineWidth * 0.65);
    }
  }
  const tipZ = baseZ + height + (cross ? 5.5 : 3.5);
  seg(art, wp(cx, cy, baseZ + height), wp(cx, cy, tipZ), art.palette.dark, art.lineWidth * 1.15);
  if (cross) {
    const crossZ = lerp(baseZ + height, tipZ, 0.62);
    seg(art, wp(cx - 2.8, cy, crossZ), wp(cx + 2.8, cy, crossZ), art.palette.dark, art.lineWidth * 1.05);
  }
}

/** Stepped mansard and lantern cupola for a civic tower. */
function cupolaCap(art: Art, cx: number, cy: number, w: number, baseZ: number, totalH: number, pal: WallPalettePlus, roof: RoofPalette): void {
  const h0 = w / 2;
  const h1 = w * 0.34;
  const z1 = baseZ + totalH * 0.42;
  poly(art, [wp(cx - h0, cy + h0, baseZ), wp(cx + h0, cy + h0, baseZ), wp(cx + h1, cy + h1, z1), wp(cx - h1, cy + h1, z1)], roof.top, art.palette.ink, art.lineWidth * 0.95);
  poly(art, [wp(cx + h0, cy - h0, baseZ), wp(cx + h0, cy + h0, baseZ), wp(cx + h1, cy + h1, z1), wp(cx + h1, cy - h1, z1)], roof.edge, art.palette.ink, art.lineWidth * 0.95);
  const lw = w * 0.52;
  const z2 = baseZ + totalH * 0.72;
  rawPrism(art, cx - lw / 2, cy - lw / 2, lw, lw, z1, z2, pal, roof.edge, art.lineWidth * 0.85);
  isoArchedWindows(art, cx - lw / 2, cy + lw / 2, cx + lw / 2, cy + lw / 2, z1 + 0.4, z2 - 0.4, 1, art.palette.window);
  spireCap(art, cx, cy, lw / 2 + 0.5, z2, totalH * 0.36, roof, false, false, pal);
}

/**
 * Gabled volume: the near gable end is ONE five-sided wall from ground to
 * ridge, so there is no box-plus-triangle seam across the facade.
 */
function gabledHall(
  art: Art,
  x0: number,
  y0: number,
  w: number,
  h: number,
  z0: number,
  z1: number,
  rise: number,
  axis: 'x' | 'y',
  pal: WallPalettePlus,
  roof: RoofPalette,
  opts: HallOptions = {},
): void {
  const x1 = x0 + w;
  const y1 = y0 + h;
  const xm = x0 + w / 2;
  const ym = y0 + h / 2;
  const overhang = opts.overhang ?? 1.2;
  const plinthH = opts.plinth ?? 2.2;
  if (axis === 'x') {
    poly(art, [wp(x0, y1, z0), wp(x1, y1, z0), wp(x1, y1, z1), wp(x0, y1, z1)], pal.light);
    poly(art, [wp(x1, y0, z0), wp(x1, y1, z0), wp(x1, y1, z1), wp(x1, ym, z1 + rise), wp(x1, y0, z1)], pal.dark);
    if (plinthH > 0 && z0 === 0) {
      poly(art, [wp(x0, y1, 0), wp(x1, y1, 0), wp(x1, y1, plinthH), wp(x0, y1, plinthH)], pal.plinth, art.palette.ink, art.lineWidth * 0.7);
      poly(art, [wp(x1, y0, 0), wp(x1, y1, 0), wp(x1, y1, plinthH), wp(x1, y0, plinthH)], pal.plinth, art.palette.ink, art.lineWidth * 0.7);
    }
    opts.windowsSW?.(art, x0, y1, x1, y1, z0, z1);
    opts.windowsSE?.(art, x1, y1, x1, y0, z0, z1, rise);
    seg(art, wp(x0, y1, z1), wp(x1, y1, z1), art.palette.ink, art.lineWidth * 1.2);
    const rx0 = x0 - overhang;
    const rx1 = x1 + overhang;
    const ry0 = y0 - overhang;
    const ry1 = y1 + overhang;
    poly(art, [wp(rx0, ry0, z1), wp(rx1, ry0, z1), wp(rx1, ym, z1 + rise), wp(rx0, ym, z1 + rise)], roof.edge, art.palette.ink, art.lineWidth * 0.95);
    poly(art, [wp(rx0, ym, z1 + rise), wp(rx1, ym, z1 + rise), wp(rx1, ry1, z1), wp(rx0, ry1, z1)], roof.top, art.palette.ink, art.lineWidth * 1.05);
    for (let t = 0.28; t <= 0.75; t += 0.24) {
      const y = ym + (ry1 - ym) * t;
      const z = z1 + rise * (1 - t);
      seg(art, wp(rx0, y, z), wp(rx1, y, z), roof.edge, art.lineWidth * 0.55);
    }
    seg(art, wp(rx0, ym, z1 + rise), wp(rx1, ym, z1 + rise), roof.ridge, art.lineWidth * 0.9);
    if (opts.verge !== false) {
      seg(art, wp(rx1, ry0, z1), wp(rx1, ym, z1 + rise), art.palette.dark, art.lineWidth * 1.3);
      seg(art, wp(rx1, ym, z1 + rise), wp(rx1, ry1, z1), art.palette.dark, art.lineWidth * 1.3);
    }
  } else {
    poly(art, [wp(x1, y0, z0), wp(x1, y1, z0), wp(x1, y1, z1), wp(x1, y0, z1)], pal.dark);
    poly(art, [wp(x0, y1, z0), wp(x1, y1, z0), wp(x1, y1, z1), wp(xm, y1, z1 + rise), wp(x0, y1, z1)], pal.light);
    if (plinthH > 0 && z0 === 0) {
      poly(art, [wp(x0, y1, 0), wp(x1, y1, 0), wp(x1, y1, plinthH), wp(x0, y1, plinthH)], pal.plinth, art.palette.ink, art.lineWidth * 0.7);
      poly(art, [wp(x1, y0, 0), wp(x1, y1, 0), wp(x1, y1, plinthH), wp(x1, y0, plinthH)], pal.plinth, art.palette.ink, art.lineWidth * 0.7);
    }
    opts.windowsSW?.(art, x0, y1, x1, y1, z0, z1, rise);
    opts.windowsSE?.(art, x1, y1, x1, y0, z0, z1);
    const rx0 = x0 - overhang;
    const rx1 = x1 + overhang;
    const ry0 = y0 - overhang;
    const ry1 = y1 + overhang;
    poly(art, [wp(rx0, ry0, z1), wp(xm, ry0, z1 + rise), wp(xm, ry1, z1 + rise), wp(rx0, ry1, z1)], roof.top, art.palette.ink, art.lineWidth * 0.95);
    poly(art, [wp(xm, ry0, z1 + rise), wp(rx1, ry0, z1), wp(rx1, ry1, z1), wp(xm, ry1, z1 + rise)], roof.edge, art.palette.ink, art.lineWidth * 1.05);
    seg(art, wp(rx0, ry1, z1), wp(xm, ry1, z1 + rise), art.palette.dark, art.lineWidth * 1.3);
    seg(art, wp(xm, ry1, z1 + rise), wp(rx1, ry1, z1), art.palette.dark, art.lineWidth * 1.3);
  }
}

/** A real grandstand: stepped seating, back wall with clock/press box, cantilevered canopy. */
function grandstandArt(
  art: Art,
  x0: number,
  y0: number,
  w: number,
  h: number,
  z0: number,
  z1: number,
  pal: WallPalettePlus,
  roof: RoofPalette,
): void {
  const x1 = x0 + w;
  const y1 = y0 + h;
  const xm = x0 + w / 2;
  const backDepth = 1.4;
  const backY = y0 + backDepth;
  const baseH = 1.1;

  // Back wall: a tall, solid facade with windows, a clock and a press box above.
  poly(art, [wp(x0, backY, z0), wp(x1, backY, z0), wp(x1, backY, z1), wp(x0, backY, z1)], pal.light, art.palette.ink, art.lineWidth);
  poly(art, [wp(x1, y0, z0), wp(x1, backY, z0), wp(x1, backY, z1), wp(x1, y0, z1)], pal.dark, art.palette.ink, art.lineWidth);
  poly(art, [wp(x0, y0, z0), wp(x0, backY, z0), wp(x0, backY, z1), wp(x0, y0, z1)], pal.dark, art.palette.ink, art.lineWidth);
  poly(art, [wp(x0, y0, z1), wp(x1, y0, z1), wp(x1, backY, z1), wp(x0, backY, z1)], pal.mid, art.palette.ink, art.lineWidth * 0.8);

  // Low base wall and side returns, in a neutral stone tone (no brown plinth stripe).
  poly(art, [wp(x0, y1, z0), wp(x1, y1, z0), wp(x1, y1, baseH), wp(x0, y1, baseH)], pal.mid, art.palette.ink, art.lineWidth * 0.8);
  poly(art, [wp(x1, y0, z0), wp(x1, y1, z0), wp(x1, y1, baseH), wp(x1, y0, baseH)], pal.dark, art.palette.ink, art.lineWidth * 0.8);
  poly(art, [wp(x0, y0, z0), wp(x0, y1, z0), wp(x0, y1, baseH), wp(x0, y0, baseH)], pal.dark, art.palette.ink, art.lineWidth * 0.8);

  // Four stepped rows of seating, drawn back-to-front so each row overlaps the one before.
  const rowCount = 4;
  const rowDepth = 1.45;
  const rowRise = 1.25;
  const seatH = 0.8;
  for (let row = rowCount - 1; row >= 0; row -= 1) {
    const zRow = z0 + baseH + row * rowRise;
    const frontEdge = y1 - 0.8 - row * rowDepth;
    const backEdge = frontEdge - rowDepth;
    const zFront = zRow - 0.18;
    poly(
      art,
      [
        wp(x0, backEdge, zRow),
        wp(x1, backEdge, zRow),
        wp(x1, frontEdge, zFront),
        wp(x0, frontEdge, zFront),
      ],
      row === 0 ? pal.light : pal.mid,
      art.palette.ink,
      art.lineWidth * 0.65,
    );
    poly(
      art,
      [
        wp(x0, frontEdge, zFront),
        wp(x1, frontEdge, zFront),
        wp(x1, frontEdge, zFront + seatH),
        wp(x0, frontEdge, zFront + seatH),
      ],
      pal.dark,
      art.palette.ink,
      art.lineWidth * 0.6,
    );
    const seats = 26;
    for (let seat = 0; seat <= seats; seat += 1) {
      const sx = lerp(x0 + 0.6, x1 - 0.6, seat / seats);
      seg(
        art,
        wp(sx, frontEdge, zFront + 0.2),
        wp(sx, frontEdge, zFront + seatH - 0.1),
        pal.light,
        art.lineWidth * 0.8,
      );
    }
    seg(
      art,
      wp(x0 + 0.4, backEdge, zRow + 0.25),
      wp(x1 - 0.4, backEdge, zRow + 0.25),
      art.palette.ink,
      art.lineWidth * 0.7,
    );
  }

  // Front balustrade with posts and a top rail.
  poly(art, [wp(x0, y1, z0), wp(x1, y1, z0), wp(x1, y1, baseH + 0.4), wp(x0, y1, baseH + 0.4)], pal.light, art.palette.ink, art.lineWidth * 0.8);
  for (let px = x0 + 1; px < x1; px += 3.5) {
    seg(art, wp(px, y1, baseH), wp(px, y1, baseH + 1.6), art.palette.ink, art.lineWidth * 0.7);
  }
  seg(art, wp(x0, y1, baseH + 1.6), wp(x1, y1, baseH + 1.6), art.palette.ink, art.lineWidth * 1.0);

  // Windows on the back wall, then the clock above them.
  isoWindowGrid(art, x0 + 1.2, backY, x1 - 1.2, backY, z0 + 7.6, z0 + 9.8, 14, 1, art.palette.windowLit);
  isoClock(art, xm, backY, z1 - 1.0, 1.6, 'sw');

  // Press box / cupola at the back centre.
  const boxW = w * 0.3;
  const boxD = 1.6;
  const boxZ0 = z1 - 0.4;
  const boxZ1 = z1 + 1.6;
  rawPrism(art, xm - boxW / 2, y0 + 0.4, boxW, boxD, boxZ0, boxZ1, pal, roof.top, art.lineWidth * 0.8);
  poly(
    art,
    [
      wp(xm - boxW / 2 - 0.6, y0 + 0.4 - 0.6, boxZ1),
      wp(xm + boxW / 2 + 0.6, y0 + 0.4 - 0.6, boxZ1),
      wp(xm + boxW / 2 + 0.6, y0 + 0.4 + boxD + 0.6, boxZ1),
      wp(xm - boxW / 2 - 0.6, y0 + 0.4 + boxD + 0.6, boxZ1),
    ],
    roof.edge,
    art.palette.ink,
    art.lineWidth * 0.8,
  );

  // Cantilevered canopy over the tiers, sloping down to the front with a fascia.
  const canopyBackZ = z1 - 1.2;
  const canopyFrontZ = z1 - 2.8;
  const frontOverhang = 1.2;
  const backOverhang = 1.2;
  poly(
    art,
    [
      wp(x0 - 1.0, y0 - backOverhang, canopyBackZ),
      wp(x1 + 1.0, y0 - backOverhang, canopyBackZ),
      wp(x1 + 1.0, y1 + frontOverhang, canopyFrontZ),
      wp(x0 - 1.0, y1 + frontOverhang, canopyFrontZ),
    ],
    roof.top,
    art.palette.ink,
    art.lineWidth * 1.0,
  );
  poly(
    art,
    [
      wp(x0 - 1.0, y1 + frontOverhang, canopyFrontZ),
      wp(x1 + 1.0, y1 + frontOverhang, canopyFrontZ),
      wp(x1 + 1.0, y1 + frontOverhang, canopyFrontZ - 1.4),
      wp(x0 - 1.0, y1 + frontOverhang, canopyFrontZ - 1.4),
    ],
    roof.edge,
    art.palette.ink,
    art.lineWidth * 0.9,
  );
  poly(
    art,
    [
      wp(x0 - 1.0, y0 - backOverhang, canopyBackZ),
      wp(x0 - 1.0, y1 + frontOverhang, canopyFrontZ),
      wp(x0 - 1.0, y1 + frontOverhang, canopyFrontZ - 1.4),
      wp(x0 - 1.0, y0 - backOverhang, canopyBackZ - 1.4),
    ],
    roof.edge,
    art.palette.ink,
    art.lineWidth * 0.9,
  );
  poly(
    art,
    [
      wp(x1 + 1.0, y0 - backOverhang, canopyBackZ),
      wp(x1 + 1.0, y1 + frontOverhang, canopyFrontZ),
      wp(x1 + 1.0, y1 + frontOverhang, canopyFrontZ - 1.4),
      wp(x1 + 1.0, y0 - backOverhang, canopyBackZ - 1.4),
    ],
    roof.edge,
    art.palette.ink,
    art.lineWidth * 0.9,
  );
  poly(
    art,
    [
      wp(x0 - 1.0, y0 - backOverhang, canopyBackZ),
      wp(x1 + 1.0, y0 - backOverhang, canopyBackZ),
      wp(x1 + 1.0, y0 - backOverhang, canopyBackZ - 0.8),
      wp(x0 - 1.0, y0 - backOverhang, canopyBackZ - 0.8),
    ],
    roof.edge,
    art.palette.ink,
    art.lineWidth * 0.9,
  );
  for (const px of [x0 + 2, xm, x1 - 2]) {
    seg(
      art,
      wp(px, y0 - backOverhang + 0.2, z0 + baseH),
      wp(px, y0 - backOverhang + 0.2, canopyBackZ),
      art.palette.ink,
      art.lineWidth * 0.8,
    );
  }

  // Clock on the front fascia, visible from the field.
  isoClock(art, xm, y1 + frontOverhang, canopyFrontZ - 0.6, 0.9, 'sw');

  // Press box tower at the east end, above the roofline.
  const towerW = 4.0;
  const towerD = 4.0;
  const towerX = x1 - towerW / 2 + 0.5;
  const towerY = y1 - 2.0;
  const towerZ0 = canopyFrontZ - 0.8;
  const towerZ1 = canopyFrontZ + 3.2;
  // Base plinth: overlaps the stand roof/east end so the tower reads as planted.
  poly(
    art,
    [
      wp(towerX - towerW / 2 - 0.8, towerY - towerD / 2 - 0.8, towerZ0 - 0.6),
      wp(towerX + towerW / 2 + 0.8, towerY - towerD / 2 - 0.8, towerZ0 - 0.6),
      wp(towerX + towerW / 2 + 0.8, towerY + towerD / 2 + 0.8, towerZ0 - 0.6),
      wp(towerX - towerW / 2 - 0.8, towerY + towerD / 2 + 0.8, towerZ0 - 0.6),
    ],
    pal.mid,
    art.palette.ink,
    art.lineWidth * 0.8,
  );
  rawPrism(art, towerX - towerW / 2, towerY - towerD / 2, towerW, towerD, towerZ0, towerZ1, pal, roof.top, art.lineWidth * 0.8);
  isoClock(art, towerX, towerY + towerD / 2, towerZ0 + 1.8, 1.3, 'sw');
  poly(
    art,
    [
      wp(towerX - towerW / 2 - 0.5, towerY - towerD / 2 - 0.5, towerZ1),
      wp(towerX + towerW / 2 + 0.5, towerY - towerD / 2 - 0.5, towerZ1),
      wp(towerX + towerW / 2 + 0.5, towerY + towerD / 2 + 0.5, towerZ1),
      wp(towerX - towerW / 2 - 0.5, towerY + towerD / 2 + 0.5, towerZ1),
    ],
    roof.edge,
    art.palette.ink,
    art.lineWidth * 0.8,
  );
}

/** Hipped volume painted strictly back-to-front: no back slope over a front one. */
function hippedHall(
  art: Art,
  x0: number,
  y0: number,
  w: number,
  h: number,
  z0: number,
  z1: number,
  rise: number,
  pal: WallPalettePlus,
  roof: RoofPalette,
  opts: HallOptions = {},
): void {
  const x1 = x0 + w;
  const y1 = y0 + h;
  const ym = y0 + h / 2;
  const overhang = opts.overhang ?? 1.3;
  const plinthH = opts.plinth ?? 2.4;
  poly(art, [wp(x0, y1, z0), wp(x1, y1, z0), wp(x1, y1, z1), wp(x0, y1, z1)], pal.light);
  poly(art, [wp(x1, y0, z0), wp(x1, y1, z0), wp(x1, y1, z1), wp(x1, y0, z1)], pal.dark);
  if (plinthH > 0 && z0 === 0) {
    poly(art, [wp(x0, y1, 0), wp(x1, y1, 0), wp(x1, y1, plinthH), wp(x0, y1, plinthH)], pal.plinth, art.palette.ink, art.lineWidth * 0.7);
    poly(art, [wp(x1, y0, 0), wp(x1, y1, 0), wp(x1, y1, plinthH), wp(x1, y0, plinthH)], pal.plinth, art.palette.ink, art.lineWidth * 0.7);
  }
  opts.windowsSW?.(art, x0, y1, x1, y1, z0, z1);
  opts.windowsSE?.(art, x1, y1, x1, y0, z0, z1);
  const cornice = z1 - 1.1;
  poly(art, [wp(x0 - 0.5, y1 + 0.5, cornice), wp(x1 + 0.5, y1 + 0.5, cornice), wp(x1 + 0.5, y1 + 0.5, z1), wp(x0 - 0.5, y1 + 0.5, z1)], pal.mid, art.palette.ink, art.lineWidth * 0.75);
  poly(art, [wp(x1 + 0.5, y0 - 0.5, cornice), wp(x1 + 0.5, y1 + 0.5, cornice), wp(x1 + 0.5, y1 + 0.5, z1), wp(x1 + 0.5, y0 - 0.5, z1)], pal.dark, art.palette.ink, art.lineWidth * 0.75);
  const rx0 = x0 - overhang;
  const rx1 = x1 + overhang;
  const ry0 = y0 - overhang;
  const ry1 = y1 + overhang;
  const inset = Math.min(rx1 - rx0, ry1 - ry0) * 0.45;
  const ra = wp(rx0 + inset, ym, z1 + rise);
  const rb = wp(rx1 - inset, ym, z1 + rise);
  poly(art, [wp(rx0, ry0, z1), wp(rx1, ry0, z1), rb, ra], roof.edge, art.palette.ink, art.lineWidth * 0.9);
  poly(art, [wp(rx0, ry0, z1), ra, wp(rx0, ry1, z1)], roof.top, art.palette.ink, art.lineWidth * 0.9);
  poly(art, [ra, rb, wp(rx1, ry1, z1), wp(rx0, ry1, z1)], roof.top, art.palette.ink, art.lineWidth * 1.05);
  poly(art, [rb, wp(rx1, ry0, z1), wp(rx1, ry1, z1)], roof.edge, art.palette.ink, art.lineWidth * 1.05);
  for (let t = 0.33; t <= 0.7; t += 0.33) {
    const left = wp(lerp(ra[0], rx0, t), lerp(ra[1], ry1, t), lerp(ra[2], z1, t));
    const right = wp(lerp(rb[0], rx1, t), lerp(rb[1], ry1, t), lerp(rb[2], z1, t));
    seg(art, left, right, roof.edge, art.lineWidth * 0.55);
  }
  seg(art, ra, rb, roof.ridge, art.lineWidth);
}

/**
 * Tower rising through a pitched roof. Its side wall ends in a chevron that
 * matches the roof height at the front, centre and back, so no buried wall
 * paints across the roof slope.
 */
function saddleTower(
  art: Art,
  cx: number,
  cy: number,
  tw: number,
  td: number,
  eaveZ: number,
  roofRise: number,
  hallHalfD: number,
  towerZ: number,
  pal: WallPalettePlus,
  roof: RoofPalette,
  opts: TowerOptions = {},
): void {
  const x0 = cx - tw / 2;
  const x1 = cx + tw / 2;
  const y0 = cy - td / 2;
  const y1 = cy + td / 2;
  const zRidge = eaveZ + roofRise;
  const zEnd = eaveZ + roofRise * (1 - td / 2 / hallHalfD);
  seg(art, wp(x0, y1, zEnd), wp(x1, y1, zEnd), art.palette.dark, art.lineWidth * 1.2);
  seg(art, wp(x1, y1, zEnd), wp(x1, cy, zRidge), art.palette.dark, art.lineWidth * 1.2);
  seg(art, wp(x1, cy, zRidge), wp(x1, y0, zEnd), art.palette.dark, art.lineWidth * 1.2);
  poly(art, [wp(x0, y1, zEnd), wp(x1, y1, zEnd), wp(x1, y1, towerZ), wp(x0, y1, towerZ)], pal.light, art.palette.ink);
  poly(art, [wp(x1, y0, zEnd), wp(x1, cy, zRidge), wp(x1, y1, zEnd), wp(x1, y1, towerZ), wp(x1, y0, towerZ)], pal.dark, art.palette.ink);
  const bandZ = zRidge + (towerZ - zRidge) * 0.32;
  seg(art, wp(x0, y1, bandZ), wp(x1, y1, bandZ), art.palette.ink, art.lineWidth * 0.8);
  seg(art, wp(x1, y0, bandZ), wp(x1, y1, bandZ), art.palette.ink, art.lineWidth * 0.8);
  if (opts.belfry === true) {
    isoArchedWindows(art, x0, y1, x1, y1, bandZ + 1.2, towerZ - 2.2, 2, art.palette.window);
    isoArchedWindows(art, x1, y1, x1, y0, bandZ + 1.2, towerZ - 2.2, 2, art.palette.window);
  }
  if (opts.clockZ !== undefined) {
    isoClock(art, cx, y1, opts.clockZ, opts.clockR ?? 2.8, 'sw');
    isoClock(art, x1, cy, opts.clockZ, (opts.clockR ?? 2.8) * 0.9, 'se');
  }
  poly(art, [wp(x0 - 0.4, y1 + 0.4, towerZ - 1), wp(x1 + 0.4, y1 + 0.4, towerZ - 1), wp(x1 + 0.4, y1 + 0.4, towerZ), wp(x0 - 0.4, y1 + 0.4, towerZ)], pal.mid, art.palette.ink, art.lineWidth * 0.8);
  poly(art, [wp(x1 + 0.4, y0 - 0.4, towerZ - 1), wp(x1 + 0.4, y1 + 0.4, towerZ - 1), wp(x1 + 0.4, y1 + 0.4, towerZ), wp(x1 + 0.4, y0 - 0.4, towerZ)], pal.dark, art.palette.ink, art.lineWidth * 0.8);
  if (opts.cap === 'cupola') {
    cupolaCap(art, cx, cy, tw + 0.8, towerZ, opts.spireH ?? 12, pal, roof);
  } else {
    spireCap(art, cx, cy, (tw + 1) / 2, towerZ, opts.spireH ?? 11, roof, opts.cross === true, opts.pinnacles === true);
  }
}

/** Portico whose pediment roof pitches back into the main facade. */
function classicalPortico(
  art: Art,
  cx: number,
  yFront: number,
  w: number,
  depth: number,
  z0: number,
  z1: number,
  pedRise: number,
  cols: number,
  pal: WallPalettePlus,
  roof: RoofPalette,
): void {
  const x0 = cx - w / 2;
  const x1 = cx + w / 2;
  const y1 = yFront + depth;
  const stepH = 2.4;
  rawPrism(art, x0 - 1, yFront, w + 2, depth + 2.4, 0, stepH, { ...pal, light: pal.mid, dark: pal.plinth }, pal.light, art.lineWidth * 0.8);
  poly(art, [wp(x0 + 1, y1 - 0.8, stepH), wp(x1 - 1, y1 - 0.8, stepH), wp(x1 - 1, y1 - 0.8, z1 - 1.8), wp(x0 + 1, y1 - 0.8, z1 - 1.8)], art.palette.window, art.palette.ink, art.lineWidth * 0.6);
  poly(art, [wp(x1, yFront, stepH), wp(x1, y1, stepH), wp(x1, y1, z1), wp(x1, yFront, z1)], pal.dark, art.palette.ink, art.lineWidth * 0.95);
  const colW = (w / cols) * 0.34;
  for (let index = 0; index < cols; index += 1) {
    const u = (index + 0.5) / cols;
    const colX = x0 + 1.2 + u * (w - 2.4) - colW / 2;
    rawPrism(art, colX, y1 - 1.1, colW, 1.1, stepH, z1 - 1.6, pal, null, art.lineWidth * 0.75);
  }
  poly(art, [wp(x0 - 0.5, y1, z1 - 1.8), wp(x1 + 0.5, y1, z1 - 1.8), wp(x1 + 0.5, y1, z1), wp(x0 - 0.5, y1, z1)], pal.light, art.palette.ink, art.lineWidth * 0.9);
  poly(art, [wp(cx, yFront, z1 + pedRise), wp(x1 + 0.8, yFront, z1), wp(x1 + 0.8, y1 + 0.5, z1), wp(cx, y1 + 0.5, z1 + pedRise)], roof.edge, art.palette.ink, art.lineWidth * 0.95);
  poly(art, [wp(x0 - 0.8, yFront, z1), wp(cx, yFront, z1 + pedRise), wp(cx, y1 + 0.5, z1 + pedRise), wp(x0 - 0.8, y1 + 0.5, z1)], roof.top, art.palette.ink, art.lineWidth * 0.95);
  poly(art, [wp(x0 - 0.6, y1 + 0.4, z1), wp(x1 + 0.6, y1 + 0.4, z1), wp(cx, y1 + 0.4, z1 + pedRise)], pal.light, art.palette.dark, art.lineWidth * 1.1);
  poly(art, [wp(x0 + 1.8, y1 + 0.45, z1 + 0.8), wp(x1 - 1.8, y1 + 0.45, z1 + 0.8), wp(cx, y1 + 0.45, z1 + pedRise - 1.1)], pal.mid, art.palette.ink, art.lineWidth * 0.7);
}

/** Approved Study A: saddle clock tower and a roofed classical portico. */
function townHallA(art: Art): void {
  const { stone, slate, window } = art.palette;
  hippedHall(art, -34, -17, 68, 34, 0, 18, 11, stone, slate, {
    windowsSW: (a, x0, y0, x1, y1, z0, z1) => {
      isoWindowGrid(a, x0, y0, -14, y1, z0 + 2, z1 - 1, 2, 2, window, true);
      isoWindowGrid(a, 14, y0, x1, y1, z0 + 2, z1 - 1, 2, 2, window, true);
    },
    windowsSE: (a, x0, y0, x1, y1, z0, z1) => isoWindowGrid(a, x0, y0, x1, y1, z0 + 2, z1 - 1, 4, 2, window, true),
  });
  saddleTower(art, 0, 0, 15, 15, 18, 11, 17, 45, stone, slate, {
    belfry: true,
    clockZ: 38.5,
    clockR: 3.1,
    spireH: 12,
  });
  classicalPortico(art, 0, 17, 26, 5.5, 0, 15.5, 6.5, 4, stone, slate);
}

/** Approved Study B: front pavilion and copper lantern cupola. */
function townHallB(art: Art): void {
  const { stone, slate, copper, window } = art.palette;
  hippedHall(art, -34, -16, 68, 32, 0, 18, 10.5, stone, slate, {
    windowsSW: (a, x0, y0, x1, y1, z0, z1) => {
      isoWindowGrid(a, x0, y0, -12, y1, z0 + 2, z1 - 1, 2, 2, window, true);
      isoWindowGrid(a, 12, y0, x1, y1, z0 + 2, z1 - 1, 2, 2, window, true);
    },
    windowsSE: (a, x0, y0, x1, y1, z0, z1) => isoWindowGrid(a, x0, y0, x1, y1, z0 + 2, z1 - 1, 4, 2, window, true),
  });
  saddleTower(art, 0, 0, 15, 15, 18, 10.5, 16, 42, stone, copper, {
    belfry: true,
    clockZ: 36,
    clockR: 3,
    cap: 'cupola',
    spireH: 14,
  });
  gabledHall(art, -12, 13, 24, 6, 0, 18, 7.5, 'y', stone, slate, {
    overhang: 1,
    windowsSW: (a, x0, y0, x1, y1) => {
      isoArchedWindows(a, x0 + 2, y0, x1 - 2, y1, 2.5, 10.5, 3, window);
      isoWindowGrid(a, x0 + 2, y0, x1 - 2, y1, 11, 16.5, 3, 1, window, false);
    },
  });
}

/** Stained-glass rose window, skewed onto a SW or SE wall plane. */
function isoRose(art: Art, x: number, y: number, z: number, radius: number, face: 'sw' | 'se'): void {
  const outer: WorldPoint[] = [];
  const inner: WorldPoint[] = [];
  const steps = 20;
  for (let index = 0; index < steps; index += 1) {
    const angle = (index / steps) * Math.PI * 2;
    const dx = Math.cos(angle) * radius;
    const dz = Math.sin(angle) * radius;
    outer.push(face === 'sw' ? wp(x + dx, y, z + dz) : wp(x, y - dx, z + dz));
    inner.push(face === 'sw' ? wp(x + dx * 0.45, y, z + dz * 0.45) : wp(x, y - dx * 0.45, z + dz * 0.45));
  }
  poly(art, outer, art.palette.window, art.palette.rust ?? art.palette.dark, art.lineWidth * 1.1);
  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2;
    const dx = Math.cos(angle) * radius;
    const dz = Math.sin(angle) * radius;
    seg(art, wp(x, y, z), face === 'sw' ? wp(x + dx, y, z + dz) : wp(x, y - dx, z + dz), art.palette.stone.mid, art.lineWidth * 0.65);
  }
  poly(art, inner, art.palette.roseGlass, art.palette.stone.mid, art.lineWidth * 0.7);
}

/** Approved Study A: continuous east end, flush tower base, tall spire. */
function cathedralA(art: Art): void {
  const { stone, warm, slate, window } = art.palette;
  gabledHall(art, -36, -16, 54, 32, 0, 18, 13, 'x', stone, slate, {
    windowsSW: (a, x0, y0, x1, y1) => {
      isoArchedWindows(a, x0 + 3, y0, x1 - 3, y1, 4.5, 15.5, 4, window);
      isoRose(a, -9, y0, 12.2, 3.5, 'sw');
    },
  });
  for (const bx of [-33, -21, 1, 13]) {
    rawPrism(art, bx, 16, 2.2, 2, 0, 14.5, warm, slate.edge, art.lineWidth * 0.75);
  }
  gabledHall(art, 17.5, -16, 16.5, 32, 0, 18, 13, 'x', stone, slate, {
    overhang: 1.1,
    windowsSW: (a, x0, y0, x1, y1) => isoArchedWindows(a, x0 + 2.5, y0, x1 - 2.5, y1, 4.5, 15.5, 2, window),
    windowsSE: (a, x0) => {
      isoArchedWindows(a, x0, 11, x0 + 16.5, -11, 4, 15.5, 3, window);
      isoRose(a, x0, 0, 22.5, 3.2, 'se');
    },
  });
  saddleTower(art, 25.5, 0, 15, 16, 18, 13, 16, 41, stone, slate, {
    belfry: true,
    spireH: 18,
    cross: true,
  });
}

/** Approved Study B: cruciform plan, projecting transept and crossing spire. */
function cathedralB(art: Art): void {
  const { stone, warm, slate, window } = art.palette;
  gabledHall(art, -35, -15, 70, 30, 0, 18, 13, 'x', stone, slate, {
    windowsSW: (a, x0, y0, x1, y1) => {
      isoArchedWindows(a, -33, y0, -11, y1, 4.5, 15.5, 3, window);
      isoArchedWindows(a, 13, y0, 33, y1, 4.5, 15.5, 2, window);
    },
    windowsSE: (a, x0, y0, x1, y1) => {
      isoArchedWindows(a, x0, 11, x1, -11, 4, 15, 3, window);
      isoRose(a, x0, 0, 22.5, 3.2, 'se');
    },
  });
  for (const bx of [-32, -21, 14, 29]) {
    rawPrism(art, bx, 15, 2, 2, 0, 14.5, warm, slate.edge, art.lineWidth * 0.7);
  }
  gabledHall(art, -8, 12, 20, 8.5, 0, 18, 11, 'y', stone, slate, {
    overhang: 1,
    windowsSW: (a, x0, y0, x1, y1) => {
      isoArchedWindows(a, x0 + 4.5, y0, x1 - 4.5, y1, 0.5, 10.5, 1, window);
      isoRose(a, 2, y0, 15.5, 3.3, 'sw');
    },
  });
  saddleTower(art, 2, 0, 15, 15, 23, 8, 15, 41, stone, slate, {
    belfry: true,
    spireH: 18,
    cross: true,
  });
}

/** Draw the seeded Cathedral variant (0 = A, 1 = B). */
export function drawCathedralArt(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  x: number,
  y: number,
  theme: RtsTheme,
  lineWidth: number,
  variant: number,
): void {
  const art = artFor(ctx, offsetX, x, y, theme, lineWidth);
  if (variant === 0) cathedralA(art);
  else cathedralB(art);
}

/** Closed glazed train shed: vault, iron ribs, purlins and a glazed end lunette. */
function trainShed(
  art: Art,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  zBase: number,
  archH: number,
  pal: WallPalettePlus,
  glass: GlassPalette,
): void {
  const steps = 14;
  const backArc: WorldPoint[] = [];
  const frontArc: WorldPoint[] = [];
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    const y = y0 + (y1 - y0) * t;
    const z = zBase + Math.sin(Math.PI * t) * archH;
    backArc.push(wp(x0, y, z));
    frontArc.push(wp(x1, y, z));
  }
  poly(art, [...backArc, ...[...frontArc].reverse()], glass.top, art.palette.ink);
  for (let rib = 1; rib <= 5; rib += 1) {
    const x = x0 + ((x1 - x0) * rib) / 6;
    const points: WorldPoint[] = [];
    for (let index = 0; index <= steps; index += 1) {
      const t = index / steps;
      points.push(wp(x, y0 + (y1 - y0) * t, zBase + Math.sin(Math.PI * t) * archH));
    }
    lineWorld(art, points, glass.edge, art.lineWidth * 0.85);
  }
  for (const t of [0.28, 0.5, 0.72]) {
    const y = y0 + (y1 - y0) * t;
    const z = zBase + Math.sin(Math.PI * t) * archH;
    seg(art, wp(x0, y, z), wp(x1, y, z), glass.arch, art.lineWidth * 0.65);
  }
  // The end wall closes the vault: without it the shed reads as an open tube.
  poly(art, [...frontArc, wp(x1, y1, zBase), wp(x1, y0, zBase)], pal.dark, art.palette.ink, art.lineWidth * 1.05);
  const innerArc: WorldPoint[] = [];
  for (let index = 1; index < steps; index += 1) {
    const t = index / steps;
    innerArc.push(wp(x1, y0 + 1.5 + (y1 - y0 - 3) * t, zBase + 1 + Math.sin(Math.PI * t) * (archH - 2.2)));
  }
  poly(art, innerArc, art.palette.window, art.palette.ink, art.lineWidth * 0.85);
}

/** Approved Study A: single vaulted shed, flush corner tower with a spire. */
function stationA(art: Art): void {
  const { stone, slate, clay, glazing, window } = art.palette;
  rawPrism(art, -38, -17, 62, 34, 0, 15, stone, slate.edge, art.lineWidth * 1.05);
  poly(art, [wp(-38, 17, 0), wp(24, 17, 0), wp(24, 17, 2.2), wp(-38, 17, 2.2)], stone.plinth, art.palette.ink, art.lineWidth * 0.75);
  isoArchedWindows(art, -36, 17, 22, 17, 2.2, 13, 5, window);
  poly(art, [wp(-32, 17, 6.2), wp(18, 17, 6.2), wp(18, 20.2, 5), wp(-32, 20.2, 5)], clay.top, art.palette.ink, art.lineWidth * 0.85);
  trainShed(art, -35, 23, -12, 12, 15, 13, stone, glazing);
  gabledHall(art, 24, -17, 14, 22, 0, 15, 5.5, 'y', stone, slate, {
    overhang: 0.9,
    windowsSE: (a, x0, y0, x1, y1) => isoArchedWindows(a, x0, y0 - 2, x1, y1 + 2, 3, 13, 3, window),
  });
  rawPrism(art, 24, 5, 14, 14, 0, 39, stone, slate.top, art.lineWidth * 1.05);
  poly(art, [wp(24, 19, 0), wp(38, 19, 0), wp(38, 19, 2.2), wp(24, 19, 2.2)], stone.plinth, art.palette.ink, art.lineWidth * 0.75);
  poly(art, [wp(38, 5, 0), wp(38, 19, 0), wp(38, 19, 2.2), wp(38, 5, 2.2)], stone.plinth, art.palette.ink, art.lineWidth * 0.75);
  for (const bandZ of [15, 25]) {
    seg(art, wp(24, 19, bandZ), wp(38, 19, bandZ), art.palette.ink, art.lineWidth * 0.9);
    seg(art, wp(38, 5, bandZ), wp(38, 19, bandZ), art.palette.ink, art.lineWidth * 0.9);
  }
  isoArchedWindows(art, 25.5, 19, 36.5, 19, 4, 22, 2, window);
  isoArchedWindows(art, 38, 17.5, 38, 6.5, 4, 22, 2, window);
  isoClock(art, 31, 19, 31, 3.1, 'sw');
  isoClock(art, 38, 12, 31, 2.9, 'se');
  spireCap(art, 31, 12, 7.4, 39, 13, slate, false, false, stone);
}

/** Approved Study B: twin sheds, hipped headhouse, cupola tower. */
function stationB(art: Art): void {
  const { warm, slate, glazing, window } = art.palette;
  trainShed(art, -36, 24, -16, -2, 13, 10, warm, glazing);
  trainShed(art, -36, 24, -2, 12, 13, 10, warm, glazing);
  hippedHall(art, -38, 8, 62, 10, 0, 16, 5.5, warm, slate, {
    overhang: 0.9,
    windowsSW: (a, x0, y0, x1, y1) => isoArchedWindows(a, -35, y0, 21, y1, 2.5, 13.5, 5, window),
  });
  rawPrism(art, 24, -16, 14, 20, 0, 14, warm, slate.edge);
  isoArchedWindows(art, 38, 2, 38, -14, 3, 12, 3, window);
  rawPrism(art, 24, 4, 14, 14, 0, 39, warm, slate.top, art.lineWidth * 1.05);
  for (const bandZ of [16, 26]) {
    seg(art, wp(24, 18, bandZ), wp(38, 18, bandZ), art.palette.ink, art.lineWidth * 0.9);
    seg(art, wp(38, 4, bandZ), wp(38, 18, bandZ), art.palette.ink, art.lineWidth * 0.9);
  }
  isoArchedWindows(art, 25.5, 18, 36.5, 18, 4, 23, 2, window);
  isoClock(art, 31, 18, 31.5, 3.1, 'sw');
  isoClock(art, 38, 11, 31.5, 2.9, 'se');
  cupolaCap(art, 31, 11, 14, 39, 14, warm, slate);
}

/** Draw the seeded Central Station variant (0 = A, 1 = B). */
export function drawStationArt(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  x: number,
  y: number,
  theme: RtsTheme,
  lineWidth: number,
  variant: number,
): void {
  const art = artFor(ctx, offsetX, x, y, theme, lineWidth);
  if (variant === 0) stationA(art);
  else stationB(art);
}

/** Approved Market Hall study: gabled hall, saddle lantern and isometric awnings. */
function marketA(art: Art): void {
  const { warm, ochre, clay, slate, window } = art.palette;
  gabledHall(art, -31, -15, 62, 30, 0, 12, 14, 'x', warm, clay, {
    windowsSW: (a, x0, y0, x1, y1, z0, z1) =>
      isoArchedWindows(a, x0 + 3, y0, x1 - 3, y1, 2, 11, 3, window),
    windowsSE: (a, x0, y0, x1, y1, z0, z1) => {
      isoArchedWindows(a, x0, 11, x1, -11, 2, 11, 3, window);
      isoClock(a, x0, 0, 18, 2.8, 'se');
    },
  });
  saddleTower(art, 0, 0, 12, 12, 12, 14, 15, 30, warm, slate, {
    belfry: true,
    spireH: 9,
  });
  for (let index = 0; index < 4; index += 1) {
    const sx = -25 + index * 13.5;
    const colour = index % 2 === 0 ? clay.top : ochre;
    poly(
      art,
      [[sx, 15, 5.5], [sx + 10, 15, 5.5], [sx + 10, 19.5, 3.2], [sx, 19.5, 3.2]],
      colour,
      art.palette.ink,
      0.8,
    );
  }
}

/** Draw the Market Hall at a landmark's world spot. */
export function drawMarketArt(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  x: number,
  y: number,
  theme: RtsTheme,
  lineWidth: number,
): void {
  const art = artFor(ctx, offsetX, x, y, theme, lineWidth);
  marketA(art);
}

/** Approved Sports Ground study: roofed grandstand + clubhouse pavilion. */
function sportsA(art: Art): void {
  const { warm, stone, clay } = art.palette;
  const grandstandRoof: RoofPalette = {
    top: '#7f8c94',
    edge: '#5e6a72',
    dark: '#5b666e',
    ridge: '#6d7880',
  };
  grandstandArt(art, -22, -24, 44, 8, 0, 12, warm, grandstandRoof);
  gabledHall(art, 42, -8, 8, 16, 0, 8, 4.5, 'y', stone, clay, {
    overhang: 0.9,
    plinth: 0,
  });
}

/** Draw the Sports Ground at a landmark's world spot. */
export function drawSportsGroundArt(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  x: number,
  y: number,
  theme: RtsTheme,
  lineWidth: number,
): void {
  const art = artFor(ctx, offsetX, x, y, theme, lineWidth);
  sportsA(art);
}

/** Draw the seeded Town Hall variant (0 = A, 1 = B) at a landmark's world spot. */
export function drawTownHallArt(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  x: number,
  y: number,
  theme: RtsTheme,
  lineWidth: number,
  variant: number,
): void {
  const art = artFor(ctx, offsetX, x, y, theme, lineWidth);
  if (variant === 0) townHallA(art);
  else townHallB(art);
}

/** Approved Old Square study: paved plaza, raised fountain, two-tier plinth, obelisk. */
function oldSquareA(art: Art): void {
  const p = art.palette;
  const halfW = 40;
  const halfD = 23;

  // Rectangular site pad, then the paving ellipses from the approved study.
  poly(
    art,
    [wp(-halfW, -halfD, 0), wp(halfW, -halfD, 0), wp(halfW, halfD, 0), wp(-halfW, halfD, 0)],
    p.stone.light,
    p.ink,
    art.lineWidth * 0.8,
  );
  disc(art, 0, 0, 28, 13, 0, p.face, p.ink, art.lineWidth * 1.2);
  disc(art, 0, 0, 22, 10, 0, 'none', p.ink, art.lineWidth * 0.7);

  // Raised fountain basin with two water discs.
  disc(art, 0, 4, 10, 4.6, 1.2, p.stone.mid, p.ink, art.lineWidth * 0.9);
  disc(art, 0, 4, 8.4, 3.8, 1.6, p.water, p.waterEdge, art.lineWidth * 0.8);
  disc(art, 0, 4, 3, 1.4, 1.8, p.waterLight, p.waterEdge, art.lineWidth * 0.6);

  // Two-tier plinth and tapered obelisk with pyramidion.
  rawPrism(art, -6, -9, 12, 12, 0, 2.4, p.stone, p.stone.light, art.lineWidth * 0.85);
  rawPrism(art, -4.4, -7.4, 8.8, 8.8, 2.4, 5, p.stone, p.stone.light, art.lineWidth * 0.85);
  obelisk(art, 0, -3, 2.4, 1.3, 5, 24, 30, p.stone, p.slate, art.lineWidth);

  // Corner lamps.
  for (const [tx, ty] of [[-20, -7], [20, -7], [-20, 9], [20, 9]] as const) {
    seg(art, wp(tx, ty, 0), wp(tx, ty, 7), p.ink, art.lineWidth * 0.8);
    disc(art, tx, ty, 2, 1, 5.5, p.windowLit, p.ink, art.lineWidth * 0.6);
  }
}

/** Draw the approved Old Square study at a landmark's world spot. */
export function drawOldSquareArt(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  x: number,
  y: number,
  theme: RtsTheme,
  lineWidth: number,
): void {
  const art = artFor(ctx, offsetX, x, y, theme, lineWidth);
  oldSquareA(art);
}

/** Approved St Mary's Church study: nave, full-depth west tower, porch, clock, spire. */
function churchA(art: Art): void {
  const p = art.palette;
  // West tower first: it is behind/flush at the nave west end. Its east face
  // must be hidden by the nave, which is drawn after it.
  rawPrism(art, -26, -12, 12, 24, 0, 32, p.stone, p.slate.top, art.lineWidth);
  poly(art, [wp(-26, 12, 0), wp(-14, 12, 0), wp(-14, 12, 2.2), wp(-26, 12, 2.2)], p.stone.plinth, p.ink, art.lineWidth * 0.7);
  seg(art, wp(-26, 12, 16), wp(-14, 12, 16), p.ink, art.lineWidth * 0.8);
  isoArchedWindows(art, -25, 12, -15, 12, 4, 13, 2, p.window);
  isoClock(art, -20, 12, 27, 2.6, 'sw');
  spireCapRect(art, -20, 0, 6, 12, 32, 14, p.slate, true);
  // Nave and porch in front of the tower's east face at the shared plane.
  gabledHall(art, -14, -12, 38, 24, 0, 14, 11, 'x', p.stone, p.slate, {
    windowsSW: (art, x0, y0, x1, y1) => isoArchedWindows(art, x0 + 3, y0, x1 - 3, y1, 3.5, 12, 4, p.window),
    windowsSE: (art, x0, y0, x1, y1) => isoArchedWindows(art, x0, 8, x1, -8, 3.5, 12, 2, p.window),
  });
  // Entrance porch, set back from the nave south wall.
  gabledHall(art, -2, 12, 10, 4, 0, 8, 3.5, 'y', p.stone, p.slate, { overhang: 0.8 });
}

/** Draw the approved St Mary's Church study at a landmark's world spot. */
export function drawChurchArt(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  x: number,
  y: number,
  theme: RtsTheme,
  lineWidth: number,
): void {
  const art = artFor(ctx, offsetX, x, y, theme, lineWidth);
  churchA(art);
}

/* ================================================================== *
 * Extended landmark studies — stylebook cards 8–13
 *
 * Transcribed coordinates and painter order, with only the palette changed to
 * live theme tokens. Each part's call position is its depth-sorted order:
 * camera above/toward +x/+y means depth = x1 + y1 + z1 (larger = nearer), and
 * mounted parts (drums, towers, porticos, plaques, chimneys) inherit their
 * host volume's depth rather than their own far corner.
 *
 * The stylebook scales its drawings by 1.62 inside a 260x175 viewBox while the
 * game's project() is 1 world unit -> 1 screen unit. Absolute study pixel
 * constants (font sizes, bulb radii, finial offsets) are divided by STUDY_SCALE.
 * ================================================================== */
const STUDY_SCALE = 1.62;

function screenPoly(
  art: Art,
  points: readonly Point[],
  fill: string | CanvasGradient,
  stroke = '',
  lineWidth = art.lineWidth,
): void {
  path(art.ctx, points);
  art.ctx.closePath();
  if (fill !== 'none') {
    art.ctx.fillStyle = fill;
    art.ctx.fill();
  }
  if (stroke !== '') {
    art.ctx.strokeStyle = stroke;
    art.ctx.lineWidth = lineWidth;
    art.ctx.stroke();
  }
}

function screenSeg(art: Art, a: Point, b: Point, stroke: string, lineWidth = art.lineWidth): void {
  art.ctx.beginPath();
  art.ctx.moveTo(a.x, a.y);
  art.ctx.lineTo(b.x, b.y);
  art.ctx.strokeStyle = stroke;
  art.ctx.lineWidth = lineWidth;
  art.ctx.stroke();
}

function screenEllipse(
  art: Art,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
  stroke = '',
  lineWidth = art.lineWidth,
): void {
  art.ctx.beginPath();
  art.ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  if (fill !== 'none') {
    art.ctx.fillStyle = fill;
    art.ctx.fill();
  }
  if (stroke !== '') {
    art.ctx.strokeStyle = stroke;
    art.ctx.lineWidth = lineWidth;
    art.ctx.stroke();
  }
}

function screenCircle(
  art: Art,
  c: Point,
  radius: number,
  fill: string,
  stroke = '',
  lineWidth = art.lineWidth,
): void {
  screenEllipse(art, c.x, c.y, radius, radius, fill, stroke, lineWidth);
}

/** Cylindrical volume with guide ribs, lift bands and a closed top. */
function cylinderWorld(
  art: Art,
  cx: number,
  cy: number,
  r: number,
  z0: number,
  z1: number,
  pal: WallPalettePlus,
): void {
  const rx = r * ISO_X;
  const ry = r * ISO_Y;
  const c0 = project(art, cx, cy, z0);
  const c1 = project(art, cx, cy, z1);
  screenEllipse(art, c0.x, c0.y, rx, ry, pal.dark, art.palette.ink, art.lineWidth * 0.9);
  screenPoly(art, [
    { x: c0.x - rx, y: c0.y }, { x: c1.x - rx, y: c1.y },
    { x: c1.x + rx, y: c1.y }, { x: c0.x + rx, y: c0.y },
  ], pal.mid, art.palette.ink, art.lineWidth * 0.9);
  for (const t of [-0.7, -0.35, 0, 0.35, 0.7]) {
    const dy = ry * Math.sqrt(1 - t * t);
    screenSeg(art, { x: c0.x + rx * t, y: c0.y + dy }, { x: c1.x + rx * t, y: c1.y + dy }, pal.dark, art.lineWidth * 0.7);
  }
  for (const f of [0.33, 0.66]) {
    const cz = project(art, cx, cy, lerp(z0, z1, f));
    screenEllipse(art, cz.x, cz.y, rx, ry, 'none', pal.dark, art.lineWidth * 0.8);
  }
  screenEllipse(art, c1.x, c1.y, rx, ry, pal.light, art.palette.ink, art.lineWidth * 0.9);
}

/** Arched windows projected onto the curved visible face of a cylinderWorld drum. */
function cylinderArchedWindows(
  art: Art,
  cx: number,
  cy: number,
  r: number,
  z0: number,
  z1: number,
  count: number,
  col: string,
): void {
  const rho = r / Math.SQRT2;
  const at = (th: number, z: number): WorldPoint =>
    wp(cx + rho * Math.cos(th - Math.PI / 4), cy + rho * Math.sin(th - Math.PI / 4), z);
  for (let i = 0; i < count; i++) {
    const th = (0.18 + ((i + 0.5) / count) * 0.64) * Math.PI;
    const d = (0.30 * Math.PI) / count;
    const zt = z1 - (z1 - z0) * 0.2;
    poly(art, [at(th - d, z0), at(th + d, z0), at(th + d, zt), at(th, z1), at(th - d, zt)], col, art.palette.ink, art.lineWidth * 0.45);
  }
}

/** Saddle skirt seating a round drum on a hip ridge; thin stroked collar rim. */
function drumSaddle(
  art: Art,
  cx: number,
  cy: number,
  r: number,
  ridgeZ: number,
  slopeDrop: number,
  collarZ: number,
  pal: WallPalettePlus,
): void {
  const steps = 24;
  const bottom: WorldPoint[] = [];
  const top: WorldPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (Math.PI * i) / steps;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    bottom.push(wp(x, y, ridgeZ - slopeDrop * (y - cy)));
    top.push(wp(x, y, collarZ));
  }
  poly(art, [...bottom, ...[...top].reverse()], pal.dark, '');
  for (let i = 1; i <= steps; i++) seg(art, bottom[i - 1]!, bottom[i]!, art.palette.dark, art.lineWidth);
  const cc = project(art, cx, cy, collarZ);
  screenEllipse(art, cc.x, cc.y, (r + 0.8) * ISO_X, (r + 0.8) * ISO_Y, 'none', art.palette.ink, art.lineWidth * 0.9);
}

/** Shaded isometric (ellipsoidal) dome: near rim, gradient, latitude/meridian ribs. */
function domeCap3D(
  art: Art,
  cx: number,
  cy: number,
  r: number,
  baseZ: number,
  roof: RoofPalette,
  rise = r * 1.15,
): void {
  const c = project(art, cx, cy, baseZ);
  const rx = r * ISO_X;
  const ry = r * ISO_Y;
  const h = rise;
  const steps = 30;
  const front: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const phi = Math.PI - (Math.PI * i) / steps;
    front.push({ x: c.x + rx * Math.cos(phi), y: c.y + ry * Math.sin(phi) });
  }
  const side: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (Math.PI * i) / steps;
    side.push({ x: c.x + rx * Math.cos(t), y: c.y - h * Math.sin(t) });
  }
  const silhouette = [...front, ...side.slice(1)];
  const gradient = art.ctx.createLinearGradient(c.x - rx, c.y - h, c.x + rx, c.y + ry);
  gradient.addColorStop(0, roof.top);
  gradient.addColorStop(0.55, roof.edge);
  gradient.addColorStop(1, roof.dark);
  screenPoly(art, silhouette, gradient, art.palette.ink, art.lineWidth);
  path(art.ctx, front);
  art.ctx.strokeStyle = roof.edge;
  art.ctx.lineWidth = art.lineWidth * 1.3;
  art.ctx.stroke();
  art.ctx.save();
  path(art.ctx, silhouette);
  art.ctx.closePath();
  art.ctx.clip();
  const ringSteps = 22;
  for (let k = 1; k <= 4; k++) {
    const theta = (Math.PI / 2) * (k / 5);
    const rad = r * Math.sin(theta);
    const z = baseZ + rise * Math.cos(theta);
    const cc = project(art, cx, cy, z);
    const rrx = rad * ISO_X;
    const rry = rad * ISO_Y;
    const ring: Point[] = [];
    for (let i = 0; i <= ringSteps; i++) {
      const phi = Math.PI - (Math.PI * i) / ringSteps;
      ring.push({ x: cc.x + rrx * Math.cos(phi), y: cc.y + rry * Math.sin(phi) });
    }
    path(art.ctx, ring);
    art.ctx.strokeStyle = roof.edge;
    art.ctx.lineWidth = art.lineWidth * 0.55;
    art.ctx.stroke();
  }
  for (const phi of [-Math.PI / 6, Math.PI / 6, Math.PI / 2, (2 * Math.PI) / 3]) {
    const rib: Point[] = [];
    for (let i = 0; i <= 20; i++) {
      const theta = (Math.PI / 2) * (i / 20);
      const rad = r * Math.sin(theta);
      const z = baseZ + rise * Math.cos(theta);
      rib.push(project(art, cx + rad * Math.cos(phi), cy + rad * Math.sin(phi), z));
    }
    path(art.ctx, rib);
    art.ctx.strokeStyle = roof.edge;
    art.ctx.lineWidth = art.lineWidth * 0.65;
    art.ctx.stroke();
  }
  art.ctx.restore();
  const apex = { x: c.x, y: c.y - h };
  screenSeg(art, apex, { x: apex.x, y: apex.y - 4 / STUDY_SCALE }, art.palette.dark, art.lineWidth);
  screenCircle(art, { x: apex.x, y: apex.y - 4.5 / STUDY_SCALE }, 1.3 / STUDY_SCALE, art.palette.dark);
}

/** Text sheared along a front (y = const) isometric wall plane. */
function skewedWallText(
  art: Art,
  text: string,
  xStart: number,
  yFace: number,
  zBaseline: number,
  fontSize: number,
  fill = art.palette.dark,
): void {
  const q = project(art, xStart, yFace, zBaseline);
  art.ctx.save();
  art.ctx.transform(1, ISO_Y / ISO_X, 0, 1, q.x, q.y);
  art.ctx.font = `700 ${fontSize}px Georgia, serif`;
  art.ctx.fillStyle = fill;
  art.ctx.fillText(text, 0, 0);
  art.ctx.restore();
}

/** 3D theatre marquee: sloped canopy, tall fascia, lit sign, bulbs, lintel rods. */
function marqueeCanopy(
  art: Art,
  x0: number,
  x1: number,
  yBack: number,
  yFront: number,
  zBack: number,
  zFront: number,
  pal: RoofPalette,
): void {
  const zLow = zFront - 4.2;
  const yFace = yFront + 0.02;
  poly(art, [wp(x0, yBack, zBack), wp(x1, yBack, zBack), wp(x1, yFront, zFront), wp(x0, yFront, zFront)], pal.top, art.palette.ink, art.lineWidth * 0.9);
  for (let i = 1; i < 6; i++) {
    const rx = x0 + ((x1 - x0) * i) / 6;
    seg(art, wp(rx, yBack, zBack), wp(rx, yFront, zFront), pal.edge, art.lineWidth * 0.55);
  }
  poly(art, [wp(x0, yFront, zFront), wp(x1, yFront, zFront), wp(x1, yFront, zLow), wp(x0, yFront, zLow)], pal.edge, art.palette.ink, art.lineWidth * 0.9);
  poly(art, [wp(x0, yBack, zBack), wp(x0, yFront, zFront), wp(x0, yFront, zLow), wp(x0, yBack, zBack - 4.2)], pal.dark, art.palette.ink, art.lineWidth * 0.85);
  poly(art, [wp(x1, yBack, zBack), wp(x1, yFront, zFront), wp(x1, yFront, zLow), wp(x1, yBack, zBack - 4.2)], pal.edge, art.palette.ink, art.lineWidth * 0.85);
  poly(art, [
    wp(x0 + 1, yFace, zFront - 0.3), wp(x1 - 1, yFace, zFront - 0.3),
    wp(x1 - 1, yFace, zLow + 0.55), wp(x0 + 1, yFace, zLow + 0.55),
  ], art.palette.face, art.palette.dark, art.lineWidth * 0.7);
  skewedWallText(art, 'THEATRE', x0 + 3.2, yFace + 0.01, zLow + 1.05, 4 / STUDY_SCALE);
  for (const rx of [x0 + 1, x1 - 1]) {
    seg(art, wp(rx, yBack, zBack), wp(rx, yBack, 12.2), art.palette.dark, art.lineWidth * 0.9);
  }
  const lamps = 12;
  for (let i = 0; i < lamps; i++) {
    const c = project(art, x0 + 1 + (i + 0.5) * ((x1 - x0 - 2) / lamps), yFace, zLow - 0.05);
    screenCircle(art, c, 0.9 / STUDY_SCALE, art.palette.windowLit, art.palette.dark, art.lineWidth * 0.4);
  }
}

/** Card 8 — Botanic Gardens: hedges, formal beds, basin, columned bandstand. */
function gardensA(art: Art): void {
  const p = art.palette;
  poly(art, [wp(-33, -17, 0), wp(33, -17, 0), wp(33, 17, 0), wp(-33, 17, 0)], p.park, p.parkEdge, art.lineWidth * 1.2);
  const hedge: WallPalettePlus = { light: p.tree, mid: p.tree, dark: p.parkEdge, plinth: p.parkEdge };
  rawPrism(art, -33, -17, 66, 1.6, 0, 2.2, hedge, null, art.lineWidth * 0.6);
  rawPrism(art, -33, 15.4, 66, 1.6, 0, 2.2, hedge, null, art.lineWidth * 0.6);
  poly(art, [wp(-33, -1.8, 0), wp(33, -1.8, 0), wp(33, 1.8, 0), wp(-33, 1.8, 0)], p.street, p.padEdge, art.lineWidth * 0.6);
  poly(art, [wp(-1.8, -17, 0), wp(1.8, -17, 0), wp(1.8, 17, 0), wp(-1.8, 17, 0)], p.street, p.padEdge, art.lineWidth * 0.6);
  disc(art, 0, 0, 5, 2.4, 0.4, p.water, p.waterEdge, art.lineWidth * 0.8);
  for (const [qx, qy] of [[-16, -8], [16, -8], [-16, 8], [16, 8]] as const) {
    disc(art, qx, qy, 7, 3.2, 0.2, p.treeLight, p.parkEdge, art.lineWidth * 0.7);
    disc(art, qx, qy, 3.4, 1.5, 0.3, p.terracotta.top, p.terracotta.edge, art.lineWidth * 0.5);
  }
  const bx = 0;
  const by = -10;
  rawPrism(art, bx - 5, by - 5, 10, 10, 0, 2.6, p.stone, p.stone.light, art.lineWidth * 0.8);
  for (const [cx2, cy2] of [[-4, -4], [4, -4], [-4, 4], [4, 4]] as const) {
    rawPrism(art, bx + cx2 - 0.6, by + cy2 - 0.6, 1.2, 1.2, 2.6, 8, p.stone, null, art.lineWidth * 0.6);
  }
  spireCap(art, bx, by, 6.2, 8, 6, p.terracotta, false);
  for (const [tx, ty] of [[-27, -12], [27, -12], [-27, 12], [27, 12]] as const) {
    const t = project(art, tx, ty, 7);
    screenCircle(art, t, 4.4 / STUDY_SCALE, p.tree, p.parkEdge, art.lineWidth * 0.7);
    screenCircle(art, { x: t.x - 2 / STUDY_SCALE, y: t.y - 2.4 / STUDY_SCALE }, 2.6 / STUDY_SCALE, p.treeLight);
  }
}

/** Card 9 — Royal Infirmary: split rear ward, pavilion wings, cupola admin block. */
function hospitalA(art: Art): void {
  const p = art.palette;
  const rearWindows = (a: Art, x0: number, x1: number, count: number): void =>
    isoArchedWindows(a, x0 + 2, -6, x1 - 2, -6, 3, 12.5, count, p.window);
  // Depth order (far -> near): rear 1, chimney L, rear 2, west wing, rear 3,
  // rear 4, chimney R, admin, cupola, cross plaque, east wing.
  const rear = (x0: number, w: number, count: number): void => {
    gabledHall(art, x0, -18, w, 12, 0, 15, 5, 'x', p.stone, p.slate, {
      overhang: 0.9,
      plinth: 2.2,
      verge: false,
      windowsSW: (a, ax0, _ay0, ax1) => rearWindows(a, ax0, ax1, count),
    });
  };
  rear(-31, 18, 2);
  rawPrism(art, -28, -15, 3, 3, 18, 30, p.brick, p.ink, art.lineWidth * 0.6);
  rear(-13, 13, 2);
  gabledHall(art, -31, -6, 18, 16, 0, 13, 5, 'y', p.stone, p.slate, {
    overhang: 0.7,
    plinth: 2.2,
    windowsSW: (a, x0, y0, x1, y1) => isoArchedWindows(a, x0 + 2, y0, x1 - 2, y1, 3, 11, 2, p.window),
    windowsSE: (a, x0, y0, x1, y1) => isoArchedWindows(a, x0, y0 - 2, x1, y1 + 2, 3, 11, 3, p.window),
  });
  rear(0, 13, 2);
  rear(13, 18, 1);
  rawPrism(art, 25, -15, 3, 3, 18, 30, p.brick, p.ink, art.lineWidth * 0.6);
  hippedHall(art, -13, -10, 26, 20, 0, 20, 6, p.stone, p.slate, {
    overhang: 0.6,
    plinth: 2.2,
    windowsSW: (a, x0, y0, x1, y1) => isoArchedWindows(a, x0 + 2, y0, x1 - 2, y1, 3, 11, 3, p.window),
  });
  saddleTower(art, 0, 0, 8, 8, 20, 6, 10, 27, p.stone, p.copper, { cap: 'cupola', spireH: 8 });
  // Red-cross plaque as one 3D sign so the bars stay with the panel.
  const sx0 = -5, sx1 = 5, sz0 = 12, sz1 = 19, syBack = 10, syFront = 10.8, crossY = 10.9;
  poly(art, [wp(sx0, syBack, sz0), wp(sx1, syBack, sz0), wp(sx1, syBack, sz1), wp(sx0, syBack, sz1)], p.stone.light, p.ink, art.lineWidth * 0.5);
  poly(art, [wp(sx0, syFront, sz0), wp(sx1, syFront, sz0), wp(sx1, syFront, sz1), wp(sx0, syFront, sz1)], p.face, p.dark, art.lineWidth * 0.7);
  poly(art, [wp(sx0, syBack, sz0), wp(sx0, syFront, sz0), wp(sx0, syFront, sz1), wp(sx0, syBack, sz1)], p.stone.mid, p.ink, art.lineWidth * 0.5);
  poly(art, [wp(sx1, syBack, sz0), wp(sx1, syFront, sz0), wp(sx1, syFront, sz1), wp(sx1, syBack, sz1)], p.stone.dark, p.ink, art.lineWidth * 0.5);
  poly(art, [wp(-0.9, crossY, 12.8), wp(0.9, crossY, 12.8), wp(0.9, crossY, 18.2), wp(-0.9, crossY, 18.2)], p.accent, p.dark, art.lineWidth * 0.5);
  poly(art, [wp(-2.6, crossY, 14.3), wp(2.6, crossY, 14.3), wp(2.6, crossY, 15.7), wp(-2.6, crossY, 15.7)], p.accent, p.dark, art.lineWidth * 0.5);
  gabledHall(art, 13, -6, 18, 16, 0, 13, 5, 'y', p.stone, p.slate, {
    overhang: 0.7,
    plinth: 2.2,
    windowsSE: (a, x0, y0, x1, y1) => isoArchedWindows(a, x0, y0 - 2, x1, y1 + 2, 3, 11, 3, p.window),
  });
}

/** Card 10 — City Museum: hipped hall, saddle-seated drum, shaded dome, portico. */
function museumA(art: Art): void {
  const p = art.palette;
  hippedHall(art, -34, -16, 68, 32, 0, 16, 8, p.stone, p.slate, {
    windowsSW: (a, x0, y0, x1, y1) => {
      isoArchedWindows(a, x0 + 2, y0, -18, y1, 3, 13.5, 2, p.window);
      isoArchedWindows(a, 18, y0, x1 - 2, y1, 3, 13.5, 2, p.window);
    },
    windowsSE: (a, x0, y0, x1, y1) => isoArchedWindows(a, x0, y0 - 2, x1, y1 + 2, 3, 13.5, 4, p.window),
  });
  const ridgeZ = 16 + 8;
  const drumZ = 25.2;
  const drumTop = 28.6;
  drumSaddle(art, 0, 0, 6, ridgeZ, 8 / 17.3, drumZ, p.stone);
  cylinderWorld(art, 0, 0, 6, drumZ, drumTop, p.stone);
  cylinderArchedWindows(art, 0, 0, 6, drumZ + 0.4, drumTop - 0.4, 3, p.window);
  domeCap3D(art, 0, 0, 7.5, drumTop, p.copper);
  classicalPortico(art, 0, 16, 34, 6, 0, 18, 8, 6, p.stone, p.slate);
}

/** Card 11 — University: west wing, hall, saddle clock tower, east wing. */
function universityA(art: Art): void {
  const p = art.palette;
  gabledHall(art, -36, -15, 12, 30, 0, 14, 5, 'y', p.stone, p.slate, {
    overhang: 0.9,
    windowsSW: (a, x0, y0, x1, y1) => isoArchedWindows(a, x0 + 2, y0, x1 - 2, y1, 3, 12, 1, p.window),
    windowsSE: (a, x0, y0, x1, y1) => isoArchedWindows(a, x0, y0 - 2, x1, y1 + 2, 3, 12, 3, p.window),
  });
  gabledHall(art, -24, -15, 48, 30, 0, 18, 11, 'x', p.stone, p.slate, {
    windowsSW: (a, x0, y0, x1, y1) => {
      isoArchedWindows(a, x0 + 3, y0, -9, y1, 3.5, 15.5, 2, p.window);
      isoArchedWindows(a, 9, y0, x1 - 3, y1, 3.5, 15.5, 2, p.window);
    },
    windowsSE: (a, x0, _y0, x1) => isoArchedWindows(a, x0, 11, x1, -11, 3.5, 15.5, 3, p.window),
  });
  saddleTower(art, 0, 0, 14, 14, 18, 11, 15, 40, p.stone, p.slate, {
    belfry: true, clockZ: 33, clockR: 3.0, spireH: 10,
  });
  gabledHall(art, 24, -15, 12, 30, 0, 14, 5, 'y', p.stone, p.slate, {
    overhang: 0.9,
    windowsSE: (a, x0, y0, x1, y1) => isoArchedWindows(a, x0, y0 - 2, x1, y1 + 2, 3, 12, 3, p.window),
  });
}

/** Card 12 — Grand Theatre: fly tower, auditorium drum/dome, facade, marquee. */
function theatreA(art: Art): void {
  const p = art.palette;
  gabledHall(art, -7, -20, 14, 10, 0, 28, 5, 'y', p.stone, p.slate, { overhang: 0.9 });
  cylinderWorld(art, 0, -6, 12, 0, 19, p.stone);
  domeCap3D(art, 0, -6, 10.5, 19, p.copper);
  hippedHall(art, -22, -8, 44, 19, 0, 17, 5, p.stone, p.slate, {
    windowsSW: (a, x0, y0, x1, y1) => {
      isoArchedWindows(a, x0 + 2, y0, -12, y1, 3, 14, 1, p.window);
      isoArchedWindows(a, 12, y0, x1 - 2, y1, 3, 14, 1, p.window);
    },
  });
  classicalPortico(art, 0, 11, 26, 5, 0, 14, 6, 4, p.stone, p.slate);
  marqueeCanopy(art, -14, 14, 16, 19, 9.2, 7.0, p.terracotta);
}

/** Card 13 — Gasworks: gasholder, retort house, capped flue behind the roof. */
function gasworksA(art: Art): void {
  const p = art.palette;
  // Flue first (behind the retort house): its depth is the roof plane, not the
  // flue top, so the house hides its base.
  rawPrism(art, 24, -13, 4, 4, 0, 42, p.brick, p.ink, art.lineWidth * 0.7);
  rawPrism(art, 23.4, -13.6, 5.2, 5.2, 42, 44, p.brick, p.ink, art.lineWidth * 0.6);
  cylinderWorld(art, -13, -2, 15, 0, 24, p.stone);
  domeCap3D(art, -13, -2, 15, 24, p.slate, 11);
  rawPrism(art, 8, -9, 22, 18, 0, 14, p.brick, null, art.lineWidth * 0.95);
  isoArchedWindows(art, 9, 9, 29, 9, 3, 12, 3, p.window);
  for (let i = 0; i < 3; i++) {
    const sx = 8 + i * 7.3;
    poly(art, [wp(sx, 9, 14), wp(sx + 7.3, 9, 14), wp(sx + 7.3, 9, 19), wp(sx, 9, 19)], p.glazing.top, p.ink, art.lineWidth * 0.7);
    poly(art, [wp(sx, 9, 19), wp(sx + 7.3, 9, 19), wp(sx + 7.3, -9, 14), wp(sx, -9, 14)], p.slate.top, p.ink, art.lineWidth * 0.7);
    for (const t of [1 / 3, 2 / 3]) {
      const bx = sx + 7.3 * t;
      seg(art, wp(bx, 9, 14), wp(bx, 9, 19), p.glassRib, art.lineWidth * 0.55);
    }
    seg(art, wp(sx, 9, 19), wp(sx + 7.3, 9, 19), p.ink, art.lineWidth * 0.8);
    const yc = -2;
    const zc = 14 + ((yc + 9) / 18) * 5;
    seg(art, wp(sx, yc, zc), wp(sx + 7.3, yc, zc), p.slate.edge, art.lineWidth * 0.55);
  }
  // SE end wall closes the sawtooth profile (no paper-coloured triangular void).
  const xEnd = 8 + 3 * 7.3;
  poly(art, [wp(xEnd, 9, 14), wp(xEnd, 9, 19), wp(xEnd, -9, 14)], p.brick.dark, p.ink, art.lineWidth * 0.85);
  seg(art, wp(xEnd, -9, 14), wp(xEnd, 9, 14), p.ink, art.lineWidth * 0.8);
}

/** Draw the approved Botanic Gardens study at a landmark's world spot. */
export function drawGardensArt(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  x: number,
  y: number,
  theme: RtsTheme,
  lineWidth: number,
): void {
  gardensA(artFor(ctx, offsetX, x, y, theme, lineWidth));
}

/** Draw the approved Royal Infirmary study at a landmark's world spot. */
export function drawHospitalArt(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  x: number,
  y: number,
  theme: RtsTheme,
  lineWidth: number,
): void {
  hospitalA(artFor(ctx, offsetX, x, y, theme, lineWidth));
}

/** Draw the approved City Museum study at a landmark's world spot. */
export function drawMuseumArt(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  x: number,
  y: number,
  theme: RtsTheme,
  lineWidth: number,
): void {
  museumA(artFor(ctx, offsetX, x, y, theme, lineWidth));
}

/** Draw the approved University study at a landmark's world spot. */
export function drawUniversityArt(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  x: number,
  y: number,
  theme: RtsTheme,
  lineWidth: number,
): void {
  universityA(artFor(ctx, offsetX, x, y, theme, lineWidth));
}

/** Draw the approved Grand Theatre study at a landmark's world spot. */
export function drawTheatreArt(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  x: number,
  y: number,
  theme: RtsTheme,
  lineWidth: number,
): void {
  theatreA(artFor(ctx, offsetX, x, y, theme, lineWidth));
}

/** Draw the approved Gasworks study at a landmark's world spot. */
export function drawGasworksArt(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  x: number,
  y: number,
  theme: RtsTheme,
  lineWidth: number,
): void {
  gasworksA(artFor(ctx, offsetX, x, y, theme, lineWidth));
}
