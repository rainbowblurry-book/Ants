/**
 * Level select (UI.md §4.3, DR-100 to DR-105, J36, J37, J41): a header with the pager, a
 * two-row path of ten nodes, a left strip, the Level 0 sign and the info card.
 *
 * STAGE 7 STAND-INS (OVR-028): only Biome 1 has levels, and those ten are stand-ins
 * (`BUILT_LEVELS`, src/game/campaign.ts). Biomes 2 to 10 are viewable locked pages. Level 0
 * (Practice and the Level 70 Preview) arrives in stage 8, so those two buttons are shown
 * disabled; "Skip to Level 1" works. Stage 8 (rewards): the left strip opens the Wardrobe, the
 * Sticker album and the Story comic replay (Biome 1's panels so far).
 * Level names, taglines and hints are level data (stage 8): the card shows "Level N".
 */
import * as Phaser from 'phaser';
import { BIOME_COUNT, BUILT_LEVELS, LEVELS_PER_BIOME, levelDef } from '../game/campaign';
import { comicDef, needsComic } from '../game/comic';
import { SCENE } from '../game/flow';
import {
  BIOME_ACORNS_MAX,
  biomeAcorns,
  frontierLevel,
  nodeStatus,
  pagerEnabled,
  unlockingLevel,
} from '../game/progress';
import { slotLevel } from '../game/resume';
import { htmlOverlayOpen } from '../html/overlayState';
import { t } from '../i18n';
import { readSlots } from '../save/matchSlot';
import { Goal } from '../save/schema';
import { WEAPON_IDS } from '../sim/weapons/types';
import { image } from '../ui/assets';
import { ConfirmModal, modalOpen } from '../ui/ConfirmModal';
import { type Button, Panel } from '../ui/components';
import { LevelNode } from '../ui/levelNode';
import { MenuScene } from '../ui/menu';
import type { SceneKey } from '../ui/nav';
import { resumeWithCard } from '../ui/resumeFlow';
import { attachSaveStatus } from '../ui/saveStatus';
import { BitmapLabel, bodyFit } from '../ui/text';
import { type ColorToken, color, cssColor } from '../ui/theme';

export const LEVEL_SELECT_KEY = 'levelSelect';

const ROW_A = { y: 204, xs: [184, 288, 392, 496, 600] };
const ROW_B = { y: 376, xs: [600, 496, 392, 288, 184] };
const CARD = { w: 272, y: 88, h: 412 };

export interface LevelSelectData {
  /** A new save: the Level 0 panel starts open (DR-150). */
  open0?: boolean;
  /** A level was just skipped: its sticky note "thwaps" on (J41). */
  skipped?: number;
}

type Selected = number; // 0 = the Level 0 sign

export class LevelSelect extends MenuScene {
  protected readonly navKey: SceneKey = 'levelSelect';
  protected readonly bg: ColorToken = 'info-shade';
  private page = 1;
  private selected: Selected = 1;
  private pageLayer!: Phaser.GameObjects.Container;
  private cardLayer!: Phaser.GameObjects.Container;
  private acornLabel!: BitmapLabel;
  private titleLabel!: BitmapLabel;
  private swipe: { x: number; y: number; t: number } | null = null;
  private dataIn: LevelSelectData = {};
  private storyBtn: Button | null = null;

  constructor() {
    super(LEVEL_SELECT_KEY);
  }

