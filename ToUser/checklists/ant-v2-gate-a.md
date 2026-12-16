# Ant redraw R-09 · Little Adventurer 2.0 · Gate A proof

**Status:** proof for owner review. **Not approved.** `ANT_ART_APPROVED` stays `false`. The live game still uses the old ants (`art/ants`); nothing in the atlas or the manifest changed.
**Branch:** `claude/determined-heisenberg-cilspz` (based on `main` @881750b). **Date:** 2026-12-16.
**Source of the direction:** `art/reference/little-adventurer-2.0/` (the owner's handoff: spec, prompt, two concept images).

## What to look at
1. `ant-v2-gate-a.png`: the QA sheet. **Open it at 100% zoom**: rows 1–2 are real pixels at game size.
2. `ant-v2-gate-a-battle-1280x720.png` and `ant-v2-gate-a-battle-844x390.png`: a real battle (`?scene=battle&static=1`) with the v2 side idle frames swapped in **temporarily** for the screenshot (the swap was reverted, not committed).

## 1 · Conflicts between the art spec and the current plan / docs
None of these were changed in the docs. Each needs your OK (or a different answer) before Gate B, and then a DR/OVR entry.

| # | Current rule (where) | New spec | Proposal |
|---|---|---|---|
| C1 | Acorn-cap helmet with stem and scale dots (DR-007, CREATIVE §2) | Blue explorer cap + neckerchief, as replaceable cosmetic layers | Supersede the DR-007 cap rule with the explorer cap and scarf (new DR, "supersedes DR-007 cap"). |
| C2 | Side pose "all 6 legs on the ground" (DR-007, CREATIVE §2) | 4 walking legs + 2 front forelimbs with hands | Amend DR-007/CREATIVE §2: six thoracic appendages = 4 walking legs + 2 forelimbs. The hero art already worked like this. |
| C3 | "No white glints / no white highlights" (DR-007, DR-003a, draw-ants header) | Eyes with small controlled highlights | Allow one white catchlight per eye only (done in the proof); the body keeps no white. |
| C4 | "One flat shade tone" (CREATIVE §1, draw-ants header) | Lighter orange highlights + restrained darker shading | Allow one light tone + one shade tone (done: `ant2-light`, `ant2-shade`). |
| C5 | Pupils plum `#2E1A47` on white; body `#B4532A` (CREATIVE §2 table) | Warm-brown irises, off-white sclera, warmer orange body | New tokens added **beside** the old ones (`ant2-body #D2692F`, `ant2-light #EE9A5E`, `ant2-shade #A3441D`, `ant2-iris #5A2A17`, `ant2-sclera #FFF8EC`). At Gate C, repoint `ant-body`/`ant-shade` and drop the `ant2-*` names. |
| C6 | Trinket anchor "on the rear side of the cap **stem**" (DR-162) | The explorer cap has no stem | Re-anchor to the cap's top button / rear crown (the proof has a `cap` group with a button). DR-162's overlap test then targets the new cap mask. |
| C7 | Aim pose = face swap only; the renderer draws **no held weapon** and the frame does not rotate with the aim angle (`src/render/sprites.ts`). The base weapon is the *Seed Spitter* (shots spawn at the hurtbox centre) | "Forelimbs hold/operate the game's weapon" | Proof: the near arm **points** along a fixed aim and the far hand holds a seed (`held-item` group, easy to drop). A held weapon that follows the real aim angle needs a renderer change (a separate arm/item sprite rotated by the aim), which is a Gate C decision, not art. |
| C8 | R-09 asked "do ants lean with the ground?" (unanswered) | Not in the spec | Still open. The battle shots show the old renderer: ants stand upright on slopes. |
| C9 | Ant art is the CP9 / stage 12 art track; stage-branch rule "one branch per stage" (ROADMAP, HANDOFF) | "Implement on the existing stage branch" | Kept off the stage 9/10 branches (they are under review and touch no art files). The proof sits on this session's branch off `main`, so nothing collides. |
| C10 | CREATIVE §2 says side ant "about 96 px wide at 960x540" | Spec + manifest: 88 x 63 | No change: the manifest (88 x 63, 140 x 100 art frame) is the live truth; CREATIVE's 96 px is out of date. |
| C11 | The spec asks to record the AI tool, date and terms of the concept images | Not stated in the handoff | **Owner to fill in.** The shipped SVGs are original geometry written by hand in code (no tracing, no embedded image). |

Checked and consistent: frame sizes (side 140 x 100 → 88 x 63, hero 120 x 150 → 128 x 160, face 100 x 100 → 64 x 64), origin (0.5, 1) = feet line (DR-027), Okabe-Ito team colours and badge shapes (DR-003), plum `ink` outline token, no new runtime or dependency.

## 2 · What was built
- **Master source:** `tools/draw-ants-v2.ts`: one parametric generator in the same style as `tools/draw-ants.ts`. Named groups in every SVG: `antenna-near/far`, `head`, `eye-near/far`, `brow-near/far`, `mouth`, `cap`, `scarf`, `thorax`, `petiole`, `gaster`, `gaster-segments`, `badge-blue-circle` / `badge-amber-rounded-triangle`, `front-arm-near/far` + `hand-near/far`, `walking-leg-middle-near/far`, `walking-leg-rear-near/far`, and `held-item` (aim only).
- **Output (4 frames only, Gate A):** `art/ants-v2/side-idle-blue.svg`, `side-idle-amber.svg`, `side-aim-blue.svg`, `hero-idle-blue.svg`. `node tools/draw-ants-v2.ts --check` fails when they are stale.
- **Blue / Amber:** the same function with a team argument. Only the cap and scarf colours (`team-a*` / `team-b*`) and the badge group change; a test proves the rest of the SVG is byte-identical.
- **QA sheet:** `tools/ant-proof-sheet.ts` → `ant-v2-gate-a.png`. It rasterises each frame like the atlas build (`substituteTokens` + resvg at RASTER x display), then area-averages to 88 x 63, 128 x 160 and 48 px wide. Grounds: `panel` (light), `move-fill` and `acorn` (mid), `ink` (dark). Live ant shown for comparison. Nearest-neighbour x4 copies are labelled as inspection only. Bounds view with frame, opaque box and foot line.
- **Theme:** five additive `ant2-*` tokens in `src/ui/theme.json` (+ regenerated `theme.ts` / `theme.css`). No existing token changed.

### Measured (atlas resolution, free pixels per side)
| Frame | Size | Left | Top | Right | Bottom (feet) |
|---|---|---|---|---|---|
| Blue side idle | 176 x 126 | 10 | 5 | 9 | 0 |
| Amber side idle | 176 x 126 | 10 | 5 | 9 | 0 |
| Blue side aim | 176 x 126 | 10 | 4 | 9 | 0 |
| Blue hero idle | 256 x 320 | 22 | 5 | 24 | 0 |

Nothing is clipped; every frame's feet touch the frame bottom (the sim's feet line).

