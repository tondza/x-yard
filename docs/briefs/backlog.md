# docs/briefs/backlog.md — workstreams & improvement epics

A living list of high-level **epics** — multi-batch workstreams — owned by **both**
the maintainer and the contributor. Anyone may add, refine, claim, or retire a row.
This is the pool that batches are drawn from, not a plan and not a commitment.

**How an epic becomes work:**

1. Pick an epic below and agree its first slice.
2. Turn that slice into a brief using [`_TEMPLATE.md`](_TEMPLATE.md):
   `batch-NN-<slug>.md`, including the `paths:` scope lock.
3. Work on a `batch-NN-<slug>` branch; CI enforces the scope lock
   ([`../collaboration.md`](../collaboration.md) §3–§4).
4. When an epic lands — wholly, or "by accident" while doing other work — move it
   to **Done** and strike it.

**Keep this current.** Any agent session that starts, finishes, or retires a piece
of work updates this file in the same change: mark an epic **in progress** when a
batch starts, move it to **Done** (with the batch/PR) when it lands, strike a
superseded idea, and add a new row when a new direction emerges. Never delete a
Done row — strike it so the record stays.

**Sizes:** S = a weekend, M = a few sessions, L = a multi-week effort.
**Status:** *idea* → *in progress* → *done* (strike the title when done).

---

## Visual & presentation

### Map & board improvements
**Background.** The city is the game's whole surface, and today it is a schematic
scaffold: a thinned street lattice with empty lots, a limited building/landmark
palette, plain parks, and no water. The reference *Scotland Yard* board has
rivers, bridges, denser blocks and distinct landmarks. This epic folds in the
"empty lots / more variety / nicer parks" ideas, water (rivers, ponds) and
bridges, a denser block plan, and landmark **compound footprints** — the director
approved compounds after rejecting a simple scale-up.
**Seam.** `packages/map-generator/src/**`, `maps/*.json`, `apps/web/src/prototype` (renderer).
**Size.** L · **Status.** in progress — batch-07 (three civic landmark studies ported to `CanvasCity`); batch-08 remaining single-study kinds (Market Hall ported 2026-12-10; Sports Ground ported and revised after director feedback; Old Square and St Mary's Church ported and verified 2026-12-10 (St Mary's tower prism fix same day); next the remaining single-study kinds; prototype front page links to the stylebook (dev)). Stylebook round-08 dome study (City Museum) in progress — new shaded hemisphere/cylindrical drum study; not ported. 2026-12-12: painter-order + round/3D pass on study cards 9–13 (depth-sorted parts, `domeCap3D` rolled out to Theatre/Gasworks, curved drum windows, 3D marquee, seated flue); before/after sheet for director review; studies not ported. 2026-12-12 feedback round: gasworks sawtooth end wall closed, Grand Theatre marquee given a legible THEATRE sign, City Museum dome seated on a saddle skirt/drum; `study-feedback-before-after.png` for review; still not ported. 2026-12-12: director approved all studies and cards 8–13 were ported into `landmarkArt.ts`/`CanvasCity` (six kinds, old prism renderers/specs deleted, live close-ups in `port-review-gallery.png`); live-game review pending. 2026-12-12 house pass: current-vs-study `houses.html` stylebook, director review (gable/hip approved, sawtooth/flat rejected), and step 1.2 port of the approved shading/dormer/chimney fixes into `CanvasCity.tsx`; live before/after in `house-12-before-after.png`. 2026-12-12 step 1.3: `house-studies.html` studies the live majority (split units, no dormer) with a cornice/seated-dormer/flashed-chimney study; study only, director review pending. 2026-12-12 step 1.4: the sheet expanded to all 21 silhouettes / 418 buildings — 19 study proposals and 2 flat keep-current records under H4; study only, director review pending. Linked from the stylebook hub and verified through the prototype front page. 2026-12-12 dormer-axis fix: the step-1.4 audit caught four ridge=y dormers seated on the ridge; the sheet and live `CanvasCity` now place them on the correct slope with a planar saddle. Audit: 197 study / 209 current checks, 0 failures. 2026-12-17: Board/Vintage lot ground is now brownish-grey and small outbuildings (huts/kiosks/sheds, garden sheds in parks) seed into empty/partial lots; 38 structures on the 96 map, 0 placement overlaps, no totally empty non-landmark lots; `shed-check.ts` / canvas pixel samples / `lots-verify` / `gameplay-576` green.

### Player character visuals
**Background.** Players are flat 2D discs; identity is colour plus a mode collar.
This epic explores making them readable characters — 3D button / statue-like
tokens, or even animated figures — without losing the top-down legibility the
deduction depends on. Presentation only; it does not touch the rules.
**Seam.** `apps/web/src/prototype` (tokens) + `design/moodboard` + `VISUAL_DIRECTION.md`.
**Size.** M · **Status.** idea

### Day/night cycle
**Background.** A new atmospheric layer: lighting and palette shifting across
turns. As presentation it stays in the renderer; if it ever affects rules (e.g.
visibility), the phase must come from the seeded game state, never wall-clock
time, to keep the determinism contract.
**Seam.** `apps/web/src/prototype` (renderer + skins).
**Size.** M · **Status.** idea

