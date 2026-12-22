/**
 * Results (UI.md §4.7, DR-140, DR-143, DR-145, J41 to J43, J48): the victory card, the defeat card
 * (with the Dot tip after 2 losses and the skip offer after 3, 5 on a boss), and the versus card.
 *
 * Reveal: goal rows at 450, 800 and 1150 ms, buttons live at 1500 ms; a tap, Space or Enter
 * before that jumps to the end and is consumed. Enter is Next (the first Enter only skips),
 * Esc is Map, R is Retry. Stage 8: the reward row (RewardRow, DR-141) starts when the card goes
 * live, the Pollen weapon card (DR-142) shows first on L10, the hero wears ant 0's trinket
 * (DR-162) and plays its dance once (DR-164). A boss win reads "Boss dizzy!" with "Next stop"
 * (DR-144); the stretcher beat and the biome-complete card are not built yet (OVR-048). Rewards are saved when the match is decided (matchEnd.ts, DR-140).
 *
 * Level 0 (DR-153, DR-154): after Part 1 the Ready card (then the Preview intro card); after the
 * Preview its win or lose card with the one reward (saved in Battle when the match is decided),
 * or the replay card that saved nothing. Both lead to the Level 1 flow.
 */

/**
 * STAND-IN trinket anchor (DR-162, J26) in the 120x150 hero art: beside the cap on its rear
 * (left) side, clear of the cap's outline, until the ant art has per-frame anchors.
 */
const HERO_ART = { w: 120, h: 150, anchorX: 16, anchorY: 32 };

/** The anchor on a hero image drawn with its feet at (`x`, `y`) and a `w` x `h` display size. */
function heroAnchor(x: number, y: number, w: number, h: number): { x: number; y: number } {
  return {
    x: x - w / 2 + (w * HERO_ART.anchorX) / HERO_ART.w,
    y: y - h + (h * HERO_ART.anchorY) / HERO_ART.h,
  };
}

/** The victory hero: feet at (244, 284), 128x160. */
const HERO = { x: 244, y: 284, w: 128, h: 160 };
const HERO_ANCHOR = heroAnchor(HERO.x, HERO.y, HERO.w, HERO.h);
/** The Preview card (DR-154). */
const PV = { x: 128, y: 60, w: 704, h: 420 };
/** The Preview card's 240x300 hero (feet at the bottom of its rect) and its anchor (J26). */
const PV_HERO = { x: PV.x + 24 + 120, y: PV.y + 24 + 300, w: 240, h: 300 };
const PREVIEW_ANCHOR = heroAnchor(PV_HERO.x, PV_HERO.y, PV_HERO.w, PV_HERO.h);

import { BUILT_LEVELS, LEVELS_PER_BIOME, level0Def, levelDef } from '../game/campaign';
import { needsComic } from '../game/comic';
import {
  type CampaignResult,
  type PreviewResultData,
  type ResultData,
  SCENE,
  type VersusResult,
} from '../game/flow';
import { levelOneStep, previewIntro, previewNumbers } from '../game/level0';
import { lossOffer, nextLevel, tipFor } from '../game/results';
import { type Grant, goldId, plainId, WEAPON_REWARDS } from '../game/rewards';
import { newMatchSeed } from '../game/setupRules';
import { htmlOverlayOpen } from '../html/overlayState';
import { t } from '../i18n';
import { Goal, recordSkip } from '../save/schema';
import type { WeaponId } from '../sim/weapons/types';
import { image } from '../ui/assets';
import { modalOpen } from '../ui/ConfirmModal';
import { JellyBox, Panel } from '../ui/components';
import { playDance } from '../ui/dance';
import {
  launchPreview,
  openPreviewIntro,
  openReadyCard,
  previewSaved,
  titleLines,
} from '../ui/level0Cards';
import { MenuScene } from '../ui/menu';
import { motionMs, reducedMotion } from '../ui/motion';
import { NicknamePicker } from '../ui/NicknamePicker';
import type { BackSource, NavAction, SceneKey } from '../ui/nav';
import { RewardRow, type RewardState } from '../ui/RewardRow';
import { attachSaveStatus } from '../ui/saveStatus';
import { sheetOpen } from '../ui/sheet';
import { stickerArt, trinketIcon } from '../ui/standins';
import { BitmapLabel, bodyFit } from '../ui/text';
import { type ColorToken, color, cssColor } from '../ui/theme';
import { openWeaponCard } from '../ui/WeaponCard';

