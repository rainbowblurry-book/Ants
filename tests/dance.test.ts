/**
 * Victory dances (src/ui/dance.ts, DR-164): "tapping again restarts", so a dance cut off anywhere
 * leaves no trace on the ant: the next one starts and ends in the pose it had before the first.
 */
import type * as Phaser from 'phaser';
import { afterEach, describe, expect, it } from 'vitest';
import { playDance } from '../src/ui/dance.ts';
import { setReducedMotion } from '../src/ui/motion.ts';

type Cfg = { onComplete?: () => void } & Record<string, unknown>;

/** A hero image and a tween manager that remembers the running tween. */
function rig() {
  const data = new Map<string, unknown>();
  let tween: Cfg | null = null;
  const hero = {
    scene: {},
    x: 0,
    y: 300,
    angle: 0,
    scaleX: 0.7,
    scaleY: 0.7,
    getData: (k: string) => data.get(k),
    setData: (k: string, v: unknown) => data.set(k, v),
    setAngle(a: number) {
      hero.angle = a;
      return hero;
    },
    setScale(x: number, y: number) {
      hero.scaleX = x;
      hero.scaleY = y;
      return hero;
    },
    setY(y: number) {
      hero.y = y;
      return hero;
    },
    setTexture: () => hero,
  };
  const scene = {
    tweens: {
      killTweensOf: () => {
        tween = null;
      },
      add: (c: Cfg) => {
        tween = c;
      },
    },
    time: { delayedCall: () => {} },
  };
  const play = (id: string) =>
    playDance(
      scene as unknown as Phaser.Scene,
      hero as unknown as Phaser.GameObjects.Image,
      id,
      { rest: 'ant.hero.blue.cocky', peak: 'ant.hero.blue.win' },
      hero.scaleX,
    );
  const pose = () => ({ y: hero.y, angle: hero.angle, sx: hero.scaleX, sy: hero.scaleY });
  return { hero, play, pose, finish: () => tween?.onComplete?.() };
}

describe('victory dances (DR-164)', () => {
  afterEach(() => setReducedMotion('auto'));
  const ids = ['dance.spin', 'dance.shuffle', 'dance.bounce', 'dance.wiggle'];

  for (const first of ids)
    for (const second of ids)
      it(`${second} after a cut-off ${first} starts and ends in the home pose`, () => {
        setReducedMotion('off');
        const r = rig();
        const home = r.pose();
        for (let i = 0; i < 5; i++) {
          r.play(first);
          // Cut off in the middle of the clip.
          Object.assign(r.hero, { y: 285, angle: -7, scaleX: -0.2, scaleY: 0.61 });
        }
        r.play(second);
        expect(r.pose()).toEqual(home);
        Object.assign(r.hero, { y: 290, angle: 4, scaleX: 0.1, scaleY: 0.63 });
        r.finish();
        expect(r.pose()).toEqual(home);
      });
});