### Renderer at scale
**Background.** The Canvas plate + culled overlay hold at 96 stations
(~18 ms/frame); the 576-station fixture is the first rehearsal. This epic pushes
to 300 → 600–900 nodes: a whole-city overview, 10×/50× fixtures, a k-nearest taxi
graph so generation does not explode, and the camera/LOD contract carried forward
(decision 0020).
**Seam.** `apps/web` renderer + `packages/map-generator` (routing).
**Size.** L · **Status.** idea

## Interface & mobile

### HUD & interface clarity
**Background.** The paper HUD exists but information is dense: the public/action
log, missions and turn state compete for attention. The delivery-jobs prototype
already draws mission markers, so this epic is about surfacing them intuitively —
a clearer action log, an obvious mission readout, and a HUD that shows "what just
happened, what can I do next" at a glance.
**Seam.** `apps/web/src/prototype` (HUD, PrototypeMap, log, missions).
**Size.** M · **Status.** idea

### Mobile playability
**Background.** On a phone the HUD dominates and the map gets little space; the
motion banner covers the top of a 390×844 frame. The layout was checked at
390×844 but has known gaps. This epic makes the game genuinely phone-first:
map-first layout, a collapsed HUD, and controls within thumb reach.
**Seam.** `apps/web/src/prototype` (layout, `prototype.css`, camera).
**Size.** M · **Status.** idea

## Rules engine

### The real turn machine
**Background.** The playable loop is a reduced `PrototypeState` — one Fugitive,
four Agents, no projection. The full `GameState` (turn/phase machine, capture
resolution, appearance scheduling, and the 4-Fugitive / 16-Agent seat model) is
the engine's next big step and the honest replacement for the prototype loop
(appendix A marks these "not started").
**Seam.** `packages/game-core/src`.
**Size.** L · **Status.** in progress — started 2026-11-19. Iterative plan:
[`docs/turn-machine-plan.md`](../turn-machine-plan.md). Merged: batch-01
(engine spine, [`brief`](batch-01-turn-machine.md)), batch-02 (bots + soak,
[`brief`](batch-02-turn-machine-bots.md)) and batch-03 (prototype adapter —
the real-engine dev toggle, [`brief`](batch-03-turn-machine-prototype.md);
director playtest pending) and batch-04 (timed turn windows + turn HUD,
[`brief`](batch-04-turn-windows-hud.md); D8/D9/D10 ruled, playtest pending).
and batch-05 (turn log refinement, arrival animation + camera policy,
[`brief`](batch-05-turn-log-motion.md); D10 refined, D12/D13). Next: batch-06,
replay oracle — merged from `batch-06-turn-machine-replay`
([`brief`](batch-06-turn-machine-replay.md); canonical `hashState` + `replay`,
1,000-Yard soak). Decision
[0033](../decisions/0033-concurrent-engine-prototype-first.md): concurrent
core from day one, prototype as first consumer. Iterations 7–8 of the plan
pull the *Secret projection* and *Online play prototype* epics into this
epic's dependency chain.

### Secret projection (`projectState`)
**Background.** Hidden information is only "hidden" today because everything is
local. `projectState` projects per viewer and per Fugitive, and is the security
gate: until it exists, no server code may send game state to a client
(AGENT_RULES §3).
**Seam.** `packages/game-core/src`.
**Size.** L · **Status.** idea

### Replay & determinism oracle
**Background.** The determinism contract already makes a Yard reproducible;
`hashState` + replay turns that into a tool — a bug report becomes a seed plus an
event log, and reconnect/anti-cheat become affordable.
**Seam.** `packages/game-core/src`.
**Size.** M · **Status.** idea

## Game systems

### Missions, gadgets & skills
**Background.** The brief's §4–§5 systems are "types only" today: contraband runs,
Safe House extraction, Decoy Ping / Counterfeit Identity / Alleyway Sprint, and
Roadblock / Sensor Sweep / Rapid Deployment. This epic implements them as rules,
and later surfaces them in the HUD (linking to the HUD epic).
**Seam.** `packages/game-core/src`, then `apps/web`.
**Size.** L · **Status.** idea

## Online

### Online play prototype (proof of concept)
**Background.** The director ruled a timed-concurrent turn model — 30-second
faction windows, all members moving at once (decision 0012) — which is an online
concern. This PoC proves the hard parts (turn timer, simultaneous moves, sockets,
an authoritative room) as a **separate surface** that reuses `game-core` and
leaves the locally playable prototype untouched.
**Seam.** `apps/server` + `packages/shared-types` (+ a small web surface).
**Size.** L · **Status.** idea

## Balance

### Core-loop & balance validation
**Background.** The validator's verdict was "worth building only if three things
change": as specified the game reduces to "don't be adjacent at the Appearance,
be adjacent at the Appearance." The director parked this. A candidate-set/belief
solver plus playtests are the instrument to settle it, alongside ratifying the
ticket/step economy at the 20-player scale.
**Seam.** `packages/game-core` (solver) + playtest briefs.
**Size.** L · **Status.** idea

---

## Done

| Epic | Batch / PR | Merged |
| --- | --- | --- |
| — | *(none yet)* | |
