/**
 * The comics (DR-110 to DR-112, STORY.md "Comic panels"). Pure: no Phaser.
 *
 * Biomes 1 to 7 (Jungle Home to The Porch) are written; Biomes 8 to 10 come with
 * their levels in later stage 9 batches. `comicFor(levelId)` is the hook the flow calls: it returns the comic that plays
 * before a level, which is the biome's first level (UI.md §3), or null. The panels' text
 * is in en.json under `comic.<biome>.<panel>.caption` and `.bubble` (STORY wording, exact).
 */
import type { StringKey } from '../i18n/index.ts';

export type ComicMode = 'first' | 'replay' | 'epilogue';

/** The scene a panel draws (src/ui/comicArt.ts). */
export type ComicScene =
  | 'b1p1'
  | 'b1p2'
  | 'b1p3'
  | 'b2p1'
  | 'b2p2'
  | 'b2p3'
  | 'b2p4'
  | 'b3p1'
  | 'b3p2'
  | 'b3p3'
  | 'b4p1'
  | 'b4p2'
  | 'b4p3'
  | 'b5p1'
  | 'b5p2'
  | 'b5p3'
  | 'b6p1'
  | 'b6p2'
  | 'b6p3'
  | 'b7p1'
  | 'b7p2'
  | 'b7p3';

export interface ComicBubble {
  text: StringKey;
  /** Where the tail tip points: 12 to 20 px above the speaker's head, in frame pixels (DR-112). */
  tipX: number;
  tipY: number;
}

export interface ComicPanel {
  scene: ComicScene;
  /** Absent where STORY gives the panel only a bubble (panel 3 of Biomes 4, 6 and 7). */
  caption?: StringKey;
  /** The caption sits bottom-right by default (DR-112). */
  captionSide: 'right' | 'left';
  bubble?: ComicBubble;
}

export interface ComicDef {
  biome: number;
  panels: readonly ComicPanel[];
}

const BIOME_1: ComicDef = {
  biome: 1,
  panels: [
    { scene: 'b1p1', caption: 'comic.1.1.caption', captionSide: 'right' },
    {
      scene: 'b1p2',
      caption: 'comic.1.2.caption',
      captionSide: 'right',
      bubble: { text: 'comic.1.2.bubble', tipX: 201, tipY: 188 },
    },
    { scene: 'b1p3', caption: 'comic.1.3.caption', captionSide: 'left' },
  ],
};

/** STORY "Biome 2 · The Clearing": the sky grows a shoe, the Queen moves out, the march, the toll. */
const BIOME_2: ComicDef = {
  biome: 2,
  panels: [
    {
      scene: 'b2p1',
      caption: 'comic.2.1.caption',
      captionSide: 'right',
      // Bruno, tiny at the bottom left.
      bubble: { text: 'comic.2.1.bubble', tipX: 214, tipY: 258 },
    },
    { scene: 'b2p2', caption: 'comic.2.2.caption', captionSide: 'left' },
    { scene: 'b2p3', caption: 'comic.2.3.caption', captionSide: 'right' },
    {
      scene: 'b2p4',
      caption: 'comic.2.4.caption',
      captionSide: 'right',
      // Pip answers from the left.
      bubble: { text: 'comic.2.4.bubble', tipX: 231, tipY: 190 },
    },
  ],
};

/** STORY "Biome 3 · The Camp": the glowing tents, the sweet tooth, Bruno on the tent canvas. */
const BIOME_3: ComicDef = {
  biome: 3,
  panels: [
    { scene: 'b3p1', caption: 'comic.3.1.caption', captionSide: 'right' },
    { scene: 'b3p2', caption: 'comic.3.2.caption', captionSide: 'left' },
    {
      scene: 'b3p3',
      caption: 'comic.3.3.caption',
      captionSide: 'right',
      // Bruno, in the air over the tent.
      bubble: { text: 'comic.3.3.bubble', tipX: 358, tipY: 128 },
    },
  ],
};

