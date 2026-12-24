/**
 * Turns match state into cues. It only reads the match (events, shots, ants);
 * the sim never sees audio. Ant voices draw from the cosmetic stream and do so
 * even while muted or locked, so the cosmetic sequence never depends on the
 * player's sound settings (DR-011).
 */
import type { Ant } from '../sim/movement';
import type { MatchEvent } from '../sim/turn';
import type { ShotEvent } from '../sim/weapons/types';
import type { WindField } from '../sim/wind';
import type { SfxName } from './sfx';
import { cueSfx, fireSfx } from './sfx';
import type { IntRng, VoiceKind } from './voice';

export interface CueSink {
  sfx(name: SfxName): void;
  voice(kind: VoiceKind, rng: IntRng): void;
}

interface ShotLike {
  weapon: string;
  events: readonly ShotEvent[];
}

/** The slice of `Match` the observer reads. */
export interface MatchLike {
  events: readonly MatchEvent[];
  shot: ShotLike | null;
  shots: readonly ShotLike[];
  ants: readonly Pick<Ant, 'x' | 'state' | 'vy'>[];
  streams: { cosmetic: IntRng };
  /** The Move/Aim clock in ticks, or null when the match has none (Practice). */
  turns: { timerLeft: number | null };
  tick?: number;
  /** Its gauge tells a gust turn one turn ahead (DR-032). */
  world?: { wind: Pick<WindField, 'gauge'> };
}

export interface ObserveOptions {
  /** Single player: a loss plays the lose sting. Hot seat always celebrates. */
  solo: boolean;
  /** The human's team in single player. */
  humanTeam: number;
  /** What is heard the turn before a gust turn: The Trail's bell, the Porch door's creak. */
  gustCue?: SfxName;
  /** A new match, not a resumed one: its first turn's gust cue is still to be heard. */
  fresh?: boolean;
}

/** The turn clock ticks from this many seconds left (DR-127). */
export const TICK_FROM_S = 5;

/** Walk steps sound once per this many world pixels. */
export const STEP_PX = 6;

export class MatchObserver {
  private eventIndex: number;
  private shotEvents = new Map<ShotLike, number>();
  private lastShot: ShotLike | null;
  private prev: { x: number; state: string }[];
  private walked = 0;
  private phase = 'turnStart';
  /** The second the clock last ticked on. */
  private ticked = 0;
  /** An ant already said "eep" this tick: a knock-out by a blast is one yelp, not two. */
  private yelped = false;
  /** The first turn's start is in the log before the observer is: its gust cue comes first. */
  private firstCue: boolean;

  /** Starts at the current end of the log, so a resumed match is not replayed. */
  constructor(
    m: MatchLike,
    private readonly sink: CueSink,
    private readonly opt: ObserveOptions,
  ) {
    this.eventIndex = m.events.length;
    this.firstCue = opt.fresh ?? false;
    for (const s of [...m.shots, ...(m.shot ? [m.shot] : [])])
      this.shotEvents.set(s, s.events.length);
    this.lastShot = m.shot;
    this.prev = m.ants.map((a) => ({ x: a.x, state: a.state }));
  }

  observe(m: MatchLike): void {
    this.yelped = false;
    const rng = m.streams.cosmetic;
    if (this.firstCue) {
      this.firstCue = false;
      this.onGustAhead(m);
    }
    for (; this.eventIndex < m.events.length; this.eventIndex++) {
      const e = m.events[this.eventIndex] as MatchEvent;
      this.onMatchEvent(e, rng);
      if (e.kind === 'phase' && e.phase === 'turnStart') this.onGustAhead(m);
    }
    // A new live shot is a FIRE.
    if (m.shot && m.shot !== this.lastShot) this.sink.sfx(fireSfx(m.shot.weapon));
    this.lastShot = m.shot;
    for (const shot of m.shot ? [...m.shots, m.shot] : m.shots) {
      for (let i = this.shotEvents.get(shot) ?? 0; i < shot.events.length; i++) {
        this.onShotEvent(shot.events[i] as ShotEvent, rng);
      }
      this.shotEvents.set(shot, shot.events.length);
    }
    this.onMovement(m);
    this.onClock(m.turns.timerLeft);
  }

  /** One tick for each second the timer disc shows from 5 to 1 (DR-127), in Aim only. */
  private onClock(left: number | null): void {
    const s = left === null || this.phase !== 'aim' ? 0 : Math.ceil(left / 60);
    if (s === this.ticked) return;
    this.ticked = s;
    if (s >= 1 && s <= TICK_FROM_S) this.sink.sfx('tick');
  }

  private onMatchEvent(e: MatchEvent, rng: IntRng): void {
    switch (e.kind) {
      case 'phase':
        this.phase = e.phase;
        // The ant at the start of its turn chatters in its own gibberish.
        if (e.phase === 'aim') this.sink.voice('chatter', rng);
        break;
      case 'ko':
        this.sink.sfx('ko');
        this.eep(rng);
        break;
      case 'pickup':
        this.sink.sfx('pickup');
        break;
      case 'reject':
        this.sink.sfx('deny');
        break;
      // The boss's loop (DR-053): the cue, "cluster loading" as the trick fires, a phase's roar.
      case 'bossTelegraph':
        this.sink.sfx(cueSfx(e.trick));
        break;
      case 'bossTrick':
        this.sink.sfx('boss.load');
        break;
      case 'bossPhase':
        this.sink.sfx('boss.roar');
        break;
      case 'end': {
        const w = e.result.winner;
        const lost = this.opt.solo && w !== this.opt.humanTeam;
        this.sink.sfx(lost ? 'lose' : 'win');
        if (!lost) this.sink.voice('hah', rng);
        break;
      }
      default:
        break;
    }
  }

  /** DR-032: the bell (or the door) sounds the turn before the gust. */
  private onGustAhead(m: MatchLike): void {
    if (this.opt.gustCue && m.world?.wind.gauge(m.tick ?? 0).nextGust)
      this.sink.sfx(this.opt.gustCue);
  }

  private eep(rng: IntRng): void {
    if (this.yelped) return;
    this.yelped = true;
    this.sink.voice('eep', rng);
  }

  private onShotEvent(e: ShotEvent, rng: IntRng): void {
    if (e.kind === 'blast') {
      // CREATIVE §5: Dewdrop goes "splosh"; Roller unrolls with a "boing" as its fuse ends (DR-009).
      if (e.weapon === 'roller') this.sink.sfx('boing');
      this.sink.sfx(e.weapon === 'dewdrop' ? 'splash' : 'impact');
      if (e.hits.some((h) => h.dmg > 0)) this.eep(rng);
    } else if (e.kind === 'fizzle' && e.why === 'water') {
      this.sink.sfx('splash');
    }
  }

  /** Hops and footsteps from ant positions: the sim has no events for them. */
  private onMovement(m: MatchLike): void {
    m.ants.forEach((a, i) => {
      const p = this.prev[i];
      if (p && this.phase === 'aim') {
        if (p.state === 'ground' && a.state === 'air' && a.vy < 0) this.sink.sfx('hop');
        else if (p.state === 'ground' && a.state === 'ground') {
          this.walked += Math.abs(a.x - p.x);
          while (this.walked >= STEP_PX) {
            this.walked -= STEP_PX;
            this.sink.sfx('walk');
          }
        }
      }
      this.prev[i] = { x: a.x, state: a.state };
    });
  }
}