export const RESULTS_KEY = 'results';

const LIVE_MS = 1500;
const ROW_MS = [450, 800, 1150];

/** Display text is upper case: the F128 bake holds A-Z, digits and a little punctuation (DR-081). */
function display(text: string): string {
  return text.toUpperCase();
}

export class Results extends MenuScene {
  protected readonly navKey: SceneKey = 'results';
  protected readonly bg: ColorToken = 'ink-soft';
  private res!: ResultData;
  private live = false;
  private reveal: Phaser.GameObjects.GameObject[][] = [];
  private buttons: Phaser.GameObjects.Container[] = [];
  private revealed = 0;
  private rewards: RewardRow | null = null;
  private hero: Phaser.GameObjects.Image | null = null;
  private heroTrinket: Phaser.GameObjects.Container | null = null;
  private pollenCard = false;
  /** The Preview reward animation (the pin's flight or the sticker's peel-in), skipped by a tap. */
  private previewFx: Phaser.Tweens.Tween | null = null;

  constructor() {
    super(RESULTS_KEY);
  }

  protected build(seed: unknown): void {
    this.res = seed as ResultData;
    this.live = false;
    this.reveal = [];
    this.buttons = [];
    this.revealed = 0;
    this.rewards = null;
    this.hero = null;
    this.heroTrinket = null;
    this.pollenCard = false;
    this.previewFx = null;
    this.host.arrive('results', 'set');
    this.facts.kind = this.res.kind;
    this.facts.live = false;
    const r = this.res;
    if (r.kind === 'campaign') this.buildCampaign(r);
    else if (r.kind === 'versus') this.buildVersus(r);
    else if (r.kind === 'preview') this.buildPreview(r);
    if (r.kind === 'practice') this.buildPractice();
    else this.startReveal();
    attachSaveStatus(this, this.svc, { focus: this.focus, banner: false });
    this.facts.won =
      r.kind === 'campaign' || r.kind === 'preview'
        ? r.won
        : r.kind === 'versus'
          ? (r.winner ?? -1)
          : -1;
    this.bindKeys();
    this.input.on('pointerdown', () => {
      if (!this.live) this.skipReveal();
    });
  }

  // ------------------------------------------------------------ campaign

  private buildCampaign(r: CampaignResult): void {
    const offer = r.won ? 'none' : lossOffer(r.losses, r.boss, r.wasDone);
    this.facts.offer = offer;
    if (r.won) this.victory(r);
    else this.defeat(r, offer);
  }

  private title(text: string, x: number, y: number, maxW: number): BitmapLabel {
    const l = new BitmapLabel(this, x, y, display(text), 'display', color.secondary, color.ink);
    l.setTextOrigin(0.5, 0.5);
    l.fitTo(display(text), maxW);
    return l;
  }

