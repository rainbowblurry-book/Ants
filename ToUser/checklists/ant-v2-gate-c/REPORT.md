# R-09 Gate C: the Little Adventurer 2.0 ants in the real game

**Status:** the owner's visual review passed on 2026-12-16 ("Gate C looks good"). The art is frozen: no more art changes. `ANT_ART_APPROVED` stays `false` until the owner checks the integrated game on their own phone. This is not final approval.
**Branch:** `build/stage-12-art`, made from `claude/determined-heisenberg-cilspz`, which is `main` (881750b) plus the R-09 commits. No history was rewritten.

## What changed
- **Atlas:** the manifest's three ant source paths now point at `art/ants-v2/` (`src/assets/manifest.ts`).
- **Asset build:** `tools/build-ui.ts` resolves the ant-only colours (`art/ants-v2/palette.json`) before the theme colours. This applies only to files under `art/ants-v2/`, so the UI theme still holds no ant colour.
- **Unchanged:** every ant key, frame name, origin (side and hero 0.5/1 on the feet, face 0.5/0.5), hurtbox and trinket anchor. The `ASSETS` table is byte-identical before and after, and a test now pins the ant entries (`tests/ant-v2.test.ts`).
- **Untouched:** the renderer (`src/render/sprites.ts`), the animation code and the gameplay code. No new system was added.
- **Kept for rollback:** the old R-03 set (`art/ants/`, `tools/draw-ants.ts`) stays on disk, unused by the atlas. Undoing the switch is one manifest line. Both are retired after approval.

## Screenshots (real build, real gameplay)
All shots come from `npm run build` on this branch, served by `vite preview`, with no test-only art hooks. The match was played through the real menus (Title → 2 Players → Setup → Battle) with the keyboard and taps, then ended through the existing `knockOut` test hook to reach Results. There were no page errors at any size.

| Shot | Desktop 1280×720 | Mobile 844×390 | Small phone 667×375 |
|---|---|---|---|
| Title (hero cocky) | `desktop-1280x720/0-title.png` | `mobile-844x390/0-title.png` | `small-phone-667x375/0-title.png` |
| Turn start (idle) | `…/1-turn-start.png` | ✓ | ✓ |
| Walking | `…/2-walking.png` | ✓ | ✓ |
| Back-flip in the air | `…/3-back-flip.png` | ✓ | — |
| Hop in the air | `…/3b-hop.png` | ✓ | ✓ |
| Aiming | `…/4-aiming.png` | ✓ | ✓ |
| Shot in flight | `…/5-shot-in-flight.png` | ✓ | ✓ |
| Next team's turn | `…/6-next-turn.png` | ✓ | ✓ |
| Knock-out | `…/7-knock-out.png` | ✓ | ✓ |
| Results (hero win and lose) | `…/8-results.png` | ✓ | ✓ |

`atlas-ant-frames.png` shows all 24 frames cut straight out of the built atlas (`public/assets/gen/shared-0.png`).

## Checks
- **Lint** (`biome check`): 266 files, clean.
- **Typecheck:** OK.
- **Unit tests:** 847 passed, 1 skipped (the existing preview-odds test that is always skipped).
  - New: the ant sources must be the 24 `art/ants-v2` files at the live sizes, and the ant `ASSETS` entries are pinned.
  - The colour-literal scan now covers `art/ants-v2`.
- **Asset build and production build:** OK.
- **End-to-end** (Playwright, all 4 projects): 209 passed, 4 skipped (tests written to run only on certain screen sizes), 0 failed, in 36 minutes.
- **GitHub Actions** on `d6974ec` (https://github.com/rainbowblurry-book/Ants/actions/runs/49799393852): all green.
  - test: success.
  - e2e on desktop-1280x720, phone-844x390 and phone-667x375: success.
  - build and deploy: skipped. They run only on `main`, so nothing was deployed.
- **Merges:** with `build/stage-09-biomes` and `build/stage-10-audio`, only the `ToUser/TODO.md` summary table conflicts, because neighbouring rows were added on both sides. Keep both. All code merges cleanly (`git merge-tree`).

## What to look at
1. **Size in play:** the ants read clearly at 88×63 on desktop and at about 61 px on phones. On 667×375 the side pose still reads as a capped ant with a badge and a face.
2. **The flip:** the tilted back-flip frame with its motion arcs shows only while the ant travels backwards. This is the existing rule in `antPose()`. An ant flipping into the arena wall shows the hop frame instead.
3. **Knock-outs:** the game hides knocked-out ants, so the KO frame isn't seen in play. That is existing behaviour, unchanged here.
4. **Aim dots:** the existing aim trajectory dots start at the ant and cross its head, so they can cover the eye while aiming. That belongs to the aim UI, not the art.
5. **Results:** the loser hero is drawn smaller than the winner. That is the existing Results layout.

## Not in Gate C (still in stage 12)
- **Trinkets:** `trinketAnchor` stays `null`. The C6 anchor (cap button / rear crown) gets its numbers with the trinket art and the UI.md §6 check 9 overlap test.
- **Other placeholders:** the weapon, pickup and terrain-palette placeholders remain.
- **PWA icon:** it still comes from `art/ants/face-cocky.svg`, and switches after approval.

## Your answer
Approve the integrated result, or name the frames to change. On approval, one commit sets `ANT_ART_APPROVED = true` and adds a **Status** line to DR-007b.
