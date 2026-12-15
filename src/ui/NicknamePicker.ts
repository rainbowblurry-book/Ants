/**
 * Nickname picker (DR-163, J43): a modal of 12 preset names, no free text. A pick names the ant and
 * moves on to the next one (progress dots); Skip leaves the ant as "Ant N" and moves on; the X and
 * Esc close it. A name an ant of this team already has is "taken" (stone, small ant icon).
 *
 * Modal panel 96,64,768x412; title "Name your ant" (title 40) at y 80; left column x 120 w 160
 * (ant preview, Skip 160x72 at y 380); chip grid x 296 y 150, 3 x 4 chips of 176x72, gap 8.
 */
import type * as Phaser from 'phaser';
import { NICKNAME_COUNT, nickId, setNickname, WARDROBE_SLOTS } from '../game/rewards';
import { t } from '../i18n';
import type { SaveService } from '../save/service';
import { image } from './assets';
import { Button, IconButton, Panel } from './components';
import type { FocusManager } from './focus';
import type { Nav } from './nav';
import { Sheet } from './sheet';
import { BitmapLabel, bodyFit } from './text';
import { color, cssColor } from './theme';

export interface PickerOptions {
  focus: FocusManager;
  nav: Nav | null;
  svc: SaveService;
  /** The ants to name, in order (wardrobe slots 0 to 3). */
  slots: number[];
  /** Called once when the picker closes, by the last ant, Esc or the X. */
  onClose: () => void;
}

const PANEL = { x: 96, y: 64, w: 768, h: 412 };
const CHIP = { w: 176, h: 72, gap: 8, x: 296, y: 150 };

export class NicknamePicker {
  private sheet: Sheet;
  private step = 0;
  private stepParts: Phaser.GameObjects.GameObject[] = [];
  private done = false;

  static open(scene: Phaser.Scene, o: PickerOptions): NicknamePicker {
    return new NicknamePicker(scene, o);
  }

  private constructor(
    private readonly scene: Phaser.Scene,
    private readonly o: PickerOptions,
  ) {
    this.sheet = new Sheet(scene, {
      focus: o.focus,
      nav: o.nav,
      onDismiss: () => this.finish(),
    });
    this.sheet.put(new Panel(scene, PANEL, 8), 1);
    const title = new BitmapLabel(
      scene,
      PANEL.x + PANEL.w / 2,
      PANEL.y + 16,
      t('nick.title'),
      'title',
      color.ink,
    );
    title.setTextOrigin(0.5, 0);
    title.fitTo(t('nick.title'), 560);
    this.sheet.put(title, 2);
    const close = new IconButton(scene, {
      id: 'nick-close',
      hit: { x: PANEL.x + PANEL.w - 72, y: PANEL.y + 8, w: 64, h: 64 },
      icon: 'ui.icon.cross',
      focus: o.focus,
      onActivate: () => this.finish(),
    });
    this.sheet.put(close, 3);
    this.build();
  }

  private slot(): number {
    return this.o.slots[this.step] ?? 0;
  }

  private takenByOthers(): Set<string> {
    const taken = new Set<string>();
    for (let s = 0; s < WARDROBE_SLOTS; s++) {
      if (s === this.slot()) continue;
      const n = this.o.svc.save.wardrobe[String(s)]?.nickname;
      if (n) taken.add(n);
    }
    return taken;
  }

  /** The left column and the chip grid for the current ant. */
  private build(): void {
    for (const p of this.stepParts) p.destroy();
    this.stepParts = [];
    const keep = <T extends Phaser.GameObjects.GameObject & { setDepth(v: number): unknown }>(
      obj: T,
      z = 3,
    ): T => {
      this.stepParts.push(this.sheet.put(obj, z));
      return obj;
    };
    const slot = this.slot();
    const current = this.o.svc.save.wardrobe[String(slot)]?.nickname ?? null;
    const taken = this.takenByOthers();
    keep(image(this.scene, 200, 250, 'ant.side.blue.idle'));
    keep(
      bodyFit(this.scene, 120, 262, t('wardrobe.ant', { n: slot + 1 }), 'body', cssColor.ink, 160),
    );
    const dots = this.o.slots.length;
    for (let i = 0; i < dots; i++) {
      const x = 200 + (i - (dots - 1) / 2) * 26;
      keep(
        this.scene.add
          .circle(x, 316, 8, i === this.step ? color.action : color.panel)
          .setStrokeStyle(3, color.ink),
        3,
      );
    }
    keep(
      new Button(this.scene, {
        id: 'nick-skip',
        rect: { x: 120, y: 380, w: 160, h: 72 },
        label: t('nick.skip'),
        variant: 'secondary',
        focus: this.o.focus,
        onActivate: () => this.advance(),
      }),
    );
    for (let i = 1; i <= NICKNAME_COUNT; i++) {
      const id = nickId(i);
      const col = (i - 1) % 3;
      const row = Math.floor((i - 1) / 3);
      const isTaken = taken.has(id);
      const chip = new Button(this.scene, {
        id: `nick-${i}`,
        rect: {
          x: CHIP.x + col * (CHIP.w + CHIP.gap),
          y: CHIP.y + row * (CHIP.h + CHIP.gap),
          w: CHIP.w,
          h: CHIP.h,
        },
        label: t(`nick.${String(i).padStart(2, '0')}` as 'nick.01'),
        variant: isTaken ? 'disabled' : 'secondary',
        focus: this.o.focus,
        onActivate: () => this.pick(id),
      });
      if (current === id) {
        chip.face.add(
          image(this.scene, CHIP.w / 2 - 22, -CHIP.h / 2 + 22, 'ui.icon.check')
            .setDisplaySize(24, 24)
            .setTint(color.success),
        );
      }
      if (isTaken) {
        chip.face.add(
          image(this.scene, -CHIP.w / 2 + 22, CHIP.h / 2 - 26, 'ant.face.cocky').setDisplaySize(
            24,
            24,
          ),
        );
      }
      keep(chip);
    }
    this.o.focus.focus('nick-1');
  }

  private pick(id: string): void {
    this.o.svc.update((s) => setNickname(s, this.slot(), id));
    this.advance();
  }

  private advance(): void {
    if (this.step + 1 >= this.o.slots.length) {
      this.finish();
      return;
    }
    this.step += 1;
    this.build();
  }

  private finish(): void {
    if (this.done) return;
    this.done = true;
    this.sheet.close();
    this.o.onClose();
  }
}