  private victory(r: CampaignResult): void {
    new Panel(this, { x: 140, y: 40, w: 680, h: 448 });
    this.title(t(r.boss ? 'results.bossDizzy' : 'results.victory'), 480, 84, 600);
    this.hero = image(this, HERO.x, HERO.y, 'ant.hero.blue.cocky').setDisplaySize(HERO.w, HERO.h);
    this.wearTrinket(r);
    const goalRows: [number, string][] = [
      [Goal.WON, t('results.goalWon')],
      [Goal.NO_KO, t('results.goalNoKo')],
      [Goal.PAR, t('results.goalPar', { par: r.par })],
    ];
    goalRows.forEach(([bit, text], i) => {
      const y = 124 + i * 56;
      const lit = (r.goals & bit) !== 0;
      const parts: Phaser.GameObjects.GameObject[] = [
        image(this, 360, y + 24, lit ? 'ui.acorn.filled' : 'ui.acorn.empty').setDisplaySize(40, 40),
        lit
          ? image(this, 384, y + 40, 'ui.icon.check')
              .setDisplaySize(20, 20)
              .setTint(color.success)
          : image(this, 384, y + 40, 'ui.icon.cross')
              .setDisplaySize(20, 20)
              .setTint(color['disabled-shade']),
        bodyFit(this, 392, y + 8, text, 'body', cssColor.ink, 404, 2),
      ];
      for (const p of parts) (p as Phaser.GameObjects.Image).setAlpha(0);
      this.reveal.push(parts);
    });
    // The reward row (DR-141); with nothing new it shows the best (DR-140), so nothing shifts.
    const box = new JellyBox(
      this,
      { x: 164, y: 296, w: 632, h: 72 },
      { fill: 'secondary', shade: 'secondary-shade', radius: 16, shadowY: 4 },
    );
    void box;
    const grants = r.rewards ?? [];
    this.facts.rewards = grants.map((g) => g.id);
    this.facts.rewardState = 'none';
    if (grants.length === 0) {
      const text = r.newBest
        ? `${t('results.newBest')} ${t('results.best', { acorns: r.bestAcorns, turns: r.bestTurns })}`
        : t('results.best', { acorns: r.bestAcorns, turns: r.bestTurns });
      bodyFit(this, 188, 316, text, 'body', cssColor.ink, 584, 2);
    } else this.buildRewards(r, grants);
    const next = nextLevel(r.level, BUILT_LEVELS);
    this.addButton('map', { x: 164, y: 392, w: 176, h: 72 }, t('results.map'), 'secondary', () =>
      this.toMap(),
    );
    this.addButton(
      'retry',
      { x: 356, y: 392, w: 176, h: 72 },
      t('results.retry'),
      'secondary',
      () => this.retry(r),
    );
    // DR-144: after a boss the button names the next biome's start, when there is one.
    const label = r.boss && next !== null ? t('results.nextStop') : t('results.next');
    this.facts.nextLabel = label;
    this.addButton('next', { x: 548, y: 392, w: 248, h: 72 }, label, 'primary', () =>
      next === null ? this.toMap() : this.playNext(next),
    );
  }

  /** Ant 0's trinket on the hero (DR-162); the one that is about to fly in is not shown yet. */
  private wearTrinket(r: CampaignResult, hide?: string): void {
    this.heroTrinket?.destroy();
    this.heroTrinket = null;
    const worn = this.svc.save.wardrobe['0']?.trinket ?? null;
    if (!worn || worn === hide) return;
    void r;
    this.heroTrinket = trinketIcon(this, worn, 28);
    this.heroTrinket.setPosition(HERO_ANCHOR.x, HERO_ANCHOR.y);
  }

  private buildRewards(r: CampaignResult, grants: Grant[]): void {
    const flying = grants.find((g) => g.kind === 'trinket' && g.fresh);
    const wornNow = this.svc.save.wardrobe['0']?.trinket ?? null;
    if (flying && wornNow === (flying.gold ? goldId(flying.id) : flying.id))
      this.wearTrinket(r, wornNow ?? undefined);
    const n = levelDef(r.level)?.playerAnts ?? 2;
    this.pollenCard = grants.some((g) => g.id === 'weapon.pollen');
    this.rewards = new RewardRow(this, {
      level: r.level,
      grants,
      focus: this.focus,
      nav: this.host.nav,
      anchor: HERO_ANCHOR,
      onLanded: () => this.wearTrinket(r),
      onPick: () =>
        NicknamePicker.open(this, {
          focus: this.focus,
          nav: this.host.nav,
          svc: this.svc,
          slots: Array.from({ length: n }, (_, i) => i),
          onClose: () => this.rewards?.pickerClosed(),
        }),
      onAlbum: (page) => this.goTo(SCENE.album, { page, from: 'results' }, 'forward'),
      onState: (st: RewardState, i: number) => {
        this.facts.rewardState = st;
        this.facts.rewardIndex = i;
      },
    });
  }

