# To do for you (owner)

Updated: 2026-12-14, stage 7 started. How to use this file: see `README.md` in this folder. Answered items are in `archive/ANSWERED.md`.

**Your stage 6 answers are in** (D13 A, D14 A, D15 A, D16 redraw). The stage 6 test marks (T16–T21, T09, T13, T14) were not saved on the page, so they move to the stage 7 checklist. The ant redraw plan is R-09 below.

**Summary**

| ID | Short name | Type | Needed before |
|---|---|---|---|
| R-09 | Ant redraw: pick a side-pose sketch | pick | final ant art |
| R-07 | Your feel notes (handling, power) | decide later | after the final UI |
| Q-17 | Double-tap to find your ant | answer | stage 11 |
| Q-01 | Back-flip fall damage | answer | stage 8 |
| Q-02 | Mound Plop on water | answer | stage 8 |
| Q-03 | Dewdrop on bouncy ground | answer | stage 8 |
| R-02 | Phone speed check (ms) | check | stage 13 |

---

## Checklist

### R-09 · Ant redraw (your D16 answer)
- **Status:** open. **Needed before:** the final ant art. The game keeps working with the current ants meanwhile.
- **What you said:** the faces are good; in the game the ants are hard to read, the eyes are small, the body is too big, they are not cute, and the legs float above the ground.
- **The builder's plan:**
  1. A cuter side pose: a bigger head (about half the height), much bigger eyes, a smaller and rounder body, thin clear legs and antennae so it reads as an ant at phone size (48–88 px).
  2. Feet on the ground: the bottom of the feet sits exactly on the ground line, checked by a test that measures the lowest drawn pixel against the ant's position on the terrain.
  3. You get 3 side-pose sketches on a checklist page, at real game size on real ground. You pick one (or mix). Only then all 24 frames get redrawn.
- **Tools, honestly:** there is no image generator connected here, and none is free to add. Claude draws the ants as SVG with code, which keeps them sharp at every size. What helps most is **you**: a rough sketch or photo of an ant style you like (even a phone drawing) uploaded to `art/source/`. It is used as a guide for shape and proportions, not traced or shipped.

---

## Questions

### Q-17 · Double-tap to find your ant
- **Status:** open. **Needed before:** stage 11.
- **Problem:** DR-130 says a double-tap on the world recentres the camera on your ant. The docs give no time between the two taps. Stage 5 has the find-my-ant button and the C key, but no double-tap.
- **Choices:**
  - **A:** Two taps within 300 ms (a common phone setting).
  - **B:** No double-tap. The button and the C key are enough.
- **Your answer:**

### Q-01 · Back-flip fall damage (Tier G)
- **Status:** open. **Needed before:** stage 8.
- **Problem:** DR-026 counts the drop from the top of a jump as a fall. A back-flip on flat ground goes about 147 px high, so it costs about 6 HP each time.
- **Choices:**
  - **A:** No fall damage from the ant's own hop or back-flip.
  - **B:** Raise the free fall height.
  - **C:** Keep it as it is.
- **Your answer:**

### Q-02 · Mound Plop on water (Tier G)
- **Status:** open. **Needed before:** stage 8.
- **Problem:** PLAN §4: shots that hit water fizzle (only Dewdrop skips). DR-009 says the Plop exists to "bridge WATER". Now it can only bridge by hitting the bank.
- **Choices:**
  - **A:** The Plop does not fizzle on water. It fills as on land.
  - **B:** Keep it as it is.
- **Your answer:**

### Q-03 · Dewdrop on bouncy ground (Tier G)
- **Status:** open. **Needed before:** stage 8.
- **Problem:** DR-022 says the material bounce applies to Dewdrop. DR-034 and PLAN §5 fix the Dewdrop bounce at 0.55. The build uses 0.55 everywhere, so a tent or jelly gives no extra bounce.
- **Choices:**
  - **A:** Use the material bounce on BOUNCY ground (0.85).
  - **B:** Keep 0.55 everywhere.
- **Your answer:**

---

## Reviews and checks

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

