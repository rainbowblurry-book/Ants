/**
 * Comic viewer (UI.md §4.4, DR-110 to DR-112): one panel per screen, tap to advance.
 *
 * Advance: a tap outside the buttons, Space, Enter, Right, or Next. Back: Left, Backspace, a swipe
 * right of 48 px or more. The arrows never move the focus (PagerFocus): only Tab reaches Skip and
 * Next, and then Enter and Space press the focused button instead of advancing. Skip: the Skip button, Esc (the back rule, DR-090) or S. 250 ms
 * cooldown between advances; the first input while the text reveals completes it, the next
 * advances. The caption types out at 40 chars/s (cap 1.6 s), the bubble pops 150 ms after it.
 * Reduced motion: a 150 ms crossfade and no reveal. No auto-advance. After 6 s idle Next pulses.
 * Exit: a first play marks the biome seen and goes on to Battle (`level`); a replay goes back to
 * the map. Skipping a first play also marks it seen.
 *
 * The panel art is the approved ants over vector scenes (src/ui/comicArt.ts, OVR-054), drawn
 * straight into the frame: no texture of its own to load. Not built: pop words (Biome 1 has
 * none), the epilogue mode and the spinner state (nothing loads).
 */
import * as Phaser from 'phaser';
import {
  BUBBLE_DELAY_MS,
  COOLDOWN_MS,
  type ComicBubble,
  type ComicDef,
  type ComicPanel,
  comicDef,
  markComicSeen,
  revealMs,
  stepPanel,
} from '../game/comic';
import { type ComicData, SCENE } from '../game/flow';
import { t } from '../i18n';
import { drawComicArt } from '../ui/comicArt';
import type { Button } from '../ui/components';
import { roleSize } from '../ui/fitText';
import { MenuScene } from '../ui/menu';
import { motionMs, reducedMotion } from '../ui/motion';
import type { BackSource, NavAction, SceneKey } from '../ui/nav';
import { PagerFocus } from '../ui/pagerFocus';
import { BitmapLabel, bakeOf, bodyText } from '../ui/text';
import { type ColorToken, color, cssColor } from '../ui/theme';

export const COMIC_KEY = 'comic';

const FRAME = { x: 40, y: 28, w: 880, h: 420 };
const INNER = { x: 46, y: 34, w: 868, h: 408 };
const TEXT_SAFE = { x: 70, y: 58, w: 820, h: 360 };
const SWIPE_PX = 48;
const IDLE_MS = 6000;

type Phase = 'in' | 'caption' | 'bubble' | 'done';

export class Comic extends MenuScene {
  protected readonly navKey: SceneKey = 'comic';
  protected readonly bg: ColorToken = 'ink-soft';
  private dataIn: ComicData = { biome: 1, mode: 'first' };
  private def: ComicDef | null = null;
  private index = 0;
  private phase: Phase = 'done';
  private phaseMs = 0;
  private lockUntil = 0;
  private idleMs = 0;
  private art!: Phaser.GameObjects.Container;
  private maskG: Phaser.GameObjects.Graphics | null = null;
  private textLayer: Phaser.GameObjects.Container | null = null;
  private caption: {
    label: Phaser.GameObjects.BitmapText;
    full: string;
    box: Phaser.GameObjects.Container;
  } | null = null;
  private bubble: Phaser.GameObjects.Container | null = null;
  private dots!: Phaser.GameObjects.Graphics;
  private next!: Button;
  private swipeFrom: number | null = null;
  private pulse: Phaser.Tweens.Tween | null = null;
  private done = false;

  constructor() {
    super(COMIC_KEY);
  }

  override init(data?: unknown): void {
    super.init(data);
    this.focus = new PagerFocus();
  }