  /** At 1500 ms: the weapon card first (L10), else the row; the hero's dance plays once (DR-164). */
  private startRewards(): void {
    if (this.res.kind !== 'campaign' || !this.res.won) return;
    const r = this.res;
    const dance = this.svc.save.wardrobe['0']?.dance;
    if (dance && this.hero)
      playDance(
        this,
        this.hero,
        dance,
        { rest: 'ant.hero.blue.cocky', peak: 'ant.hero.blue.win' },
        this.hero.scaleX,
      );
    if (!this.rewards) return;
    const pollen = this.pollenCard
      ? (r.rewards ?? []).find((g) => g.id === 'weapon.pollen')
      : undefined;
    if (!pollen) {
      this.rewards.start();
      return;
    }
    const w = WEAPON_REWARDS[plainId(pollen.id) as 'weapon.pollen'];
    // "Try it" goes to the next level (DR-142); with none built yet, the card offers Later only.
    const canTry = nextLevel(r.level, BUILT_LEVELS) !== null;
    this.facts.weaponCard = true;
    this.facts.weaponTry = canTry;
    openWeaponCard(this, {
      weapon: w,
      focus: this.focus,
      nav: this.host.nav,
      autoMs: 2800,
      canTry,
      onClose: (res) => {
        this.facts.weaponCard = false;
        this.rewards?.start();
        if (res === 'try') this.tryWeaponNext(w);
      },
    });
  }

  /** "Try it" on the Pollen card: Level 11 with the weapon pre-selected (DR-142). */
  private tryWeaponNext(w: 'dewdrop' | 'pollen'): void {
    if (this.res.kind !== 'campaign') return;
    const next = nextLevel(this.res.level, BUILT_LEVELS);
    if (next === null) return;
    this.playNext(next, w);
  }

  /**
   * Next (or "Try it") into a level: a new biome's first level plays its comic first, once
   * (UI.md §3, DR-110; the L10 → L11 step, DR-144's "Next stop" opening the comic), then the Battle.
   */
  private playNext(level: number, weapon?: WeaponId): void {
    if (needsComic(this.svc.save.comicsSeen, level)) {
      const biome = Math.floor((level - 1) / LEVELS_PER_BIOME) + 1;
      this.goTo(
        SCENE.comic,
        { biome, mode: 'first', level, ...(weapon ? { weapon } : {}) },
        'replace',
      );
      return;
    }
    this.goTo(SCENE.battle, { kind: 'campaign', level, ...(weapon ? { weapon } : {}) }, 'replace');
  }

  private defeat(r: CampaignResult, offer: 'none' | 'tip' | 'offer'): void {
    const relaxed = this.svc.settings.relaxedTurns;
    const tall = offer !== 'none';
    new Panel(this, tall ? { x: 200, y: 52, w: 560, h: 436 } : { x: 200, y: 96, w: 560, h: 348 });
    const top = tall ? 52 : 96;
    this.title(t('results.dizzy'), 480, top + 52, 480);
    const sub = new BitmapLabel(this, 480, top + 104, t('results.tryAgain'), 'label', color.ink);
    sub.setTextOrigin(0.5, 0.5);
    sub.fitTo(t('results.tryAgain'), 440);
    if (!tall) {
      image(this, 284, 300, 'ant.hero.blue.lose').setDisplaySize(96, 120);
      bodyFit(this, 356, 214, t('results.sameMap'), 'body', cssColor.ink, 372, 3);
      this.addButton('map', { x: 224, y: 348, w: 176, h: 72 }, t('results.map'), 'secondary', () =>
        this.toMap(),
      );
      this.addButton(
        'retry',
        { x: 416, y: 348, w: 320, h: 72 },
        t('results.retry'),
        'primary',
        () => this.retry(r),
      );
      return;
    }
    // The Dot row (DR-143): the tip, or the offer.
    const line = offer === 'offer' ? t('results.stuck') : t(tipFor(r, relaxed));
    new JellyBox(
      this,
      { x: 224, y: top + 136, w: 512, h: 88 },
      { fill: 'secondary', shade: null, radius: 16, shadowY: 3 },
    );
    image(this, 256, top + 180, 'dot.avatar').setDisplaySize(56, 56);
    bodyFit(this, 296, top + 146, line, 'body', cssColor.ink, 428, 3);
    if (offer === 'offer') {
      this.addButton(
        'hint',
        { x: 224, y: top + 244, w: 512, h: 72 },
        t('results.retryHint'),
        'primary',
        () => this.goTo(SCENE.battle, { kind: 'campaign', level: r.level, hint: true }, 'replace'),
      );
      this.addButton(
        'map',
        { x: 224, y: top + 324, w: 176, h: 72 },
        t('results.map'),
        'secondary',
        () => this.toMap(),
      );
      this.addButton(
        'skip',
        { x: 416, y: top + 324, w: 320, h: 72 },
        t('results.skip'),
        'secondary',
        () => {
          this.svc.update((s) => recordSkip(s, r.level));
          this.goBackTo(SCENE.levelSelect, 1, 'ui', { skipped: r.level });
        },
      );
    } else {
      this.addButton(
        'map',
        { x: 224, y: top + 324, w: 176, h: 72 },
        t('results.map'),
        'secondary',
        () => this.toMap(),
      );
      this.addButton(
        'retry',
        { x: 416, y: top + 324, w: 320, h: 72 },
        t('results.retry'),
        'primary',
        () => this.retry(r),
      );
    }
  }

