import { describe, expect, it } from 'vitest';
import { type CueSink, type MatchLike, MatchObserver, STEP_PX } from '../src/audio/observer.ts';
import { cueSfx, type SfxName, sfxLayers } from '../src/audio/sfx.ts';
import { BOSS_IDS, BOSSES } from '../src/sim/boss.ts';
import { Rng } from '../src/sim/rng.ts';
import type { MatchEvent } from '../src/sim/turn.ts';
import type { ShotEvent } from '../src/sim/weapons/types.ts';

type Cue = string;
function rig(opt = { solo: true, humanTeam: 0 }) {
  const cues: Cue[] = [];
  const sink: CueSink = {
    sfx: (n) => cues.push(n),
    voice: (k, r) => {
      cues.push(`voice:${k}`);
      r.int(0, 5);
    },
  };
  const cosmetic = Rng.fromString('1:L1:cosmetic');
  const m: MatchLike = {
    events: [],
    shot: null,
    shots: [],
    ants: [{ x: 0, state: 'ground', vy: 0 }],
    streams: { cosmetic },
    turns: { timerLeft: 3600 },
  };
  const o = new MatchObserver(m, sink, opt);
  return { m, o, cues, cosmetic };
}
const ev = (e: object) => ({ tick: 0, ...e }) as MatchEvent;
const push = (m: MatchLike, ...e: MatchEvent[]) => (m.events as MatchEvent[]).push(...e);
const shot = (weapon: string, events: ShotEvent[] = []) => ({ weapon, events });

