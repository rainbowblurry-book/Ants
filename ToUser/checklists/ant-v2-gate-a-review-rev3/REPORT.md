# ANTS! Little Adventurer 2.0 · Gate A visual review (revision 3)

**What this is:** a review-only snapshot of the four Gate A ant proofs (R-09), revision 3, rendered from the working tree on 2026-12-16.
**Status:** **not approved.** `ANT_ART_APPROVED` stays `false`. The live game, atlas, manifest, renderer and live ant art are unchanged; the new art is not in the game.
**Not in this commit:** the generator, tests, ant palette and theme changes stay uncommitted until the owner's review. This folder holds only rendered output and colour-resolved SVG copies. The revision 2 snapshot (`../ant-v2-gate-a-review/`, commit `5393d32`) and the revision 1 evidence (commit `0477407`) are unchanged.

## Files
| # | File | What it is |
|---|---|---|
| 1 | [`qa-contact-sheet.png`](qa-contact-sheet.png) | Full revision 3 QA sheet: true size on four grounds, hero, enlarged copies (labelled), bounds, and rev 2 vs rev 3. **View at 100%.** |
| 2 | [`rev2-vs-rev3-actual-size.png`](rev2-vs-rev3-actual-size.png) | Revision 2 next to revision 3 at actual pixels: 88x63 and 48 px, on dark, acorn and light |
| 3 | [`png/`](png/) | Individual renders: the three side frames at **88x63** and **48x34**; hero at 128x160 and 48x60 |
| 4 | [`backgrounds-rev3-actual-size.png`](backgrounds-rev3-actual-size.png) | Revision 3 on dark (ink), acorn and light (panel) grounds at actual pixels, side and hero |
| 5 | [`battle-desktop-1280x720.png`](battle-desktop-1280x720.png), [`battle-mobile-844x390.png`](battle-mobile-844x390.png) | Real battle (`?scene=battle&static=1`) with the revision 3 idle frames swapped in, in a throwaway copy of the project |
| 6 | [`hero-preview-128x160.png`](hero-preview-128x160.png) | Hero at true 128x160 on four grounds |
| 7 | [`svg/`](svg/) | The four SVG proofs with colours resolved (opens in any viewer) |

## What changed since revision 2
1. **Cleaner small-size silhouette:**
   - The arms are raised to chest height, so the elbows no longer sit between the leg knees.
   - The four legs are spread wider apart.
   - The limb outline is thinner, so each limb shows more colour than outline.
2. **Contrast on very dark plum and acorn ground:** a thin cream edge (`ant2-rim`) outside the ink outline, about 1 px at game size. The ink outline itself is no thicker. To leave room for the edge, the art is scaled to 94% in the side view and 98.5% in the hero.
3. **Hero arm:** the left hand now rests on the hip above the gaster instead of crossing it.
4. **Side mouth (owner's choice):** the owner asked for the open, toothy side mouth to become one small ink line, so it matches the line style of the brows, joints and outline. Idle is a gentle smile; aim is a flatter, focused line. The hero's front-view open smile is unchanged for now, and whether it also becomes a line is open for the owner to decide.
5. **Kept:** the face (eyes, catchlight, brows), cap, scarf, body proportions, Blue/Amber identity and the badges.

## Owner clarification (2026-12-16): 48 px
At 48 px the ant **does not need six individually countable appendages**. The priority is a clean, cute, recognisable silhouette. Six appendages are required in the drawing and must be countable at 88x63.

## Measured (atlas resolution)
| Frame | Size | Free px L / T / R / B |
|---|---|---|
| Blue side idle | 176x126 | 9 / 4 / 8 / 0 |
| Amber side idle | 176x126 | 9 / 4 / 8 / 0 |
| Blue side aim | 176x126 | 9 / 3 / 8 / 0 |
| Blue hero idle | 256x320 | 21 / 7 / 22 / 0 |

Nothing is clipped, and the feet touch the frame bottom, which is the feet line (DR-027).

## Remaining visual issues
1. **48 px:** the silhouette, cap, eye and badge read cleanly. The legs merge into one or two strokes in places, which is acceptable under the clarification above. The new side mouth almost disappears at this size, and the eye carries the expression.
2. **Cream edge:** it clearly helps on dark plum and acorn, but it gives a faint halo on the light panel ground. It could be thinned if that reads as too much.
3. **Aim:** the pointing hand reads at 88x63, but less strongly as "aiming" at 48 px.
4. **Hero mouth:** it is still an open smile, while the side view is now a line. This is the owner's call.
5. **Leg poses:** placed by hand per view. A shared leg setup would keep the full set consistent.
6. **Not drawn yet (Gate B, after review):** Amber hero and Amber aim, walk, hop, flip, KO, the hero cocky/win/lose poses, and the four face tiles.

## Planned for the implementation commit (not in this one)
- **Theme cleanup:** commit `0477407` added ant colours to the global theme. The working tree has `src/ui/theme.*` restored to `main`'s exact bytes, and that cleanup will go into the implementation commit on purpose.
- **Palette check:** all checks below ran with the cleaned theme, so the ant palette (`art/ants-v2/palette.json`) works on its own.
- The owner answers C1–C8 (see the revision 2 report) will be recorded in `docs/DECISIONS.md` in that commit too.
- C11 usage terms are still not verified (`openai.com` is blocked here).

## Checks on the working tree that made these renders
- `npx biome check` (218 files) ✓ · `npm run typecheck` ✓
- `npm test` ✓: 843 passed, 1 skipped (that skip was already there). That includes 9 Gate A art tests, among them the new cream-edge test. I broke the edge two ways (removed it, then painted it dark) and the test failed both times.
- `npm run assets` ✓ · `npm run build` ✓
- The battle copy loaded with no page errors at either viewport.
