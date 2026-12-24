/**
 * Two-player Setup (UI.md §4.11, DR-180 to DR-182, J44 to J46): two team cards, the map picker,
 * the kit strip, the Ants stepper, the turn chips, two toggles and START.
 *
 * STAGE 7 STAND-INS (OVR-028): the 10 arenas arrive in stage 9, so every entry plays the one
 * stand-in arena (OVR-009); the thumbnail is drawn from its terrain. Random rolls a seed
 * 0 to 9999 as the docs say. The setup is written to `settings.twoPlayer` on Start only.
 */
import type * as Phaser from 'phaser';
import { SCENE } from '../game/flow';
import {
  ANTS_MAX,
  ANTS_MIN,
  ARENA_RANDOM,
  defaultNameOf,
  NAME_PRESETS,
  newMatchSeed,
  RANDOM_SEEDS,
  startSetup,
  stepAnts,
  stepArena,
} from '../game/setupRules';
import { standInArena } from '../game/twoPlayer';
import { t } from '../i18n';
import { readSlots } from '../save/matchSlot';
import type { TwoPlayerSetup } from '../save/schema';
import { WEAPONS } from '../sim/weapons/index';
import { WEAPON_IDS } from '../sim/weapons/types';
import { image } from '../ui/assets';
import { Button, JellyBox, Panel } from '../ui/components';
import { MenuScene } from '../ui/menu';
import type { SceneKey } from '../ui/nav';
import { resumeWithCard } from '../ui/resumeFlow';
import { BitmapLabel, bodyFit } from '../ui/text';
import { type ColorToken, color, cssColor } from '../ui/theme';

export const SETUP_KEY = 'twoPlayerSetup';

export class TwoPlayerSetupScene extends MenuScene {
  protected readonly navKey: SceneKey = 'twoPlayerSetup';
  protected readonly bg: ColorToken = 'info-shade';
  private setup!: TwoPlayerSetup;
  private randomSeed = 0;
  private dyn!: Phaser.GameObjects.Container;
  private picker: Phaser.GameObjects.Container | null = null;

  constructor() {
    super(SETUP_KEY);
  }

  protected build(): void {
    this.host.arrive('twoPlayerSetup', 'set');
    const saved = this.svc.settings.twoPlayer;
    this.setup = { ...saved, names: [...saved.names] as [string, string] };
    this.picker = null;
    // Random rolls a fresh seed each time Setup opens (DR-182); render-side randomness.
    this.randomSeed = Math.floor(Math.random() * RANDOM_SEEDS);
    this.backButton();
    const title = new BitmapLabel(this, 480, 48, t('setup.title'), 'title', color.panel);
    title.setTextOrigin(0.5, 0.5);
    title.fitTo(t('setup.title'), 360);
    const slot = readSlots(this.svc.store).versus;
    if (slot?.setup) {
      this.button(
        'resume',
        { x: this.edgeR - 220, y: 16, w: 220, h: 64 },
        t('setup.resume'),
        'info',
        () => this.resume(),
      );
    }
    this.button(
      'start',
      { x: this.edgeR - 240, y: 428, w: 240, h: 96 },
      t('setup.start'),
      'primary',
      () => this.start(),
    ).label.setFontSize(40);
    this.buildDynamic();
    this.focus.focus('start');
  }

  private resume(): void {
    const slot = readSlots(this.svc.store).versus;
    if (!slot?.setup) return;
    const setup = slot.setup;
    resumeWithCard(this, this.focus, this.host.nav, slot, {
      onOk: (match) =>
        this.goTo(SCENE.battle, {
          kind: 'versus',
          setup,
          matchSeed: Number(slot.seed),
          resumed: { match },
        }),
      onRestart: () => this.goTo(SCENE.battle, { kind: 'versus', setup }),
    });
  }

  private start(): void {
    const s = startSetup(this.setup);
    this.svc.update((sv) => {
      sv.settings.twoPlayer = s;
    });
    this.goTo(SCENE.battle, { kind: 'versus', setup: s, matchSeed: newMatchSeed(Math.random) });
  }

