/**
 * Stage 7 menus in node: results and loss offers (DR-140, DR-143, J17, J48), Setup rules
 * (DR-180 to DR-182), progress reading (DR-100, DR-101), the rotate gate (DR-094), the back
 * rules across a whole walk (DR-090), the campaign match slot (DR-047, OVR-029) and resume.
 */
import { describe, expect, it } from 'vitest';
import { BUILT_LEVELS, campaignMatch, levelDef } from '../src/game/campaign.ts';
import { frontierLevel, hasProgress, nodeStatus } from '../src/game/progress.ts';
import {
  applyCampaign,
  campaignResult,
  lossOffer,
  nextLevel,
  tipFor,
  versusResult,
} from '../src/game/results.ts';
import { configFromSlot, resumeSlot, slotLevel } from '../src/game/resume.ts';
import {
  ARENA_COUNT,
  ARENA_RANDOM,
  distinctNames,
  newMatchSeed,
  startSetup,
  stepAnts,
  stepArena,
} from '../src/game/setupRules.ts';
import { versusMatch } from '../src/game/twoPlayer.ts';
import { clearSlot, readSlots, slotOf, writeSlot } from '../src/save/matchSlot.ts';
import { acornCount, defaultTwoPlayer, freshSave, Goal } from '../src/save/schema.ts';
import { SaveService } from '../src/save/service.ts';
import { MemoryStore, SaveStore } from '../src/save/store.ts';
import { Match } from '../src/sim/match.ts';
import type { HistoryLike, NavAction } from '../src/ui/nav.ts';
import { NavHost } from '../src/ui/navHost.ts';
import { RotateGate, type Scheduler } from '../src/ui/rotate.ts';

const L1 = levelDef(1) as NonNullable<ReturnType<typeof levelDef>>;

describe('campaign result (J48, DR-055, DR-140)', () => {
  it('a clean win in par is 3 acorns and a first best', () => {
    const r = campaignResult(freshSave(), L1, { winner: 0, ownKo: 0, ownTurns: L1.par });
    expect(r).toMatchObject({ won: true, goals: Goal.WON | Goal.NO_KO | Goal.PAR, acorns: 3 });
    expect(r.newBest).toBe(true);
    expect(r.losses).toBe(0);
  });

  it('acorns are cumulative: a knocked-out ant caps at 1, over par caps at 2', () => {
    const save = freshSave();
    expect(campaignResult(save, L1, { winner: 0, ownKo: 1, ownTurns: 1 }).acorns).toBe(1);
    expect(campaignResult(save, L1, { winner: 0, ownKo: 0, ownTurns: L1.par + 1 }).acorns).toBe(2);
  });

  it('a loss and a draw both add to the loss run and earn nothing', () => {
    const save = freshSave();
    const lose = campaignResult(save, L1, { winner: 1, ownKo: 2, ownTurns: 4 });
    expect(lose).toMatchObject({ won: false, draw: false, acorns: 0, losses: 1 });
    applyCampaign(save, lose);
    const draw = campaignResult(save, L1, { winner: null, ownKo: 0, ownTurns: 9 });
    expect(draw).toMatchObject({ won: false, draw: true, losses: 2 });
  });

  it('a win ends the loss run, keeps the best goals and the fewest turns', () => {
    const save = freshSave();
    applyCampaign(save, campaignResult(save, L1, { winner: 0, ownKo: 0, ownTurns: L1.par }));
    applyCampaign(save, campaignResult(save, L1, { winner: 1, ownKo: 1, ownTurns: L1.par + 3 }));
    expect(save.progress['1']?.losses).toBe(1);
    const worse = campaignResult(save, L1, { winner: 0, ownKo: 1, ownTurns: L1.par + 4 });
    expect(worse.newBest).toBe(false);
    expect(worse.bestTurns).toBe(L1.par);
    expect(worse.bestAcorns).toBe(acornCount(Goal.WON | Goal.NO_KO | Goal.PAR));
    applyCampaign(save, worse);
    expect(save.progress['1']).toMatchObject({ done: true, losses: 0, bestTurns: L1.par });
  });
});

