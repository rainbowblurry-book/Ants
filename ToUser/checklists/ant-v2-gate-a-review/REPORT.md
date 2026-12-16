# ANTS! Little Adventurer 2.0 · Gate A visual review (revision 2)

**What this is:** a review-only snapshot of the four Gate A ant proofs (R-09), made from the latest refined working tree on 2026-12-16, so a reviewer can inspect it directly.
**Status:** **not approved.** The owner approved the *direction* (answers below), not the final artwork. `ANT_ART_APPROVED` stays `false`. The live game, atlas, manifest and renderer are unchanged; the new art is not in the game.
**Not in this commit:** the generator, tests, ant palette and theme changes of revision 2 stay uncommitted until after the visual review. This folder holds only rendered output and colour-resolved SVG copies. The revision-1 evidence (`../ant-v2-gate-a.png`, `../ant-v2-gate-a.md`, `../ant-v2-gate-a-battle-*.png`, commit `0477407`) is unchanged.

## Files in this folder
| # | File | What it is |
|---|---|---|
| 1 | [`qa-contact-sheet.png`](qa-contact-sheet.png) | Full QA sheet: 88 x 63 and 48 px on light / mid / dark grounds; live ant for comparison; hero 128 x 160; enlarged inspection copies (labelled); bounds view. **View at 100% zoom.** |
| 2 | [`battle-desktop-1280x720.png`](battle-desktop-1280x720.png) | Real battle (`?scene=battle&static=1`), desktop viewport, v2 side idle frames swapped in |
| 3 | [`battle-mobile-844x390.png`](battle-mobile-844x390.png) | The same battle at the phone landscape viewport (ants about 61 px wide) |
| 4 | [`png/`](png/) | Individual renders: `side-idle-blue`, `side-idle-amber`, `side-aim-blue` at **88x63** and **48x34**; `hero-idle-blue` at 128x160 and 48x60 |
| 5 | [`hero-preview-128x160.png`](hero-preview-128x160.png) | Hero at true size 128 x 160 on four grounds, plus a large vector render (labelled, not true size) |
| 6 | [`svg/`](svg/) | The four latest SVG proofs with colours resolved, so they open in any viewer. The editable sources use `var(--token)` colours. |
| 7 | `REPORT.md` | This file |

**How the renders were made:**
- Each frame is rasterised the way the game's atlas build does it: resvg at RASTER (2x) the display size, i.e. 176x126 for side frames and 256x320 for the hero.
- That frame is then area-averaged to the display size, because the game shows it at exactly 0.5. The 48 px versions are averaged from the same frame.
- The battle screenshots come from a throwaway copy of the project with the v2 frames swapped in. The real working tree's manifest was never touched.
- Only idle frames (both teams) and Blue aim were swapped. Ants that walk would show the old walk frame.

## The character
- One warm-orange ant: big round head, big warm-brown eyes with one catchlight, separate brows, two rounded antennae, small thorax, narrow petiole, segmented gaster.
- Explorer cap and neckerchief, plus a team badge on the gaster.
- **Six appendages:** two expressive front arms with mitten hands, and four walking legs (a middle pair and a rear pair).
- **Blue vs Amber:** one character. Only the cap and scarf colour and the badge shape (circle / rounded triangle) differ, and an automated test checks that.
- **Aim:** a simple gesture. The near arm points along the aim and the far hand is a ready fist. No held weapon (C7).

## Owner answers (2026-12-16): direction approved, artwork not approved
| # | Question | Owner answer |
|---|---|---|
| C1 | Cap | Explorer cap + scarf, as removable cosmetics |
| C2 | Anatomy | Four walking legs + two expressive arms |
| C3 | Eye highlights | One small white catchlight per eye |
| C4 | Shading | One light and one shade tone |
| C5 | Colours | Accept the proposed `ant2` palette; keep it isolated from the global UI theme |
| C6 | Trinket anchor | Cap button / rear crown, with extensible accessory anchors |
| C7 | Aim | Pointing gesture + ready fist; no new renderer |
| C8 | Slopes | Ants stay upright for now; no leaning system |
| C11 | Concept image provenance | See below |

These answers are recorded here only. Matching DR/OVR entries in `docs/DECISIONS.md` (superseding the DR-007 cap and limb rules, the DR-003a catchlight exception, the CREATIVE §1 tone rule, and the DR-162 anchor) are still to be written, in a later implementation commit.

### C11 · Concept image provenance
- **Owner statement:** the two concept images in `art/reference/little-adventurer-2.0/` were generated with **OpenAI ChatGPT image generation (ImageGen)** on **2026-12-16**, from the owner's original text prompts.
- **Usage terms: NOT verified.** I was asked to check them, but this build environment's network blocks `openai.com`, so the terms page could not be read. Nothing here is quoted from it.
- **To do (owner or a session with access):** read https://openai.com/policies/terms-of-use/ and the usage policies, and record:
  - the output-ownership clause;
  - any conditions;
  - the page's effective date.
- **Note:** the concepts are used only as a visual reference. The game art is original vector geometry written in code. Nothing is traced, and no concept pixels ship.

## Measured
| Frame | Atlas size | Free px left / top / right / bottom |
|---|---|---|
| Blue side idle | 176 x 126 | 10 / 5 / 10 / 0 |
| Amber side idle | 176 x 126 | 10 / 5 / 10 / 0 |
| Blue side aim | 176 x 126 | 10 / 4 / 10 / 0 |
| Blue hero idle | 256 x 320 | 22 / 5 / 24 / 0 |

Nothing is clipped, and the feet touch the frame bottom, which is the sim's feet line (DR-027).

## Remaining visual issues (honest read)
1. **48 px:** the shape, cap, eye and badge read, but **the four legs and two arms are not individually countable**; they read as one leg cluster. At 88 x 63 they are countable. On the phone viewport (about 61 px) it is in between.
2. **Dark plum ground:** the plum outline vanishes into the background. The body colour still separates the ant, and the live art has the same issue. A light rim for very dark biomes is a possible fix.
3. **`acorn`-coloured soil:** the orange body is close to this ground colour; only the outline keeps the shape.
4. **Hero hand-on-hip arm:** busy where it crosses the gaster; fine at 128 x 160, cluttered at 48 px.
5. **Brows:** the side idle brow is now a separate arc above the eye (the cap was lifted 4 px to make room). It is still small at 48 px.
6. **Leg poses:** placed by hand per view. A small shared leg rig would reduce drift in the full set.
7. **Slopes:** ants stand upright (C8), so on steep slopes a foot can hover or sink a few px. This is the existing renderer behaviour.
8. **Not drawn yet (Gate B, after review):** Amber hero and Amber aim, walk, hop, flip, KO, the hero cocky/win/lose poses, and the four face tiles.

## Checks on the working tree that made these renders (revision 2)
- `npm run typecheck` ✓ · `npx biome check` (214 files) ✓
- `npm test` ✓: 842 passed, 1 skipped (the existing skip), including 8 Gate A art tests. They check:
  - six appendages;
  - Blue = Amber apart from cap, scarf and badge;
  - flat, token-only colours;
  - ant colours only from the ant palette;
  - no held weapon in the aim;
  - no clipping, feet on the bottom;
  - not in the atlas, and `ANT_ART_APPROVED === false`.
- `npm run assets` ✓ · `npm run build` ✓
