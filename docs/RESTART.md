# ANTS! restart notes

Written 1 January 2027, when the project was paused. Source: the repository rainbowblurry-book/Ants.

## Where it stands
- A working game is on `main` (commit 03c65d6, 22 Dec 2026). Live address: https://rainbowblurry-book.github.io/Ants/ (not re-checked on 1 Jan).
- `main` has: stages 0 to 8, Levels 11 to 30 (stage 9 batch 1), audio, the new ant art, the "Send feedback" button.
- itch.io page: https://rainbowblurry.itch.io/ants (Restricted when last noted, 22 Dec; uploads are by hand).

## Newer work that is NOT live
Branch `claude/dazzling-lamport-95n15i`, 12 commits ahead of `main`, last commit 24 Dec:
- Levels 31 to 70 with four bosses
- a 3D look made in Blender for Biome 1, and 3D ants
- the approval flag for the ant art (on `main`, `ANT_ART_APPROVED` is still false)

Merging it was not approved. Do not delete this branch.

## Not built
- Levels 71 to 100 (biomes 8 to 10, 3 bosses)
- 3D look for the other biomes
- stage 11 (motion and accessibility pass)
- the rest of stage 12 (weapon, pickup, trinket and sticker art)
- stage 13 (offline app, performance, v1.0.0)

## Waiting on you
Full text is in `ToUser/TODO.md` on the branch above.
- R-10: look at the 3D style on your phone, then yes or changes
- Q-18 to Q-21: game balance choices
- C-07, C-08: phone checklists
- L-10: listen to the sounds and music
- R-07: your notes on how aiming and power feel
- R-02: phone speed check

## How to restart
1. If the repository is archived, unarchive it on GitHub (Settings, bottom of the page).
2. Open a new Claude Code session on the repository and paste the prompt below.

> Resume ANTS!. The project was paused on 1 January 2027. Read docs/SESSION_HANDOFF.md on branch claude/dazzling-lamport-95n15i (it is newer than main), then docs/ROADMAP.md and ToUser/TODO.md. Do not merge, deploy or schedule anything without asking me. First tell me in a few lines where things stand.

## Read first
| File | What it holds |
|---|---|
| `docs/SESSION_HANDOFF.md` | Latest state, rules, traps |
| `docs/ROADMAP.md` | Order of the remaining work |
| `docs/HANDOFF.md` | Build plan per stage |
| `docs/DECISIONS.md` | Every design decision |
| `docs/PROGRESS.md` | What was built |

## Setup facts
- Phaser 3.90.0, TypeScript, Vite; Node 24.
- `npm ci && npm run assets`, then `npm run dev`.
- Pushing to `main` deploys the site.
- If the repository is made private, GitHub Pages will likely stop.