  protected build(data: unknown): void {
    this.dataIn = (data as LevelSelectData | undefined) ?? {};
    this.storyBtn = null;
    const save = this.svc.save;
    this.host.arrive('levelSelect', 'set');
    const front = frontierLevel(save, BUILT_LEVELS);
    this.page = Math.floor((front - 1) / LEVELS_PER_BIOME) + 1;
    this.selected = this.dataIn.open0 ? 0 : front;

    this.backButton();
    this.iconButton('pagerL', { x: 216, y: 16, w: 64, h: 64 }, 'ui.icon.chevron-l', () =>
      this.flip(-1),
    );
    this.iconButton('pagerR', { x: 680, y: 16, w: 64, h: 64 }, 'ui.icon.chevron-r', () =>
      this.flip(1),
    );
    new Panel(this, { x: 304, y: 16, w: 352, h: 56 }, 4);
    this.titleLabel = new BitmapLabel(this, 480, 40, '', 'title', color.ink);
    this.titleLabel.setTextOrigin(0.5, 0.5);
    const ax = this.edgeR - 152;
    new Panel(this, { x: ax, y: 16, w: 152, h: 56 }, 4);
    image(this, ax + 30, 44, 'ui.acorn.filled').setDisplaySize(32, 32);
    this.acornLabel = new BitmapLabel(this, ax + 52, 44, '', 'numeral', color.ink);
    this.acornLabel.setTextOrigin(0, 0.5);

    // Left strip: Wardrobe, Stickers, Story (the comic replay of the biome on the page, J54).
    const strip: [string, string, number, () => void][] = [
      ['wardrobe', 'ui.icon.wardrobe', 292, () => this.goTo(SCENE.wardrobe, undefined)],
      ['stickers', 'ui.icon.sticker', 372, () => this.goTo(SCENE.album, { from: 'levelSelect' })],
      ['story', 'ui.icon.book', 452, () => this.replayStory()],
    ];
    for (const [id, icon, y, act] of strip) {
      const b = this.button(id, { x: this.edgeL, y, w: 96, h: 72 }, '', 'secondary', act);
      b.face.add(image(this, 0, -4, icon).setDisplaySize(36, 36).setTint(color.ink));
      if (id === 'story') this.storyBtn = b;
    }

    this.bindPager();
    this.buildPage();
    if (this.dataIn.skipped) this.note(t('levelSelect.skipped'));
    this.dataIn.skipped = undefined; // the thwap plays once, not again on a page flip
    attachSaveStatus(this, this.svc, { focus: this.focus });
  }

  /** A short line of text at the bottom of the map (a toast). */
  private note(text: string): void {
    const label = new BitmapLabel(this, 480, 470, text, 'label', color.panel);
    label.setTextOrigin(0.5, 0.5);
    label.fitTo(text, 400);
    this.time.delayedCall(2200, () => label.destroy());
  }

