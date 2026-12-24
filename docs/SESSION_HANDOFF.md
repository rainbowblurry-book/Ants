# Handoff: ANTS! build → the 3D look (OVR-059): Biome 1 built; next the owner's phone check, then Biomes 2–7
Seq: 28 | Date: 2026-12-24 | main @03c65d6 (live: stages 9 batch 1, 10, the approved ants, "Send feedback") · claude/dazzling-lamport-95n15i = main + CP3 (9bba8b9, CI green) + CP4 (tip) | Status: the owner said "not now" to merging Levels 31–50, then asked for Levels 51–70. Merging either is NOT approved: ask. No auto-resume.
Saved to: rainbowblurry-book/Ants, docs/SESSION_HANDOFF.md (the one and only handoff file; docs/HANDOFF.md is the build plan, docs/ROADMAP.md is the execution order)
Active session: https://claude.ai/code/session_01MKXPHaXSMhdPjzdYP8Ft67.

## Goal
Finish ANTS! to a polished, fully playable v1.0.0 (owner's "Full Project Completion Mission", 2026-12-14), following `docs/ROADMAP.md` (CP0–CP11 = HANDOFF stages 7–13). Work continuously; stop only for real owner decisions, real-device tests, irreversible actions or missing access.

## State
- **main** 03c65d6: CI and the deploy green, 2026-12-23. Each push to main deploys.
- **claude/dazzling-lamport-95n15i**: CP3 (OVR-051 to OVR-055) and CP4 (OVR-056 to OVR-058). CI runs only by hand there: `gh api -X POST repos/rainbowblurry-book/ants/actions/workflows/deploy.yml/dispatches -f ref=<branch>`.
- **Ants approved** (R-09, D16) 2026-12-23: `ANT_ART_APPROVED = true`.
- Trinkets sit where the old hat was (anchor still to do, stage 12).
- **Local machine:** the ai-cap CPU budget (30 s) fails here on main too; CI decides. Tests near the 5 s default fail under load; run suites one at a time.
- **Not built:** Levels 71–100 (biomes 8–10, 3 bosses), stage 11, the rest of stage 12 (weapons, pickups, trinkets, stickers, biome colours, the 1.6× boss), stage 13.
- Logged: OVR-037..060 (next free OVR-061). Waiting on the owner: C-07, C-08, L-10 (listen test), Q-18 to Q-21, R-07, R-02, deleting old branches.

- **itch.io (2026-12-22):** the owner's page is https://rainbowblurry.itch.io/ants (Restricted for now). Upload zip = `BASE_PATH=./ GITHUB_SHA=$(git rev-parse HEAD) npx vite build`, then zip the contents of `dist` with `index.html` at the root. The owner uploads it by hand. The owner plans to make this repo private after the ant phone check: GitHub Pages then likely stops, and CI minutes are limited.

## Decisions (with why)
- Owner 2026-12-14: Q-01 A, Q-02 A, Q-03 A, Q-17 B (OVR-031..034). D16 approved by the owner 2026-12-23. Never claim owner approval or a device test that did not happen.
- M2: publish the playtest checklist and keep building (owner). Reviews: 6-lens at M2, after all biomes, at the RC; 2-reviewer focused review after other stages.
- Audio may run during stage 9 only in its own worktree. One branch per stage, ff-only merge to main after green CI. HARD = Opus subagents, ROUTINE = Sonnet + review. Never invent numbers (log OVR; next free OVR-061). No paid services.

## Do
- Recovery = the repo: push every green chunk; update this file at every checkpoint.
- After a usage limit: subagents die with "You've hit your 5-hour limit"; resume them with SendMessage (work in their worktree survives; worktrees with no changes are deleted, so they restart clean).
- Owner answers: `mcp__claude-artifacts__db_list` on the artifact slug, collection `answers`.
- Fresh container: `npm ci && npm run assets`; e2e needs `npm run build`. Worktrees need `ln -s /home/user/Ants/node_modules node_modules` (remove before `git worktree remove`; never commit it).
- CI: `gh api repos/rainbowblurry-book/Ants/commits/<sha>/check-runs`; logs `.../actions/jobs/<id>/logs`. CI artifacts can't be downloaded (blob host blocked by the proxy) — the e2e waits in menus.spec now print hook state + page errors on timeout instead.
- Reproduce slow-CI races locally with `E2E_THROTTLE=6` (menus and rewards specs).
- e2e taps go through `settledTarget` (e2e/helpers.ts): waits until no finite tween covers the button; waits use `explained` for CI diagnostics.
- Subagents: exact DR ids, prove each new test fails under a mutation, max 3 at once.

## Don't
- Don't tap a confirm card before it settles: on slow CI the tap hit the scrim (closes the card only); use `__menu.modalSettled()`.
- Don't run a tween's onComplete on an object a rebuild may destroy ("Cannot read properties of undefined (reading 'sys')" at setTexture → fatal screen); guard `if (!obj.scene) return` and kill tweens before destroy.
- Don't enter plan mode while a subagent builds (blocked a subagent mid-work). Don't import `src` without `.ts` in Node tools. Don't run two e2e suites at once (port 4173). Don't lint only `src tests e2e`. Don't pipe `npm run build` through `tail`.
- Earlier rules: no far-team taps in e2e; no real-time waits for sim progress; no `active/state/last/name/body` on Containers; reset scene fields in `init()`; npm 10 crashes on install (`npx -y npm@11 install --save-exact`); no Playwright on the live URL; Biome must not touch theme.json, .mcp.json, trig.ts, docs; no PR, no force-push, no tag push (owner pushes tags).

## Open questions / uncertainty
- Desktop CI (1280x720, mouse) loses some clicks that pass locally even at 20x CPU throttle. Found and fixed one real cause: Phaser gives a press to one object, ordered by render list, so never-rendered Zones tie and the older zone wins (the reward row zone swallowed the album chip, 75e8793). Second cause (test-only): a click in the same game frame a button appears hits nothing (Phaser inserts new interactive objects on the next step); `settledTarget` now waits two steps. If desktop still fails, the `presses` trace in the log shows which button saw the press.
- "Playwright plays L1 to a win" uses `__battle.knockOut`, not aimed shots (noted in PROGRESS).
- `levels:validate` / `levels:sheet` need `node --experimental-transform-types`.

## Next steps
1. The 3D look (OVR-059): `art/blender/README.md` says how to render (needs a venv with `bpy` and Pillow). After the owner's yes on Level 1: Biomes 2–7 one at a time, then the 3D ants if the owner likes the sample (`art/blender/ant.py`), then story pictures, map and menus.
1b. CP4 is reviewed and its CI is green (5972b55). Ask the owner: merge Levels 31–70 to main (that commit goes without the 3D look), and make the bosses easier (Q-21 B)?
2. CP5 (Biomes 8–9, Levels 71–90) on the CP4 pattern, when the owner says go. Each batch draws its story panels with the approved ants (`src/ui/comicArt.ts`) and adds a look in `src/render/backdrop.ts`.
3. CP6, then stage 11, the rest of stage 12, stage 13 (`docs/ROADMAP.md`).

## Key files & links
- `docs/ROADMAP.md` (order, gates), `docs/HANDOFF.md` §3 stage 8 (acceptance), `docs/PROGRESS.md`, `docs/DECISIONS.md` (OVR-060 last logged).
- `ToUser/TODO.md` (C-07, L-10). Live: https://rainbowblurry-book.github.io/Ants/ · CI: https://github.com/rainbowblurry-book/Ants/actions

## Previous handoffs
- seq 27 (2026-12-24): CP4 built and reviewed.
- seq 26 (2026-12-23): CP3 built, waiting for CI and review.
- seq 25 (2026-12-22): stages 9 and 10 live; the new ants going live for the phone check.
- seq 24 (2026-12-22): stages 9 and 10 fixed, waiting for the merge OK.
- seq 23 (2026-12-15): paused before the CP2 review.
- seq 22 (2026-12-15): stage 8 CI green on desktop, stage 9 e2e running.
- seq 21 (2026-12-15): desktop CI cause found (same-frame click); test fix pushed.
- seq 20 (2026-12-15): resume point stored; no auto-resume (owner).
- seq 19 (2026-12-15): CP1 gate pending desktop CI; CP2 builders started.
- seq 18 (2026-12-15): CP1 in progress on build/stage-08-campaign.
- seq 17 (2026-12-14): CP0 in progress on build/stage-07-menus.
