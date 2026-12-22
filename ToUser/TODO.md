# To do for you (owner)

Updated: 2026-12-22, stage 8 (CP1) on main; stages 9 (CP2) and 10 (audio) reviewed and fixed, waiting for your OK to merge. How to use this file: see `README.md` in this folder. Answered items are in `archive/ANSWERED.md`.

**Your stage 6 answers are in** (D13 A, D14 A, D15 A, D16 redraw). The stage 6 test marks (T16–T21, T09, T13, T14) were not saved on the page, so they move to the stage 7 checklist. The ant redraw plan is R-09 below.

**Summary**

| ID | Short name | Type | Needed before |
|---|---|---|---|
| Q-18 | Seed Bundle on Levels 9–10: give Pollen or not? | pick | stage 9 |
| Q-19 | Level 30 boss smoke: how strong? | pick | stage 9 review |
| Q-20 | Ants on the same spot: may a shot hit the teammate? | pick | before v1.0 |
| Q-21 | Are the first three bosses too hard? | play, then pick | before v1.0 |
| C-07 | Stage 7 checklist: menus, Settings, saved matches | test | end of stage 8 |
| C-08 | Stage 8 checklist: Levels 0–10, rewards, album, comic | test | end of stage 9 |
| R-09 | Ant redraw: pick a side-pose sketch | pick | final ant art |
| L-10 | Listen test: sounds and music | test | after stage 10 is live |
| R-07 | Your feel notes (handling, power) | decide later | after the final UI |
| R-02 | Phone speed check (ms) | check | stage 13 |

---

## Checklist

### Q-19 · Level 30 boss smoke strength (non-blocking)
- **Status:** open. The game uses option A until you answer.
- **The question:** two design notes disagree on Captain S'more's smoke trick on Level 30. One says the smoke column doubles (and triples in his second phase); the other says it grows from 500 to 700. Gravity is 600, so at "doubles" a shot in the middle of the smoke floats up; at 700 it only just lifts.
- **A (built now):** doubles (×2), triples in phase 2. A big, visible trick.
- **B:** grows to 700 (×1.4). Gentler; shots barely rise.
- **Your answer:**

### Q-20 · Ants standing on the same spot (non-blocking)
- **Status:** open. The game uses option A until you answer.
- **The question:** when two teammates stand on the same spot, the shot leaves the shooter and hits the other one at once. It is rare now that the boss forts have no gap behind them.
- **A (built now):** the shot hits. Simple, and the player can walk away first.
- **B:** the shot ignores a teammate it starts inside, until it has left them. Kinder, but it changes a rule for every weapon and needs a full retest.
- **Your answer:**

