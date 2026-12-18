# Stylebook — fast visual iteration

**Exploration, not specification.** A self-contained HTML page under `design/`:
not imported by an app, not part of the pnpm workspace, no effect on
`pnpm test` / `pnpm build`. Settled decisions live in
[`VISUAL_DIRECTION.md`](../../../VISUAL_DIRECTION.md) (decisions 19–20) and
[`docs/decisions/0034-landmark-architectural-style.md`](../../../docs/decisions/0034-landmark-architectural-style.md).

Open [`index.html`](index.html) in a browser. On a Codespace, serve this folder
and use the forwarded URL, e.g. `https://<CODESPACE_NAME>-8090.app.github.dev/`
rather than `localhost`.

The prototype front page links to this stylebook at `/stylebook/` in dev (a
dev-only Vite route); click that link on the setup screen. The direct
serve/forwarded URL above still works for a standalone view.

## Status (2026-11-20)

The director approved the architectural direction. **Town Hall, Cathedral and
Central Station keep BOTH studies (A and B)** — they are a variant pool, to be
chosen per landmark by seeded randomness when a map is generated (the same
deterministic presentation-decoration mechanism as house variety). The same
style is being extended to every other landmark kind as a **single study
each** (no A/B), and player tokens become **human-figure 3D pawns**.

- Cards 1–3: approved, both variants retained (badged in the page).
- Cards 4–5 (Market Hall, Sports Ground): follow the approved style; awaiting a
  final nod.
- Cards 6–13 (Old Square, Church, Gardens, Infirmary, Museum, University,
  Theatre, Gasworks): new single studies in the approved style — react to these.
  **2026-12-12:** cards 9–13 got a painter-order + 3D pass (see
  [`study9-13-before-after.png`](study9-13-before-after.png)); the `Current`
  panels are still the honest before state. A feedback round then fixed
  the gasworks sawtooth side, the theatre marquee sign and the museum dome
  seat ([`study-feedback-before-after.png`](study-feedback-before-after.png)).
  **2026-12-12:** the director approved all study versions and cards 8–13
  were ported into `landmarkArt.ts` / `CanvasCity.tsx`; live close-ups are in
  [`port-review-gallery.png`](port-review-gallery.png). The `Current` panels
  are still the honest before state for the stylebook comparison.
- Card 14 (Player Tokens): human-figure pawns (Fugitive coat + fedora, Agent
  uniform + peaked cap) on the coloured base ring — react to this.

## The approved drawing rules (do not iterate these away)

- **One intended building reads as one building.** The fix is architectural,
  not occlusion:
  - *Ridge-mounted towers/lanterns* use a **saddle join** — the tower's side
    wall ends in an inverted-V chevron hugging the two roof slopes, so it never
    cuts below the ridge (Town Hall A, Cathedral crossing, Market lantern).
  - *End/corner towers* are **flush and ground-anchored** — they share the
    facade wall line and rise from z = 0 on the real ground plane, with the
    lower roof tucking behind (Station, Church west tower, Cathedral A).
  - Gable ends are **one continuous pentagon** from ground to ridge — no
    box-plus-triangle seam line.
- **Never hide a tower behind the main mass** (reads as lost/sunken) and
  **never shorten a tower** to fix a join. Towers stay tall; a landmark may be
  slightly taller than a house, but is not scaled into a monument (decision 18).
- **Pitched roofs everywhere.** Slightly blocky massing is fine; flat-roof
  swaps are not on the table.
- **Detail is projected, not pasted:** windows, arches, clocks and rose windows
  are skewed onto the isometric wall planes; roofs overhang walls with cornice
  and plinth bands; train-shed vaults are closed with a glazed lunette.
- **Quality is not more blocks.** Detached side buildings are not a substitute
  for drawing the one building well. A compound footprint is a separate,
  still-open question.
- Player tokens keep a **distinct coloured base ring and shadow** so they can
  never be mistaken for ambient city furniture (VISUAL_DIRECTION §1).
- Colour comes from `apps/web/src/lab/rts/rtsTheme.ts` `BOARD`; the network
  stays the only saturated layer.

## How to iterate

Each card puts the honest current rendering (mirroring
`apps/web/src/prototype/CanvasCity.tsx`) beside the study. Click a verdict
button; verdicts collect in the footer and can be copied back into chat. The
loop is: change a drawing function, reload, react — no branch, no test run, no
fixture regeneration. When a study is approved, record it in VISUAL_DIRECTION /
a decision record, then scope the production batch.

Everything is in `index.html`: shared primitives at the top (`gabledHall`,
`hippedHall`, `saddleTower`, `classicalPortico`, `trainShed`, `domeCap`,
`cylinderWorld`, `isoWindowGrid`, `isoRose`, `isoClock`, `spireCap`,
`cupolaCap`, `humanFigure`), one function per subject, and a `cards.push({...})`
entry. Keep the current variant honest to the live renderer so the comparison
is real. Renders are work artifacts, not repository content — screenshots
belong in the review, not committed here.
