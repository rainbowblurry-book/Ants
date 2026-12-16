# ANTS! — Little Adventurer 2.0 Character Art Specification

## 1. Design intent

Create a memorable, friendly, cheeky ant mascot for ANTS!, a family-friendly 2D turn-based artillery game. The character should feel like a small adventurer: confident, curious, expressive and funny. It must read clearly as an ant, not a human in an insect costume, but the owner explicitly accepts a stylised **four walking legs + two expressive front arms/hands** arrangement.

The attached concept images establish the selected direction. Use them as visual targets for character identity and proportion, not as pixel-perfect tracing templates. Reconstruct the character as clean original vector artwork with editable, meaningful parts.

## 2. Locked character identity

### Silhouette and proportions

- Large rounded head; it should be the main expressive anchor, but must not swallow the thorax.
- Two visible antennae with gently curved stems and rounded club-like tips. Keep them separated and readable.
- Compact thorax with a visible transition into a narrow petiole/waist.
- Large but controlled rounded gaster/abdomen. It should feel segmented and insect-like, not like a second head.
- Friendly, large oval eyes with warm off-white sclera, dark warm-brown irises/pupils and small controlled highlights. Pupils must remain visible at small size; do not use giant black sockets.
- Brows should be separate, expressive shapes.
- Small, friendly mouth with a restrained smile; an open smile/tongue is permitted in hero and expression art.
- Warm orange/copper exoskeleton, lighter orange highlights and restrained darker shading. Keep the forms simple enough to survive downscaling.
- Thick, smooth dark-plum/brown outlines with rounded joins/caps. Use the existing game's canonical outline token if present; do not introduce pure black outlines by default.

### Six-appendage anatomy — owner's accepted stylisation

There are **six appendages total**, attached to the thorax:

1. Two front expressive forelimbs. They can bend like arms and terminate in small rounded cartoon hands/mittens. They may hold weapons, point, wave, cheer or rest at the hip. Use no more than 2–3 simple finger lobes in small-scale artwork.
2. Four walking legs: a middle pair and a rear pair. They must have clear joint breaks and visible feet/contact pads. Give the near and far sides distinct positions/value treatment so they do not merge.

Do not create four legs plus two arms plus an extra pair of arms. Do not turn the four walking legs into decorative feelers. The owner is comfortable with the front pair functioning as hands; keep their roots, joints and silhouettes insect-like enough that the character still reads as an ant.

### Signature outfit and team identity

- Default Blue Caps character: blue explorer cap and blue neckerchief/scarf as shown in the concept. Treat both as separate layers/cosmetic slots, not anatomy baked into the head or body.
- Blue team: `#0072B2`, circular abdomen badge with a clean light rim.
- Amber team: `#E69F00`, rounded-triangle abdomen badge with a clean light rim.
- Keep the exoskeleton base colour consistent between teams. Team recognition comes from accessory palette **and** badge shape, not by recolouring the whole ant.
- The cap and scarf are default Blue Caps cosmetics; keep them replaceable for rivals and unlockables.

### Avoid

- Demon-like eyes, fully black eye sockets, sinister smiles, fangs, sharp claws, spiky armour or hostile monster proportions.
- Needle-thin legs, fused leg silhouettes, floating feet, ambiguous shoulder/hip roots, duplicated limbs or hidden appendages that make the total unclear.
- Tiny decorative lines that become noise at 48 px.
- Heavy glossy gradients, noisy texture, complex airbrushed shading or inconsistent outline thickness.
- A different head, body or eye design in every pose.

## 3. Pose and expression scope

Do not mass-produce every asset before the master is proven. First create only:

1. `side_idle` — canonical gameplay side view, facing right.
2. `hero_idle` — canonical three-quarter hero view, clearly the same character.
3. One `side_aim` proof — demonstrates that the front forelimbs can hold/operate the game's weapon while the four walking legs remain readable.
4. A 48 px scale proof generated from the real exported PNG, not a magnified concept image.

After owner review, create the full existing set:

- Gameplay: idle, walk, aim, hop, flip, KO.
- Hero: idle, cocky, win, lose.
- Face tiles: cocky, aim, oops, dizzy.

Keep the pose list and asset keys compatible with the live manifest unless a verified local implementation change requires an explicit migration.

## 4. Small-size requirements

Current documented targets (verify in the active local working tree before changing anything):

- Side source frame: `140 × 100`.
- Side display: `88 × 63`.
- Small gameplay stress test: `48 px` wide (approximately `34 px` high at the same ratio).
- Hero source frame: `120 × 150`.
- Hero display: `128 × 160`.
- Face tile display: `64 × 64`; verify its source dimension in the current manifest.

At actual native display size, the viewer must still recognise the head, thorax/waist and gaster; two antennae; the front expressive pair; four walking legs; friendly eyes and mouth; and the Blue circle or Amber rounded-triangle badge.

Render true-size samples on light, mid-tone and dark biome colours. Also show nearest-neighbour enlarged inspection copies, but never confuse those enlarged previews with the true-size result. The supplied concept sheet's tiny example does not prove readability.