  protected build(data: unknown): void {
    this.dataIn = (data as ComicData | undefined) ?? { biome: 1, mode: 'first' };
    this.def = comicDef(this.dataIn.biome);
    this.index = 0;
    this.phase = 'done';
    this.phaseMs = 0;
    this.lockUntil = 0;
    this.idleMs = 0;
    this.textLayer = null;
    this.caption = null;
    this.bubble = null;
    this.pulse = null;
    this.done = false;
    this.swipeFrom = null;
    this.host.arrive('comic', 'set');
    if (!this.def) {
      // No panels for this biome yet: nothing to show, so carry on.
      this.leave('skip', 'ui');
      return;
    }
    this.backdrop();
    this.frame();
    this.buttons();
    this.dots = this.add.graphics();
    this.bindInput();
    this.facts.mode = this.dataIn.mode;
    this.facts.count = this.def.panels.length;
    this.showPanel(0, 1);
  }

  // ------------------------------------------------------------------ layout

  /** The plum-700 backdrop with three soft plum-900 circles (DR-111). */
  private backdrop(): void {
    const g = this.add.graphics();
    g.fillStyle(color.ink, 0.5);
    g.fillCircle(90, 80, 150).fillCircle(880, 470, 190).fillCircle(760, 20, 90);
  }

  private frame(): void {
    const f = FRAME;
    // Hard shadow y+8, ink outline 6 (the frame exception to outline 4), then the art rect.
    const g = this.add.graphics();
    g.fillStyle(color.ink, 1).fillRoundedRect(f.x, f.y + 8, f.w, f.h, 24);
    g.fillRoundedRect(f.x, f.y, f.w, f.h, 24);
    g.fillStyle(color.info, 1).fillRoundedRect(INNER.x, INNER.y, INNER.w, INNER.h, 18);
    this.art = this.add.container(INNER.x, INNER.y);
    this.maskG = this.make.graphics({}, false);
    this.maskG
      .fillStyle(color['meaning-white'], 1)
      .fillRoundedRect(INNER.x, INNER.y, INNER.w, INNER.h, 18);
    this.art.setMask(this.maskG.createGeometryMask());
    this.events.once('shutdown', () => {
      this.art.clearMask(true);
      this.maskG = null;
    });
    this.textLayer = this.add.container(0, 0);
  }

  private buttons(): void {
    const replay = this.dataIn.mode === 'replay';
    this.button(
      'skip',
      { x: 40, y: 460, w: 128, h: 64 },
      replay ? t('comic.close') : t('comic.skip'),
      'secondary',
      () => this.leave('skip', 'ui'),
    );
    this.next = this.button(
      'next',
      { x: 744, y: 460, w: 176, h: 64 },
      t('comic.next'),
      'primary',
      () => this.advance(),
    );
  }

  private setNextLabel(last: boolean): void {
    const replay = this.dataIn.mode === 'replay';
    const text = last ? (replay ? t('comic.done') : t('comic.letsGo')) : t('comic.next');
    this.next.label.fitTo(text, 176 - 24);
  }

  private drawDots(): void {
    const n = this.def?.panels.length ?? 0;
    this.dots.clear();
    if (n <= 1) return;
    // Done and upcoming: 18 px discs; the current one is a 34x18 raspberry pill; gap 10.
    const widths = Array.from({ length: n }, (_, i) => (i === this.index ? 34 : 18));
    const total = widths.reduce((a, b) => a + b, 0) + (n - 1) * 10;
    let x = 480 - total / 2;
    widths.forEach((w, i) => {
      const cur = i === this.index;
      this.dots.fillStyle(cur ? color.action : color.panel, 1);
      this.dots.lineStyle(3, color.ink, 1);
      if (cur) {
        this.dots.fillRoundedRect(x, 483, w, 18, 9).strokeRoundedRect(x, 483, w, 18, 9);
      } else {
        this.dots.fillCircle(x + 9, 492, 9).strokeCircle(x + 9, 492, 9);
      }
      x += w + 10;
    });
  }

  // ------------------------------------------------------------------ panels