describe('match observer', () => {
  it('plays the weapon fire cue once when a new shot appears', () => {
    const { m, o, cues } = rig();
    m.shot = shot('dewdrop');
    o.observe(m);
    o.observe(m);
    expect(cues).toEqual(['fire.dewdrop']);
    m.shot = null;
    m.shots = [shot('dewdrop')];
    m.shot = shot('grub');
    o.observe(m);
    expect(cues).toEqual(['fire.dewdrop', 'fire.grub']);
  });

  it('maps blasts, hits, splashes, knock-outs, pickups and rejects', () => {
    const { m, o, cues } = rig();
    const s = shot('seed', [
      {
        tick: 1,
        kind: 'blast',
        weapon: 'seed',
        blast: { x: 1, y: 1, r: 5 } as never,
        hits: [{ ant: 0, dmg: 10 }],
      },
      { tick: 2, kind: 'fizzle', weapon: 'seed', x: 0, y: 0, why: 'water' },
      { tick: 3, kind: 'fizzle', weapon: 'seed', x: 0, y: 0, why: 'out' },
    ]);
    m.shot = s;
    push(
      m,
      ev({ kind: 'ko', ant: 0, by: 'hp' }),
      ev({ kind: 'pickup', ant: 0, pickup: 'honey' }),
      ev({ kind: 'reject', command: 'fire', why: 'ammo' }),
    );
    o.observe(m);
    expect(cues).toEqual([
      'ko',
      'voice:eep',
      'pickup',
      'deny',
      'fire.seed',
      'impact', // no second "eep": the knock-out already yelped this tick
      'splash',
    ]);
  });

  it('Dewdrop goes splosh and Roller boings as it unrolls (CREATIVE §5, DR-009)', () => {
    const { m, o, cues } = rig();
    const blast = (weapon: string) =>
      shot(weapon, [
        {
          tick: 1,
          kind: 'blast',
          weapon: weapon as never,
          blast: {} as never,
          hits: [{ ant: 0, dmg: 9 }],
        },
      ]);
    m.shots = [blast('dewdrop')];
    o.observe(m);
    m.shots = [...m.shots, blast('roller')];
    o.observe(m);
    expect(cues).toEqual(['splash', 'voice:eep', 'boing', 'impact', 'voice:eep']);
  });

  it('a harmless blast has no yelp', () => {
    const { m, o, cues } = rig();
    m.shots = [
      shot('seed', [
        { tick: 1, kind: 'blast', weapon: 'seed', blast: {} as never, hits: [{ ant: 0, dmg: 0 }] },
      ]),
    ];
    o.observe(m);
    expect(cues).toEqual(['impact']);
  });

  it('does not replay a resumed match or old shot events', () => {
    const { m, o, cues } = rig();
    push(m, ev({ kind: 'ko', ant: 0, by: 'hp' }));
    const old = shot('seed', [{ tick: 1, kind: 'burst', x: 0, y: 0 }]);
    m.shots = [old];
    const o2 = new MatchObserver(
      m,
      { sfx: (n) => cues.push(n), voice: () => {} },
      { solo: true, humanTeam: 0 },
    );
    o2.observe(m);
    expect(cues).toEqual([]);
    void o;
  });

  it('plays the win sting, or the lose sting only in single player', () => {
    const end = (winner: number | null) =>
      ev({ kind: 'end', result: { winner, reason: 'eliminated', hp: [], round: 1 } });
    const a = rig();
    push(a.m, end(0));
    a.o.observe(a.m);
    expect(a.cues).toEqual(['win', 'voice:hah']);
    const b = rig();
    push(b.m, end(1));
    b.o.observe(b.m);
    expect(b.cues).toEqual(['lose']);
    const c = rig();
    push(c.m, end(null));
    c.o.observe(c.m);
    expect(c.cues).toEqual(['lose']);
    const d = rig({ solo: false, humanTeam: 0 });
    push(d.m, end(1));
    d.o.observe(d.m);
    expect(d.cues).toEqual(['win', 'voice:hah']);
  });

  it('chatters when an ant starts to aim', () => {
    const { m, o, cues } = rig();
    push(m, ev({ kind: 'phase', phase: 'aim', turn: 0, team: 0, ant: 0 }));
    o.observe(m);
    expect(cues).toEqual(['voice:chatter']);
  });

  it('hears a hop and footsteps only during the aim phase', () => {
    const { m, o, cues } = rig();
    const a = m.ants[0] as { x: number; state: string; vy: number };
    // Knocked into the air by a blast outside Aim: silent.
    a.state = 'air';
    a.vy = -200;
    o.observe(m);
    expect(cues).toEqual([]);
    a.state = 'ground';
    o.observe(m);
    push(m, ev({ kind: 'phase', phase: 'aim', turn: 0, team: 0, ant: 0 }));
    o.observe(m);
    cues.length = 0;
    a.state = 'air';
    a.vy = -300;
    o.observe(m);
    expect(cues).toEqual(['hop']);
    cues.length = 0;
    a.state = 'ground';
    o.observe(m);
    a.x += STEP_PX * 2 + 1;
    o.observe(m);
    expect(cues).toEqual(['walk', 'walk']);
    a.x += STEP_PX - 2;
    cues.length = 0;
    o.observe(m);
    expect(cues).toEqual([]);
    a.state = 'air';
    a.vy = 100; // walked off a ledge: falling, not a hop
    o.observe(m);
    expect(cues).toEqual([]);
  });

  it('ticks once a second from 5 s left, while the ant aims and never without a timer (DR-127)', () => {
    const { m, o, cues } = rig();
    const clock = m.turns as { timerLeft: number | null };
    const run = (from: number, to: number) => {
      for (let left = from; left >= to; left--) {
        clock.timerLeft = left;
        o.observe(m);
      }
    };
    clock.timerLeft = 200;
    o.observe(m); // TurnStart: silent
    expect(cues).toEqual([]);
    push(m, ev({ kind: 'phase', phase: 'aim', turn: 0, team: 0, ant: 0 }));
    clock.timerLeft = 360;
    o.observe(m);
    cues.length = 0;
    run(360, 301);
    expect(cues).toEqual([]);
    run(300, 0);
    expect(cues).toEqual(Array(5).fill('tick'));
    cues.length = 0;
    // Fired with 3 s left: the disc is hidden in Resolve, so no tick.
    push(m, ev({ kind: 'phase', phase: 'resolve', turn: 0, team: 0, ant: 0 }));
    run(180, 100);
    expect(cues).toEqual([]);
    push(m, ev({ kind: 'phase', phase: 'aim', turn: 1, team: 1, ant: 1 }));
    clock.timerLeft = null;
    o.observe(m);
    expect(cues).toEqual(['voice:chatter']);
  });

  it("plays each boss's own cue, the cluster loading and the phase roar (DR-053)", () => {
    const tricks = BOSS_IDS.map((id) => BOSSES[id].phases.map((p) => p.trick.name)[0] as string);
    const { m, o, cues } = rig();
    for (const trick of tricks)
      push(m, ev({ kind: 'bossTelegraph', turn: 1, trick, level: 3, backLevel: null, mul: 1 }));
    push(
      m,
      ev({ kind: 'bossTrick', turn: 3, trick: tricks[0] }),
      ev({ kind: 'bossPhase', phase: 2 }),
    );
    o.observe(m);
    expect(cues).toEqual([...tricks.map((n) => `cue.${n}`), 'boss.load', 'boss.roar']);
    expect(new Set(cues.map((c) => JSON.stringify(sfxLayers(c as SfxName)))).size).toBe(
      cues.length,
    );
    expect(cueSfx('bellGust')).toBe('cue.leafGust');
  });

  it('rings the bell (or creaks the door) the turn before a gust, once (DR-032)', () => {
    let next = false;
    const { m, cues } = rig();
    const o = new MatchObserver(
      Object.assign(m, {
        tick: 0,
        world: { wind: { gauge: () => ({ level: 3, vertical: 0, gust: false, nextGust: next }) } },
      }),
      { sfx: (n) => cues.push(n), voice: () => {} },
      { solo: true, humanTeam: 0, gustCue: 'gust.bell' },
    );
    const turn = (n: number) => {
      for (const phase of ['turnStart', 'aim'] as const)
        push(m, ev({ kind: 'phase', phase, turn: n, team: 0, ant: 0 }));
      o.observe(m);
    };
    turn(0);
    expect(cues.filter((c) => c === 'gust.bell')).toEqual([]);
    next = true;
    turn(1);
    expect(cues.filter((c) => c === 'gust.bell')).toEqual(['gust.bell']);
    next = false;
    turn(2);
    expect(cues.filter((c) => c === 'gust.bell').length).toBe(1);
  });

  it('a new match opens with the cue of a gust on its second turn; a resumed one does not', () => {
    for (const fresh of [true, false]) {
      const { m, cues } = rig();
      const live = Object.assign(m, {
        tick: 0,
        world: { wind: { gauge: () => ({ level: 0, vertical: 0, gust: false, nextGust: true }) } },
      });
      const o = new MatchObserver(
        live,
        { sfx: (n) => cues.push(n), voice: () => {} },
        { solo: true, humanTeam: 0, gustCue: 'gust.kite', fresh },
      );
      o.observe(live);
      o.observe(live);
      expect(cues).toEqual(fresh ? ['gust.kite'] : []);
    }
  });

  it('draws the cosmetic stream whether or not the sink makes a sound', () => {
    const run = (mute: boolean) => {
      const cosmetic = Rng.fromString('7:L1:cosmetic');
      const m: MatchLike = {
        events: [],
        shot: null,
        shots: [],
        ants: [],
        streams: { cosmetic },
        turns: { timerLeft: null },
      };
      const o = new MatchObserver(
        m,
        { sfx: () => {}, voice: (_k, r) => void (mute ? r.int(0, 5) : r.int(0, 5)) },
        { solo: true, humanTeam: 0 },
      );
      push(m, ev({ kind: 'ko', ant: 0, by: 'hp' }));
      o.observe(m);
      return cosmetic.getState();
    };
    expect(run(true)).toEqual(run(false));
  });
});