describe('loss offers (DR-143, J41)', () => {
  it('tip from 2 losses, offer from 3 (5 on a boss)', () => {
    expect([0, 1, 2, 3, 4].map((n) => lossOffer(n, false))).toEqual([
      'none',
      'none',
      'tip',
      'offer',
      'offer',
    ]);
    expect([1, 2, 4, 5, 6].map((n) => lossOffer(n, true))).toEqual([
      'none',
      'tip',
      'tip',
      'offer',
      'offer',
    ]);
  });

  it('the friendly-fire tip is chosen when an own ant was knocked out', () => {
    expect(tipFor({ ownKo: 1, losses: 2 }, false)).toBe('results.tipFriendly');
    expect(tipFor({ ownKo: 0, losses: 2 }, true)).toBe('results.tipWind');
    expect(tipFor({ ownKo: 0, losses: 3 }, true)).toBe('results.tipShort');
  });

  it('Next stops at the last built level', () => {
    expect(nextLevel(3, BUILT_LEVELS)).toBe(4);
    expect(nextLevel(BUILT_LEVELS, BUILT_LEVELS)).toBeNull();
  });
});

describe('versus result (DR-145)', () => {
  it('reads the winner, hp and stats of a finished match', () => {
    const setup = defaultTwoPlayer();
    const m = new Match(versusMatch(setup, 7));
    expect(versusResult(setup, setup.names, m, 7)).toBeNull();
    for (const a of m.ants) if (a.team === 1) a.state = 'ko';
    for (let i = 0; i < 6000 && !m.result; i++) {
      if (m.phase === 'turnStart') m.push({ kind: 'ready' });
      if (m.phase === 'aim') {
        m.push({ kind: 'ready' });
        m.turns.timerLeft = 1;
      }
      m.step();
    }
    const r = versusResult(setup, setup.names, m, 7);
    expect(r).toMatchObject({ kind: 'versus', winner: 0, matchSeed: 7 });
    expect(r?.ko[1]).toBe(setup.ants);
  });
});

describe('Setup rules (DR-180 to DR-182)', () => {
  it('the map picker wraps both ways over 10 arenas plus Random', () => {
    expect(ARENA_COUNT).toBe(11);
    expect(stepArena(0, -1)).toBe(ARENA_RANDOM);
    expect(stepArena(ARENA_RANDOM, 1)).toBe(0);
    expect(stepArena(3, 1)).toBe(4);
  });

  it('the Ants stepper stops at 2 and 4', () => {
    expect(stepAnts(2, -1)).toBe(2);
    expect(stepAnts(4, 1)).toBe(4);
    expect(stepAnts(3, 1)).toBe(4);
  });

  it('equal names get " 2" on Start and nothing else changes', () => {
    expect(distinctNames(['Mochi', 'Mochi'])).toEqual(['Mochi', 'Mochi 2']);
    const s = { ...defaultTwoPlayer(), names: ['Pebble', 'Pebble'] as [string, string], ants: 4 };
    expect(startSetup(s)).toEqual({ ...s, names: ['Pebble', 'Pebble 2'] });
  });

  it('a Rematch seed is drawn fresh from the caller, never the old one', () => {
    expect(newMatchSeed(() => 0.5)).toBe(Math.floor(0.5 * 0x7fffffff));
    expect(newMatchSeed(() => 0)).toBe(0);
  });
});