## 5. Production asset architecture

Preferred outcome: retain the existing Phaser atlas workflow and create a deterministic, reusable character-source workflow.

Inspect the current local working tree first. The remote branch may lag Claude's uncommitted changes. Verify:

- `tools/draw-ants.ts`
- `tools/build-ui.ts`
- `src/assets/manifest.ts`
- `src/render/sprites.ts`
- package scripts and rasteriser/atlas dependencies
- all current ant SVGs and the current asset-key naming convention

Do not assume the previous remote snapshot is current.

### Recommended source structure

Use one canonical master design with meaningful reusable parts/IDs or generator functions. Suggested semantic components:

- `antenna-near`, `antenna-far`
- `head`, `eye-near`, `eye-far`, `brow-near`, `brow-far`, `mouth`
- `cap`, `scarf`
- `thorax`, `petiole`, `gaster`, `gaster-segments`
- `badge-blue-circle`, `badge-amber-rounded-triangle`
- `front-arm-near`, `front-arm-far`, `hand-near`, `hand-far`
- `walking-leg-middle-near/far`, `walking-leg-rear-near/far`, including joints and feet

These are logical components, not a mandate to use a specific editor. They can be groups in a layered SVG or reusable geometry in the existing TypeScript generator. Choose whichever integrates most cleanly and is easiest to maintain.

### Important architectural choice

Do **not** introduce a new animation runtime, Spine, Rive or a heavyweight rig by default. The game currently swaps discrete sprite poses. A modular SVG / parametric source that emits six consistent pose SVGs, then uses the existing raster/atlas pipeline, is likely sufficient.

A true cutout rig is optional only if a small proof demonstrates a substantial reduction in pose-authoring effort without making the workflow harder to maintain.

Do not automatically trace AI PNGs into hundreds of paths. Use the concept as a guide and author clean, intentional original vector geometry. AI-generated artwork is permitted by the owner subject to applicable commercial terms; record the model/tool, date and terms used. Do not use third-party protected characters or imitate a named franchise/artist.

## 6. Rendering and QA

Preserve the current atlas/renderer contract. Generated SVGs or approved PNGs should be rasterised into the existing expected atlas format. Keep names, logical sizes, origins, foot baselines and frame dimensions stable unless local code proves otherwise.

Produce an automatic QA contact sheet containing Blue and Amber side idle at native display size; both variants at 48 px; hero idle at `128 × 160`; aim and walk proofs; light, mid-tone and dark background swatches; and an outline/bounds view showing clipping and transparent padding.

Add checks for missing/duplicate appendages, clipped antennae/cap/feet/badge, foot baseline/origin consistency, asset freshness (`--check` or equivalent) in the appropriate build/check script, manifest keys and atlas entries, and Blue/Amber palette and badge correctness.

Automated pixel tests can detect gross changes and clipping, but the 48 px attractiveness/readability check still needs human visual review.

## 7. Build sequence and acceptance gates

### Gate A — Master proof

Deliver canonical Blue side idle, Blue hero idle, Amber team variant and the side-aim proof. Render at actual sizes and 48 px. Do not create the rest yet.

Acceptance: same character across views; friendly and memorable; exactly six thoracic appendages (2 expressive front forelimbs + 4 walking legs); readable abdomen badge; no clipping; clean SVG paths; true-size result feels good in gameplay.

### Gate B — Full pose set

Only after owner review, produce the remaining gameplay poses, hero poses and expressions using the master geometry/system.

Acceptance: no character drift; limb counts and joints consistent; visual hierarchy remains clear; atlas build and all relevant tests pass.

### Gate C — Production integration

Update manifest/assets/renderer only as necessary. Generate contact sheets and run unit tests, build, and the relevant Playwright checks. Keep owner approval flag false until the owner explicitly approves the integrated game result.

## 8. Non-negotiable working rules for Claude

- Preserve all current local uncommitted changes and worktrees. Never reset, clean, force-push or overwrite another agent's work.
- Inspect `git status`, branches and worktrees before doing anything.
- Reconcile local state against the latest remote heads. Do not assume `main` or an old stage branch is the latest.
- Keep current stage work isolated from campaign/other agents' ownership.
- Do not silently rewrite project decisions or documentation. Propose the exact policy/documentation changes for owner awareness.
- Do not claim the art is approved. Keep the approval flag false.
- Do not generate the full 24 assets until Gate A is reviewed.
- First report the proposed file plan and any conflicts with Claude's current plan, then implement the smallest proof on the existing stage branch when safe.

## 9. Definition of done for the first handoff

The first implementation deliverable is not the whole art system. It is:

- one clean, editable Blue `side_idle` SVG;
- one clean, matching Blue `hero_idle` SVG or transparent PNG, whichever suits the current pipeline;
- one Amber side-idle variant generated from the same master;
- one `side_aim` proof;
- a QA contact sheet at 48 px, 88 × 63 and 128 × 160;
- a short report stating source files changed, generation method, test results and outstanding visual issues.

Then stop for owner review before mass production.
