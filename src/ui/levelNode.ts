/**
 * LevelNode (UI.md §2, DR-101, J29): 64 (hit 72), boss 88 (hit 96). The fill says the
 * status (locked, next, cleared, skipped); the shape says the type (a crown for a boss, a
 * hammock badge for the rest level). Cleared nodes show their acorns below.
 */
import type * as Phaser from 'phaser';
import type { NodeStatus } from '../game/progress';
import { acornCount } from '../save/schema';
import { image } from './assets';
import { JellyBox, Pressable, type PressOptions } from './components';
import { motionEase, motionMs, reducedMotion } from './motion';
import { BitmapLabel } from './text';
import { type ColorToken, color, tokens } from './theme';

const N = tokens.component.levelNode;

export interface LevelNodeOptions extends Omit<PressOptions, 'hit' | 'radius'> {
  cx: number;
  cy: number;
  status: NodeStatus;
  /** The level number shown; `null` shows "?" (a locked boss page). */
  number: number | null;
  boss: boolean;
  rest: boolean;
  goals: number;
  /** The level was just skipped: its sticky note thwaps on (J41). */
  thwap?: boolean;
}

export class LevelNode extends Pressable {
  readonly status: NodeStatus;
  private ring: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, o: LevelNodeOptions) {
    const size = o.boss ? N.bossSize : N.size;
    const hit = o.boss ? N.bossHit : N.hit;
    super(scene, {
      ...o,
      hit: { x: o.cx - hit / 2, y: o.cy - hit / 2, w: hit, h: hit },
      radius: 24,
    });
    this.status = o.status;
    const st = N.status[o.status];
    const fill = (
      o.boss && o.status !== 'cleared' && o.status !== 'skipped' ? 'ink-soft' : st.fill
    ) as ColorToken;
    const shade = (
      fill === 'disabled'
        ? 'disabled-shade'
        : fill === 'action'
          ? 'action-shade'
          : fill === 'secondary'
            ? 'secondary-shade'
            : 'ink'
    ) as ColorToken;
    this.ring = scene.add.graphics();
    if (o.status === 'next') {
      this.ring.lineStyle(3, color.ink, 1).strokeCircle(o.cx, o.cy, size / 2 + 12);
      this.ring.lineStyle(6, color.panel, 1).strokeCircle(o.cx, o.cy, size / 2 + 8);
    }
    this.add(this.ring);
    this.box = new JellyBox(
      scene,
      { x: o.cx - size / 2, y: o.cy - size / 2, w: size, h: size },
      { fill, shade, radius: 24, shadowY: o.boss ? 6 : 4 },
    );
    this.add(this.box);
    const face = this.box.face;
    if (o.status === 'locked' && o.number !== null) {
      face.add(
        image(scene, 0, -4, 'ui.icon.lock').setDisplaySize(28, 28).setTint(color['ink-soft']),
      );
    } else {
      const text = o.number === null ? '?' : String(o.number);
      const onTint =
        o.status === 'cleared'
          ? color['meaning-white']
          : fill === 'ink-soft'
            ? color.panel
            : color.ink;
      const num = new BitmapLabel(scene, 0, -4, text, 'label', onTint);
      num.setTextOrigin(0.5, 0.5);
      face.add(num);
    }
    if (o.boss) {
      face.add(
        image(scene, 0, -size / 2 - 6, 'ui.icon.crown')
          .setDisplaySize(36, 36)
          .setTint(color.secondary),
      );
    }
    if (o.rest) {
      face.add(
        image(scene, -size / 2 + 16, -size / 2 + 16, 'ui.icon.hammock')
          .setDisplaySize(28, 28)
          .setTint(color.info),
      );
    }
    if (o.status === 'skipped') {
      const note = image(scene, size / 2 - 4, -size / 2 + 4, 'ui.icon.sticky-note')
        .setDisplaySize(28, 28)
        .setAngle(10);
      face.add(note);
      if (o.thwap) {
        // A slap onto the node: big and see-through to its place. Reduced motion: a short fade.
        const s = note.scaleX;
        const reduced = reducedMotion();
        note.setAlpha(0);
        if (!reduced) note.setScale(s * 2.2);
        scene.tweens.add({
          targets: note,
          alpha: 1,
          scaleX: s,
          scaleY: s,
          duration: motionMs(tokens.motion.release.ms + 60),
          ease: motionEase(tokens.motion.release.ease),
        });
      }
    }
    if (o.status === 'cleared') {
      const n = acornCount(o.goals);
      for (let i = 0; i < 3; i++) {
        const kind = n === 3 ? 'gold' : i < n ? 'filled' : 'empty';
        this.add(
          image(
            scene,
            o.cx + (i - 1) * 22,
            o.cy + size / 2 + 14,
            `ui.acorn.${kind}`,
          ).setDisplaySize(20, 20),
        );
      }
    }
  }

  protected applyEnabled(): void {}
}