  /** Everything that follows the setup values; rebuilt on each change. */
  private buildDynamic(): void {
    const keep = this.focus.current?.id ?? null;
    this.dyn?.destroy(true);
    this.dyn = this.add.container(0, 0);
    const layer = this.dyn;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      layer.add(o);
      return o;
    };
    const s = this.setup;
    const L = this.edgeL;
    const R = this.edgeR;

    // Team cards.
    for (let tm = 0; tm < 2; tm++) {
      const x = tm === 0 ? L : R - 264;
      add(new Panel(this, { x, y: 88, w: 264, h: 288 }));
      const fill: ColorToken = tm === 0 ? 'team-a' : 'team-b';
      add(
        new JellyBox(
          this,
          { x, y: 88, w: 264, h: 48 },
          { fill, shade: `${fill}-shade` as ColorToken, radius: 16, shadowY: 0 },
        ),
      );
      add(
        image(this, x + 30, 112, tm === 0 ? 'ui.badge.blue' : 'ui.badge.amber').setDisplaySize(
          36,
          36,
        ),
      );
      const who = new BitmapLabel(
        this,
        x + 62,
        112,
        t(tm === 0 ? 'setup.player1' : 'setup.player2'),
        'label',
        tm === 0 ? color['meaning-white'] : color.ink,
      );
      who.setTextOrigin(0, 0.5);
      who.fitTo(t(tm === 0 ? 'setup.player1' : 'setup.player2'), 190);
      add(who);
      add(
        image(this, x + 132, 218, `ant.hero.${tm === 0 ? 'blue' : 'amber'}.idle`).setDisplaySize(
          70,
          88,
        ),
      );
      for (let k = 0; k < ANTS_MAX; k++) {
        add(
          image(this, x + 72 + k * 40, 244, 'ant.face.cocky')
            .setDisplaySize(32, 32)
            .setAlpha(k < s.ants ? 1 : 0.3),
        );
      }
      add(
        this.button(
          `name${tm}`,
          { x: x + 16, y: 296, w: 232, h: 64 },
          s.names[tm] ?? '',
          'secondary',
          () => this.openPicker(tm as 0 | 1),
        ),
      );
    }

    // Map picker.
    const cx = 480;
    const mid = (this.edgeL + this.edgeR) / 2 - 480;
    void mid;
    add(
      this.iconButton('mapL', { x: 296, y: 127, w: 64, h: 64 }, 'ui.icon.chevron-l', () =>
        this.mapStep(-1),
      ),
    );
    add(
      this.iconButton('mapR', { x: 600, y: 127, w: 64, h: 64 }, 'ui.icon.chevron-r', () =>
        this.mapStep(1),
      ),
    );
    const thumb = this.button('thumb', { x: 368, y: 96, w: 224, h: 126 }, '', 'secondary', () => {
      if (s.arena === ARENA_RANDOM) {
        this.randomSeed = Math.floor(Math.random() * RANDOM_SEEDS);
        this.buildDynamic();
      }
    });
    add(thumb);
    this.drawThumb(thumb);
    const name =
      s.arena === ARENA_RANDOM ? t('setup.randomArena') : t(`biome.${s.arena + 1}` as 'biome.1');
    const nameL = new BitmapLabel(this, cx, 244, name, 'label', color.panel);
    nameL.setTextOrigin(0.5, 0.5);
    nameL.fitTo(name, 368);
    add(nameL);
    const hint =
      s.arena === ARENA_RANDOM
        ? t('setup.seedHint', { n: this.randomSeed })
        : t(`windHint.${s.arena}` as 'windHint.0');
    add(image(this, 330, 276, 'ui.icon.chevron-r').setDisplaySize(24, 24).setTint(color.info));
    add(bodyFit(this, 346, 262, hint, 'body', cssColor.panel, 318));