/** STORY "Biome 4 · The Trail": the pot in the bike basket, Bruno's puddle, Sergeant Gravel. */
const BIOME_4: ComicDef = {
  biome: 4,
  panels: [
    { scene: 'b4p1', caption: 'comic.4.1.caption', captionSide: 'left' },
    { scene: 'b4p2', caption: 'comic.4.2.caption', captionSide: 'right' },
    {
      scene: 'b4p3',
      captionSide: 'right',
      // Sergeant Gravel, in front of his Pebble Punchers.
      bubble: { text: 'comic.4.3.bubble', tipX: 470, tipY: 168 },
    },
  ],
};

/** STORY "Biome 5 · Village Garden": the watering can, the Aphid Ranchers, the sunflowers. */
const BIOME_5: ComicDef = {
  biome: 5,
  panels: [
    { scene: 'b5p1', caption: 'comic.5.1.caption', captionSide: 'right' },
    { scene: 'b5p2', caption: 'comic.5.2.caption', captionSide: 'left' },
    { scene: 'b5p3', caption: 'comic.5.3.caption', captionSide: 'right' },
  ],
};

/** STORY "Biome 6 · Picnic Park": the sandwich castle, the Crumb Bandits' grape, the kite. */
const BIOME_6: ComicDef = {
  biome: 6,
  panels: [
    { scene: 'b6p1', caption: 'comic.6.1.caption', captionSide: 'right' },
    { scene: 'b6p2', caption: 'comic.6.2.caption', captionSide: 'left' },
    {
      scene: 'b6p3',
      captionSide: 'right',
      // Pip, in front, holding on.
      bubble: { text: 'comic.6.3.bubble', tipX: 330, tipY: 196 },
    },
  ],
};

/** STORY "Biome 7 · The Porch": the postcard from the steps, the creaking hinge, the Dandies. */
const BIOME_7: ComicDef = {
  biome: 7,
  panels: [
    { scene: 'b7p1', caption: 'comic.7.1.caption', captionSide: 'right' },
    { scene: 'b7p2', caption: 'comic.7.2.caption', captionSide: 'left' },
    {
      scene: 'b7p3',
      captionSide: 'right',
      // Lady Latch, in front of her Doorstep Dandies.
      bubble: { text: 'comic.7.3.bubble', tipX: 470, tipY: 168 },
    },
  ],
};

const COMICS: Readonly<Record<number, ComicDef>> = {
  1: BIOME_1,
  2: BIOME_2,
  3: BIOME_3,
  4: BIOME_4,
  5: BIOME_5,
  6: BIOME_6,
  7: BIOME_7,
};

/** The comic of a biome, or null while its panels are not written. */
export function comicDef(biome: number): ComicDef | null {
  return COMICS[biome] ?? null;
}

/** The comic that plays before this level: the biome's comic on its first level, else null. */
export function comicFor(levelId: number): ComicDef | null {
  if (!Number.isInteger(levelId) || levelId < 1 || (levelId - 1) % 10 !== 0) return null;
  return comicDef((levelId - 1) / 10 + 1);
}

/** True when the level's comic has not been seen: it plays once, then replays from "Story" (DR-110). */
export function needsComic(comicsSeen: readonly string[], levelId: number): boolean {
  const c = comicFor(levelId);
  return c !== null && !comicsSeen.includes(String(c.biome));
}

/** Marks a biome's comic seen (finished or skipped). */
export function markComicSeen(comicsSeen: string[], biome: number): void {
  const k = String(biome);
  if (!comicsSeen.includes(k)) comicsSeen.push(k);
}

/** Reveal speed (DR-110): characters per second, and the cap per box in ms. */
export const CAPTION_CPS = 40;
export const REVEAL_CAP_MS = 1600;
export const BUBBLE_DELAY_MS = 150;
export const COOLDOWN_MS = 250;

/** How long a box takes to type out: its length at the speed, never over the cap. */
export function revealMs(chars: number, cps = CAPTION_CPS): number {
  return Math.min(REVEAL_CAP_MS, Math.round((chars / cps) * 1000));
}

/** Panel index after a step; null means the comic is over (forward past the last panel). */
export function stepPanel(index: number, count: number, dir: 1 | -1): number | null {
  const next = index + dir;
  if (next >= count) return null;
  return Math.max(0, next);
}
