# Handoff: ANTS! build → stages 9 and 10 live; the new ants (stage 12 part) go live for the owner's phone check
Seq: 25 | Date: 2026-12-22 | main @54d3734 (= stage 10, live) or later, once the ants are merged · build/stage-12-art = main + the R-09 ants + this handoff (tip) | Status: the owner approved merging stages 9 and 10 (done) and putting the new ants live (2026-12-22); no other merge is approved. No auto-resume.
Saved to: rainbowblurry-book/Ants, docs/SESSION_HANDOFF.md (the one and only handoff file; docs/HANDOFF.md is the build plan, docs/ROADMAP.md is the execution order)
Active session: https://claude.ai/code/session_01MKXPHaXSMhdPjzdYP8Ft67.

## Goal
Finish ANTS! to a polished, fully playable v1.0.0 (owner's "Full Project Completion Mission", 2026-12-14), following `docs/ROADMAP.md` (CP0–CP11 = HANDOFF stages 7–13). Work continuously; stop only for real owner decisions, real-device tests, irreversible actions or missing access.

## State
- **main**: stages 9 (b1d3529) and 10 (54d3734) merged by fast-forward with the owner's OK; CI and both deploys green. Each push to main deploys.
- **build/stage-12-art**: main merged in at 2b7364f (only `ToUser/TODO.md` and `docs/PROGRESS.md` conflicted; no art file changed). Fast-forwards onto main once its CI is green. Live does not mean approved: `ANT_ART_APPROVED` stays false until the owner has checked the ants on their own phone. The old set is still in `art/ants/`.
- Trinkets sit where the old hat was (anchor still to do, stage 12).
- **Local machine:** the ai-cap CPU budget (30 s) fails here on main too; CI decides. Tests near the 5 s default fail under load; run suites one at a time.
- **Not built:** Levels 31–100 (biomes 4–10, 7 bosses), stage 11, the rest of stage 12 (weapons, pickups, trinkets, stickers, biome colours, the 1.6× boss), stage 13.
- Logged: OVR-037..050 (next free OVR-051). Waiting on the owner: C-07, C-08, L-10 (listen test), Q-18 to Q-21, R-09 phone check, R-07, R-02, deleting old branches.

- **itch.io (2026-12-22):** the owner's page is https://rainbowblurry.itch.io/ants (Restricted for now). Upload zip = `BASE_PATH=./ GITHUB_SHA=$(git rev-parse HEAD) npx vite build`, then zip the contents of `dist` with `index.html` at the root. The owner uploads it by hand. The owner plans to make this repo private after the ant phone check: GitHub Pages then likely stops, and CI minutes are limited.
- **claude/dazzling-lamport-95n15i:** "Send feedback" (OVR-049) and the acorn pill (OVR-050), not merged. Levels 31–50 wait for the owner's ant check.

## Decisions (with why)
- Owner 2026-12-14: Q-01 A, Q-02 A, Q-03 A, Q-17 B (OVR-031..034). D16 stays a visible gate (`ANT_ART_APPROVED = false`); never claim owner approval or a device test.
- M2: publish the playtest checklist and keep building (owner). Reviews: 6-lens at M2, after all biomes, at the RC; 2-reviewer focused review after other stages.
- Audio may run during stage 9 only in its own worktree. One branch per stage, ff-only merge to main after green CI. HARD = Opus subagents, ROUTINE = Sonnet + review. Never invent numbers (log OVR; next free OVR-051). No paid services.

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

## Next steps (only after the owner's go-ahead)
1. CI green on `build/stage-12-art` → ff to main (approved), watch CI and the deploy.
2. The owner checks the ants on a phone (R-09). If approved: `ANT_ART_APPROVED = true` plus a Status line on DR-007b in one commit (`tests/ant-v2.test.ts` pins the flag). If not: fix the named frames, or point the manifest back at `art/ants/`.
3. CP3 (biomes 4–5, Levels 31–50) per ROADMAP and `docs/CP3_OUTLINE.md`, on a new branch from main.

## Key files & links
- `docs/ROADMAP.md` (order, gates), `docs/HANDOFF.md` §3 stage 8 (acceptance), `docs/PROGRESS.md`, `docs/DECISIONS.md` (OVR-048 last logged).
- `ToUser/TODO.md` (C-07, R-09). Live: https://rainbowblurry-book.github.io/Ants/ · CI: https://github.com/rainbowblurry-book/Ants/actions

## Previous handoffs
- seq 24 (2026-12-22): stages 9 and 10 fixed, waiting for the merge OK.
- seq 23 (2026-12-15): paused before the CP2 review.
- seq 22 (2026-12-15): stage 8 CI green on desktop, stage 9 e2e running.
- seq 21 (2026-12-15): desktop CI cause found (same-frame click); test fix pushed.
- seq 20 (2026-12-15): resume point stored; no auto-resume (owner).
- seq 19 (2026-12-15): CP1 gate pending desktop CI; CP2 builders started.
- seq 18 (2026-12-15): CP1 in progress on build/stage-08-campaign.
- seq 17 (2026-12-14): CP0 in progress on build/stage-07-menus.