    // Kit strip (297,296,366,64): display only (DR-034, J24).
    add(new Panel(this, { x: 297, y: 296, w: 366, h: 64 }, 4));
    WEAPON_IDS.forEach((w, i) => {
      const x = 297 + 15 + i * 56 + 28;
      const off = s.starter && i >= 3;
      add(
        image(this, x, 316, `weapon.icon.${w}`)
          .setDisplaySize(32, 32)
          .setAlpha(off ? 0.3 : 1),
      );
      const n = WEAPONS[w].ammo2p;
      const num = new BitmapLabel(
        this,
        x,
        346,
        Number.isFinite(n) ? String(n) : '∞',
        'numeral',
        color.ink,
      );
      num.setTextOrigin(0.5, 0.5);
      num.setFontSize(22);
      num.setAlpha(off ? 0.3 : 1);
      add(num);
    });

    // Row A: Ants stepper and the turn chips.
    add(new Panel(this, { x: L, y: 388, w: 328, h: 64 }, 4));
    const ants = new BitmapLabel(this, L + 12, 420, t('setup.antsEach'), 'label', color.ink);
    ants.setTextOrigin(0, 0.5);
    ants.fitTo(t('setup.antsEach'), 142);
    add(ants);
    const minus = this.button('minus', { x: L + 158, y: 388, w: 64, h: 64 }, '-', 'secondary', () =>
      this.antsStep(-1),
    );
    const plus = this.button('plus', { x: L + 256, y: 388, w: 64, h: 64 }, '+', 'secondary', () =>
      this.antsStep(1),
    );
    minus.setEnabled(s.ants > ANTS_MIN);
    plus.setEnabled(s.ants < ANTS_MAX);
    add(minus);
    add(plus);
    const n = new BitmapLabel(this, L + 240, 420, String(s.ants), 'numeral', color.ink);
    n.setTextOrigin(0.5, 0.5);
    n.setFontSize(40);
    add(n);
    add(new Panel(this, { x: 352, y: 388, w: 336, h: 64 }, 4));
    const turn = new BitmapLabel(this, 364, 420, t('setup.turn'), 'label', color.ink);
    turn.setTextOrigin(0, 0.5);
    turn.fitTo(t('setup.turn'), 72);
    add(turn);
    for (const [id, secs, x] of [
      ['t30', 30, 436],
      ['t60', 60, 560],
    ] as const) {
      add(
        this.button(
          id,
          { x, y: 388, w: 116, h: 64 },
          t(secs === 30 ? 'setup.t30' : 'setup.t60'),
          s.timer === secs ? 'primary' : 'secondary',
          () => {
            this.setup.timer = secs;
            this.buildDynamic();
          },
        ),
      );
    }

    // Row B: toggles.
    add(
      this.toggle('starter', L, t('setup.starter'), s.starter, () => {
        this.setup.starter = !this.setup.starter;
      }),
    );
    add(
      this.toggle('pickups', 360, t('setup.pickups'), s.pickups, () => {
        this.setup.pickups = !this.setup.pickups;
      }),
    );

