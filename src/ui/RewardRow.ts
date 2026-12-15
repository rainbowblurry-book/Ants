/**
 * The reward row of the Results card (DR-140, DR-141): row rect 164,296,632x72, icon slot
 * 172,304,56x56, title (Lilita 28) and subtitle (Nunito 22) at x 240, action chip 628,304,160x56.
 *
 * One row component with a skin per reward kind. The queue plays at most 2 rewards in order
 * (weapon, trinket or dance, sticker, nickname), 150 ms apart; each lasts its DR-071 time (200 ms
 * in and 200 ms out included, +600 ms with the gold shimmer). A tap on the row, or Back, settles
 * everything at once: icon 40 plus "{name} added". The reward is saved before this plays
 * (DR-140), so a skip never loses it.
 *
 * Trinket: the icon pops in the row, holds 400 ms, flies on a 450 ms arc to the hero ant's
 * trinket anchor, squashes 120 ms. The anchor here is a STAND-IN spot beside the hero's cap (real
 * per-frame anchors come with the ant art, DR-162). Reduced motion: a 150 ms crossfade.
 * Gold (J42): the item recolours to gold, DR-105 twinkle dots pop, and a "Gold!" pill shows beside
 * the title. No sweep band, no white glints.
 *
 * Fit: the action chip is as wide as its label needs (160 to 232, DR-087 at en-XA), and the text
 * column ends 12 px before it. Icons that are images keep the display size they were given: every
 * scale tween is relative to that base scale.
 */
import type * as Phaser from 'phaser';
import {
  DANCES,
  GOLD_EXTRA_MS,
  type Grant,
  pageOfReward,
  plainId,
  popupMs,
  TRINKETS,
  WEAPON_REWARDS,
} from '../game/rewards';
import { t } from '../i18n';
import { image } from './assets';
import { Button } from './components';
import { roleFloor } from './fitText';
import type { FocusManager } from './focus';
import { motionMs, reducedMotion } from './motion';
import type { Nav } from './nav';
import { danceIcon, stickerArt, trinketIcon } from './standins';
import { BitmapLabel, bodyFit } from './text';
import { color, cssColor, tokens } from './theme';

export const ROW = { x: 164, y: 296, w: 632, h: 72 };
const ICON_C = { x: 200, y: 332 };
/** The action chip: right edge 788, y 304, h 56; width from its label (DR-141's 160 is the least). */
const CHIP = { right: 788, y: 304, h: 56, minW: 160, maxW: 232 };
const TEXT_X = 240;
const GAP_MS = 150;
const HOLD_MS = 400;
const FLY_MS = 450;

/**
 * A NEW / "Gold!" pill (UI.md §2 NEW pill): `action` fill with ink text (DR-080, J29: never white
 * on `action`), caption 18, a full pill radius, outline 2 under 40 px, tilted -8°. As wide as its
 * text needs (at least 44), so a longer locale never spills out.
 */
