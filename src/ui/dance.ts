/**
 * Victory dances (DR-164): short sprite-tween clips of at most 1500 ms, never looped, ending on
 * the cocky idle. Reduced motion (Settings switch, J35): no tween; the key pose and the peak
 * pose swap as a hard cut over 900 ms total, at most 3 changes. The same code serves the
 * Wardrobe preview and the Results hero.
 *
 * STAND-IN: the dances turn and flip the cocky hero sprite; drawn dance poses come with the
 * final ant art (stage 12).
 */
import type * as Phaser from 'phaser';
import { asset } from '../assets/manifest';
import { motionMs, reducedMotion } from './motion';

export const DANCE_MAX_MS = 1500;
/** The reduced-motion clip: 3 hard cuts over 900 ms (key, peak, key). */
export const REDUCED_DANCE_STEPS = [0, 300, 600] as const;
export const REDUCED_DANCE_MS = 900;

/** Plays `id` once on the hero image, then rests on `rest` (a manifest key). Returns the clip length in ms. */
export function playDance(
  scene: Phaser.Scene,
  hero: Phaser.GameObjects.Image,
  id: string,
  keys: { rest: string; peak: string },
  baseScaleX: number,
): number {
  scene.tweens.killTweensOf(hero);
  // A tap restarts the dance (DR-164): start from the pose the hero had before its first one, not
  // from the middle of the clip that was just cut off.
  const home = (hero.getData('danceHome') as { y: number; sx: number; sy: number } | undefined) ?? {
    y: hero.y,
    sx: baseScaleX,
    sy: hero.scaleY,
  };
  hero.setData('danceHome', home);
  hero.setAngle(0).setScale(home.sx, home.sy).setY(home.y);
  const rest = asset(keys.rest);
  const peak = asset(keys.peak);
  const restore = (): void => {
    // The screen may have rebuilt (and destroyed) the hero while the clip played.
    if (!hero.scene) return;
    hero.setAngle(0).setScale(home.sx, home.sy).setY(home.y);
    hero.setTexture(rest.atlas, rest.frame);
  };
  if (reducedMotion()) {
    // Key pose, peak pose, key pose: hard cuts, no tween.
    hero.setTexture(rest.atlas, rest.frame);
    scene.time.delayedCall(REDUCED_DANCE_STEPS[1], () => {
      if (hero.scene) hero.setTexture(peak.atlas, peak.frame);
    });
    scene.time.delayedCall(REDUCED_DANCE_STEPS[2], restore);
    return REDUCED_DANCE_MS;
  }
  const sx = Math.abs(home.sx);
  if (id === 'dance.spin') {
    scene.tweens.add({
      targets: hero,
      scaleX: { from: sx, to: -sx },
      duration: motionMs(250),
      repeat: 2,
      yoyo: true,
      onComplete: restore,
    });
    return 3 * 2 * 250; // 1500 ms
  }
  if (id === 'dance.shuffle') {
    // Shuffle: six quick squashes on the spot (stand-in clip, 6 x 2 x 125 = 1500 ms).
    scene.tweens.add({
      targets: hero,
      scaleY: { from: home.sy, to: home.sy * 0.86 },
      duration: motionMs(125),
      repeat: 5,
      yoyo: true,
      onComplete: restore,
    });
    return 6 * 2 * 125; // 1500 ms
  }
  if (id === 'dance.bounce') {
    // Bounce: three hops on the spot (3 x 2 x 250 = 1500 ms).
    scene.tweens.add({
      targets: hero,
      y: { from: home.y, to: home.y - 18 },
      duration: motionMs(250),
      ease: 'Quad.easeOut',
      repeat: 2,
      yoyo: true,
      onComplete: restore,
    });
    return 3 * 2 * 250; // 1500 ms
  }
  if (id === 'dance.stomp') {
    // Stomp: two slow, heavy hops that land hard (2 x (500 up + 250 down) = 1500 ms).
    scene.tweens.chain({
      targets: hero,
      loop: 1,
      tweens: [
        { y: home.y - 14, duration: motionMs(500), ease: 'Sine.easeOut' },
        { y: home.y, duration: motionMs(250), ease: 'Quad.easeIn' },
      ],
      onComplete: restore,
    });
    return 2 * (500 + 250); // 1500 ms
  }
  if (id === 'dance.sway') {
    // Sway: one wide, slow lean to each side, like a sunflower (4 x 375 = 1500 ms).
    scene.tweens.chain({
      targets: hero,
      tweens: [14, 0, -14, 0].map((angle) => ({
        angle,
        duration: motionMs(375),
        ease: 'Sine.easeInOut',
      })),
      onComplete: restore,
    });
    return 4 * 375; // 1500 ms
  }
  if (id === 'dance.jiggle') {
    // Jiggle: wide and flat, tall and thin, like jelly (4 x 375 = 1500 ms).
    scene.tweens.chain({
      targets: hero,
      loop: 1,
      tweens: [
        { scaleX: home.sx * 1.12, scaleY: home.sy * 0.88 },
        { scaleX: home.sx * 0.92, scaleY: home.sy * 1.08 },
      ].map((t) => ({ ...t, duration: motionMs(375), ease: 'Sine.easeInOut' })),
      onComplete: restore,
    });
    return 4 * 375; // 1500 ms
  }
  if (id === 'dance.bow') {
    // Bow: one deep, polite lean forward and back up (500 down, 500 held, 500 up = 1500 ms).
    scene.tweens.chain({
      targets: hero,
      tweens: [
        { angle: 24, duration: motionMs(500), ease: 'Sine.easeInOut' },
        { angle: 24, duration: motionMs(500) },
        { angle: 0, duration: motionMs(500), ease: 'Sine.easeInOut' },
      ],
      onComplete: restore,
    });
    return 3 * 500; // 1500 ms
  }
  // Wiggle (and any later dance until it has its own clip).
  scene.tweens.add({
    targets: hero,
    angle: { from: -9, to: 9 },
    duration: motionMs(150),
    repeat: 4,
    yoyo: true,
    onComplete: restore,
  });
  return 5 * 2 * 150; // 1500 ms
}