    this.facts.setup = JSON.parse(JSON.stringify(s));
    if (keep) this.focus.focus(keep);
  }

  private toggle(id: string, x: number, label: string, on: boolean, flip: () => void): Button {
    const b = this.button(id, { x, y: 460, w: 328, h: 64 }, label, 'secondary', () => {
      flip();
      this.buildDynamic();
    });
    b.label.fitTo(label, 216);
    b.label.setX(-50);
    const g = this.add.graphics();
    const sx = 328 / 2 - 16 - 64;
    g.fillStyle(on ? color.info : color.disabled, 1).fillRoundedRect(sx, -22, 64, 36, 18);
    g.lineStyle(3, color.ink, 1).strokeRoundedRect(sx, -22, 64, 36, 18);
    g.fillStyle(color.panel, 1).fillCircle(on ? sx + 46 : sx + 18, -4, 12);
    g.lineStyle(3, color.ink, 1).strokeCircle(on ? sx + 46 : sx + 18, -4, 12);
    b.face.add(g);
    if (on)
      b.face.add(
        image(this, sx + 18, -4, 'ui.icon.check')
          .setDisplaySize(20, 20)
          .setTint(color['meaning-white']),
      );
    this.facts[`toggle_${id}`] = on;
    return b;
  }

  private mapStep(d: 1 | -1): void {
    this.setup.arena = stepArena(this.setup.arena, d);
    this.buildDynamic();
  }

  private antsStep(d: 1 | -1): void {
    this.setup.ants = stepAnts(this.setup.ants, d);
    this.buildDynamic();
  }

  /** The thumbnail: the stand-in arena's skyline (OVR-028), or a die for Random. */
  private drawThumb(thumb: Button): void {
    const face = thumb.face;
    const w = 208;
    const h = 110;
    const g = this.add.graphics();
    if (this.setup.arena === ARENA_RANDOM) {
      face.add(image(this, 0, -4, 'ui.icon.die').setDisplaySize(96, 96).setTint(color.ink));
      return;
    }
    g.fillStyle(color.panel, 1).fillRoundedRect(-w / 2, -h / 2 - 4, w, h, 10);
    const grid = standInArena();
    g.fillStyle(color.acorn, 1);
    g.beginPath();
    g.moveTo(-w / 2, h / 2 - 4);
    for (let px = 0; px <= w; px += 4) {
      const gx = Math.min(grid.w - 1, Math.floor((px / w) * grid.w));
      let top = grid.h;
      for (let y = 0; y < grid.h; y++) {
        if (grid.solidAt(gx, y)) {
          top = y;
          break;
        }
      }
      g.lineTo(-w / 2 + px, -h / 2 - 4 + (top / grid.h) * h);
    }
    g.lineTo(w / 2, h / 2 - 4);
    g.closePath();
    g.fillPath();
    face.add(g);
    face.add(image(this, -w / 2 + 28, 0, 'ui.badge.blue').setDisplaySize(24, 24));
    face.add(image(this, w / 2 - 28, 0, 'ui.badge.amber').setDisplaySize(24, 24));
  }

  // --------------------------------------------------------- name picker

  /** DR-180 picker: 12 presets in a 4x3 grid (J44). The other team's name is disabled. */
  private openPicker(team: 0 | 1): void {
    if (this.picker) return;
    const other = this.setup.names[1 - team];
    const layer = this.add.container(0, 0).setDepth(25_000);
    this.picker = layer;
    const scrim = this.add
      .rectangle(-400, 0, 1760, 540, color.scrim, 0.7)
      .setOrigin(0, 0)
      .setInteractive();
    layer.add(scrim);
    layer.add(new Panel(this, { x: 60, y: 48, w: 840, h: 444 }));
    const head = new BitmapLabel(this, 480, 84, t('setup.pickName'), 'title', color.ink);
    head.setTextOrigin(0.5, 0.5);
    head.fitTo(t('setup.pickName'), 600);
    layer.add(head);
    this.focus.pushScope(() => this.closePicker());
    // DR-090: Android and browser back close the picker, they do not leave Setup.
    this.host.nav.pushLayer('picker', () => this.closePicker());
    this.events.once('shutdown', () => this.host.nav.removeLayer('picker'));
    const tiles: string[] = [];
    for (let i = 1; i <= NAME_PRESETS; i++) tiles.push(t(`setup.name.${i}` as 'setup.name.1'));
    tiles.push(defaultNameOf(team));
    tiles.forEach((name, i) => {
      const x = 76 + (i % 4) * 204;
      const y = 120 + Math.floor(i / 4) * 72;
      const isDefault = i === NAME_PRESETS;
      const b = new Button(this, {
        id: `pick${i}`,
        rect: { x, y, w: 196, h: 64 },
        label: isDefault ? `${name}` : name,
        variant: name === this.setup.names[team] ? 'primary' : 'secondary',
        focus: this.focus,
        onActivate: () => {
          this.setup.names[team] = name;
          this.closePicker();
          this.buildDynamic();
        },
      });
      b.setDepth(25_001);
      if (name === other) b.setEnabled(false);
      layer.add(b);
    });
    this.focus.focus('pick0');
    this.facts.picker = true;
  }

  private closePicker(): void {
    if (!this.picker) return;
    this.picker.destroy(true);
    this.picker = null;
    this.host.nav.removeLayer('picker');
    this.focus.popScope();
    this.facts.picker = false;
  }
}