  private retry(r: CampaignResult): void {
    this.goTo(SCENE.battle, { kind: 'campaign', level: r.level }, 'replace');
  }

  private toMap(): void {
    this.goBackTo(SCENE.levelSelect, 1, 'ui');
  }

  // ------------------------------------------------------------- Level 0

  /** Part 1 is over (DR-070): the Ready card, then the intro card; Skip goes to the Level 1 flow. */
  private buildPractice(): void {
    this.live = true;
    this.facts.live = true;
    this.facts.card = 'ready';
    openReadyCard({
      scene: this,
      focus: this.focus,
      nav: this.host.nav,
      onGo: () => this.openIntro(),
      onSkip: () => this.toLevelOne(),
    });
  }

  /** DR-153: reached from the Ready card, so "Not now" goes to Level 1, not the map. */
  private openIntro(): void {
    const def = level0Def('preview');
    if (!def) {
      this.toLevelOne();
      return;
    }
    this.facts.card = 'intro';
    openPreviewIntro({
      scene: this,
      focus: this.focus,
      nav: this.host.nav,
      state: previewIntro(this.svc.save, previewSaved(this.svc.store)),
      numbers: previewNumbers(def.file),
      onGo: () => this.startPreview(),
      onNotNow: () => this.toLevelOne(),
    });
  }

  private startPreview(): void {
    launchPreview({
      scene: this,
      focus: this.focus,
      nav: this.host.nav,
      store: this.svc.store,
      start: (data) => this.goTo(SCENE.battle, data, 'replace'),
    });
  }

  /** The Level 1 flow: its comic if unseen, then the Battle (DR-153). */
  private toLevelOne(): void {
    const step = levelOneStep(this.svc.save);
    this.goTo(step.scene === 'comic' ? SCENE.comic : SCENE.battle, step.data, 'replace');
  }