export function actionPill(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  tilt = -8,
): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const lbl = bodyFit(scene, 0, 0, text, 'caption', cssColor.ink, 160);
  const w = Math.max(44, Math.ceil(lbl.width) + 16);
  const h = 26;
  const g = scene.add.graphics();
  g.fillStyle(color.action, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  g.lineStyle(2, color.ink, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  lbl.setPosition(-lbl.width / 2, -lbl.height / 2);
  c.add([g, lbl]);
  // The pill's own size (its `width`), for laying out what sits beside it.
  c.setSize(w, h);
  c.setAngle(tilt);
  return c;
}

/** The chip's width: its label at the label floor plus the button padding, 160 to 232. */
function chipWidth(scene: Phaser.Scene, label: string): number {
  const probe = new BitmapLabel(scene, 0, 0, label, 'label', color.ink);
  const need = Math.ceil(probe.measure(label, roleFloor('label'))) + 2 * tokens.space['6'];
  probe.destroy();
  return Math.max(CHIP.minW, Math.min(CHIP.maxW, need));
}

function chipRect(
  scene: Phaser.Scene,
  label: string,
): { x: number; y: number; w: number; h: number } {
  const w = chipWidth(scene, label);
  return { x: CHIP.right - w, y: CHIP.y, w, h: CHIP.h };
}

/** Scales an icon relative to the display size it was given (an Image's base is not 1). */
function baseScale(obj: { scaleX: number; scaleY: number }): { x: number; y: number } {
  return { x: obj.scaleX, y: obj.scaleY };
}

/** The words of a reward: its name and the line under it. */
export function rewardWords(g: Grant): {
  title: string;
  sub: string;
  chip: 'pick' | 'album' | null;
} {
  const id = plainId(g.id);
  if (g.kind === 'weapon') {
    const w = WEAPON_REWARDS[id as keyof typeof WEAPON_REWARDS];
    return { title: t(`weapon.${w}`), sub: t('rewards.kit'), chip: null };
  }
  if (g.kind === 'trinket') {
    const d = TRINKETS.find((x) => x.id === id);
    return { title: d ? t(d.name) : id, sub: t('rewards.newTrinket'), chip: null };
  }
  if (g.kind === 'dance') {
    const d = DANCES.find((x) => x.id === id);
    return { title: d ? t(d.name) : id, sub: t('rewards.newDance'), chip: null };
  }
  if (g.kind === 'sticker') {
    if (id === 'sticker.brave-scout')
      return { title: t('sticker.braveScout'), sub: t('rewards.stickerSub'), chip: 'album' };
    return {
      title: t('rewards.stickerPage', { n: pageOfReward(id) }),
      sub: t('rewards.stickerSub'),
      chip: 'album',
    };
  }
  return { title: t('rewards.nicknames'), sub: t('rewards.nicknamesSub'), chip: 'pick' };
}

export type RewardState = 'none' | 'playing' | 'settled';

export interface RewardRowOptions {
  level: number;
  grants: Grant[];
  focus: FocusManager;
  nav: Nav | null;
  /** The hero ant's trinket anchor (stand-in) a trinket flies to. */
  anchor: { x: number; y: number };
  /** The flight ended: the hero may show the item now. */
  onLanded: (g: Grant) => void;
  onPick: () => void;
  onAlbum: (page: number) => void;
  /** The row's state changed (for the test hook). */
  onState: (s: RewardState, index: number) => void;
}

export class RewardRow {
  private i = -1;
  private state: RewardState = 'none';
  private parts: Phaser.GameObjects.GameObject[] = [];
  private settledParts: Phaser.GameObjects.GameObject[] = [];
  private timer: Phaser.Time.TimerEvent | null = null;
  private held = false;
  private zone: Phaser.GameObjects.Zone;
  private chip: Button | null = null;
  private layerOn = false;
  /** The icon of the reward that is playing (it is swapped for the gold one, and it is the one that flies). */
  private iconObj: Phaser.GameObjects.Container | Phaser.GameObjects.Image | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly o: RewardRowOptions,
  ) {
    this.zone = scene.add.zone(ROW.x, ROW.y, ROW.w, ROW.h).setOrigin(0, 0).setInteractive();
    // Tap the row to settle it (DR-141). Phaser gives a press to one object only, and this zone is
    // older than the chip on top of it, so a press on the chip comes here: hand it to the chip.
    this.zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const c = this.chip;
      if (c) {
        const h = c.hitRect;
        const x = p.worldX;
        const y = p.worldY;
        if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
          c.activate();
          return;
        }
      }
      this.settle();
    });
    scene.events.once('shutdown', () => this.dispose());
  }

  get running(): boolean {
    return this.state === 'playing';
  }

  /** Begins the queue (Results calls it at 1500 ms). */
  start(): void {
    if (this.state !== 'none' || this.o.grants.length === 0) return;
    this.state = 'playing';
    this.o.nav?.pushLayer('reward', () => this.settle());
    this.layerOn = true;
    this.next();
  }

  private clear(list: Phaser.GameObjects.GameObject[]): void {
    for (const p of list) {
      this.scene.tweens.killTweensOf(p);
      p.destroy();
    }
    list.length = 0;
    this.iconObj = null;
  }

  private next(): void {
    this.clear(this.parts);
    this.chip?.destroy();
    this.chip = null;
    this.i += 1;
    const g = this.o.grants[this.i];
    if (!g) {
      this.finish();
      return;
    }
    this.o.onState('playing', this.i);
    this.play(g);
  }

  private play(g: Grant): void {
    const s = this.scene;
    const w = rewardWords(g);
    const keep = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
      this.parts.push(obj);
      return obj;
    };
    const chipLabel = w.chip === 'pick' ? t('rewards.pick') : t('rewards.seeAlbum');
    const chip = w.chip ? chipRect(s, chipLabel) : null;
    const textMax = (chip ? chip.x - 12 : ROW.x + ROW.w - 12) - TEXT_X;
    // "Gold!" sits beside the title (J42), so the subtitle keeps the whole column.
    const pill = g.gold ? keep(actionPill(s, 0, 322, t('rewards.gold'))) : null;
    const pillRoom = pill ? pill.width + 12 : 0;
    const title = keep(new BitmapLabel(s, TEXT_X, 308, w.title, 'label', color.ink));
    title.setTextOrigin(0, 0);
    title.fitTo(w.title, textMax - pillRoom);
    pill?.setX(TEXT_X + title.fill.width + 8 + pill.width / 2);
    keep(bodyFit(s, TEXT_X, 338, w.sub, 'body', cssColor.ink, textMax));
    const icon = this.iconFor(g, 56);
    icon.setPosition(ICON_C.x, ICON_C.y);
    keep(icon);
    this.iconObj = icon;
    const reduced = reducedMotion();
    // Pop in, relative to the size the icon was given (an Image's base scale is not 1).
    if (!reduced) {
      const base = baseScale(icon);
      icon.setScale(base.x * 0.2, base.y * 0.2);
      s.tweens.add({
        targets: icon,
        scaleX: base.x,
        scaleY: base.y,
        duration: motionMs(200),
        ease: 'Back.easeOut',
      });
    }
    if (g.gold) this.goldBeat(g);
    if (g.kind === 'trinket') this.fly(g, g.gold ? GOLD_EXTRA_MS : 0);
    if (w.chip && chip) {
      this.chip = new Button(s, {
        id: w.chip === 'pick' ? 'reward-pick' : 'reward-album',
        rect: chip,
        label: chipLabel,
        variant: 'primary',
        focus: this.o.focus,
        onActivate: () => {
          if (w.chip === 'pick') {
            // Tapping it cancels the auto-close; the picker settles the row when it closes (DR-141).
            this.held = true;
            this.timer?.remove();
            this.o.onPick();
          } else this.o.onAlbum(pageOfReward(g.id));
        },
      });
      this.chip.setDepth(5);
    }
    this.timer = s.time.delayedCall(popupMs(this.o.level, g), () => {
      if (this.held) return;
      this.gapThenNext();
    });
  }

  /** The reward is over: the row clears, and the next one starts 150 ms later (DR-141). */
  private gapThenNext(): void {
    this.clear(this.parts);
    this.chip?.destroy();
    this.chip = null;
    if (this.i + 1 >= this.o.grants.length) {
      this.next();
      return;
    }
    this.timer = this.scene.time.delayedCall(GAP_MS, () => this.next());
  }

  /** The picker closed: the nickname row is settled. */
  pickerClosed(): void {
    this.held = false;
    if (this.state === 'playing') this.gapThenNext();
  }

  private iconFor(g: Grant, size: number): Phaser.GameObjects.Container | Phaser.GameObjects.Image {
    const s = this.scene;
    const id = plainId(g.id);
    if (g.kind === 'weapon') {
      const w = WEAPON_REWARDS[id as keyof typeof WEAPON_REWARDS];
      return image(s, 0, 0, `weapon.icon.${w}`).setDisplaySize(size, size);
    }
    if (g.kind === 'trinket') return trinketIcon(s, id, size);
    if (g.kind === 'dance') return danceIcon(s, id, size);
    if (g.kind === 'sticker') return stickerArt(s, 0, size);
    return image(s, 0, 0, 'ant.face.cocky').setDisplaySize(size, size);
  }

  /** The item squashes and recolours to gold; 4 round twinkle dots pop (J42). The pill is in `play`. */
  private goldBeat(g: Grant): void {
    const s = this.scene;
    const reduced = reducedMotion();
    s.time.delayedCall(reduced ? 0 : 200, () => {
      const old = this.iconObj;
      if (!old?.scene || g.kind === 'weapon' || g.kind === 'dance' || g.kind === 'nickname') return;
      const gold =
        g.kind === 'trinket'
          ? trinketIcon(s, `gold.${plainId(g.id)}`, 56)
          : stickerArt(s, 0, 56, true);
      gold.setPosition(old.x, old.y);
      this.parts.push(gold);
      this.parts.splice(this.parts.indexOf(old), 1);
      s.tweens.killTweensOf(old);
      old.destroy();
      this.iconObj = gold;
      if (!reduced) {
        const base = baseScale(gold);
        s.tweens.add({
          targets: gold,
          scaleX: base.x * 1.2,
          scaleY: base.y * 0.8,
          yoyo: true,
          duration: motionMs(120),
        });
      }
    });
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.6;
      const dot = image(
        s,
        ICON_C.x + Math.cos(a) * 36,
        ICON_C.y + Math.sin(a) * 30,
        'ui.acorn.twinkle',
      ).setDisplaySize(12, 12);
      this.parts.push(dot);
      if (!reduced) {
        const base = baseScale(dot);
        dot.setScale(0);
        s.tweens.add({
          targets: dot,
          scaleX: base.x,
          scaleY: base.y,
          yoyo: true,
          duration: motionMs(250),
          delay: 250 + k * 80,
          ease: 'Back.easeOut',
        });
      }
    }
  }

  /** Hold 400 ms, then fly on a 450 ms arc to the hero's anchor, squash 120 ms. */
  private fly(g: Grant, extra: number): void {
    const s = this.scene;
    if (reducedMotion()) {
      s.time.delayedCall(150 + extra, () => {
        const ic = this.iconObj;
        if (!ic?.scene) return;
        this.o.onLanded(g);
        s.tweens.add({ targets: ic, alpha: 0, duration: 150 });
      });
      return;
    }
    s.time.delayedCall(200 + HOLD_MS + extra, () => {
      const ic = this.iconObj;
      if (!ic?.scene) return;
      s.tweens.add({
        targets: ic,
        x: this.o.anchor.x,
        duration: motionMs(FLY_MS),
        ease: 'Sine.easeOut',
      });
      s.tweens.add({
        targets: ic,
        y: this.o.anchor.y,
        duration: motionMs(FLY_MS),
        ease: 'Quad.easeIn',
        onComplete: () => {
          if (!ic.scene) return;
          this.o.onLanded(g);
          const base = baseScale(ic);
          s.tweens.add({
            targets: ic,
            scaleX: base.x * 1.25,
            scaleY: base.y * 0.75,
            yoyo: true,
            duration: motionMs(120),
            onComplete: () => {
              if (ic.scene) ic.setVisible(false);
            },
          });
        },
      });
    });
  }

  /** A tap or Back: every reward is shown settled at once (icon 40 plus "{name} added"). */
  settle(): void {
    if (this.state !== 'playing') return;
    this.timer?.remove();
    this.held = false;
    // A trinket that was still on its way lands now.
    for (let k = Math.max(0, this.i); k < this.o.grants.length; k++) {
      const g = this.o.grants[k] as Grant;
      if (g.kind === 'trinket') this.o.onLanded(g);
    }
    this.finish();
  }

  private finish(): void {
    this.clear(this.parts);
    this.chip?.destroy();
    this.chip = null;
    this.state = 'settled';
    // Settled: the row no longer takes taps, so nothing sits over the settled chip (CP1 CI find).
    this.zone.disableInteractive();
    if (this.layerOn) {
      this.o.nav?.removeLayer('reward');
      this.layerOn = false;
    }
    const s = this.scene;
    const n = this.o.grants.length;
    // "Pick names" and "See in album" stay available after the pop-up (DR-141, DR-160).
    const chipGrant = this.o.grants.find((g) => rewardWords(g).chip !== null);
    const kind = chipGrant ? rewardWords(chipGrant).chip : null;
    const chipLabel = kind === 'pick' ? t('rewards.pick') : t('rewards.seeAlbum');
    const chip = chipGrant ? chipRect(s, chipLabel) : null;
    const right = chip ? chip.x - 12 : ROW.x + ROW.w - 12;
    this.o.grants.forEach((g, k) => {
      const w = rewardWords(g);
      const text = t('rewards.added', { name: w.title });
      if (n === 1) {
        const ic = this.iconFor(g, 40);
        ic.setPosition(192, ROW.y + ROW.h / 2);
        this.settledParts.push(ic);
        const lb = new BitmapLabel(s, 224, ROW.y + ROW.h / 2, text, 'label', color.ink);
        lb.setTextOrigin(0, 0.5);
        lb.fitTo(text, right - 224);
        this.settledParts.push(lb);
      } else {
        const y = ROW.y + 18 + k * 36;
        const ic = this.iconFor(g, 28);
        ic.setPosition(190, y + 4);
        this.settledParts.push(ic);
        this.settledParts.push(bodyFit(s, 216, y - 8, text, 'body', cssColor.ink, right - 216));
      }
    });
    if (chipGrant && chip) {
      this.chip = new Button(s, {
        id: kind === 'pick' ? 'reward-pick' : 'reward-album',
        rect: chip,
        label: chipLabel,
        variant: 'primary',
        focus: this.o.focus,
        onActivate: () =>
          kind === 'pick' ? this.o.onPick() : this.o.onAlbum(pageOfReward(chipGrant.id)),
      });
      this.chip.setDepth(5);
    }
    this.o.onState('settled', n);
  }

  private dispose(): void {
    this.timer?.remove();
    if (this.layerOn) this.o.nav?.removeLayer('reward');
    this.layerOn = false;
  }
}
