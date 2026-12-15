# Handoff: ANTS! build → CP1 (stage 8, M2 campaign slice); roadmap to v1.0.0 approved
Seq: 18 | Date: 2026-12-15 | Branch@commit: build/stage-08-campaign @ merge of s8-levels (see git log) | main@f6b4667 (stage 7, CI green) | Status: in progress (CP1)
Saved to: rainbowblurry-book/Ants, docs/SESSION_HANDOFF.md (the one and only handoff file; docs/HANDOFF.md is the build plan, docs/ROADMAP.md is the execution order)
Active session: https://claude.ai/code/session_01MKXPHavThvVvHyWsn23YSk (building since 2026-12-14; hourly self-nudge trig_01CsA2ddotqh3WCWDJSmQkxc into this session only). If this session is still building, do not start a second build.

## Goal
Finish ANTS! to a polished, fully playable v1.0.0 (owner's "Full Project Completion Mission", 2026-12-14), following `docs/ROADMAP.md` (CP0–CP11 = HANDOFF stages 7–13). Work continuously; stop only for real owner decisions, real-device tests, irreversible actions or missing access.

## State
- CP0 done 2026-12-15: stage 7 merged ff-only to main (f6b4667); CI green on all 3 e2e projects; deploy run started (check it). Stage 7 checklist published: https://claude.ai/artifact/66hrqfr9oVHp71oZpgS8Kd (slug 294997b3-ada6-443f-a046-3d4104e6e6ec, db `answers`), C-07 in TODO.md.
- CP1 built so far on `build/stage-08-campaign` (unit 752 green, lint, tsc; full local e2e was running at this commit — check its result before trusting it):
  - Sim: OVR-031 (own hop/flip no fall damage), OVR-032 (Plop fills on water), OVR-033 (Dewdrop 0.85 on BOUNCY), OVR-021 late-solve re-aim (`BotPlanJob.reaim`). Logged as built in DECISIONS.
  - Rewards L0/L1–10, Album, Wardrobe, nickname picker, dances, Comic (Biome 1, stand-in vector panels). `e2e/rewards.spec.ts` 21/21 green locally after a dance-tween crash fix.
  - Level pipeline: `src/levels/*`, `tools/mask-compiler.ts` (`--check` in `npm run assets`), `tools/validate-levels.ts`, `tools/contact-sheet.ts`, `public/levels/{001..010,000-practice,000-preview}`, `tests/levels.test.ts`, `tests/preview-odds.test.ts` (200 seeds only with `PREVIEW_ODDS=1`, ~2.5 min).
- CP1 not built yet: Level 0 screens and rules (DR-150..154: sparring pop-up at 50 HP, player 1 HP floor, Next after turn 3, Sneak Shot chips, Preview intro/one attempt/win-lose cards); HUD TeamPill max (count×100 shows 60 HP rivals and the 300 HP boss wrong); Seed Bundles restock Pollen in L9/L10 where Pollen is not in the kit; Battle ignores `weapon:'pollen'` start data; boss trick (stage 9 by design, L10 plays as a plain 300 HP boss + escort); L7–L8 wind flip (no DR defines it).
- Assert 9 (OVR-023) FAILS on the stand-in Porch Preview: AI-25 player wins 0.78 (60 HP) / 0.77 (70 HP); DR-070 wants 0.35–0.60; layout variants 0.60–0.88 on 40 seeds. Rival HP may only be tuned 50–70, never the bot.
- Builder choices logged: OVR-037 (level authoring), OVR-038 (rewards/album/Wardrobe/Comic).
- Waiting on owner (non-blocking): C-07, R-09 sketch pick (db empty at 2026-12-15 01:06), R-07, R-02, branch deletion yes/no.
- Uncommitted work: none.

## Decisions (with why)
- Owner 2026-12-14: Q-01 A, Q-02 A, Q-03 A, Q-17 B (OVR-031..034). D16 stays a visible gate (`ANT_ART_APPROVED = false`); never claim owner approval or a device test.
- M2: publish the playtest checklist and keep building (owner). Reviews: 6-lens at M2, after all biomes, at the RC; 2-reviewer focused review after other stages.
- Audio may run during stage 9 only in its own worktree. One branch per stage, ff-only merge to main after green CI. HARD = Opus subagents, ROUTINE = Sonnet + review. Never invent numbers (log OVR; next free OVR-039). No paid services.

## Do
- Recovery = the repo: push every green chunk; update this file at every checkpoint.
- After a usage limit: subagents die with "You've hit your 5-hour limit"; resume them with SendMessage (work in their worktree survives; worktrees with no changes are deleted, so they restart clean).
- Owner answers: `mcp__claude-artifacts__db_list` on the artifact slug, collection `answers`.
- Fresh container: `npm ci && npm run assets`; e2e needs `npm run build`. Worktrees need `ln -s /home/user/Ants/node_modules node_modules` (remove before `git worktree remove`; never commit it).
- CI: `gh api repos/rainbowblurry-book/Ants/commits/<sha>/check-runs`; logs `.../actions/jobs/<id>/logs`. CI artifacts can't be downloaded (blob host blocked by the proxy) — the e2e waits in menus.spec now print hook state + page errors on timeout instead.
- Reproduce slow-CI races locally with `E2E_THROTTLE=6` (menus.spec only).
- Subagents: exact DR ids, prove each new test fails under a mutation, max 3 at once.

## Don't
- Don't tap a confirm card before it settles: on slow CI the tap hit the scrim (closes the card only); use `__menu.modalSettled()`.
- Don't run a tween's onComplete on an object a rebuild may destroy ("Cannot read properties of undefined (reading 'sys')" at setTexture → fatal screen); guard `if (!obj.scene) return` and kill tweens before destroy.
- Don't enter plan mode while a subagent builds (blocked a subagent mid-work). Don't import `src` without `.ts` in Node tools. Don't run two e2e suites at once (port 4173). Don't lint only `src tests e2e`. Don't pipe `npm run build` through `tail`.
- Earlier rules: no far-team taps in e2e; no real-time waits for sim progress; no `active/state/last/name/body` on Containers; reset scene fields in `init()`; npm 10 crashes on install (`npx -y npm@11 install --save-exact`); no Playwright on the live URL; Biome must not touch theme.json, .mcp.json, trig.ts, docs; no PR, no force-push, no tag push (owner pushes tags).

## Open questions / uncertainty
- Assert 9: tune the stand-in Porch layout (rival high ground / cover) to land in 0.35–0.60, or log an OVR that calibrates it on the real L64 when the Porch kit lands (CP4). Try tuning first; owner decides only if neither works.
- "Playwright plays L1 to a win and sees a reward": the current test ends the match with `__battle.knockOut`; decide whether a real aimed shot is needed (no sim-time waits allowed).
- DR-048 vs DR-052 on Seed Bundle restocking weapons not in the kit (debate + OVR).
- `levels:validate` / `levels:sheet` need `node --experimental-transform-types` (ui/layout.ts parameter properties).

## Next steps
1. Read the full e2e result (`/tmp/claude-0/s/435873679533/scratchpad/e2e-full8.log` if the container survived, else rerun `npm run build && npx playwright test --trace off`); fix failures; check CI on the stage 8 head and the main deploy.
2. Log OVRs (OVR-039+) for the kit-only restock (DR-048 vs DR-052) and the HUD pill max fix as you build them.
3. Build Level 0 screens + rules (DR-150..154), the HUD pill max fix, kit-only restock, and the Preview layout tuning for assert 9 (one Sonnet/Opus subagent, then e2e).
4. CP1 gate: 6-lens review, fixes, M2 playtest checklist page (carry T09, T13, T14, T16–T21), merge to main after green CI; owner pushes tag `m2-campaign`.
5. CP2 = stage 9 batch 1 (boss loop, biomes 2–3) per ROADMAP.

## Key files & links
- `docs/ROADMAP.md` (order, gates), `docs/HANDOFF.md` §3 stage 8 (acceptance), `docs/PROGRESS.md`, `docs/DECISIONS.md` (OVR-038 last logged).
- `ToUser/TODO.md` (C-07, R-09). Live: https://rainbowblurry-book.github.io/Ants/ · CI: https://github.com/rainbowblurry-book/Ants/actions

## Previous handoffs
- seq 17 (2026-12-14): CP0 in progress on build/stage-07-menus.
- seq 16 (2026-12-14): owner answered C-06 (redraw ants); on build/stage-06-bot-ai only.
- seq 15 (2026-12-10): stage 6 done and deployed, waiting on C-06.
- seq 14 (2026-11-24): stage 5 (M1) closed; next stage 6.
- seq 13 (2026-11-24): stage 5b live, waiting for the owner's phone test.