### Q-21 · Boss difficulty after the fort fix (non-blocking)
- **Status:** open. The game uses option A until you answer.
- **The question:** bosses used to shoot their own side behind the fort. That is fixed, so they are harder. A strong bot (aim level 60) playing your side won this many of 24 matches, before → after: Level 10: 14 → 12, Level 20: 18 → 12, Level 30: 11 → 4. A bot is not a person, so play Level 30 before you decide.
- **A (built now):** keep the boss strength from the plan.
- **B:** make Level 30 easier (one escort less, or less HP for Captain S'more). Your answer to Q-19 (gentler smoke) changes this level too.
- **Your answer:**

### Q-18 · Seed Bundle on Levels 9–10 (non-blocking)
- **Status:** open. **Needed before:** stage 9. The game keeps option A until you answer.
- **The question:** the rules say a Seed Bundle gives +2 Dewdrop and +1 Pollen. But Pollen is only earned at the end of Level 10, so on Levels 9 and 10 a bundle would hand out a weapon you don't have yet.
- **A (built now):** on Levels 9–10 a bundle gives only the Dewdrop. From Level 11 on it gives both. Weapons stay a reward.
- **B:** a bundle always gives both, so a player can try Pollen a little early on Levels 9–10.

### C-07 · Stage 7 checklist (menus)
- **Status:** open. **Page:** https://claude.ai/artifact/66hrqfr9oVHp71oZpgS8Kd (page source `checklists/stage-07.html`). **Needed before:** the end of stage 8, but nothing waits on it.
- **What it is:** play through the new menus (Title, Level Select, Two-player Setup, Results, Settings, Pause) on your phone and mark each test. It also carries the stage 6 tests that didn't save (T09, T14, T16–T20) and two small picks (D17 team name presets, D18 Results capitals). Your marks save on the page; if saving fails, use **Copy my answers** and paste them in the chat.

### C-08 · Stage 8 checklist (Levels 1–10, M2)
- **Status:** open. **Page:** https://claude.ai/artifact/2piUkvfAjBce7TecpxWayV (page source `checklists/stage-08.html`). **Needed before:** the end of stage 9, but nothing waits on it.
- **What it is:** play Level 0 training, the Level 70 Preview and Levels 1–10 on your phone at https://rainbowblurry-book.github.io/Ants/ (landscape), check rewards, the sticker album, the wardrobe and the first comic, and mark each test. It also has one small pick. Your marks save on the page; if saving fails, use **Copy my answers** and paste them in the chat.

### R-09 · Ant redraw (your D16 answer)
- **Status:** open, **the sketches are ready**: https://claude.ai/artifact/Q7eeHo6cicRPTy5VtAB69G (page source `checklists/r09-ant-sketches.html`). Pick A, B, C or a mix, and say whether ants lean with the ground. **Needed before:** the final ant art. The game keeps working with the current ants meanwhile.
- **What the page shows:** A · Bobble head, B · Perky (both eyes show), C · Classic (closest to your reference), and the current ant, big and at game size on flat ground and slopes. It measures the feet: all four drawings touch the floor of their frame. The floating comes from the game: it stands each ant on one point and never tilts it, so on slopes the feet gap by 8–10 px. Leaning with the ground (up to 30°) brings that to 0 on the page; the in-game fix and its test come with the redraw.
- **What you said:** the faces are good; in the game the ants are hard to read, the eyes are small, the body is too big, they are not cute, and the legs float above the ground.
- **The builder's plan:**
  1. A cuter side pose: a bigger head (about half the height), much bigger eyes, a smaller and rounder body, thin clear legs and antennae so it reads as an ant at phone size (48–88 px).
  2. Feet on the ground: the bottom of the feet sits exactly on the ground line, checked by a test that measures the lowest drawn pixel against the ant's position on the terrain.
  3. You get 3 side-pose sketches on a checklist page, at real game size on real ground. You pick one (or mix). Only then all 24 frames get redrawn.
- **Tools, honestly:** there is no image generator connected here, and none is free to add. Claude draws the ants as SVG with code, which keeps them sharp at every size. What helps most is **you**: a rough sketch or photo of an ant style you like (even a phone drawing) uploaded to `art/source/`. It is used as a guide for shape and proportions, not traced or shipped.

---


## Reviews and checks

### L-10 · Listen test (5 minutes, after stage 10 is live)
- **Status:** open. The sounds are made in code and checked by tests, but nobody has heard them yet. Only your ears can say if they are good.
- **Do this** on your phone, sound on:
  1. Tap the start screen. You should hear a small "pop", then music.
  2. Play one turn. Does each weapon sound right? Is anything too loud, harsh or annoying?
  3. Wait until 5 seconds are left. The clock should tick.
  4. Open Pause. The music should get quieter, not change.
  5. Turn the phone upright. Everything should go silent.
  6. On Level 10, listen for a whoosh when Big Mama Leafy's warning appears.
- **Your answer:**

### R-07 · Your feel notes after the M1 test (keep for later)
- **Status:** open. **Needed before:** your decisions once the final UI is in (you asked to wait).
- **Your notes (T14, 2026-11-24):** handling feels a bit rough or jagged; power is hard to judge: 100% sometimes goes too far, and there is no way to set or gauge how far or short a shot lands.
- **Facts the builder can add now:**
  - The aim dots show the first 0.48 s of flight on purpose (DR-033: you read the wind, it is the skill). An Assist setting shows 1.0 s (stage 7 Settings; `?assist=1` today).
  - "Jagged" can be frame rate or the sim step. R-02 (`?mem`, the ms number) tells which.
- **Later choices (not now):** a longer preview, a landing marker, finer power near the top, or a smoother camera. The builder brings these back as a checklist item when the final UI exists.
- **Your answer:** (later)

### R-02 · Phone speed check (optional, 1 minute)
- **Status:** open. **Needed before:** stage 13.
- **Do this:**
  1. After this stage is merged, open `https://rainbowblurry-book.github.io/Ants/?mem` on your phone.
  2. Turn the phone to landscape.
  3. Read the line in the bottom-left corner. It shows "S=2 · 16.7 ms · …".
- **What it means:** About 16.7 ms means 60 frames per second. A number that stays over 20 ms means this phone needs "smooth mode" (stage 13 offers it).
- **Your answer so far:** laptop 13.5 MB, 1 atlas page; Samsung S26 Ultra 14 MB, 1 atlas page (limits 96 MB, 3 pages). Still to do: the **ms** number (it is also T14 on the checklist page).
- **Your answer:**

