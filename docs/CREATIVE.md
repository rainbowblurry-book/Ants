# Creative Direction — Project Ants

Source of truth for look, character, sound mood and tone. Each rule cites its Decision ID.
Reference files: **ant design reference: `art/reference/little-adventurer-2.0/`** (the owner's chosen "Little Adventurer 2.0" concepts and spec, DR-007b); `art/reference/` (older previews and `ant-concept.webp`) and `art/source/` (the earlier Gemini references) are history only.

## 1. World style (DR-001, DR-003a, OVR-059)
- **3D look (OVR-059, the owner, 2026-12-24):** scenery and ground are being redone as soft, bright 3D renders at ant size: everyday things tower over the ants. Biome 1 is done. The scenery stays pale and slightly blurred, and the play layer stays sharp with a thin ink edge. The ants are 3D too (OVR-061). The flat rules below still hold for the UI and for biomes not redone yet.
- **Flash-era vector:** flat bright fills, thick plum outline `#2E1A47`, at most one flat shade tone per shape (the ant may use one light and one shade tone, DR-007b C4). **No gradients on characters or UI, no white glint streaks** (one small white catchlight per ant eye is allowed, DR-007b C3). The only gradients allowed are on the sky and on the soil body fill.
- **Everything is curved:** rounded joins and caps on every stroke, no sharp corners. Stars and crowns use round line joins and ball tips.
- **Outline weight at 960x540:** world objects 4–5 px, characters 3.5–4 px, distant background 3 px at 35–45% opacity.
- **Depth:** 3 parallax layers (far hills, mid foliage or props, play layer). Layers further back get lighter and lower contrast. The play layer always has the strongest contrast.
- **Terrain (pillar 3):** soil body plus a grass or surface band along the top edge (biome-specific), with a lighter rim line on top. The outline is generated from the destructible mask (blur, threshold, stroke), so every crater gets the same rounded inked edge.
- **Humans:** shown only as giant environment props (shoes, tents, furniture, hands in comics) or off-screen presences. They are never targets, never menacing, and their faces are never shown close up.

## 2. Ant character (DR-007b; history in DR-007, DR-007a) · final art approved by the owner, 2026-12-23
**Direction:** "ANTS! Little Adventurer 2.0", chosen by the owner (DR-007b, 2026-12-16; references in `art/reference/little-adventurer-2.0/`). The master and all 24 frames are drawn in code by `tools/draw-ants-v2.ts` into `art/ants-v2/`. The owner approved the integrated game on 2026-12-23 (D16).

**In the game since 2026-12-24: the 3D version (OVR-061).** Same character, rendered with Blender from `art/blender/ant.py`, with soft shading and a thin ink edge, 88x80 side frames and real clips (breathe, blink, walk, aim in five directions, hop, flip, KO). Where the rules below say flat fills, drawn frames or 88x63, OVR-061 wins; the design rules (body plan, colours, teams, badges, expressions) still hold.

**Body plan:**
- **Head:** a big round friendly head with large warm-brown eyes (one white catchlight each), separate brows and cheeks.
- **Headwear:** an explorer cap and a neckerchief in team colour. They are removable cosmetics: the ant underneath is complete (C1).
- **Antennae:** two rounded antennae from the head, with club tips.
- **Body:** a small thorax, a narrow petiole, and a rounded segmented gaster that carries the team badge.
- **Limbs:** six appendages: **four walking legs** (middle and rear pairs) and **two expressive front arms** with rounded mitten hands. Not six walking legs (C2).
- **Art rules:** flat fills, one light and one shade tone, a plum ink outline with round joins, and a thin cream rim outside the outline for contrast on dark ground. No gradients, no glints beyond the eye catchlights.

**Colours:** the ant has its own palette, `art/ants-v2/palette.json` (`ant2-*`: body, light, shade, iris, sclera, mouth, tongue, rim, star, sweat). It is kept out of the UI theme (C5). The ant borrows only the shared identity tokens from `theme.json`: `ink`, `meaning-white` and the four team tokens.

**Teams (DR-003, DR-007b):** one character; only the cap and scarf colour and the badge differ (tested).
- **Blue `#0072B2` / shade `#00527F` + circle badge:** the player's colony in the campaign, player 1 in two-player.
- **Amber `#E69F00` / shade `#A66F00` + rounded triangle badge:** rivals in the campaign, player 2 in two-player.
- The badge sits on the gaster, with a white ring and a plum keyline. Colour is never the only cue.

**Frames** (the same keys, sizes and origins as before; origin on the feet line, DR-027):
- **Side gameplay** (art 140x100, shown 88x63; never below 48 px): idle, walk (the step frame, swapped with idle every 8 px), aim (pointing hand and ready fist, no held weapon, C7), hop, back-flip (mid-flip, upside down, with motion arcs) and KO. Facing right, mirrored for left. Ants stay upright on slopes (C8).
- **Hero 3/4** (art 120x150, shown 128x160): idle (hand on hip, wave), cocky (flexed arm, half-closed smug eyes), win (both fists up) and lose (a sheepish oops). Used for Results, posters and comics.
- **Face tiles** (art 100x100, shown 64x64): cocky, aim, oops, dizzy. Team-neutral, drawn with the Blue cap.
- **48 px rule (owner):** at 48 px the six appendages need not be countable. A clean, cute, recognisable silhouette comes first. They must be countable at 88x63.

**Expressions:**

| Face | Features | Used when |
|---|---|---|
| side views | one eye, a brow, and a **small ink-line mouth** (smile, focused, grin, wobbly) | gameplay |
| front views | two eyes, two brows and an **open smile** (owner: the two mouths serve different purposes) | hero, faces |
| cocky | half-closed smug eyes, one brow up, lopsided grin | idle, win |
| aim | one eye squinted, tongue tip out | aiming |
| oops | wide eyes, O-mouth, sweat drop | missed shot, near-miss nearby, lose |
| dizzy | X-eyes, wobbly mouth, tongue out, orbiting stars | hit, knocked out |

**Knock-outs:** a knocked-out ant gets dizzy stars and is carried off on a leaf stretcher by two tiny medic ants. There are no injuries, ever.

**Accessories and trinkets (C6, DR-162 as amended):** the accessory anchor is the cap button / rear crown, and more anchors can be added. Trinkets never recolour the cap, hide its outline or cover the gaster badge (J26).

**Rival colonies** (STORY.md): amber team colours plus a signature accessory (leaf cape, bottle-cap hard hat, and so on). The silhouette stays the same, so they still read as ants. Bosses are 1.6× scale with a unique headpiece.

## 3. UI style (DR-003, DR-003a; exact values in `docs/UI.md` and `src/ui/theme.json`, which win)
- **Jelly candy controls:** plum 4 px outline, pill or rounded-rect shapes, a flat darker shade band along the bottom edge, and a solid plum drop shadow (6 px, DR-083). Pressed state: shift down 4 px and shrink the shadow.
- **Panels:** butter `#FFF1D0` with plum outline, corner radius 24, 6 px drop shadow.
- **Semantic colours:** primary action raspberry `#EE6083` with plum text (DR-080: the old `#E8456B` failed contrast); info and wind teal `#1FA38A` (always paired with arrow shapes); secondary butter-gold `#FFD978`; disabled stone `#B7AFC4`.
- **Fonts:** **Lilita One** for display and **Nunito** 700–900 for body, both SIL Open Font License 1.1, self-hosted (J27). In-canvas display text is baked to bitmap fonts. Minimum text size is 18 px logical; body is 22 px (DR-081).
- **Icons:** stroke-built with round caps and joins and filled with `currentColor`. Ratings use acorns, never pointy stars.
- **Exact layout, sizes and touch targets:** see `docs/UI.md` (hit rects at least 64x64, DR-082).

## 4. Motion and juice (pillar 1)
- **Squash and stretch:** on ants (jump, land, fire recoil), projectiles (Dewdrop wobble) and UI presses.
- **Shot moments:** a short camera follow on the projectile, a 60–90 ms hit-stop on impact, and a small screen shake scaled to blast radius. Blasts throw dirt chunks and crumbs (flat rounded pieces).
- **Comic text pops:** "BOING", "PTOO!", "SPLOSH" in Lilita One with a plum outline. Never gore words.
- **Rhythm:** one orchestrated moment per event instead of constant idle noise. Idle is a slow breathing bob, with antenna wiggles every few seconds.
- **Reduced motion:** honour `prefers-reduced-motion` (no shake, shorter tweens).

## 5. Sound mood (synthesized in code)
- **Palette:** cartoon foley built from simple oscillators plus noise. Seed "ptoo" (short pitched-down pop), Dewdrop "boing" (sine pitch bend) and "splosh" (filtered noise), Pollen "puff" plus a tiny sneeze "achoo" (formant blip).
- **Unlockable weapons (DR-009):**
  - Tunnel Grub: "munch-munch-crunch", spitting crumbs, and it pops out wearing a dirt hat.
  - Pill Roller: a rising "brrrr" rattle, then a dizzy unroll and a "boing".
  - Mound Plop: a wet "splorp", leaving a mud hat on whoever it hits.
- **Silhouettes:** Grub is a cream segmented sausage, Roller a grey striped ball, and Plop a brown blob.
- **Reward cosmetics (DR-071, DR-007b C6):** trinkets attach at the cap button / rear crown anchor and never recolour or cover the cap or badge.
- **Ant voices:** chipmunk-like gibberish blips (square wave, random pitch from the match seed), with cocky "hah!" and oops "eep!" variants.
- **Music:** short looping chiptune-meets-marimba themes, one motif per biome built on a shared main theme. A boss variant is faster with extra percussion.
- **First tap:** unlocks audio (brief requirement), and a first-tap "pop" confirms it.

## 6. Tone and writing
- **Tone:** family-friendly, cheeky, slapstick. The ants are rowdy but kind, and rivals are rivals, not villains.
- **Copy:** short and punchy, written from the player's side. No buzzwords, no em-dash habit.
- **Localisation:** all strings come from locale files (i18n-ready, English first). Leave about 30% room for longer translations in buttons.

## 7. Don'ts
- No Worms names, weapons or gimmicks. No copyrighted characters.
- No gradients or glints on characters or UI. No angular shapes. No purple-blue "AI glow".
- No humans as targets. No harm shown to anyone. No real brands on props.
- AI-assisted artwork (DR-007c): allowed when it is original and commercially compliant. The owner creates it under terms that give the owner the output. It must not copy or imitate existing characters, brands or games, and it must pass every rule above. Its provenance (tool, date, terms version) goes in `art/reference/`, and it is never presented as hand-drawn. The current ants are drawn in code, with the concepts as reference only.