  private bindPager(): void {
    const key = (e: KeyboardEvent) => {
      if (!pagerEnabled(modalOpen(), htmlOverlayOpen())) return;
      if (e.key === 'q' || e.key === 'Q' || e.key === 'PageUp') this.flip(-1);
      else if (e.key === 'e' || e.key === 'E' || e.key === 'PageDown') this.flip(1);
    };
    window.addEventListener('keydown', key);
    this.events.once('shutdown', () => window.removeEventListener('keydown', key));
    // Swipe: |dx| > |dy| and 48 px (or fast), starting on empty ground (DR-103).
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: unknown[]) => {
      this.swipe = over.length === 0 ? { x: p.x, y: p.y, t: p.downTime } : null;
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const s = this.swipe;
      this.swipe = null;
      if (!s || !pagerEnabled(modalOpen(), htmlOverlayOpen())) return;
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      const per = this.cameras.main.zoom;
      const dt = Math.max(1, p.upTime - s.t);
      if (
        Math.abs(dx) > Math.abs(dy) &&
        (Math.abs(dx) / per >= 48 || Math.abs(dx) / per / dt >= 0.5)
      )
        this.flip(dx < 0 ? 1 : -1);
    });
  }

  private flip(d: 1 | -1): void {
    const next = this.page + d;
    if (next < 1 || next > BIOME_COUNT) return;
    this.page = next;
    this.selected = this.page === 1 ? this.selected : (this.page - 1) * LEVELS_PER_BIOME + 1;
    if (this.selected > BUILT_LEVELS && this.page === 1) this.selected = 1;
    this.buildPage();
  }

  /** The nodes, path, sign, dots and the card for the current page. */
  private buildPage(): void {
    this.pageLayer?.destroy(true);
    this.cardLayer?.destroy(true);
    this.pageLayer = this.add.container(0, 0);
    const save = this.svc.save;
    const locked = this.page > Math.ceil(BUILT_LEVELS / LEVELS_PER_BIOME);
    const biome = t(`biome.${this.page}` as 'biome.1');
    this.titleLabel.fitTo(t('levelSelect.title', { n: this.page, biome }), 320);
    this.acornLabel.setText(
      t('levelSelect.acorns', { n: biomeAcorns(save, this.page), max: BIOME_ACORNS_MAX }),
    );
    this.facts.page = this.page;
    this.storyBtn?.setEnabled(comicDef(this.page) !== null);
    this.facts.story = comicDef(this.page) !== null;

    const g = this.add.graphics();
    this.pageLayer.add(g);
    const base = (this.page - 1) * LEVELS_PER_BIOME;
    const pos = (i: number) =>
      i < 5
        ? { x: ROW_A.xs[i] as number, y: ROW_A.y }
        : { x: ROW_B.xs[i - 5] as number, y: ROW_B.y };
    // The path: a plum line with butter dots; bright up to the next level, 50% after.
    const reach = (i: number) => {
      const id = base + i + 1;
      const s = nodeStatus(save, id, BUILT_LEVELS);
      return s === 'cleared' || s === 'skipped';
    };
    for (let i = 0; i < LEVELS_PER_BIOME - 1; i++) {
      const a = pos(i);
      const b = pos(i + 1);
      const alpha = reach(i) ? 1 : 0.5;
      g.lineStyle(12, color.ink, alpha);
      g.beginPath();
      g.moveTo(a.x, a.y);
      if (i === 4) {
        const c = new Phaser.Curves.CubicBezier(
          new Phaser.Math.Vector2(a.x, a.y),
          new Phaser.Math.Vector2(a.x + 80, a.y),
          new Phaser.Math.Vector2(b.x + 80, b.y),
          new Phaser.Math.Vector2(b.x, b.y),
        );
        for (const p of c.getPoints(16)) g.lineTo(p.x, p.y);
      } else g.lineTo(b.x, b.y);
      g.strokePath();
      g.fillStyle(color.secondary, alpha);
      for (let k = 1; k <= 3; k++) {
        const f = k / 4;
        if (i === 4) g.fillCircle(a.x + 54 * Math.sin(f * Math.PI), a.y + (b.y - a.y) * f, 3);
        else g.fillCircle(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, 3);
      }
    }
    const nodeIds: Record<string, string> = {};
    for (let i = 0; i < LEVELS_PER_BIOME; i++) {
      const id = base + i + 1;
      const p = pos(i);
      const status = locked ? 'locked' : nodeStatus(save, id, BUILT_LEVELS);
      const boss = i === LEVELS_PER_BIOME - 1;
      const hitSize = boss ? 96 : 72;
      this.hit[`node${i + 1}`] = {
        x: p.x - hitSize / 2,
        y: p.y - hitSize / 2,
        w: hitSize,
        h: hitSize,
      };
      nodeIds[`node${i + 1}`] = status;
      const node = new LevelNode(this, {
        id: `node${i + 1}`,
        cx: p.x,
        cy: p.y,
        status,
        number: locked && boss ? null : id,
        boss,
        rest: i === 8,
        goals: save.progress[String(id)]?.goals ?? 0,
        thwap: this.dataIn.skipped === id,
        focus: this.focus,
        onActivate: () => this.select(id),
      });
      this.pageLayer.add(node);
    }
    this.facts.nodes = nodeIds;
    if (locked) {
      const fog = this.add.rectangle(-200, 96, 1360, 400, color['ink-soft'], 0.55).setOrigin(0, 0);
      this.pageLayer.add(fog);
    }

    if (this.page === 1) {
      this.hit.level0 = { x: 40 + this.shift.left, y: 160, w: 80, h: 88 };
      const sign = this.button('level0', this.hit.level0, '', 'info', () => this.select(0));
      const zero = new BitmapLabel(this, 0, -14, '0', 'title', color.panel);
      zero.setTextOrigin(0.5, 0.5);
      const plate = new BitmapLabel(this, 0, 14, t('levelSelect.training'), 'label', color.panel);
      plate.setTextOrigin(0.5, 0.5);
      plate.fitTo(t('levelSelect.training'), 60, true);
      sign.face.add([zero, plate]);
      this.pageLayer.add(sign);
    } else delete this.hit.level0;

    // Dots at y 497: the current page is a pill.
    for (let i = 1; i <= BIOME_COUNT; i++) {
      const x = 480 + (i - 5.5) * 28;
      if (i === this.page) {
        g.fillStyle(color.action, 1).fillRoundedRect(x - 17, 489, 34, 16, 8);
      } else {
        const done =
          i * LEVELS_PER_BIOME <= BUILT_LEVELS && save.progress[String(i * LEVELS_PER_BIOME)]?.done;
        g.fillStyle(done ? color.success : color.disabled, 1).fillCircle(x, 497, 6);
      }
    }
    this.buildCard();
  }

  private select(id: Selected): void {
    this.selected = id;
    this.buildCard();
  }

  private buildCard(): void {
    this.cardLayer?.destroy(true);
    this.cardLayer = this.add.container(0, 0);
    const layer = this.cardLayer;
    const save = this.svc.save;
    const x = this.edgeR - CARD.w;
    const inner = CARD.w - 32;
    const ix = x + 16;
    layer.add(new Panel(this, { x, y: CARD.y, w: CARD.w, h: CARD.h }));
    const push = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      layer.add(o);
      return o;
    };
    const play = { x: x + 16, y: 420, w: 240, h: 64 };
    const clearIds = ['play', 'goto', 'back0', 'skip1', 'practice', 'preview'];
    for (const id of clearIds) delete this.hit[id];

    const sel = this.selected;
    const lockedPage = this.page > Math.ceil(BUILT_LEVELS / LEVELS_PER_BIOME);
    this.facts.card = sel === 0 ? 'level0' : lockedPage ? 'lockedPage' : 'level';
    if (sel === 0 && this.page === 1) {
      const head = push(
        new BitmapLabel(this, ix, 120, t('levelSelect.trainingGrounds'), 'label', color.ink),
      );
      head.setTextOrigin(0, 0.5);
      head.fitTo(t('levelSelect.trainingGrounds'), inner);
      const rows: [string, string, string][] = [
        ['practice', t('levelSelect.practice'), t('levelSelect.practiceSub')],
        ['preview', t('levelSelect.preview'), t('levelSelect.previewSub')],
      ];
      let y = 150;
      for (const [id, label, sub] of rows) {
        // Level 0 is stage 8: shown, not usable.
        push(this.button(id, { x: ix, y, w: inner, h: 64 }, label, 'disabled', () => {}, true));
        push(bodyFit(this, ix + 4, y + 70, sub, 'caption', cssColor.ink, inner - 8, 2));
        y += 108;
      }
      if (!Object.keys(save.progress).length) {
        push(
          this.button(
            'skip1',
            { x: ix - 8, y: 372, w: inner + 16, h: 64 },
            t('levelSelect.skipTo1'),
            'secondary',
            () => {
              this.selected = 1;
              this.buildCard();
              this.focus.focus('play');
            },
          ),
        );
      }
      this.focus.focus(this.hit.skip1 ? 'skip1' : 'back');
      return;
    }
    const id = sel;
    const def = levelDef(id);
    const status = lockedPage ? 'locked' : nodeStatus(save, id, BUILT_LEVELS);
    if (!def || status === 'locked') {
      const need = lockedPage
        ? (this.page - 1) * LEVELS_PER_BIOME
        : unlockingLevel(save, id, BUILT_LEVELS);
      push(
        image(this, x + CARD.w / 2, 170, 'ui.icon.lock')
          .setDisplaySize(56, 56)
          .setTint(color['ink-soft']),
      );
      push(
        bodyFit(
          this,
          ix,
          220,
          t('levelSelect.locked', { n: need }),
          'body',
          cssColor.ink,
          inner,
          3,
        ),
      );
      if (lockedPage) {
        const back = Math.ceil(BUILT_LEVELS / LEVELS_PER_BIOME);
        push(
          this.button(
            'back0',
            play,
            t('levelSelect.backTo', { biome: t(`biome.${back}` as 'biome.1') }),
            'secondary',
            () => {
              this.page = back;
              this.selected = frontierLevel(this.svc.save, BUILT_LEVELS);
              this.buildPage();
            },
          ),
        );
      } else {
        push(
          this.button('goto', play, t('levelSelect.goTo', { n: need }), 'secondary', () => {
            this.selected = need;
            this.buildCard();
          }),
        );
      }
      return;
    }
    // Header: mini node and the name.
    const fill: ColorToken =
      status === 'cleared' ? 'success' : status === 'skipped' ? 'secondary' : 'action';
    push(this.add.circle(ix + 22, 126, 22, color[fill]).setStrokeStyle(4, color.ink));
    const name = push(
      new BitmapLabel(this, ix + 56, 126, t('levelSelect.level', { n: id }), 'label', color.ink),
    );
    name.setTextOrigin(0, 0.5);
    name.fitTo(t('levelSelect.level', { n: id }), inner - 56);
    // Kit row: the weapons the level holds (chips 36).
    WEAPON_IDS.forEach((w, i) => {
      const cx = ix + 18 + i * 40;
      push(this.add.rectangle(cx, 190, 36, 36, color.secondary).setStrokeStyle(3, color.ink));
      push(image(this, cx, 190, `weapon.icon.${w}`).setDisplaySize(28, 28));
    });
    // Goals: one acorn per lit bit (J48).
    const goals = save.progress[String(id)]?.goals ?? 0;
    const rows: [number, string][] = [
      [Goal.WON, t('results.goalWon')],
      [Goal.NO_KO, t('results.goalNoKo')],
      [Goal.PAR, t('results.goalPar', { par: def.par })],
    ];
    rows.forEach(([bit, text], i) => {
      const y = 232 + i * 44;
      const lit = (goals & bit) !== 0;
      push(
        image(this, ix + 14, y + 16, lit ? 'ui.acorn.filled' : 'ui.acorn.empty').setDisplaySize(
          28,
          28,
        ),
      );
      push(bodyFit(this, ix + 36, y, text, 'body', cssColor.ink, inner - 36, 2));
    });
    // Wind row: a teal arrow and the hint.
    push(
      image(this, ix + 12, 388, 'ui.icon.chevron-r')
        .setDisplaySize(24, 24)
        .setTint(color.info),
    );
    push(bodyFit(this, ix + 30, 376, t('windHint.0'), 'body', cssColor.ink, inner - 30));
    const again = !!save.progress[String(id)]?.done;
    push(
      this.button(
        'play',
        play,
        again ? t('levelSelect.playAgain') : t('levelSelect.play'),
        'primary',
        () => this.play(id),
      ),
    );
    this.focus.focus('play');
    this.facts.selected = id;
  }

  /** A level's first play shows its biome's comic once (UI.md §3), then the Battle. */
  private startLevel(id: number): void {
    if (needsComic(this.svc.save.comicsSeen, id)) {
      const biome = Math.floor((id - 1) / LEVELS_PER_BIOME) + 1;
      this.goTo(SCENE.comic, { biome, mode: 'first', level: id });
      return;
    }
    this.goTo(SCENE.battle, { kind: 'campaign', level: id });
  }

  /** "Story": replays the comic of the biome on this page (DR-110, J54). */
  private replayStory(): void {
    if (!comicDef(this.page)) return;
    this.goTo(SCENE.comic, { biome: this.page, mode: 'replay' });
  }

  /** Play: a saved match of this level offers Resume; one of another level asks to replace it (DR-173). */
  private play(id: number): void {
    const slot = readSlots(this.svc.store).campaign;
    const start = () => this.startLevel(id);
    if (!slot) {
      start();
      return;
    }
    const level = slotLevel(slot);
    if (level === id) {
      ConfirmModal.open(this, {
        title: t('save.resumeTitle'),
        body: t('levelSelect.level', { n: id }),
        confirm: t('save.resume'),
        cancel: t('save.newMatch'),
        style: 'primary',
        focus: this.focus,
        nav: this.host.nav,
        // "New match" is its own button; Esc, B, a scrim tap and nav back only close the card.
        onCancel: start,
        onDismiss: () => {},
        onConfirm: () =>
          resumeWithCard(this, this.focus, this.host.nav, slot, {
            onOk: (match) =>
              this.goTo(SCENE.battle, {
                kind: 'campaign',
                level: id,
                resumed: { match, relaxed: slot.relaxed, botMemory: slot.botMemory },
              }),
            onRestart: start,
          }),
      });
      return;
    }
    ConfirmModal.open(this, {
      title: t('save.startNew'),
      body: t('save.replaceBody', { level: level ?? 0 }),
      confirm: t('save.startNew'),
      cancel: t('modal.cancel'),
      style: 'destructive',
      focus: this.focus,
      nav: this.host.nav,
      onConfirm: start,
    });
  }
}