describe('progress reading (DR-093, DR-101)', () => {
  it('a new save is not "Continue"; the frontier is Level 1', () => {
    const save = freshSave();
    expect(hasProgress(save)).toBe(false);
    expect(frontierLevel(save, BUILT_LEVELS)).toBe(1);
    expect(nodeStatus(save, 1, BUILT_LEVELS)).toBe('next');
    expect(nodeStatus(save, 2, BUILT_LEVELS)).toBe('locked');
  });

  it('clearing opens the next; a skip opens it too; unbuilt levels stay locked', () => {
    const save = freshSave();
    applyCampaign(save, campaignResult(save, L1, { winner: 0, ownKo: 0, ownTurns: 3 }));
    expect(hasProgress(save)).toBe(true);
    expect(nodeStatus(save, 1, BUILT_LEVELS)).toBe('cleared');
    expect(nodeStatus(save, 2, BUILT_LEVELS)).toBe('next');
    save.progress['2'] = { done: false, goals: 0, skipped: true, losses: 3 };
    expect(nodeStatus(save, 2, BUILT_LEVELS)).toBe('skipped');
    expect(nodeStatus(save, 3, BUILT_LEVELS)).toBe('next');
    expect(frontierLevel(save, BUILT_LEVELS)).toBe(3);
    expect(nodeStatus(save, BUILT_LEVELS + 1, BUILT_LEVELS)).toBe('locked');
  });
});

describe('rotate gate (DR-094)', () => {
  function rig() {
    const log: string[] = [];
    let now = 0;
    const timers: { at: number; fn: () => void; live: boolean }[] = [];
    const sched: Scheduler = {
      after: (ms, fn) => {
        const t = { at: now + ms, fn, live: true };
        timers.push(t);
        return () => {
          t.live = false;
        };
      },
    };
    const gate = new RotateGate(
      {
        pause: () => log.push('pause'),
        resume: () => log.push('resume'),
        blockInput: (on) => log.push(on ? 'block' : 'unblock'),
      },
      sched,
    );
    const advance = (ms: number) => {
      now += ms;
      for (const t of timers.filter((x) => x.live && x.at <= now)) {
        t.live = false;
        t.fn();
      }
    };
    return { gate, log, advance };
  }

  it('freezes at once, resumes after 250 ms of landscape, listens again 400 ms later', () => {
    const { gate, log, advance } = rig();
    gate.portrait(true);
    expect(log).toEqual(['block', 'pause']);
    gate.portrait(false);
    advance(249);
    expect(log).toEqual(['block', 'pause']);
    advance(1);
    expect(log.at(-1)).toBe('resume');
    expect(gate.state).toBe('grace');
    advance(399);
    expect(gate.busy).toBe(true);
    advance(1);
    expect(log.at(-1)).toBe('unblock');
    expect(gate.busy).toBe(false);
  });

  it('a flicker back to portrait during the hold keeps the game frozen without a second pause', () => {
    const { gate, log, advance } = rig();
    gate.portrait(true);
    gate.portrait(false);
    advance(100);
    gate.portrait(true);
    advance(1000);
    expect(log).toEqual(['block', 'pause']);
    expect(gate.state).toBe('portrait');
  });

  it('portrait during the grace pauses again', () => {
    const { gate, log, advance } = rig();
    gate.portrait(true);
    gate.portrait(false);
    advance(250);
    gate.portrait(true);
    expect(log.filter((l) => l === 'pause')).toHaveLength(2);
  });
});

class FakeHistory implements HistoryLike {
  stack: unknown[] = [null];
  pushState(s: unknown): void {
    this.stack.push(s);
  }
  replaceState(s: unknown): void {
    this.stack[this.stack.length - 1] = s;
  }
  back(): void {
    this.stack.pop();
  }
  go(d: number): void {
    for (let i = 0; i < -d; i++) this.stack.pop();
  }
}

