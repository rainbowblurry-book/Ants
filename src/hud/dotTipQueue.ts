/**
 * Level 0 Part 1 Dot tip cards (DR-151, J38) and the Sneak Shot announcement (DR-152): which card
 * shows, when it collapses to the Dot bubble and when the next one comes. Pure: times are the
 * caller's render clock in ms, so the sim never sees any of it.
 *
 * - Order: the player's turn 1 teaches move, aim, power, fire; turn 2 hop and Dewdrop; turn 3
 *   wind and Pollen. One card at a time, 400 ms apart.
 * - A card collapses to the bubble at 8 s, or on any aim, walk or fire input. Doing the taught
 *   action closes it at once. Tapping the bubble reopens it for 8 s.
 * - The Sneak Shot card holds 1.5 s after its entrance, then collapses (DR-152).
 */

export type TipId =
  | 'move'
  | 'aim'
  | 'power'
  | 'fire'
  | 'hop'
  | 'dewdrop'
  | 'wind'
  | 'pollen'
  // A weapon's first level after its card (DR-142): Tunnel Grub L14, Pill Roller L24, Mound
  // Plop L34.
  | 'grub'
  | 'roller'
  | 'plop'
  // The campaign's turn-1 cards (CP1 A1): the L1 teach card and the hint retry card.
  | 'teach'
  | 'hint';
export type CardId = TipId | 'sneak';

/** The input kinds a card listens to. */
export type TipInput =
  | 'walk'
  | 'aim'
  | 'power'
  | 'fire'
  | 'hop'
  | 'dewdrop'
  | 'pollen'
  | 'grub'
  | 'roller'
  | 'plop';

/** DR-151 order: the tips of the player's turn n (1-based). */
export const TIPS_BY_TURN: Readonly<Record<number, readonly TipId[]>> = {
  1: ['move', 'aim', 'power', 'fire'],
  2: ['hop', 'dewdrop'],
  3: ['wind', 'pollen'],
};

/** What closes a tip at once: doing what it teaches (wind is taught by the next shot). */
export const TAUGHT_BY: Readonly<Record<TipId, TipInput>> = {
  move: 'walk',
  aim: 'aim',
  power: 'power',
  fire: 'fire',
  hop: 'hop',
  dewdrop: 'dewdrop',
  wind: 'fire',
  pollen: 'pollen',
  grub: 'grub',
  roller: 'roller',
  plop: 'plop',
  teach: 'fire',
  hint: 'fire',
};

export const TIP = {
  /** Collapse to the bubble after this long open (DR-151). */
  openMs: 8000,
  /** The gap between two cards. */
  gapMs: 400,
  /** The Sneak Shot card holds this long after its entrance (DR-152). */
  sneakHoldMs: 1500,
  /** Entrance (DR-151: 220 ms slide). */
  enterMs: 220,
} as const;

export type CardMode = 'open' | 'bubble';

export interface CardView {
  id: CardId;
  mode: CardMode;
}

/** Inputs that collapse an open card (DR-151: "any aim, walk or fire input"). */
const COLLAPSERS: ReadonlySet<TipInput> = new Set(['walk', 'aim', 'power', 'fire', 'hop']);

export class DotTipQueue {
  private queue: CardId[] = [];
  private current: { id: CardId; mode: CardMode; until: number } | null = null;
  /** The next card may show from this time (the 400 ms gap). */
  private readyAt = 0;
  private readonly shown = new Set<CardId>();
  /** The view handed out last: the same object until the card or its mode changes (C7). */
  private shownView: CardView | null = null;

  /** Queues the tips of the player's turn n, once each. */
  turnStarted(playerTurn: number): void {
    for (const id of TIPS_BY_TURN[playerTurn] ?? []) this.add(id);
  }

  /** Queues scripted cards (the campaign's turn 1, CP1 A1), once each, in order. */
  script(ids: readonly TipId[]): void {
    for (const id of ids) this.add(id);
  }

  /** The Sneak Shot card goes first: it is news now (DR-152). */
  sneakOffered(): void {
    if (this.shown.has('sneak') || this.queue.includes('sneak')) return;
    this.queue.unshift('sneak');
  }

  private add(id: CardId): void {
    if (this.shown.has(id) || this.queue.includes(id)) return;
    this.queue.push(id);
  }

  /** The card to draw now, or null. */
  view(): CardView | null {
    const c = this.current;
    if (!c) {
      this.shownView = null;
      return null;
    }
    const v = this.shownView;
    if (v && v.id === c.id && v.mode === c.mode) return v;
    this.shownView = { id: c.id, mode: c.mode };
    return this.shownView;
  }

  /** Advances to `now`: an open card collapses on time; the next card opens after the gap. */
  update(now: number): CardView | null {
    const c = this.current;
    if (c && c.mode === 'open' && now >= c.until) this.collapse(now);
    // A new card replaces a collapsed bubble: one card at a time, 400 ms apart.
    const free = !this.current || this.current.mode === 'bubble';
    if (free && this.queue.length > 0 && now >= this.readyAt) this.open(now);
    return this.view();
  }

  private collapse(now: number): void {
    if (!this.current || this.current.mode === 'bubble') return;
    this.current.mode = 'bubble';
    this.readyAt = now + TIP.gapMs;
  }

  private open(now: number): void {
    const id = this.queue.shift() as CardId;
    this.shown.add(id);
    const hold = id === 'sneak' ? TIP.enterMs + TIP.sneakHoldMs : TIP.openMs;
    this.current = { id, mode: 'open', until: now + hold };
  }

  /** A player input: the taught action closes its card, any other aim/walk/fire collapses it. */
  input(kind: TipInput, now: number): void {
    const c = this.current;
    if (!c) return;
    if (c.id !== 'sneak' && TAUGHT_BY[c.id] === kind) {
      this.current = null;
      this.readyAt = now + TIP.gapMs;
      return;
    }
    if (COLLAPSERS.has(kind)) this.collapse(now);
  }

  /** A tap on the card closes it; a tap on the bubble reopens it for 8 s. */
  tap(now: number): void {
    const c = this.current;
    if (!c) return;
    if (c.mode === 'open') {
      this.current = null;
      this.readyAt = now + TIP.gapMs;
    } else {
      c.mode = 'open';
      c.until = now + TIP.openMs;
    }
  }
}
