# batch-07 — Approved landmark drawing primitives in the live plate

```yaml
batch: 07
title: Port the approved architectural style and A/B variant pool to CanvasCity
owner: maintainer
paths:
  - apps/web/src/prototype/CanvasCity.tsx
  - apps/web/src/prototype/landmarkArt.ts
  - docs/status.md
  - docs/briefs/backlog.md
  - PROJECT_LOG.md
verify: pnpm typecheck && pnpm test && pnpm build && pnpm check:docs
```

Based on [decision 0034](../decisions/0034-landmark-architectural-style.md) and the
approved stylebook (`design/moodboard/stylebook/index.html`, cards 1–3). This is
a **presentation-only** batch: no rules, no map data, no fixtures, no test-count
change, no new dependency. Basic/Iron/Night keep their existing drawing.

## Objective

1. Port the approved architectural primitives from the stylebook into a Canvas
   2D module: unified five-sided gable walls, overhanging gable/hip roofs with
   cornice and plinth, saddle joins for ridge towers, ground-flush end towers,
   skewed isometric window grids/clocks/arches, spires and cupolas, and a roofed
   classical portico. Painter order must never paint a back slope over a front
   slope or a buried tower wall across a roof.
2. Port the **Town Hall A and B** studies as the first landmark. Select the
   variant with a deterministic hash of `landmark.id` and `map.seed` (the same
   seeded-presentation mechanism as house variety), so switching the map seed
   can change the variant but re-rendering the same map cannot.
3. Checkpoints in order, pausing for review after each:
   (a) primitives + Town Hall A/B; (b) Cathedral A/B; (c) Station A/B.
   The remaining landmark kinds and the human-figure tokens are separate work.

## Fixed inputs

| Input | Value / path | Why |
| --- | --- | --- |
| Drawing source | `design/moodboard/stylebook/index.html`, `gabledHall`, `hippedHall`, `saddleTower`, `classicalPortico`, `isoWindowGrid`, `isoClock`, `spireCap`, `cupolaCap`, and `townHallStudyA/B` | Approved artifacts; no re-derivation from adjectives |
| Projection | 2:1, `ISO_X = 0.9`, `ISO_Y = 0.5`, same `project()` as `CanvasCity.tsx` | The overlay and all other landmarks use it |
| Palette | `RtsTheme` (`BOARD` slate `roofs[3]`, copper `roofs[4]`, `walls[1]`/`walls[5]`, `window`, `stationPad`, `outline`) | Network stays the only saturated layer; no hard-coded stylebook colours in production |
| Variant seed | `hashString(landmark.id + ':' + map.seed) % 2` | Deterministic, per landmark, no `Math.random`, no map-data change |
| LOD | Same `detail`/plate path as existing landmarks | Whole-city overview and 576-station rehearsal must not regress |
| Constraints | Pitched roofs, tall towers, no detached substitute blocks, no monotonic scaling | Decision 0034 and decision 0018 |

## Delta

| Unit | Change |
| --- | --- |
| `landmarkArt.ts` | Pure Canvas drawing primitives + palettes derived from `RtsTheme`; exported drawing entry points |
| `CanvasCity.tsx` | `LandmarkRec.variant`; `townHall` case calls the ported study; old `drawTownHall` remains only until the port is verified, then is deleted |

## Verification

- `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm check:docs` from the root.
- Browser at 1440×900 and 390×844, Board and Vintage, at play and whole-city
  zoom: Town Hall reads as one building with no tower cutting the roof slope,
  no gable seam, and the same variant after reload; no page/console errors.
- Fidelity: squint at the landmark — coherent building, not stacked prisms.
- Scope audit: `git diff --name-only main...HEAD` stays inside the lock.
