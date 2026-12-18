# City Museum dome study — resume state

Updated: 2026-12-12
Status: stylebook studies for cards 9–13 had a painter-order + round/3D pass,
then a director feedback round (three junction fixes). The director then
approved all study versions and cards 8–13 were ported into the game renderer
(`landmarkArt.ts` / `CanvasCity.tsx`): the museum now uses `drumSaddle`,
`cylinderWorld`, `cylinderArchedWindows` and `domeCap3D`. Live-game close-ups
in `port-review-gallery.png`; director review of the live game is pending.

## What changed

- `design/moodboard/stylebook/index.html`
  - Earlier: added `domeCap3D(cx, cy, r, baseZ, roof)` (shaded isometric
    hemisphere), kept the flat `domeCap` for the Current (Live) before-state,
    and gave `museumStudy` a `cylinderWorld` drum with the new dome.
  - 2026-12-12: `domeCap3D` gained an optional `rise` (ellipsoidal low dome);
    added `cylinderArchedWindows` and `marqueeCanopy` helpers.
  - `museumStudy`, `universityStudy`, `theatreStudy`, `gasworksStudy` now use
    `paint(parts)` / `depthOfBox` like card 9's `hospitalStudy`; mounted parts
    use host depth + epsilon. Card 9's split rear ward no longer draws stray
    verge hooks (`opts.verge`) and its wings stop at the spine's front eave,
    removing the overlapping roof `fin`.
  - City Museum: curved-surface drum windows replace the flat 2D window plane.
    University: east wing re-ordered after the hall. Grand Theatre: shaded
    `domeCap3D` + 3D marquee canopy. Gasworks: shaded low dome (`rise` 11),
    sawtooth glazing bars, chimney seated behind the retort-house roof.
- `PROJECT_LOG.md`: 2026-12-12 entry for the painter-order + 3D pass.
- `docs/status.md`: new paragraph; last updated 2026-12-12.
- `docs/briefs/backlog.md`: Map & board improvements status notes the pass.
- `design/moodboard/stylebook/README.md`: cards 9–13 status note.
- Dev-only capture tooling: `.tools/screenshot/stylebook-study-capture.mjs`
  (clean per-card close-ups + review sheet) and
  `stylebook-study-before-after.mjs` (before/after sheet). Screenshots live in
  `design/moodboard/stylebook/`; `study-before/` holds the before captures.

## Geometry / theory

- Painter formula: camera above/toward +x/+y -> depth = x+y+z; larger is
  closer; sort ascending (far first). `depthOfBox(...) = x1 + y1 + z1`.
- A tall mounted part must NOT be keyed with its own far corner: its high `z1`
  would outrank the roof it sits on. Use the host volume's depth + epsilon.
- Split long volumes so one key is not wrong at one end (card 9 splits the rear
  ward four ways). Trim roof overhangs where footprints meet at a shared edge.
- 2026-12-12 feedback round: `drumSaddle` seats the museum drum on the
  hip ridge with a saddle chevron (`z = ridgeZ - slopeDrop*(y-cy)`), a dark
  flashing chevron and an unfilled collar rim; the dome now sits above a short
  cylindrical band. `skewedWallText` shears text onto a front wall plane
  (matrix(1,0.556,0,1,...)). The gasworks sawtooth got a triangular SE end cap
  and the theatre marquee a taller fascia with a legible THEATRE sign.
- `cylinderWorld` draws a screen ellipse of radii (r*0.9*SCALE, r*0.5*SCALE).
  Its visible surface is parameterised by theta with x = (r/sqrt2) cos(theta -
  pi/4), y = (r/sqrt2) sin(theta - pi/4); theta = 90 deg is the near/front.
  `cylinderArchedWindows` uses this to project arches onto the curved face.
- `domeCap3D` samples an ellipsoid: z = baseZ + rise*cos(theta), rad =
  r*sin(theta), with latitude rings and meridian ribs clipped to the
  silhouette. `rise` defaults to 1.15r (hemisphere); ~0.7r gives a shallow
  gasholder crown that still reads as a rounded 3D dome.

## Verified

- Captures:
  - `/workspaces/x-yard/design/moodboard/stylebook/study9-13-before-after.png`
  - `/workspaces/x-yard/design/moodboard/stylebook/study9-13-review-sheet.png`
  - `study{9..13}-panel1.png` (study close-ups), `study{9..13}-panel0.png`
    (current), `study{9..13}-full-card.png`
- Vision with targeted junction/occlusion questions: no stray drum "teeth",
  flush University wing, shaded 3D theatre dome, attached marquee canopy,
  rounded gasworks crown, chimney hidden behind the retort house, glazing bars
  on the sawtooth lights; card 9 junction crops show no verge hook or crossing
  roof fin, with wing/spine valleys and seated chimneys.
- `stylebook-study-capture.mjs` reports no page/console errors.
- `pnpm typecheck`, `pnpm test` (15 files / 217 tests), `pnpm build`,
  `pnpm check:docs`: all exit 0. `git diff --check`: clean.

## Known / not done

- Director feedback "better, but not perfect" still has no named defect; the
  next review should say what looks off (dome proportions/light, base/drum
  junction, portico, current panel, etc.).
- Ported on 2026-12-12 together with the other five remaining kinds.
  The already-ported kinds (Town Hall, Cathedral, Station, Market, Sports, Old
  Square, Church) were audited for parity: their draw order matches their
  approved stylebook studies, so no parity fix was needed.
- Stylebook, screenshots and capture tooling are dev-only/untracked. Do not
  commit unless asked.
- Pre-existing uncommitted changes in the repo (AGENTS.md, VISUAL_DIRECTION.md,
  CanvasCity.tsx, DemoSetup.tsx, prototype.css, vite.config.ts,
  landmarkArt.ts, briefs/decisions) are not from this task; keep them out of any
  scope/commit for this handoff.

## Resume

- Branch: `batch-07-landmark-primitives` (re-check `git status` before acting —
  there are pre-existing uncommitted changes).
- Source: `/workspaces/x-yard/design/moodboard/stylebook/index.html`
- Dev server: `pnpm --filter @x-yard/web dev`; stylebook is dev-only at
  `/stylebook/`. Director URL (Codespace forward, not localhost):
  `https://<CODESPACE_NAME>-5173.app.github.dev/stylebook/`
- Recapture: `PLAYWRIGHT_BROWSERS_PATH=/workspaces/x-yard/.playwright-browsers`
  and `LD_LIBRARY_PATH=/workspaces/x-yard/.chromium-libs/usr/lib/x86_64-linux-gnu`,
  then `node .tools/screenshot/stylebook-study-capture.mjs`; for the sheet,
  `node .tools/screenshot/stylebook-study-before-after.mjs`.
- Verification before declaring the next step: `pnpm check:docs`,
  `pnpm typecheck`, `pnpm test`, `pnpm build`.
- Next step options:
  1. Director reviews `study9-13-before-after.png` and names any defect.
  2. Confirm the studies, then port one kind at a time to the game.
  3. Apply the same painter-order audit to the remaining game templates only
     where a concrete defect is demonstrated.
- The studies were approved and ported; card 14 (human-figure tokens) and
  compound footprints remain separate decisions.