  /** Shows panel `i`; `dir` is the way the art slides in from (1: forward, -1: back). */
  private showPanel(i: number, dir: 1 | -1): void {
    const def = this.def as ComicDef;
    const panel = def.panels[i] as ComicPanel;
    this.index = i;
    this.art.removeAll(true);
    this.textLayer?.removeAll(true);
    this.caption = null;
    this.bubble = null;
    drawComicArt(this, this.art, panel.scene);
    this.drawDots();
    this.setNextLabel(i === def.panels.length - 1);
    this.facts.panel = i;
    this.facts.last = i === def.panels.length - 1;
    this.buildText(panel);
    this.lockUntil = this.time.now + COOLDOWN_MS;
    this.idleMs = 0;
    this.stopPulse();
    const reduced = reducedMotion();
    this.tweens.killTweensOf(this.art);
    if (reduced) {
      // A 150 ms crossfade, and the text is there at once (no reveal).
      this.art.setAlpha(0).setX(INNER.x);
      this.tweens.add({ targets: this.art, alpha: 1, duration: 150 });
      this.finishText();
      this.phase = 'done';
    } else {
      this.art.setAlpha(1).setX(INNER.x + 880 * dir);
      this.textLayer?.setAlpha(0);
      this.tweens.add({
        targets: this.art,
        x: INNER.x,
        duration: motionMs(300),
        ease: 'Cubic.easeOut',
        onComplete: () => {
          this.textLayer?.setAlpha(1);
          this.phase = 'caption';
          this.phaseMs = 0;
        },
      });
      this.phase = 'in';
      this.phaseMs = 0;
      this.setCaptionChars(0);
    }
    this.facts.textDone = this.phase === 'done';
    // The cooldown has just started: report it now, not at the next frame's update.
    this.facts.canAdvance = false;
  }

  /** A greedy word wrap that keeps the line breaks fixed, so the reveal never re-wraps. */
  private wrap(text: string, probe: Phaser.GameObjects.BitmapText, maxW: number): string {
    const words = text.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const cand = cur ? `${cur} ${w}` : w;
      probe.setText(cand);
      if (probe.width > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else cur = cand;
    }
    if (cur) lines.push(cur);
    return lines.join('\n');
  }

  private buildText(panel: ComicPanel): void {
    const layer = this.textLayer as Phaser.GameObjects.Container;
    if (panel.caption) this.buildCaption(layer, panel, panel.caption);
    if (panel.bubble) this.buildBubble(layer, panel.bubble);
  }