## 3 · Tests
- New `tests/ant-v2.test.ts` (6 tests): fresh output; exactly 2 `front-arm-*` + 4 `walking-leg-*` groups and every named part present; flat art, colours only `var(--token)`; Blue/Amber identical except cap/scarf colour and badge; no clipping and feet on the bottom; proof not in the atlas and `ANT_ART_APPROVED === false`. Four of the six were shown to fail under a mutation (drop a leg, recolour Amber's body, lift the feet 3 px, add a hex colour); the freshness and "not in the atlas" checks were not mutation-tested.
- `npm run typecheck` ✓ · `npx biome check` (210 files) ✓ · `npm test` ✓ 840 passed, 1 skipped (the existing skip) · `npm run assets` ✓ · `npm run build` ✓.
- e2e **not run**: no gameplay code changed (the proof is not in the atlas; the theme change only adds unused tokens). The battle screenshots loaded with no page errors.

## 4 · Known visual issues (my honest read)
- **48 px:** reads as "ant with a cap and a badge", and the eye shows, but the four legs and two arms are **not individually countable**: they read as one leg cluster. At 88 x 63 they are countable. The phone battle shot (ants about 61 px wide) is in between.
- **Dark plum ground:** the plum outline vanishes into the `ink` background (the live art has the same issue); the body colour still separates. A light rim only on very dark biomes would fix it, if needed.
- **`acorn` ground:** the orange body is close to this soil colour; only the outline keeps the shape.
- Side idle: the brow sits close to the eye's top outline and merges at small size.
- Side aim: the held seed reads as "a ball in the hand" more than "a weapon" (see C7).
- Hero: the hip arm crosses the gaster; it reads as an arm at 128 x 160 but is busy at 48 px.
- Not yet drawn: walk, hop, flip, KO, hero cocky/win/lose, the four faces, Amber hero and Amber aim (Gate B).

## 5 · Needs the owner
1. Look at the sheet at 100% and the two battle shots: same character in both views? Friendly enough? Good at game size?
2. Answer C1–C8 (or say "all as proposed"), and C11 (concept tool and terms).
3. Then Gate B: the full 24-frame set from this master, replacing `tools/draw-ants.ts`.