  /**
   * DR-154: the Preview card (128,60,704,420). Hero art 240x300 on the left, the copy and one
   * reward row on the right, "Let's go!" to the Level 1 flow. A replay greys the reward ("Already
   * collected") and offers Back to map / Play again; nothing was saved.
   */
  private buildPreview(r: PreviewResultData): void {
    this.facts.card = 'preview';
    this.facts.replay = r.replay;
    this.facts.rewards = r.rewards.map((g) => g.id);
    new Panel(this, PV);
    this.hero = image(
      this,
      PV_HERO.x,
      PV_HERO.y,
      r.won ? 'ant.hero.blue.cocky' : 'ant.hero.blue.lose',
    ).setDisplaySize(PV_HERO.w, PV_HERO.h);
    const cx = PV.x + 288;
    const cw = PV.x + PV.w - 24 - cx;
    let y = PV.y + 48;
    if (r.won) {
      titleLines(this, cx, y, t('preview.winTitle'), cw, 40);
      y += 92;
    } else {
      // "Dizzy!" in the 64 display face (DR-154).
      const l = new BitmapLabel(
        this,
        cx,
        y + 8,
        display(t('results.dizzy')),
        'display',
        color.secondary,
        color.ink,
      );
      l.setTextOrigin(0, 0.5);
      l.fitTo(display(t('results.dizzy')), cw);
      y += 64;
    }
    bodyFit(
      this,
      cx,
      y,
      t(r.won ? 'preview.winBody' : 'preview.loseBody'),
      'body',
      cssColor.ink,
      cw,
      3,
    );
    const fresh = !r.replay && r.rewards.length > 0;
    // The buttons' row; the reward row sits 12 above it, as wide as the copy column, so the
    // longest reward name fits at en-XA (DR-087) and nothing runs under the buttons.
    const by = PV.y + PV.h - 24 - 72;
    const rowH = r.won ? 64 : 88;
    const row = { x: cx, y: by - 12 - rowH, w: cw, h: rowH };
    this.facts.rewardRow = row;
    this.facts.buttonsY = by;
    this.facts.anchor = PREVIEW_ANCHOR;
    this.facts.heroRect = {
      x: PV_HERO.x - PV_HERO.w / 2,
      y: PV_HERO.y - PV_HERO.h,
      w: PV_HERO.w,
      h: PV_HERO.h,
    };
    new JellyBox(this, row, {
      fill: r.replay ? 'panel' : 'secondary',
      shade: null,
      radius: 16,
      shadowY: 3,
    });
    if (r.replay) {
      // Stone-outlined: a stone ring just inside the plum outline.
      this.add
        .graphics()
        .lineStyle(3, color.disabled, 1)
        .strokeRoundedRect(row.x + 4, row.y + 4, row.w - 8, row.h - 8, 12);
    }
    const artX = row.x + (r.won ? 32 : 52);
    const artY = row.y + row.h / 2;
    const art = r.won
      ? trinketIcon(this, 'trinket.brass-doorknob-pin', 40)
      : stickerArt(this, 0, 80);
    art.setPosition(artX, artY);
    if (r.replay) art.setAlpha(0.45);
    const textX = row.x + (r.won ? 64 : 104);
    const textW = row.x + row.w - 12 - textX - (r.replay ? 28 : 0);
    const name = t(r.won ? 'trinket.brassDoorknobPin' : 'sticker.braveScout');
    const nameL = new BitmapLabel(this, textX, artY - 10, name, 'label', color.ink);
    nameL.setTextOrigin(0, 0.5);
    nameL.fitTo(name, textW);
    const caption = r.replay ? t('preview.collected') : r.won ? t('preview.pinCaption') : '';
    if (caption) bodyFit(this, textX, artY + 6, caption, 'caption', cssColor.ink, textW);
    else nameL.setY(artY);
    if (r.replay) {
      image(this, row.x + row.w - 24, row.y + 20, 'ui.icon.check')
        .setDisplaySize(24, 24)
        .setTint(color.success);
    }
    // The worn trinket (DR-162); a pin earned just now flies there first.
    const worn = this.svc.save.wardrobe['0']?.trinket ?? null;
    const pinFlies = fresh && r.won;
    if (worn && !(pinFlies && worn === 'trinket.brass-doorknob-pin')) {
      trinketIcon(this, worn, 48).setPosition(PREVIEW_ANCHOR.x, PREVIEW_ANCHOR.y);
    }
    if (pinFlies) this.flyPin(artX, artY);
    else if (fresh) this.peelIn(art);
    if (!r.replay) {
      this.addButton('go', { x: cx, y: by, w: 280, h: 72 }, t('intro.go'), 'primary', () =>
        this.toLevelOne(),
      );
      return;
    }
    this.addButton('map', { x: cx, y: by, w: 200, h: 72 }, t('preview.backToMap'), 'primary', () =>
      this.toMap(),
    );
    this.addButton(
      'again',
      { x: cx + 216, y: by, w: cw - 216, h: 72 },
      t('levelSelect.playAgain'),
      'secondary',
      () => this.startPreview(),
    );
  }

