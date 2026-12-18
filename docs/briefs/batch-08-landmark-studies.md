# batch-08 — Remaining single-study landmark kinds

```yaml
batch: 08
title: Port the approved single-study landmark kinds to CanvasCity
owner: maintainer
paths:
  - apps/web/src/prototype/landmarkArt.ts
  - apps/web/src/prototype/CanvasCity.tsx
  - docs/status.md
  - docs/briefs/backlog.md
  - PROJECT_LOG.md
verify: pnpm typecheck && pnpm test && pnpm build && pnpm check:docs
```

Based on [decision 0034](../decisions/0034-landmark-architectural-style.md) and
the approved stylebook (`design/moodboard/stylebook/index.html`, cards 4–7).
This is a **presentation-only** batch: no rules, no map data, no fixtures, no
test-count change, no new dependency. Basic/Iron/Night keep their existing
drawing.

## Objective

1. **Market Hall (card 4)** — done in the first slice: a unified gabled hall
   with arched bays and a gable clock, a saddle-roof lantern with belfry, and
   four isometric awnings. The prism block, floating lantern and flat 2D stalls
   are gone.
2. **Sports Ground (card 5)** — a roofed gabled grandstand along the touchline
   plus a pitched-roof clubhouse pavilion, replacing the flat-topped prism
   stand.
3. **Old Square (card 6)** — paved plaza, raised basin, two-tier stepped plinth
   and a tapered obelisk with a pyramidion, replacing the flat pad, box plinth
   and straight prism.
4. **St Mary's Church (card 7)** — a full-depth west tower sharing the facade
   line, lancet windows, an entrance porch, a clock and a spire, replacing the
   boxed tower and flat 2D windows.

Each kind gets **one study** (no A/B) and uses the shared primitives in
`landmarkArt.ts`: `gabledHall`, `hippedHall`, `saddleTower`,
`classicalPortico`, `isoWindowGrid`, `isoArchedWindows`, `isoClock`,
`spireCap`, `cupolaCap`. Delete each superseded prism renderer as its kind is
ported; `Basic` remains the real fallback skin.

The next batch continues with cards 8–14 (Botanic Gardens, Royal Infirmary,
City Museum, University, Grand Theatre, Gasworks, then the human-figure tokens).

## Fixed inputs

| Input | Value / path | Why |
| --- | --- | --- |
| Drawing source | `design/moodboard/stylebook/index.html`, cards 4–7; `review-cards-4-14.png` | Approved artifacts; no re-derivation from adjectives |
| Projection | 2:1, `ISO_X = 0.9`, `ISO_Y = 0.5`, same `project()` as `CanvasCity.tsx` | The overlay and all other landmarks use it |
| Palette | `RtsTheme` per skin; no hard-coded stylebook colours in production | The network stays the only saturated layer |
| LOD | Same `detail`/plate path as existing landmarks | Whole-city overview and 576-station rehearsal must not regress |
| Constraints | Pitched roofs, tall towers, no detached substitute blocks, no monotonic scaling | Decision 0034 and decision 0018 |

## Delta

| Unit | Change |
| --- | --- |
| `landmarkArt.ts` | One `<kind>A` study + exported `draw<Kind>Art` per kind, built from the shared primitives |
| `CanvasCity.tsx` | Dispatch the kind to the new drawing; delete the superseded prism renderer and its `PROVISIONAL_*` spec once ported |
| Docs | This brief, `docs/status.md`, the backlog row, `PROJECT_LOG.md` |

## Verification

- `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm check:docs` from the root.
- Browser at 1440×900 Board and Vintage and 390×844 Board: the kind reads as
  one coherent building, no floating or roof-piercing parts, no page/console
  errors, no document overflow; the three civic landmarks do not regress.
- Fidelity: squint at the landmark — coherent building, not a collection of
  blocks.
- Scope audit: `git diff --name-only main...HEAD` stays inside the lock.

## Checkpoints

- (a) **Market Hall** — ported and verified 2026-12-10 (Board + Vintage at
  1440×900). The 390×844 close-up is not clean yet: the turn banner overlaps
  the plaque, so the mobile drawing check is still open.
- (b) **Sports Ground** — ported and revised after director feedback
  2026-12-10: four-tier grandstand with a front-fascia clock and east
  press-box tower, grey cantilevered canopy with fascias, no plinth/eave
  stripe, both buildings clear of the track, and an enlarged footprint
  (100×52 pad, 82×30 stadium track, 52×22 pitch). Director re-check pending.
- (c) **Old Square** — ported and verified 2026-12-10 (Board + Vintage);
  the plaque label can hover over the obelisk tip at some zooms, a separate
  presentation pass.
- (d) **St Mary's Church** — ported and verified 2026-12-10 (Board + Vintage):
  nave with a pitched roof, full-depth west tower flush with the nave west end
  and the y=12 wall line, entrance porch, clock, spire with cross, two lancet
  windows on the tower and two on the nave south wall, and a two-tier plinth;
  no detached or floating parts. Tower prism fix 2026-12-10 after director
  review: the stylebook study and game both draw the tower as a full prism
  (south/east faces + roof) instead of a south wall plane plus flat top; the
  stylebook card 7 and live Church were re-checked. Draw-order fix
  2026-12-10: the full prism's tower east face was covering the nave's lower
  part because the tower was drawn after the nave; both the stylebook study
  and game now draw tower block → nave → porch, and the junction/occlusion was
  re-checked. Spire footprint fix 2026-12-10: the tower is 12 x 24 but the
  spire was a square 12.8 x 12.8 `spireCap`; both stylebook and game now use
  a rectangular/hip `spireCapRect` with a 12 x 24 base; re-checked. Next the
  remaining single-study kinds
  (gardens, infirmary, museum, university, theatre, gasworks).

## Follow-up landed

The six remaining single-study kinds (cards 8–13: Botanic Gardens, Royal
Infirmary, City Museum, University, Grand Theatre, Gasworks) were ported into
`landmarkArt.ts`/`CanvasCity.tsx` on 2026-12-12 after the director approved all
study versions. See the `PROJECT_LOG.md` entry for that date and
`design/moodboard/stylebook/port-review-gallery.png`. Card 14 (human-figure
tokens) is still a separate step.

## Known limits / follow-ups

- The market plaque lift (`LANDMARK_LIFT.market = 26` in `PrototypeMap.tsx`)
  can sit over the tall lantern/spire at some zooms. Raising it is a separate
  presentation pass, not part of the drawing port.
- The Old Square plaque label can sit over the obelisk tip at some zooms
  (same presentation issue); raising/repositioning it is a separate pass.
- The 390 close-up needs clean framing: use the map view and position the
  landmark above the turn banner, or accept the desktop close-up for the
  drawing itself.