describe('back across a walk (DR-090)', () => {
  function walk() {
    const h = new FakeHistory();
    const host = new NavHost(h as unknown as History);
    const acts: NavAction[] = [];
    host.setHandler((a) => acts.push(a));
    host.arrive('title', 'set');
    return { h, host, acts };
  }

  it('Title → LevelSelect → Battle: Back opens Pause and never leaves the match', () => {
    const { h, host, acts } = walk();
    host.arrive('levelSelect', 'forward');
    host.arrive('battle', 'forward');
    const n = h.stack.length;
    h.back();
    host.nav.onPopState(h.stack[h.stack.length - 1]);
    expect(acts).toEqual([{ kind: 'openPause' }]);
    expect(h.stack.length).toBe(n);
    host.esc();
    expect(acts.at(-1)).toEqual({ kind: 'openPause' });
  });

  it('a pause layer closes first: Esc resumes, Battle stays', () => {
    const { host, acts } = walk();
    host.arrive('battle', 'forward');
    let resumed = 0;
    host.nav.pushLayer('pause', () => resumed++);
    host.esc();
    expect(resumed).toBe(1);
    expect(acts).toEqual([]);
  });

  it('a finished match replaces its entry: Results sits where Battle was, and back goes to the map', () => {
    const { h, host, acts } = walk();
    host.arrive('levelSelect', 'forward');
    host.arrive('battle', 'forward');
    const depth = h.stack.length;
    host.arrive('results', 'replace');
    expect(h.stack.length).toBe(depth);
    host.esc();
    expect(acts).toEqual([{ kind: 'resultsExit' }]);
    host.nav.exit('levelSelect', 1, 'esc');
    expect(h.stack.length).toBe(depth - 1);
    expect(host.nav.scene).toBe('levelSelect');
  });

  it('Title ignores Esc', () => {
    const { host, acts } = walk();
    expect(host.nav.goBack('esc')).toEqual({ kind: 'ignore' });
    expect(acts).toEqual([]);
  });

  it('Rematch replaces: the history does not grow with each match', () => {
    const { h, host } = walk();
    host.arrive('twoPlayerSetup', 'forward');
    host.arrive('battle', 'forward');
    host.arrive('results', 'replace');
    const depth = h.stack.length;
    for (let i = 0; i < 3; i++) {
      host.arrive('battle', 'replace');
      host.arrive('results', 'replace');
    }
    expect(h.stack.length).toBe(depth);
  });

  it('Results → Title leaves two entries at once', () => {
    const { h, host } = walk();
    host.arrive('twoPlayerSetup', 'forward');
    host.arrive('battle', 'forward');
    host.arrive('results', 'replace');
    host.nav.exit('title', 2, 'ui');
    expect(h.stack.length).toBe(1);
  });
});

describe('browser Forward (DR-090)', () => {
  it('is ignored: the map stays, depth stays, and the next Back still works', () => {
    const h = new FakeHistory();
    const host = new NavHost(h as unknown as History);
    const acts: NavAction[] = [];
    host.setHandler((a) => acts.push(a));
    host.arrive('title', 'set');
    host.arrive('levelSelect', 'forward');
    host.arrive('battle', 'forward');
    host.arrive('results', 'replace');
    // Results → the map: the game drops one entry and the browser reports the popstate it caused.
    host.nav.exit('levelSelect', 1, 'ui');
    host.nav.onPopState(h.stack[h.stack.length - 1]);
    expect(h.stack.length).toBe(2);
    expect(host.nav.level).toBe(1);

    // Forward: the browser re-adds the entry (depth 2) and fires popstate with its state.
    h.stack.push({ ants: true, depth: 2 });
    host.nav.onPopState(h.stack[h.stack.length - 1]);
    // The game undoes it with one history.back(); that popstate is its own.
    expect(h.stack.length).toBe(2);
    host.nav.onPopState(h.stack[h.stack.length - 1]);
    expect(host.nav.scene).toBe('levelSelect');
    expect(host.nav.level).toBe(1);
    expect(acts).toEqual([]);

    // A real Back from the map still goes to Title.
    h.back();
    host.nav.onPopState(h.stack[h.stack.length - 1]);
    expect(acts).toEqual([{ kind: 'goto', scene: 'title' }]);
  });
});