  /** DR-154: the pin flies to the hero's cap anchor, beside the cap inside the hero (J26), in 1500 ms. */
  private flyPin(x: number, y: number): void {
    const pin = trinketIcon(this, 'trinket.brass-doorknob-pin', 40).setPosition(x, y);
    pin.setDepth(10);
    if (reducedMotion()) {
      pin.setPosition(PREVIEW_ANCHOR.x, PREVIEW_ANCHOR.y).setScale(1.2);
      return;
    }
    this.previewFx = this.tweens.add({
      targets: pin,
      x: PREVIEW_ANCHOR.x,
      y: PREVIEW_ANCHOR.y,
      scale: 1.2,
      duration: motionMs(1500),
      ease: 'Cubic.InOut',
      onComplete: () => {
        if (!pin.scene) return;
        this.previewFx = null;
      },
    });
  }

  /** DR-154: the Brave Scout sticker peels in (80 px, 1200 ms). */
  private peelIn(art: Phaser.GameObjects.Container): void {
    if (reducedMotion()) return;
    art.setScale(0.2).setAngle(-24).setAlpha(0);
    this.previewFx = this.tweens.add({
      targets: art,
      scale: 1,
      angle: 0,
      alpha: 1,
      duration: motionMs(1200),
      ease: 'Back.Out',
      onComplete: () => {
        if (!art.scene) return;
        this.previewFx = null;
      },
    });
  }

  // -------------------------------------------------------------- versus

  private buildVersus(r: VersusResult): void {
    new Panel(this, { x: 140, y: 40, w: 680, h: 448 });
    const draw = r.winner === null;
    const team = (r.winner ?? 0) as 0 | 1;
    const fill: ColorToken = draw ? 'ink-soft' : team === 0 ? 'team-a' : 'team-b';
    const shade: ColorToken = draw ? 'ink' : team === 0 ? 'team-a-shade' : 'team-b-shade';
    new JellyBox(this, { x: 164, y: 64, w: 632, h: 88 }, { fill, shade, radius: 24, shadowY: 4 });
    const badge = (x: number, key: string) => image(this, x, 108, key).setDisplaySize(56, 56);
    badge(204, draw ? 'ui.badge.blue' : team === 0 ? 'ui.badge.blue' : 'ui.badge.amber');
    badge(756, draw ? 'ui.badge.amber' : team === 0 ? 'ui.badge.blue' : 'ui.badge.amber');
    const text = draw ? t('hud.draw') : t('hud.wins', { name: r.names[team] });
    const label = new BitmapLabel(
      this,
      480,
      106,
      display(text),
      'display',
      color['meaning-white'],
      color.ink,
    );
    label.setTextOrigin(0.5, 0.5);
    label.fitTo(display(text), 480);
    // Winner (cocky) at 420,164; the other (dizzy) at 300, smaller.
    const pose = (tm: number, p: string) => `ant.hero.${tm === 0 ? 'blue' : 'amber'}.${p}`;
    if (draw) {
      image(this, 330, 314, pose(0, 'idle')).setDisplaySize(96, 120);
      image(this, 630, 314, pose(1, 'idle')).setDisplaySize(96, 120);
    } else {
      image(this, 480, 314, pose(team, 'win')).setDisplaySize(120, 150);
      image(this, 340, 314, pose(1 - team, 'lose')).setDisplaySize(72, 90);
    }
    // Stats row (164,316,632,56) sits below the heroes.
    for (let tm = 0; tm < 2; tm++) {
      const x = 164 + tm * 316;
      image(this, x + 24, 344, tm === 0 ? 'ui.badge.blue' : 'ui.badge.amber').setDisplaySize(
        40,
        40,
      );
      bodyFit(this, x + 52, 322, r.names[tm] ?? '', 'body', cssColor.ink, 120, 1, true);
      const alive = Math.max(0, r.setup.ants - (r.ko[tm] ?? 0));
      for (let k = 0; k < r.setup.ants; k++) {
        this.add
          .circle(
            x + 196 + k * 18,
            334,
            7,
            k < alive ? color[tm === 0 ? 'team-a' : 'team-b'] : color.disabled,
          )
          .setStrokeStyle(2, color.ink);
      }
      bodyFit(
        this,
        x + 52,
        340,
        t('results.turns', { n: r.turns[tm] ?? 0 }),
        'caption',
        cssColor.ink,
        200,
      );
    }
    this.addButton(
      'title',
      { x: 164, y: 392, w: 176, h: 72 },
      t('results.title'),
      'secondary',
      () => this.goBackTo(SCENE.title, 2, 'ui'),
    );
    this.addButton(
      'setup',
      { x: 356, y: 392, w: 176, h: 72 },
      t('results.setup'),
      'secondary',
      () => this.toSetup(),
    );
    this.addButton('rematch', { x: 548, y: 392, w: 248, h: 72 }, t('hud.rematch'), 'primary', () =>
      // Rematch: the same setup, a fresh match seed (DR-182); nothing is written.
      this.goTo(
        SCENE.battle,
        { kind: 'versus', setup: r.setup, matchSeed: newMatchSeed(Math.random) },
        'replace',
      ),
    );
  }

