# 0034 — Landmark architectural drawing style & variant pool

**Status:** accepted — 2026-11-20 (product director, in session)

## Context

Landmarks in the Yard Board skin read as "collections of blocks of different
shapes and sizes" rather than buildings. The director's example: the Town Hall
tower looks like a separate polygon placed on the roof. Investigation of
`apps/web/src/prototype/CanvasCity.tsx` found the root causes:

1. **Roof-piercing towers.** `drawTownHall` draws its tower from `z0 = baseZ`
   (eaves) and `drawCathedral` / `drawStation` draw theirs from `z0 = 0`, *after*
   the main roof is painted, even though the tower footprint sits inside the
   wider building. The buried lower half of the tower is painted across the
   sloped roof in front of it — a floating V-cut, or a base that reads lower
   than the building's.
2. **Seamed gable ends.** A gable is a rectangular prism plus a triangle on
   top, leaving a horizontal seam line across the wall at eaves height.
3. **Un-skewed detail.** Windows, clocks and market stalls are flat 2D screen
   rectangles, not projected onto the isometric wall planes.
4. **Open volumes.** The station barrel roof is an open-ended tube (no end
   lunette); hip roofs in early study drafts painted back slopes over front
   slopes.

Earlier study attempts failed in instructive ways: hiding a tower behind the
main mass read as *losing* the tower; shortening it read as broken; adding
detached side blocks did not fix the drawing of the one building. The director
also clarified that **towers and slightly taller landmarks are fine** — the
objection was never to height, only to extra-big scaling (decision 18 / 0024)
and to incoherent massing.

## Decision

1. **Architectural primitives, not stacked prisms.** Landmarks are drawn with:
   - unified gable-end walls (one pentagon from ground to ridge, no seam);
   - hipped/gabled roofs with eave overhangs, cornice and plinth bands, correct
     back-to-front painter order;
   - **saddle joins** for roof-mounted towers/lanterns: the tower's side wall
     ends in an inverted-V chevron that hugs the two roof slopes, so it never
     cuts below the ridge;
   - **flush ground-anchored towers** at a building's end/corner: the tower
     shares the facade wall line and rises from `z = 0` on the real ground
     plane, with the lower roof tucking behind it;
   - isometric-skewed windows, arches, clocks and rose windows; closed glazed
     train-shed lunettes; pitched roofs everywhere.
2. **Variant pool for the three civic landmarks.** For **Town Hall**,
   **Cathedral** and **Central Station**, *both* approved studies (A and B) are
   kept in the repository and made available for **seeded random selection per
   landmark when a map is generated** — the same deterministic,
   seed-derived presentation-decoration mechanism already used for house
   variety. No rules, graph or fixture change is implied by the choice.
3. **Extend the style to every other landmark kind** (square, church, gardens,
   hospital, museum, university, theatre, gasworks, market, sports ground) with
   a **single study each** — no A/B options for these.
4. **Player tokens become human figures.** A 3D pawn in the shape of a person
   (coat and fedora for the Fugitive, uniform and peaked cap for the Agent),
   standing on a distinct coloured base ring with a shadow. The ambient-actor
   rule (VISUAL_DIRECTION §1) is unchanged: players must remain unmistakable
   from ambient furniture.
5. **Locked constraints.** Pitched roofs stay; towers stay tall; landmarks may
   be slightly taller than houses but are not scaled into monuments; quality
   comes from the drawing of the one building, not from detached side blocks.
   A compound footprint remains a separate, still-open question.

The reference drawings live in
[`design/moodboard/stylebook/index.html`](../../design/moodboard/stylebook/index.html);
the settled summary is VISUAL_DIRECTION decisions 19–20.

## Rejected alternatives

1. **Scale landmarks up** to make them read — rejected earlier (0024); tall
   landmarks cover streets and do not scale.
2. **Hide the tower behind the main mass** to fake a join — reads as a lost or
   sunken tower.
3. **Shorten the tower** to fix a join — the director explicitly rejected
   losing height.
4. **Add detached side buildings / extra blocks** as a substitute for drawing
   quality — "a collection of blocks" is the problem, not the solution.
5. **Flat-roof replacements** — pitched roofs are part of the era and the
   board grammar.

## Consequences

- This is a **renderer-only** change (`CanvasCity.tsx` landmark functions and
  the client's seeded decoration). Drawing quality needs no `GeneratedMap` or
  fixture change; variant selection is seeded presentation data, like houses.
- The production batch is still to be scoped: port the approved primitives and
  the A/B variant pool into the live renderer, then the single studies for the
  remaining kinds, then the human-figure tokens. Each step ends with the full
  verification gate and a browser check at play zoom and whole-city zoom.
- The stylebook stays the iteration surface: future sessions extend or refine
  cards there before touching production, and record verdicts here or in
  VISUAL_DIRECTION rather than only in chat.