  private buildCaption(
    layer: Phaser.GameObjects.Container,
    panel: ComicPanel,
    caption: NonNullable<ComicPanel['caption']>,
  ): void {
    // Caption (DR-112): butter-100, outline 4, radius 16, padding 12x18, max width 560, tilt -1.5 deg.
    const mainSize = roleSize('label');
    const kickSize = 22;
    const bake = bakeOf('label');
    const probe = this.add.bitmapText(0, 0, bake, '', mainSize).setVisible(false);
    const text = this.wrap(t(caption), probe, 560 - 36);
    probe.setText(text);
    const textW = probe.width;
    const textH = probe.height;
    probe.destroy();
    const kicker =
      this.index === 0
        ? t('comic.kicker', {
            n: this.dataIn.biome,
            biome: t(`biome.${this.dataIn.biome}` as 'biome.1'),
          })
        : '';
    const kickH = kicker ? kickSize + 6 : 0;
    let w = Math.min(560, Math.max(textW, kicker ? kickSize * kicker.length * 0.5 : 0) + 36);
    w = Math.max(w, 120);
    const h = Math.min(148, 24 + kickH + textH);
    const right = panel.captionSide === 'right';
    const cx = right ? TEXT_SAFE.x + TEXT_SAFE.w - w / 2 : TEXT_SAFE.x + w / 2;
    const cy = 418 - h / 2;
    const box = this.add.container(cx, cy);
    const gr = this.add.graphics();
    gr.fillStyle(color.ink, 1).fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 16);
    gr.fillStyle(color.panel, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 16);
    gr.lineStyle(4, color.ink, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 16);
    box.add(gr);
    let y = -h / 2 + 12;
    if (kicker) {
      const k = new BitmapLabel(this, -w / 2 + 18, y, kicker, 'label', color.danger);
      k.setTextOrigin(0, 0);
      k.setFontSize(kickSize);
      box.add(k);
      y += kickH;
    }
    const main = this.add
      .bitmapText(-w / 2 + 18, y, bake, text, mainSize)
      .setTint(color.ink)
      .setLetterSpacing(0);
    box.add(main);
    box.setRotation(Phaser.Math.DegToRad(right ? -1.5 : 1.5));
    layer.add(box);
    this.caption = { label: main, full: text, box };
  }

  /** Bubble (DR-112): white, outline 4, radius 24, width 96..280, tail 28x30 to the speaker. */
  private buildBubble(layer: Phaser.GameObjects.Container, b: ComicBubble): void {
    const body = bodyText(this, 0, 0, t(b.text), 'body', cssColor.ink, 280 - 36);
    const bw = Math.max(96, Math.min(280, body.width + 36));
    const bh = body.height + 24;
    const bx = Math.max(TEXT_SAFE.x, Math.min(TEXT_SAFE.x + TEXT_SAFE.w - bw, b.tipX - bw / 2));
    const by = Math.max(TEXT_SAFE.y, b.tipY - 30 - bh);
    const c = this.add.container(0, 0);
    const bg = this.add.graphics();
    const tailX = Math.max(bx + 24 + 14, Math.min(bx + bw - 24 - 14, b.tipX));
    bg.fillStyle(color['meaning-white'], 1).lineStyle(4, color.ink, 1);
    bg.fillRoundedRect(bx, by, bw, bh, 24).strokeRoundedRect(bx, by, bw, bh, 24);
    // The tail opens the bubble's lower edge, then gets its own two sides.
    bg.fillTriangle(tailX - 14, by + bh - 3, tailX + 14, by + bh - 3, b.tipX, b.tipY);
    bg.lineBetween(tailX - 14, by + bh, b.tipX, b.tipY);
    bg.lineBetween(tailX + 14, by + bh, b.tipX, b.tipY);
    bg.fillStyle(color.ink, 1).fillCircle(b.tipX, b.tipY, 2);
    body.setPosition(bx + 18, by + 12);
    c.add([bg, body]);
    c.setPosition(0, 0);
    layer.add(c);
    this.bubble = c;
    this.bubble.setVisible(false);
  }

  private setCaptionChars(n: number): void {
    const cap = this.caption;
    if (!cap) return;
    cap.label.setText(cap.full.slice(0, n));
  }

  /** Everything shown at once. */
  private finishText(): void {
    const cap = this.caption;
    if (cap) cap.label.setText(cap.full);
    if (this.bubble) {
      this.bubble.setVisible(true).setScale(1);
    }
  }

  // ------------------------------------------------------------------- input

  private bindInput(): void {
    const key = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'ArrowRight') this.advance();
      else if (e.key === ' ' || e.key === 'Enter') {
        // A button that Tab focused takes Space and Enter itself; the arrows never focus one.
        if (!this.focus.current) this.advance();
      } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') this.back();
      else if (e.key === 's' || e.key === 'S') this.leave('skip', 'ui');
    };
    window.addEventListener('keydown', key);
    this.events.once('shutdown', () => window.removeEventListener('keydown', key));
    // Tap anywhere outside the buttons advances; a swipe right of 48 px goes back.
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: unknown[]) => {
      this.idleMs = 0;
      this.swipeFrom = over.length === 0 ? p.x : null;
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const from = this.swipeFrom;
      this.swipeFrom = null;
      if (from === null) return;
      const dx = (p.x - from) / this.cameras.main.zoom;
      if (dx >= SWIPE_PX) this.back();
      else if (Math.abs(dx) < SWIPE_PX) this.advance();
    });
  }

  /** Completes the text, or steps forward when the text is complete (250 ms cooldown). */
  private advance(): void {
    if (this.done || !this.def) return;
    this.idleMs = 0;
    this.stopPulse();
    if (this.phase !== 'done') {
      this.completeText();
      return;
    }
    if (this.time.now < this.lockUntil) return;
    const n = stepPanel(this.index, this.def.panels.length, 1);
    if (n === null) {
      this.leave('finish', 'ui');
      return;
    }
    this.showPanel(n, 1);
  }

  private back(): void {
    if (this.done || !this.def || this.index === 0) return;
    this.idleMs = 0;
    const n = stepPanel(this.index, this.def.panels.length, -1);
    if (n !== null) this.showPanel(n, -1);
  }

  private completeText(): void {
    this.tweens.killTweensOf(this.art);
    this.art.setX(INNER.x).setAlpha(1);
    this.textLayer?.setAlpha(1);
    this.finishText();
    this.phase = 'done';
    this.facts.textDone = true;
  }

  /** Leaves the comic: a first play (or its skip) marks the biome seen and goes on to the Battle. */
  private leave(why: 'skip' | 'finish', source: BackSource): void {
    if (this.done) return;
    this.done = true;
    this.facts.left = why;
    const level = this.dataIn.level;
    if (this.dataIn.mode === 'first') {
      this.svc.update((s) => markComicSeen(s.comicsSeen, this.dataIn.biome));
      if (level !== undefined) {
        // A browser back already took its history entry, so the Battle is a step forward again.
        const weapon = this.dataIn.weapon;
        this.goTo(
          SCENE.battle,
          { kind: 'campaign', level, ...(weapon ? { weapon } : {}) },
          source === 'browser' ? 'forward' : 'replace',
        );
        return;
      }
    }
    this.goBackTo(SCENE.levelSelect, 1, source);
  }

  protected override onBack(action: NavAction, source: BackSource): void {
    if (action.kind === 'skipComic') this.leave('skip', source);
  }

  // ------------------------------------------------------------------- update

  override update(_time: number, delta: number): void {
    if (this.done || !this.def) return;
    this.phaseMs += delta;
    const cap = this.caption;
    if (this.phase === 'caption' && cap) {
      const ms = revealMs(cap.full.length);
      this.setCaptionChars(
        Math.min(cap.full.length, Math.floor((this.phaseMs / ms) * cap.full.length)),
      );
      if (this.phaseMs >= ms) {
        this.setCaptionChars(cap.full.length);
        this.phase = this.bubble ? 'bubble' : 'done';
        this.phaseMs = 0;
      }
    } else if (this.phase === 'caption') {
      // A panel with a bubble only (Biome 4, panel 3).
      this.phase = this.bubble ? 'bubble' : 'done';
      this.phaseMs = 0;
    } else if (this.phase === 'bubble' && this.bubble && this.phaseMs >= BUBBLE_DELAY_MS) {
      const b = this.bubble;
      b.setVisible(true).setScale(0.8);
      this.tweens.add({ targets: b, scale: 1, duration: 120 });
      this.phase = 'done';
    }
    this.facts.textDone = this.phase === 'done';
    this.facts.canAdvance = this.phase === 'done' && this.time.now >= this.lockUntil;
    if (this.phase === 'done') {
      this.idleMs += delta;
      if (this.idleMs >= IDLE_MS && !this.pulse && !reducedMotion()) {
        this.pulse = this.tweens.add({
          targets: this.next.face,
          scale: 1.06,
          duration: 600,
          yoyo: true,
          repeat: -1,
        });
      }
    }
  }

  private stopPulse(): void {
    if (!this.pulse) return;
    this.pulse.stop();
    this.pulse = null;
    this.next.face.setScale(1);
  }
}