  private toSetup(): void {
    this.goBackTo(SCENE.twoPlayerSetup, 1, 'ui');
  }

  // ------------------------------------------------------------- reveal

  private addButton(
    id: string,
    rect: { x: number; y: number; w: number; h: number },
    label: string,
    variant: 'primary' | 'secondary',
    act: () => void,
  ): void {
    const b = this.button(id, rect, label, variant, act);
    b.setVisible(false).setAlpha(0);
    this.buttons.push(b);
  }

  private startReveal(): void {
    const reduced = reducedMotion();
    const rows = this.reveal.length;
    for (let i = 0; i < rows; i++) {
      const at = reduced ? 0 : (ROW_MS[i] ?? 0);
      this.time.delayedCall(at, () => this.showRow(i));
    }
    this.time.delayedCall(reduced ? 200 : LIVE_MS, () => this.goLive());
  }

  private showRow(i: number): void {
    if (this.revealed > i) return;
    this.revealed = i + 1;
    for (const o of this.reveal[i] ?? []) {
      this.tweens.add({ targets: o, alpha: 1, duration: motionMs(160) });
    }
  }

  private goLive(): void {
    if (this.live) return;
    this.live = true;
    // DR-154: a tap skips the reward animation.
    if (this.previewFx?.isPlaying()) this.previewFx.complete();
    for (let i = 0; i < this.reveal.length; i++) this.showRow(i);
    for (const b of this.buttons) {
      (b as unknown as { setVisible(v: boolean): void }).setVisible(true);
      b.setAlpha(1);
    }
    // After a beat: the Enter that skipped the reveal must not also press Next.
    // The test hook says "live" only once the default button holds the focus (a race seen
    // in CI: an Enter in that frame fell on no button).
    this.time.delayedCall(0, () => {
      this.focus.focus(
        this.hit.go
          ? 'go'
          : this.hit.next
            ? 'next'
            : this.hit.rematch
              ? 'rematch'
              : this.hit.retry
                ? 'retry'
                : 'map',
      );
      this.facts.live = true;
      this.startRewards();
    });
  }

  private skipReveal(): void {
    this.goLive();
  }

  private bindKeys(): void {
    const key = (e: KeyboardEvent) => {
      if (e.repeat) return;
      // A sheet (the weapon card, the name picker), a confirm or an HTML overlay owns the keys.
      if (sheetOpen() || modalOpen() || htmlOverlayOpen()) return;
      if (!this.live) {
        if (e.key === 'Enter' || e.key === ' ') this.skipReveal();
        return;
      }
      if ((e.key === 'r' || e.key === 'R') && this.res.kind === 'campaign') this.retry(this.res);
    };
    window.addEventListener('keydown', key);
    this.events.once('shutdown', () => window.removeEventListener('keydown', key));
  }

  protected override onBack(action: NavAction, source: BackSource): void {
    if (action.kind !== 'resultsExit') return;
    if (this.res.kind === 'versus') this.goBackTo(SCENE.twoPlayerSetup, 1, source);
    else this.goBackTo(SCENE.levelSelect, 1, source);
  }
}
