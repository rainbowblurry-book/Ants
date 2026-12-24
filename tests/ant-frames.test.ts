/** The 3D ants' clips (OVR-061): which frame shows for what the ant does. */
import { describe, expect, it } from 'vitest';
import { AIM_CLIP_DEG, ANT_CLIPS, antClipKey, asset } from '../src/assets/manifest.ts';
import { type AntView, antFrame, WALK_CYCLE } from '../src/render/antClips.ts';
import { FLIP_V } from '../src/sim/movement.ts';

const ant = (over: object = {}) => ({
  state: 'ground' as const,
  vx: 0,
  vy: 0,
  facing: 1 as const,
  x: 100,
  ...over,
});
const REST = { vx: 0, vy: 0 };
const view = (over: Partial<AntView> = {}): AntView => ({
  time: 1000,
  aimDeci: null,
  still: false,
  ...over,
});

describe('ant clips (OVR-061)', () => {
  it('walking plays the whole cycle once per stride, the same to the left', () => {
    for (const facing of [1, -1] as const) {
      const seen: number[] = [];
      for (let d = 0; d < WALK_CYCLE; d += 0.5) {
        const x = 200 + d * facing;
        const f = antFrame(ant({ x, facing }), 0, x, x - facing, REST, view());
        expect(f.clip).toBe('walk');
        if (seen[seen.length - 1] !== f.k) seen.push(f.k);
      }
      expect(new Set(seen).size).toBe(ANT_CLIPS.walk);
      // Always forward, one frame at a time.
      for (let i = 1; i < seen.length; i++)
        expect(((seen[i] as number) - (seen[i - 1] as number) + 8) % 8).toBe(1);
    }
  });

  it('the aiming ant walks when it walks, and points when it stands', () => {
    const v = view({ aimDeci: 450 });
    expect(antFrame(ant(), 0, 100, 99, REST, v).clip).toBe('walk');
    expect(antFrame(ant(), 0, 100, 100, REST, v).clip).toBe('aim2');
  });

  it('the arm follows the aim: the nearest of five directions', () => {
    const clip = (deg: number) =>
      antFrame(ant(), 0, 100, 100, REST, view({ aimDeci: deg * 10 })).clip;
    expect([-20, -5, 0, 24, 26, 45, 51, 69, 71, 90].map(clip)).toEqual([
      'aim0',
      'aim0',
      'aim1',
      'aim1',
      'aim2',
      'aim2',
      'aim3',
      'aim3',
      'aim4',
      'aim4',
    ]);
    expect(AIM_CLIP_DEG).toHaveLength(5);
  });

  it('a back-flip turns once round, from upright to upright', () => {
    const v0 = FLIP_V.y;
    const at = (vy: number, vx: number = FLIP_V.x) =>
      antFrame(ant({ state: 'air', vx, vy }), 0, 100, 101, { vx: FLIP_V.x, vy: v0 }, view());
    expect(at(v0)).toEqual({ clip: 'flip', k: 0 });
    expect(at(0)).toEqual({ clip: 'flip', k: 4 });
    expect(at(-v0)).toEqual({ clip: 'flip', k: 0 });
    // Falling further than it rose, it stays upright.
    expect(at(-v0 * 1.6)).toEqual({ clip: 'flip', k: 0 });
    // The edge of the world stops it going back, but not turning.
    expect(at(100, 0).clip).toBe('flip');
    const ks = Array.from({ length: 41 }, (_, i) => at(v0 - (2 * v0 * i) / 40).k);
    expect(new Set(ks).size).toBe(8);
  });

  it('a hop has a rise and a fall; dropping off a ledge is the fall', () => {
    const air = (vx: number, vy: number, v0: number) =>
      antFrame(ant({ state: 'air', vx, vy }), 0, 100, 99, { vx, vy: v0 }, view());
    expect(air(150, -200, -300)).toEqual({ clip: 'hop', k: 0 });
    expect(air(150, 200, -300)).toEqual({ clip: 'hop', k: 1 });
    expect(air(-20, 90, 0)).toEqual({ clip: 'hop', k: 1 });
  });

  it('a standing ant breathes and blinks now and then, not in step with the others', () => {
    const clips = Array.from({ length: 820 }, (_, i) =>
      antFrame(ant(), 0, 100, 100, REST, view({ time: i * 10 })),
    );
    const blinks = clips.filter((c) => c.clip === 'blink').length;
    expect(blinks).toBeGreaterThan(20);
    expect(blinks).toBeLessThan(30);
    expect(new Set(clips.filter((c) => c.clip === 'idle').map((c) => c.k)).size).toBe(8);
    const now = [0, 1, 2].map((i) => antFrame(ant(), i, 100, 100, REST, view({ time: 700 })).k);
    expect(new Set(now).size).toBeGreaterThan(1);
  });

  it('reduced motion: no breathing, blinking or spinning', () => {
    const v = (time: number, aimDeci: number | null = null) => view({ time, aimDeci, still: true });
    for (let t = 0; t < 9000; t += 90) {
      expect(antFrame(ant(), 1, 100, 100, REST, v(t))).toEqual({ clip: 'idle', k: 0 });
      expect(antFrame(ant(), 1, 100, 100, REST, v(t, 450))).toEqual({ clip: 'aim2', k: 0 });
    }
    const flip = (vy: number) =>
      antFrame(ant({ state: 'air', vx: -110, vy }), 0, 100, 101, { vx: -110, vy: -420 }, v(0));
    expect(flip(-420)).toEqual(flip(300));
  });

  it('every clip frame is a manifest key, and a frame number past the end wraps', () => {
    for (const team of [0, 1])
      for (const [clip, n] of Object.entries(ANT_CLIPS))
        for (let k = 0; k < n; k++)
          expect(asset(antClipKey(team, clip as keyof typeof ANT_CLIPS, k)).atlas).toBe('ants');
    expect(antClipKey(0, 'walk', 9)).toBe(antClipKey(0, 'walk', 1));
  });
});