describe('the campaign match slot (DR-047, OVR-029)', () => {
  const store = () => new SaveStore(new MemoryStore());

  function played(level = 3, relaxed = true) {
    const def = levelDef(level) as NonNullable<ReturnType<typeof levelDef>>;
    const m = new Match(campaignMatch(def, relaxed));
    for (let i = 0; i < 90; i++) m.step();
    m.push({ kind: 'walk', dir: 1 });
    for (let i = 0; i < 40; i++) m.step();
    m.push({ kind: 'walk', dir: 0 });
    for (let i = 0; i < 20; i++) m.step();
    return m;
  }

  it('round-trips through storage with the level, relaxed and the bot memory', () => {
    const s = store();
    const m = played();
    const memory = { rattled: true, lastShort: 3 };
    writeSlot(
      s,
      slotOf(m, 'b1', { mode: 'campaign', levelId: '3', relaxed: true, botMemory: memory }),
    );
    const got = readSlots(s).campaign;
    expect(got).toMatchObject({ mode: 'campaign', levelId: '3', relaxed: true, botMemory: memory });
    expect(slotLevel(got as NonNullable<typeof got>)).toBe(3);
  });

  it('resumes to the same state hash, with the relaxed timer rebuilt', () => {
    const m = played(2, true);
    const slot = slotOf(m, 'b1', { mode: 'campaign', levelId: '2', relaxed: true });
    const res = resumeSlot(slot, 'b1');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.match.stateHash()).toBe(m.stateHash());
      expect(res.match.turns.rules.turnTicks).toBe(60 * 60);
    }
    expect(configFromSlot(slot)?.rules?.turnTicks).toBe(60 * 60);
  });

  it('another build gets "build" and a damaged log gets "failed", never a wrong match', () => {
    const m = played();
    const slot = slotOf(m, 'b1', { mode: 'campaign', levelId: '3' });
    expect(resumeSlot(slot, 'b2')).toEqual({ ok: false, reason: 'build' });
    const bad = { ...slot, hash: slot.hash ^ 1 };
    expect(resumeSlot(bad, 'b1')).toEqual({ ok: false, reason: 'failed' });
  });

  it('clearing one mode keeps the other', () => {
    const s = store();
    const c = slotOf(played(), 'b1', { mode: 'campaign', levelId: '3' });
    const setup = defaultTwoPlayer();
    const v = slotOf(new Match(versusMatch(setup, 5)), 'b1', {
      mode: 'versus',
      setup,
      terrainSeed: 0,
    });
    writeSlot(s, c);
    writeSlot(s, v);
    clearSlot(s, 'campaign');
    const left = readSlots(s);
    expect(left.campaign).toBeUndefined();
    expect(left.versus?.mode).toBe('versus');
  });
});

describe('SaveService (DR-173)', () => {
  it('writes after a change and tells the listeners; settings listeners hear it too', () => {
    const svc = new SaveService(new SaveStore(new MemoryStore()));
    const writes: boolean[] = [];
    const muted: boolean[] = [];
    svc.onWrite((ok) => writes.push(ok));
    svc.onSettings((s) => muted.push(s.muted));
    svc.update((s) => {
      s.settings.muted = true;
    });
    expect(writes).toEqual([true]);
    expect(muted).toEqual([true]);
    const again = new SaveService(svc.store);
    expect(again.settings.muted).toBe(true);
  });

  it('blocked storage still runs from memory and says it is not persistent', () => {
    const svc = new SaveService(
      new SaveStore({
        getItem: () => {
          throw new Error('no');
        },
        setItem: () => {
          throw new Error('no');
        },
        removeItem: () => {
          throw new Error('no');
        },
      }),
    );
    const writes: boolean[] = [];
    svc.onWrite((ok) => writes.push(ok));
    svc.update((s) => {
      s.settings.muted = true;
    });
    expect(svc.persistent).toBe(false);
    expect(writes).toEqual([false]);
    expect(svc.settings.muted).toBe(true);
  });

  it('Reset progress keeps the settings', () => {
    const svc = new SaveService(new SaveStore(new MemoryStore()));
    svc.update((s) => {
      s.settings.muted = true;
      s.progress['1'] = { done: true, goals: 7, skipped: false, losses: 0 };
    });
    svc.reset();
    expect(svc.save.progress).toEqual({});
    expect(svc.settings.muted).toBe(true);
  });
});
