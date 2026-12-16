# Claude task — implement ANTS! Little Adventurer 2.0

Use the attached `ANTS_Little_Adventurer_2.0_Handoff.zip` as the selected character-art direction and technical specification. The two images in `concepts/` are the visual targets. Read `README_FIRST.md` and `CHARACTER_ART_SPEC.md` fully before planning.

## What I am asking you to do

Create the first production-quality ANTS! Little Adventurer 2.0 master-art proof and prepare the path to the full ant SVG set.

The approved creative direction is a warm-orange, friendly, cheeky ant with a large expressive head, big readable warm-brown eyes, two curved rounded antennae, compact thorax, visible petiole/waist, segmented rounded gaster, blue explorer cap and blue neckerchief as the default Blue Caps outfit, and a circular Blue badge on the abdomen. Amber is the same base character with amber accessories and a rounded-triangle badge.

The owner explicitly accepts six total appendages arranged as **four walking legs + two expressive front forelimbs/arms with rounded hands**. The front pair may wave, point, hold weapons and gesture. The other four form the walking base. Do not add extra arms on top of six legs. Preserve insect-like thoracic attachment, joints and limb silhouettes.

## Before editing

1. Inspect `git status`, branches, worktrees and the current active stage. Preserve every uncommitted change and every agent worktree. Do not reset, clean, stash destructively, force-push or overwrite another agent's work.
2. Inspect the active local versions of `tools/draw-ants.ts`, `tools/build-ui.ts`, `src/assets/manifest.ts`, `src/render/sprites.ts`, package scripts, ant SVGs and tests. The remote repository may not include the current local work.
3. Identify the latest stage branch and any file ownership conflicts with the campaign/other agents.
4. Report the exact proposed files and approach before starting. Do not block on minor artistic details; make sensible implementation decisions within the spec.

## First implementation only — Gate A

Do NOT create all 24 assets yet.

Produce:
- canonical Blue `side_idle`;
- matching Blue `hero_idle`;
- Amber `side_idle` generated from the same character source;
- one `side_aim` proof showing how the two expressive front forelimbs use the weapon while four walking legs remain legible;
- automated contact sheet showing true-size `88 × 63`, actual `48px` wide, and hero `128 × 160` outputs on light/mid/dark backgrounds.

Use the existing SVG/PNG atlas workflow. Prefer improving/reusing the current TypeScript SVG generator if that is the lowest-maintenance route. A structured layered SVG source is also fine if it makes pose editing simpler. Avoid adding a new animation runtime or paid dependency. Do not blindly replace the generator or current art until the proof demonstrates a clear improvement.

Keep the art faithful to the attached concept's friendly personality and warm visual language, but make clean, intentional original vector paths. Do not use automatic PNG tracing as the final source. Keep body anatomy, eyes, antennae, cap and scarf consistent between side and hero views.

Preserve existing asset keys, frame dimensions, origins, foot baseline and atlas wiring wherever possible. Confirm dimensions from the active local manifest rather than relying solely on the handoff's older snapshot.

## Quality bar

- Exactly six appendages: 2 expressive forelimbs + 4 walking legs.
- Big friendly eyes with visible pupils, not black sockets.
- No fangs, claws, spikes, sinister expression or tangled/floating legs.
- Distinct head, thorax, narrow petiole and gaster.
- Blue circle and Amber rounded-triangle badges visibly different.
- Same underlying character in Blue and Amber.
- Readability assessed at actual native pixels, not only enlarged previews.
- No clipping of antennae, cap, scarf, hands, feet or badge.

## Tests and report

Run the relevant art generator checks, asset build, TypeScript/lint checks and applicable unit tests. Run end-to-end checks if the active stage gate calls for them and coordinate so only one Playwright run uses the shared port at a time.

At the end, report:
1. files changed;
2. where the master source lives;
3. how the Blue/Amber variant is generated;
4. exact rendered dimensions and contact sheet path;
5. tests passed/failed;
6. known visual issues;
7. what needs owner review.

Keep `ANT_ART_APPROVED` or its current equivalent false. This is a first production proof, not final owner approval. Stop after Gate A and show the result for review before generating the full pose set.
