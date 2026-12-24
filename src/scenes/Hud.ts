/**
 * Battle HUD scene (HANDOFF §3 stage 5; UI.md §4.5; DR-120 to DR-131,
 * DR-183, J33, J38, J46, J49).
 *
 * Runs above Battle with its own camera at zoom S, so fixed HUD rects never
 * move with the gameplay zoom. It reads sim state and sends commands through
 * the link (`match.push`) only (DR-010, DR-015). Every pointer is tracked on
 * its own (three active pointers, DR-013). Battle keys (DR-121) use `window`
 * listeners, never Phaser's key queue (stage 4 lesson). FocusManager stays
 * off in Battle (DR-086).
 *
 * Z-order (DR-120): team frame < world indicators < HUD < notices < gate;
 * Pause is its own scene above.
 */

import * as Phaser from 'phaser';
import { ANT_SIDE } from '../assets/manifest';
import { applyScreenCamera, REG_RENDER_SCALE } from '../boot/config';
import type { RenderScale } from '../boot/renderScale';
import { startWeapon } from '../game/battleStart';
import { type BattleStart, SCENE } from '../game/flow';
import {
  L0_PLAYER,
  nextShown,
  playerTurnsDone,
  practiceFirst,
  REG_PRACTICE_FIRST,
  SNEAK_WEAPONS,
  type SneakChip,
  sneakChip,
  sneakOffered,
  weaponAfterShot,
} from '../game/level0';
import { htmlOverlayOpen } from '../html/overlayState';
import { type CampaignPlan, campaignPlan, SEEN, WIND_TIP } from '../hud/campaignTips';
import {
  Dial,
  FireButton,
  HoldButton,
  logicalPoint,
  PowerSlider,
  WeaponSlot,
} from '../hud/controls';
import { DotCard } from '../hud/dotCard';
import { type CardId, type CardView, DotTipQueue, type TipInput } from '../hud/dotTipQueue';
import { type HudLayout, hit, hudLayout } from '../hud/layout';
import { type BattleLink, screenToWorld, worldToScreen } from '../hud/link';
import { NOTICE, NoticeQueue } from '../hud/notices';
import {
  AntPop,
  AntTag,
  BossPlate,
  DamagePop,
  EdgeIndicator,
  type EffectChip,
  EffectsRow,
  GateButton,
  MoveBar,
  NoticeView,
  TeamFrame,
  TeamPill,
  TurnPlate,
  teamFill,
  WindChip,
} from '../hud/readouts';
import { trayWeapons } from '../hud/tray';
import { WeaponIntro, type WeaponIntroResult } from '../hud/weaponIntro';
import { cueLine, signedLevel, windAngle, windChips } from '../hud/windChips';
import { type StringKey, t } from '../i18n';
import {
  type Aim,
  ANGLE_STEP,
  clampAngle,
  clampPower,
  dialAim,
  POWER_STEP,
  Repeater,
  SLING,
  sliderPower,
  slingAim,
} from '../input/aim';
import { actionOf, type BattleAction, HELD, pickIndex } from '../input/keys';
import { levelKey } from '../levels/catalog';
import { loadedLevel } from '../levels/store';
import { clampCentre } from '../render/camera';
import { columnState } from '../render/updraft';
import { REG_SAVE, type SaveService } from '../save/service';
import { bossView } from '../sim/boss';
import { FLIP_COST, HOP_COST, isActive } from '../sim/movement';
import { ANT_CAPSULE } from '../sim/physics';
import { HONEY_HEAL } from '../sim/pickups';
import { GATE_LOCKOUT_TICKS, GATE_PAN_TICKS, type MatchEvent } from '../sim/turn';
import type { WeaponId } from '../sim/weapons/types';
import { modalOpen } from '../ui/ConfirmModal';
import { Button, IconButton, Panel } from '../ui/components';
import { type LayoutService, REG_LAYOUT, type Rect, screenSize, worldOffset } from '../ui/layout';
import { motionMs, reducedMotion } from '../ui/motion';
import { BitmapLabel } from '../ui/text';
import { color, tokens } from '../ui/theme';

export const HUD_KEY = 'hud';

const D = { frame: 0, world: 10, hud: 100, tray: 150, notice: 200, gate: 300 } as const;
/** DR-120: a control over the active ant fades to 40%; DR-123: dim to 55% after the shot. */
const OVER_ANT_ALPHA = 0.4;
const RETREAT_DIM = 0.55;
/** DR-129 / DR-121: in a bot's turn the dial and slider mirror its aim at 55%, not interactive. */
const BOT_MIRROR = 0.55;
/** DR-183: the first turn's coin-flip pop. */
const COIN_MS = 1000;
/** DR-128: hits within 300 ms are summed. */
const SUM_MS = 300;

export interface HudState {
  phase: string;
  team: number;
  ant: number;
  weapon: WeaponId;
  aim: Aim;
  facing: number;
  fire: string;
  gate: boolean;
  gateLocked: boolean;
  coin: boolean;
  plate: string;
  wind: number;
  /** The wind's vertical level, up positive (the Garden's swirl). */
  windUp: number;
  timer: number | null;
  /** False while the turn timer waits for the first input (OVR-014). */
  timerStarted: boolean;
  /** Per ant: is its tag on screen (OVR-018, D03). */
  tags: boolean[];
  /** The walk bar next to the ant is on screen (OVR-018, D08). */
  moveBar: boolean;
  /** The text of the notice showing, if any. */
  noticeText: string | null;
  /** The banner's lines as drawn: a cut line ends in "…". */
  noticeDrawn: string[];
  /** The weapon tray pop-up is open (OVR-019). */
  trayOpen: boolean;
  /** The weapons in the tray, in slot order (A3: the level's kit, plus offered Sneak Shots). */
  tray: string[];
  /** Per team, the full length of its HP bar (DR-128: the team's starting HP). */
  teamMax: [number, number];
  find: boolean;
  preview: boolean;
  /** A bot match (proposed OVR-020): is it the bot's turn, and the aim the dial and slider mirror. */
  bot: { turn: boolean; mirror: { angleDeci: number; powerMille: number } | null } | null;
  ammo: Record<string, number>;
  active: Record<string, boolean>;
  alpha: Record<string, number>;
  /** What the dial and the power slider show now (in a bot's turn, its mirrored aim). */
  shown: { angleDeci: number; facing: number; powerMille: number };
  notice: string | null;
  ended: boolean;
  /** The campaign's scripted moments (CP1 A1), or null outside a campaign level. */
  campaign: {
    cards: string[];
    dot: CardView | null;
    gaugeRing: boolean;
    weaponCard: string | null;
    newTag: string | null;
    pulse: string | null;
    pulsing: boolean;
  } | null;
  /**
   * A boss level (DR-126), or null: the plate (name, HP, segments, phase), the cued trick
   * (the dashed Next chip and the ghost arrow) and the trick in force (the solid chip).
   */
  boss: {
    name: string;
    hp: number;
    maxHp: number;
    segments: number;
    phase: number;
    /** The plate is drawn (it replaces the Team B pill). */
    plate: boolean;
    /** `level`: the wind level it sets (null for an updraft); `mul`: the updraft multiplier (1 otherwise). */
    next: { trick: string; level: number | null; mul: number } | null;
    active: { trick: string; level: number | null; mul: number; roundsLeft: number } | null;
    /** The ghost level on the wind readout, or null. */
    ghost: number | null;
  } | null;
  /** The effects row's chips: "next:…" / "solid:…" for a boss's, "updraft:…" for a Column's,
   *  "gust:…", "up:…" and "down:…" for the wind (DR-125). */
  chips: string[];
  /** Level 0 (DR-151, DR-152, DR-153), or null. */
  level0: {
    next: boolean;
    chips: Record<string, SneakChip>;
    dot: CardView | null;
    oneTry: boolean;
  } | null;
}

export interface HudHook {
  ready: boolean;
  rects(): Record<string, Rect>;
  controls(): string[];
  state(): HudState;
  /** How many times the Hud has been built (a resize rebuilds it; tests wait on it). */
  builds(): number;
  /** Logical screen position of an ant's hurtbox centre. */
  antScreen(i: number): { x: number; y: number } | null;
  /** The drawn bounds of a button's face (C1: `level0Next`), or null when it is not built. */
  faceBounds(id: string): Rect | null;
}

declare global {
  interface Window {
    __hud?: HudHook;
  }
}

/** The small ▲ ▼ step buttons (OVR-027). */
const STEP_IDS = ['angleUp', 'angleDown', 'powerUp', 'powerDown'] as const;

export class Hud extends Phaser.Scene {
  private link!: BattleLink;
  private L!: HudLayout;
  private s: RenderScale = 1;
  private margins = { top: 16, right: 16, bottom: 16, left: 16 };
  // readouts
  private frame: TeamFrame | null = null;
  private pills: TeamPill[] = [];
  /** The boss plate in place of the Team B pill (DR-126), or null. */
  private bossPlate: BossPlate | null = null;
  private plate!: TurnPlate;
  private wind!: WindChip;
  private effects!: EffectsRow;
  private moveBar!: MoveBar;
  private tags: AntTag[] = [];
  private edgeShot!: EdgeIndicator;
  private edgeAnt: EdgeIndicator[] = [];
  private noticeView!: NoticeView;
  private gate!: GateButton;
  private band!: Phaser.GameObjects.Graphics;
  // controls
  private ctl: Record<string, HoldButton> = {};
  private dial!: Dial;
  private slider!: PowerSlider;
  private fireBtn!: FireButton;
  private slots: WeaponSlot[] = [];
  /** The weapons in the tray, in slot order: the level's kit, plus offered Sneak Shots (A3). */
  private trayList: WeaponId[] = [];
  private weaponBtn!: WeaponSlot;
  private trayPanel: Panel | null = null;
  /** The weapon tray pop-up is open (OVR-019). */
  private trayOpen = false;
  private pause!: IconButton;
  private find!: IconButton;
  // input state
  private reps: Record<string, Repeater> = {};
  private walkHeld = { left: false, right: false, last: 0 as -1 | 0 | 1 };
  private walkSent = { dir: 0, tick: -1 };
  private shiftPending = false;
  private drag: {
    id: number;
    mode: 'sling' | 'pan';
    sx: number;
    sy: number;
    lx: number;
    ly: number;
  } | null = null;
  // event state
  private eventIndex = 0;
  private shotSeen = new WeakMap<object, number>();
  private pending = new Map<number, { dmg: number; direct: boolean; t0: number }>();
  private notices = new NoticeQueue();
  private coinUntil = 0;
  private plateText = '';
  private ended = false;
  /** Real time the 2P gate first showed this TurnStart, or −1 (DR-183 lockout). */
  private gateShownAt = -1;
  /** A resize while paused rebuilds on resume, so the Hud stays frozen (DR-171). */
  private rebuildOnResume = false;
  /** Builds of this scene instance, kept over restarts (the test hook's `builds`). */
  private buildCount = 0;
  /** Ants whose tag a tap opened; they close at TurnEnd (OVR-018, D03). */
  private shownTags = new Set<number>();
  /** Hop and Flip hints already shown in this match (OVR-018, D07); kept over a rebuild. */
  private hinted = new Set<string>();
  private hintedFor: object | null = null;
  /** A world touch that may be a tap (moved less than the sling dead zone). */
  private tap: { id: number; x: number; y: number } | null = null;
  /** The tick a `ready` went out to start the timer, so one frame sends one (OVR-014). */
  private readySent = -1;
  /** The wind level shown last, for the change notice (OVR-018, D10). */
  private lastWind = Number.NaN;
  /** The first dew rise has had its notice (OVR-018, D11). */
  private dewSeen = false;
  private unsubs: (() => void)[] = [];
  // Level 0 (DR-151, DR-152)
  private nextBtn: Button | null = null;
  private nextShownAt = -1;
  private tips = new DotTipQueue();
  private tipsFor: object | null = null;
  private dotCard: DotCard | null = null;
  private tipRing: Phaser.GameObjects.Graphics | null = null;
  private tipRingTween: Phaser.Tweens.Tween | null = null;
  private tipRingFor = '';
  private sneakSeen = false;
  private lastPlayerTurn = 0;
  private oneTryPill: Phaser.GameObjects.Container | null = null;
  /** The Dot view drawn last and its side (the card is redrawn only on a change, C7). */
  private dotView: CardView | null = null;
  private dotRight = false;
  /** The tick and phase the Level 0 checks ran for (C7). */
  private level0Key = '';
  // The campaign's scripted moments (CP1 A1). Plan, queue and "New!" live as long as the match.
  private campaign: CampaignPlan | null = null;
  private campaignQueued = false;
  private newWeapon: WeaponId | null = null;
  /** The weapon card was closed in this match (a rebuild does not show it again). */
  private wcardDone = false;
  private wcard: WeaponIntro | null = null;
  private gaugeRing: Phaser.GameObjects.Graphics | null = null;
  private gaugeTween: Phaser.Tweens.Tween | null = null;
  private campaignKey = '';
  private campaignFirst = false;

  constructor() {
    super(HUD_KEY);
  }

  init(data: BattleLink): void {
    this.link = data;
    this.tags = [];
    this.edgeAnt = [];
    this.slots = [];
    this.trayList = [];
    this.pills = [];
    this.bossPlate = null;
    this.ctl = {};
    this.reps = {};
    this.unsubs = [];
    this.drag = null;
    this.frame = null;
    this.pending = new Map();
    this.notices = new NoticeQueue();
    this.shotSeen = new WeakMap();
    // Phaser reuses this instance across restarts: reset every per-run field.
    this.walkHeld = { left: false, right: false, last: 0 };
    this.walkSent = { dir: 0, tick: -1 };
    this.shiftPending = false;
    this.coinUntil = 0;
    this.plateText = '';
    this.ended = false;
    this.gateShownAt = -1;
    this.rebuildOnResume = false;
    this.shownTags = new Set();
    this.tap = null;
    this.readySent = -1;
    this.lastWind = Number.NaN;
    this.nextBtn = null;
    this.nextShownAt = -1;
    this.dotCard = null;
    this.tipRing = null;
    this.tipRingTween = null;
    this.tipRingFor = '';
    this.oneTryPill = null;
    this.dotView = null;
    this.dotRight = false;
    this.level0Key = '';
    this.wcard = null;
    this.gaugeRing = null;
    this.gaugeTween = null;
    this.campaignKey = '';
    this.campaignFirst = false;
  }

  create(): void {
    this.buildCount++;
    this.s = this.registry.get(REG_RENDER_SCALE) as RenderScale;
    // The Hud spans the whole W-wide screen, side strips included (OVR-013).
    applyScreenCamera(this.cameras.main, this.s, 'screen');
    const layoutService = this.registry.get(REG_LAYOUT) as LayoutService | undefined;
    const margins = layoutService?.margins ?? { top: 16, right: 16, bottom: 16, left: 16 };
    this.margins = margins;
    this.trayList = this.wantedTray();
    this.L = this.layout();
    const m = this.link.match;
    // Events already handled before a rebuild are not replayed.
    this.eventIndex = m.events.length;
    this.dewSeen = m.turns.dewRise > 0;
    if (this.hintedFor !== m) {
      this.hintedFor = m;
      this.hinted = new Set();
    }
    // The Dot tip queue lives as long as the match (a resize rebuild keeps what was shown).
    if (this.tipsFor !== m) {
      this.tipsFor = m;
      this.tips = new DotTipQueue();
      this.sneakSeen = false;
      this.lastPlayerTurn = 0;
      this.campaign = this.planCampaign();
      this.campaignQueued = false;
      this.wcardDone = false;
      this.newWeapon = this.campaign?.newWeapon ?? null;
      // CP1 B5: whether this Part 1 is the first, read before it marks `p1Done` (the Ready card).
      const save = this.saveSvc()?.save;
      if (this.link.level0?.practice && save)
        this.registry.set(REG_PRACTICE_FIRST, practiceFirst(save));
    }
    for (const shot of [...m.shots, ...(m.shot ? [m.shot] : [])])
      this.shotSeen.set(shot, shot.events.length);
    if (
      m.turns.turn === 0 &&
      m.phase === 'turnStart' &&
      this.link.versus &&
      m.turns.phaseTick < GATE_PAN_TICKS
    ) {
      this.coinUntil = this.time.now + COIN_MS;
    }

    this.buildReadouts(margins);
    this.buildControls();
    this.bindKeys();
    this.bindWorld();
    if (layoutService) {
      this.unsubs.push(
        layoutService.onResize(() => {
          if (this.link.paused) this.rebuildOnResume = true;
          else this.scene.restart(this.link);
        }),
      );
      const onResume = () => {
        if (this.rebuildOnResume) this.scene.restart(this.link);
      };
      this.events.on(Phaser.Scenes.Events.RESUME, onResume);
      this.unsubs.push(() => this.events.off(Phaser.Scenes.Events.RESUME, onResume));
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.wcard?.destroy();
      this.wcard = null;
      this.gaugeTween?.stop();
      for (const u of this.unsubs) u();
      this.link.preview = null;
      window.__hud = undefined;
    });
    this.installHook();
    this.sync(this.time.now);
  }

  // ---------------------------------------------------------------- build

  private buildReadouts(margins: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  }): void {
    const R = this.L.rects;
    const m = this.link.match;
    if (this.link.versus) {
      const safe = {
        x: margins.left,
        y: margins.top,
        w: screenSize.w - margins.left - margins.right,
        h: 540 - margins.top - margins.bottom,
      };
      this.frame = new TeamFrame(this, safe).setDepth(D.frame);
    }
    for (const a of m.ants) this.tags.push(new AntTag(this, a.team).setDepth(D.world));
    this.edgeShot = new EdgeIndicator(this, null).setDepth(D.world);
    for (let team = 0; team < 2; team++)
      this.edgeAnt.push(new EdgeIndicator(this, team).setDepth(D.world));
    this.band = this.add.graphics().setDepth(D.world);

    for (let team = 0; team < 2; team++) {
      const count = m.ants.filter((a) => a.team === team).length;
      const boss = m.boss;
      const bossTeam = boss ? (m.ants[boss.ant]?.team ?? -1) : -1;
      if (boss && team === bossTeam) {
        // DR-126: the boss plate replaces the Team B pill.
        const v = bossView(boss);
        this.bossPlate = new BossPlate(
          this,
          R.teamB as Rect,
          team,
          t(v.nameKey as StringKey),
          v.maxHp,
          v.segments,
        ).setDepth(D.hud);
        continue;
      }
      // DR-128: the bar is full at the team's real starting HP, not count × 100.
      const max = this.link.teamMax[team] ?? count * 100;
      this.pills.push(
        new TeamPill(this, (team === 0 ? R.teamA : R.teamB) as Rect, team, max).setDepth(D.hud),
      );
    }
    this.plate = new TurnPlate(this, R.plate as Rect, R.timer as Rect).setDepth(D.hud);
    this.wind = new WindChip(this, R.wind as Rect, t('hud.calm')).setDepth(D.hud);
    this.effects = new EffectsRow(this, R.effects as Rect).setDepth(D.hud);
    this.moveBar = new MoveBar(this, R.moveBar as Rect).setDepth(D.hud);
    this.noticeView = new NoticeView(this, R.notice as Rect).setDepth(D.notice);
    this.gate = new GateButton(this, R.gate as Rect, t('hud.tapToStart'), () =>
      this.passGate(),
    ).setDepth(D.gate);
    this.buildLevel0();
  }

  /**
   * Level 0: the Next pill (DR-151) and the "One try" pill (DR-153). Level 0 Practice and the
   * campaign's scripted moments (CP1 A1) get the Dot card, its ring and the gauge highlight.
   */
  private buildLevel0(): void {
    const l0 = this.link.level0;
    const R = this.L.rects;
    if (l0?.practice && R.level0Next) {
      this.nextBtn = new Button(this, {
        id: 'level0Next',
        rect: R.level0Next,
        label: t('hud.next'),
        variant: 'primary',
        onActivate: () => this.link.level0?.next(),
      }).setDepth(D.hud);
      this.nextBtn.setVisible(false);
    }
    if (l0?.practice || this.campaign) {
      this.dotCard = new DotCard(this, () => this.tips.tap(this.time.now)).setDepth(D.notice);
      this.tipRing = this.add.graphics().setDepth(D.hud + 1);
    }
    if (this.campaign?.gaugeRing) {
      // DR-051: the wind gauge's highlight during the player's first turn (a pulsing `info` ring).
      const r = R.wind as Rect;
      const g = this.add
        .graphics()
        .setDepth(D.hud + 1)
        .setVisible(false);
      g.lineStyle(4, color.info, 1).strokeRoundedRect(r.x - 8, r.y - 8, r.w + 16, r.h + 16, 20);
      this.gaugeRing = g;
      if (!reducedMotion())
        this.gaugeTween = this.tweens.add({
          targets: g,
          alpha: 0.35,
          duration: 450,
          yoyo: true,
          repeat: -1,
        });
    }
    const w = this.campaign?.weaponCard;
    if (w && !this.wcardDone) {
      this.wcard = new WeaponIntro(this, w, D.gate + 100, (r) => this.weaponCardClosed(w, r));
    }
    if (this.link.oneTry) {
      // DR-153 / J40: a non-interactive pill at 672,88,144,32, clear of Find-my-ant (TR anchored).
      const W = screenSize.w;
      const r = { x: W - 288, y: 88, w: 144, h: 32 };
      const pill = this.add.container(0, 0).setDepth(D.hud);
      const g = this.add.graphics();
      g.fillStyle(color.ink, 1).fillRoundedRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 19);
      g.fillStyle(color.secondary, 1).fillRoundedRect(r.x, r.y, r.w, r.h, 16);
      const label = new BitmapLabel(
        this,
        r.x + r.w / 2,
        r.y + r.h / 2,
        t('hud.oneTry'),
        'label',
        color.ink,
      );
      label.setTextOrigin(0.5, 0.5).setFontSize(18);
      pill.add([g, label]);
      this.oneTryPill = pill;
    }
  }

  // ------------------------------------------------------------ campaign

  /** The save, or null (the dev entry without menus still has one; tests may not). */
  private saveSvc(): SaveService | null {
    return (this.registry.get(REG_SAVE) as SaveService | undefined) ?? null;
  }

  /** Marks something as seen (OVR-036: a `tip.` entry in `unlocks`, cleared by Reset tips). */
  private markSeen(id: string): void {
    this.saveSvc()?.update((s) => {
      if (!s.unlocks.includes(id)) s.unlocks.push(id);
    });
  }

  /** The campaign's scripted Dot moments for this match (CP1 A1), or null outside a level. */
  private planCampaign(): CampaignPlan | null {
    const id = this.link.level;
    if (id === null || this.link.level0) return null;
    const file = loadedLevel(levelKey(id))?.file;
    if (!file) return null;
    const svc = this.saveSvc();
    // The Battle's start data says whether this is "Retry with a hint" and whether it resumed.
    const start = this.scene.get(SCENE.battle)?.sys.settings.data as Partial<BattleStart> | null;
    const campaignStart = start?.kind === 'campaign' ? start : null;
    return campaignPlan({
      level: { id, slot: file.slot, kit: file.kit, hint: file.hint ?? null },
      hintRetry: campaignStart?.hint === true,
      resumed: !!campaignStart?.resumed,
      showTips: svc?.settings.showTips ?? true,
      unlocks: svc?.save.unlocks ?? [],
      losses: svc?.save.progress[String(id)]?.losses ?? 0,
      relaxed: svc?.settings.relaxedTurns ?? false,
    });
  }

  /** DR-142: Later or Try it (or the 2200 ms close). Try it picks the weapon's tray slot. */
  private weaponCardClosed(w: WeaponId, r: WeaponIntroResult): void {
    this.wcard = null;
    this.wcardDone = true;
    this.markSeen(SEEN.card(w));
    if (r === 'try') {
      this.link.weapon[L0_PLAYER] = startWeapon(this.link.match, L0_PLAYER, w);
      if (this.link.weapon[L0_PLAYER] === w) this.clearNew(w);
    }
  }

  /** DR-124: the "New!" tag clears on the weapon's first pick. */
  private clearNew(w: WeaponId): void {
    if (this.newWeapon !== w) return;
    this.newWeapon = null;
    this.markSeen(SEEN.isNew(w));
  }

  /** The player's first turn is up (TurnStart or Aim): when the scripted moments show. */
  private firstTurn(): boolean {
    const m = this.link.match;
    return (
      m.turns.team === L0_PLAYER &&
      (m.phase === 'turnStart' || m.phase === 'aim') &&
      playerTurnsDone(m) === 0
    );
  }

  /** CP1 A1: the turn-1 Dot cards, the gauge highlight, the hint pulse and the "New!" tag. */
  private syncCampaign(now: number): void {
    const plan = this.campaign;
    if (!plan) return;
    const m = this.link.match;
    const key = `${m.tick}:${m.phase}`;
    if (key !== this.campaignKey) {
      this.campaignKey = key;
      const first = this.firstTurn();
      this.campaignFirst = first;
      if (first && !this.campaignQueued && !this.wcard) {
        this.campaignQueued = true;
        this.tips.script(plan.cards);
        if (plan.cards.includes('teach')) this.markSeen(SEEN.teach);
      }
    }
    this.gaugeRing?.setVisible(this.campaignFirst);
    if (plan.pulse) {
      const i = this.trayList.indexOf(plan.pulse);
      this.slots[i]?.setPulse(this.campaignFirst);
    }
    const nw = this.newWeapon;
    this.trayList.forEach((w, i) => {
      this.slots[i]?.setNewTag(w === nw ? t('wcard.new') : null);
    });
    this.syncDot(now);
  }

  /** The Dot card (or bubble) of the queue's current card, and the ring on its control. */
  private syncDot(now: number): void {
    const view = this.tips.update(now);
    const m = this.link.match;
    const right = (m.activeAnt?.x ?? 0) < 480;
    if (this.dotCard && (view !== this.dotView || right !== this.dotRight)) {
      this.dotView = view;
      this.dotRight = right;
      const slot = (right ? this.L.rects.dotRight : this.L.rects.dotLeft) as Rect;
      const text = view ? this.cardText(view.id) : { title: '', body: '' };
      this.dotCard.show(slot, view?.mode ?? null, text.title, text.body);
    }
    // The ring on the taught control, while the card is open.
    const target = view && view.mode === 'open' ? this.tipTarget(view.id) : null;
    const ringKey = target ?? '';
    if (this.tipRing && ringKey !== this.tipRingFor) {
      this.tipRingFor = ringKey;
      this.tipRingTween?.stop();
      this.tipRingTween = null;
      const g = this.tipRing.clear().setAlpha(1);
      const r = target ? this.L.rects[target] : undefined;
      if (r) {
        const sneak = view?.id === 'sneak';
        g.lineStyle(4, sneak ? color.action : color.info, 1);
        g.strokeRoundedRect(r.x - 8, r.y - 8, r.w + 16, r.h + 16, 20);
        if (!reducedMotion())
          this.tipRingTween = this.tweens.add({
            targets: g,
            alpha: 0.35,
            duration: sneak ? 300 : 450,
            yoyo: true,
            repeat: sneak ? 1 : -1,
          });
      }
    }
  }

  /** A card's title and body: the `tip.*` pair, or a title-less Dot line from the docs. */
  private cardText(id: CardId): { title: string; body: string } {
    if (id === 'teach') return { title: '', body: t(WIND_TIP) };
    if (id === 'hint') {
      const key = this.campaign?.hintKey ?? WIND_TIP;
      return { title: '', body: t(key as StringKey) };
    }
    return { title: t(`tip.${id}.title`), body: t(`tip.${id}.body`) };
  }

  /** A player input for the Dot tips (DR-151: the taught action closes, others collapse). */
  private tipInput(kind: TipInput): void {
    if (this.dotCard) this.tips.input(kind, this.time.now);
  }

  /** The HUD rect a tip points at (DR-151: a 4 px `info` ring, +8, pulsing at 900 ms). */
  private tipTarget(id: CardId): string | null {
    switch (id) {
      case 'move':
        return 'walkR';
      case 'aim':
        return 'dial';
      case 'power':
        return 'power';
      case 'fire':
        return 'fire';
      case 'hop':
        return 'hop';
      case 'dewdrop':
      case 'pollen':
      case 'grub':
      case 'roller':
      case 'plop':
      case 'sneak':
      case 'hint':
        return 'weapon';
      case 'wind':
      case 'teach':
        return 'wind';
    }
  }

  private syncLevel0(now: number): void {
    const l0 = this.link.level0;
    const p = l0?.practice;
    if (!l0 || !p) return;
    const m = this.link.match;
    // The sim only moves on a tick: the turn and offer checks run once per tick and phase (C7).
    const key = `${m.tick}:${m.phase}`;
    if (key !== this.level0Key) {
      this.level0Key = key;
      // Next pops in after the player's 3rd turn (220 ms), pulses 3 times, then stays still.
      const next = nextShown(m, p);
      if (this.nextBtn && next && !this.nextBtn.visible) {
        this.nextBtn.setVisible(true);
        if (this.nextShownAt < 0 && !reducedMotion()) {
          // The face is centred on the rect (the button container sits at the screen origin),
          // so the pop and the pulses scale about the pill's middle (C1).
          const btn = this.nextBtn;
          const face = btn.face;
          face.setScale(0.6);
          this.tweens.add({
            targets: face,
            scale: 1,
            duration: motionMs(220),
            ease: 'Back.Out',
            onComplete: () => {
              if (!btn.scene || !face.scene) return;
              this.tweens.add({ targets: face, scale: 1.08, duration: 300, yoyo: true, repeat: 2 });
            },
          });
        }
        this.nextShownAt = now;
      }
      // Tips: the player's turn n queues its cards at its TurnStart (DR-151 order).
      const mine = m.turns.team === L0_PLAYER && (m.phase === 'turnStart' || m.phase === 'aim');
      const turn = mine ? playerTurnsDone(m) + 1 : 0;
      if (mine && turn > this.lastPlayerTurn) {
        this.lastPlayerTurn = turn;
        this.tips.turnStarted(turn);
      }
      if (!this.sneakSeen && sneakOffered(m, p)) {
        this.sneakSeen = true;
        this.tips.sneakOffered();
      }
      this.syncTray();
      // DR-152: after a trial shot, Seed Spitter is reselected.
      const w = this.link.weapon[L0_PLAYER] ?? 'seed';
      if (SNEAK_WEAPONS.includes(w)) this.link.weapon[L0_PLAYER] = weaponAfterShot(m, w);
    }
    this.syncDot(now);
  }

  /** Every HUD rect for this screen, with the tray sized for `trayList` (DR-124). */
  private layout(): HudLayout {
    return hudLayout(
      this.margins,
      this.link.handed,
      {
        weapons: this.trayList.length,
        level0Next: this.link.level0?.practice != null,
        // DR-126: the Team B pill becomes the 72-tall boss plate.
        boss: this.link.match.boss !== null,
      },
      this.s,
      screenSize.w,
    );
  }

  /** The tray's weapons now (A3): the level's kit, plus the Sneak Shot chips once offered. */
  private wantedTray(): WeaponId[] {
    const m = this.link.match;
    const p = this.link.level0?.practice;
    const sneak = p && sneakOffered(m, p) ? SNEAK_WEAPONS.filter((w) => w in p.sneakShots) : [];
    return trayWeapons(m.kit, sneak);
  }

  /** The tray panel and its slots, one per tray weapon; rebuilt when the tray grows (DR-152). */
  private buildTray(): void {
    this.trayPanel?.destroy();
    for (const sl of this.slots) sl.destroy();
    this.slots = [];
    const R = this.L.rects;
    this.trayPanel = new Panel(this, R.tray as Rect, tokens.shadowY.sm).setDepth(D.tray);
    this.trayList.forEach((w, i) => {
      const slot = new WeaponSlot(this, i, this.L.slots[i] as Rect, w, () => {
        this.pickWeapon(w);
        this.setTray(false);
      }).setDepth(D.tray);
      slot.liveCheck = () => this.canAim();
      this.slots.push(slot);
    });
    this.setTray(false);
  }

  /** The tray grows to hold new weapons (the Sneak Shot offer): new rects, new slots. */
  private syncTray(): void {
    const want = this.wantedTray();
    if (want.join() === this.trayList.join()) return;
    const open = this.trayOpen;
    this.trayList = want;
    this.L = this.layout();
    this.buildTray();
    this.setTray(open);
  }

  private buildControls(): void {
    const R = this.L.rects;
    const hold = (
      id: string,
      opts: { icon?: string; label?: string; corner?: string },
      down: () => void,
      up?: () => void,
    ) => {
      const b = new HoldButton(this, {
        id,
        hit: R[id] as Rect,
        ...opts,
        onDown: down,
        ...(up ? { onUp: up } : {}),
      });
      b.setDepth(D.hud);
      this.ctl[id] = b;
      return b;
    };
    // Steppers share their repeaters with the keys (DR-121).
    this.reps.angleUp = new Repeater((c) =>
      this.nudgeAim(c ? ANGLE_STEP.coarse : ANGLE_STEP.fine, 0),
    );
    this.reps.angleDown = new Repeater((c) =>
      this.nudgeAim(-(c ? ANGLE_STEP.coarse : ANGLE_STEP.fine), 0),
    );
    this.reps.powerUp = new Repeater((c) =>
      this.nudgeAim(0, c ? POWER_STEP.coarse : POWER_STEP.fine),
    );
    this.reps.powerDown = new Repeater((c) =>
      this.nudgeAim(0, -(c ? POWER_STEP.coarse : POWER_STEP.fine)),
    );
    // Layout A (OVR-019, OVR-027): small ▲ ▼ beside the dial and the slider (D15 A). They share
    // the keys' repeaters: a tap steps once (1° or 1%), a hold repeats (DR-121).
    for (const [id, icon] of [
      ['angleUp', 'ui.icon.chevron-u'],
      ['angleDown', 'ui.icon.chevron-d'],
      ['powerUp', 'ui.icon.chevron-u'],
      ['powerDown', 'ui.icon.chevron-d'],
    ] as const) {
      hold(
        id,
        { icon },
        () => this.reps[id]?.down(performance.now()),
        () => this.reps[id]?.up(),
      );
    }
    hold(
      'walkL',
      { icon: 'ui.icon.chevron-l' },
      () => this.setWalk('left', true),
      () => this.setWalk('left', false),
    );
    hold(
      'walkR',
      { icon: 'ui.icon.chevron-r' },
      () => this.setWalk('right', true),
      () => this.setWalk('right', false),
    );
    // Icons in place of the words (OVR-018, D07).
    hold('hop', { icon: 'ui.icon.hop', corner: String(HOP_COST) }, () => this.jump('hop'));
    hold('flip', { icon: 'ui.icon.flip', corner: String(FLIP_COST) }, () => this.jump('flip'));

    this.dial = new Dial(
      this,
      R.dial as Rect,
      (px, py) => this.dialDrag(px, py),
      (dir) => this.nudgeAim(dir * ANGLE_STEP.fine, 0),
    ).setDepth(D.hud);
    this.slider = new PowerSlider(
      this,
      R.power as Rect,
      (py) =>
        this.setAim({ powerMille: sliderPower(this.slider.track.y, this.slider.track.h, py) }),
      (dir) => this.nudgeAim(0, dir * POWER_STEP.fine),
    ).setDepth(D.hud);
    this.fireBtn = new FireButton(this, R.fire as Rect, R.fireVisual as Rect, t('hud.fire'), () =>
      this.fire(false),
    ).setDepth(D.hud);
    // One weapon button; the tray pops up above it (OVR-019).
    this.weaponBtn = new WeaponSlot(this, 'weapon', R.weapon as Rect, this.weapon(), () =>
      this.toggleTray(),
    ).setDepth(D.hud);
    this.buildTray();
    const aimLive = () => this.canAim();
    const moveLive = () => this.canMove();
    for (const id of ['walkL', 'walkR', 'hop', 'flip']) {
      const b = this.ctl[id];
      if (b) b.liveCheck = moveLive;
    }
    for (const id of STEP_IDS) {
      const b = this.ctl[id];
      if (b) b.liveCheck = aimLive;
    }
    this.dial.liveCheck = aimLive;
    this.slider.liveCheck = aimLive;
    this.fireBtn.liveCheck = aimLive;
    this.weaponBtn.liveCheck = aimLive;
    this.pause = new IconButton(this, {
      id: 'pause',
      hit: R.pause as Rect,
      icon: 'ui.icon.pause',
      onActivate: () => this.link.openPause(),
    }).setDepth(D.hud);
    this.find = new IconButton(this, {
      id: 'find',
      hit: R.find as Rect,
      icon: 'ui.icon.target',
      onActivate: () => this.recentre(),
    }).setDepth(D.hud);
  }

  // ---------------------------------------------------------------- state

  private get team(): number {
    return this.link.match.turns.team;
  }

  private weapon(): WeaponId {
    return this.link.weapon[this.team] ?? 'seed';
  }

  private aim(): Aim {
    return this.link.aims.get(this.link.match.turns.ant, this.weapon());
  }

  private setAim(a: Partial<Aim>): void {
    if (!this.canAim()) return;
    this.startTimer();
    if (a.angleDeci !== undefined) this.tipInput('aim');
    if (a.powerMille !== undefined) this.tipInput('power');
    const cur = this.aim();
    this.link.aims.set(this.link.match.turns.ant, this.weapon(), { ...cur, ...a });
  }

  private nudgeAim(dAngle: number, dPower: number): void {
    const cur = this.aim();
    this.setAim({
      angleDeci: clampAngle(cur.angleDeci + dAngle),
      powerMille: clampPower(cur.powerMille + dPower),
    });
  }

  /** OVR-014: the player's first input of the turn starts a waiting timer (a logged `ready`). */
  private startTimer(): void {
    const m = this.link.match;
    if (!this.canAim() || m.turns.timerStarted || this.readySent === m.tick) return;
    this.readySent = m.tick;
    this.push({ kind: 'ready' });
  }

  private gateUp(): boolean {
    const m = this.link.match;
    return (
      this.link.versus &&
      m.phase === 'turnStart' &&
      m.turns.rules.gate &&
      !m.turns.turnLost &&
      !this.botTurn()
    );
  }

  /** A bot plays this turn (proposed OVR-020): the player's input is ignored, Pause still works. */
  private botTurn(): boolean {
    const b = this.link.bot;
    const m = this.link.match;
    return !!b && !m.over && m.turns.team === b.team;
  }

  private canAim(): boolean {
    const m = this.link.match;
    const a = m.activeAnt;
    return !this.link.paused && !this.botTurn() && m.phase === 'aim' && !!a && isActive(a);
  }

  private canMove(): boolean {
    const m = this.link.match;
    const a = m.activeAnt;
    return !this.link.paused && !this.botTurn() && m.turns.canMove && !!a && isActive(a);
  }

  // -------------------------------------------------------------- actions

  private push(cmd: Parameters<BattleLink['push']>[0]): boolean {
    return this.link.push(cmd);
  }

  private passGate(): void {
    if (this.time.now < this.coinUntil) {
      this.coinUntil = 0;
      return;
    }
    if (!this.gateUp() || this.gateLocked()) return;
    this.push({ kind: 'ready' });
  }

  /**
   * DR-183: the gate is locked for its first 400 ms on screen. The sim's own
   * lockout (pan + 400 ms) still applies; the coin pop can hide the gate past it.
   */
  private gateLocked(): boolean {
    const m = this.link.match;
    if (m.turns.phaseTick < GATE_PAN_TICKS + GATE_LOCKOUT_TICKS) return true;
    return this.gateShownAt < 0 || performance.now() - this.gateShownAt < 400;
  }

  /**
   * FIRE (DR-122, J8). Space and Enter also pass the 2P gate (DR-183); the
   * FIRE button never does (the gate's hit area is the gate button only).
   */
  private fire(fromKey = true): void {
    if (fromKey && this.gateUp()) {
      this.passGate();
      return;
    }
    if (!this.canAim()) {
      this.fireBtn.reject();
      return;
    }
    const a = this.aim();
    this.push({
      kind: 'fire',
      weapon: this.weapon(),
      angleDeci: a.angleDeci,
      powerMille: a.powerMille,
    });
    this.tipInput('fire');
  }

  private jump(kind: 'hop' | 'flip'): void {
    if (!this.canMove()) return;
    this.push({ kind });
    this.tipInput('hop');
    // The first press of each in a match shows a one-line hint (OVR-018, D07).
    if (!this.hinted.has(kind)) {
      this.hinted.add(kind);
      this.notices.push({
        text: t(kind === 'hop' ? 'hud.hopHint' : 'hud.flipHint'),
        priority: 'info',
        kind: 'toast',
        ms: NOTICE.toastMs,
      });
    }
  }

  private setWalk(side: 'left' | 'right', on: boolean): void {
    this.walkHeld[side] = on;
    if (on) this.tipInput('walk');
    if (on) this.walkHeld.last = side === 'left' ? -1 : 1;
  }

  private walkDir(): -1 | 0 | 1 {
    const { left, right, last } = this.walkHeld;
    if (left && right) return last;
    return left ? -1 : right ? 1 : 0;
  }

  private turnAround(): void {
    const a = this.link.match.activeAnt;
    if (!a || !this.canAim()) return;
    this.push({ kind: 'face', dir: a.facing > 0 ? -1 : 1 });
  }

  private applyFacing(f: 1 | -1): void {
    const a = this.link.match.activeAnt;
    if (a && a.facing !== f && a.state === 'ground') this.push({ kind: 'face', dir: f });
  }

  private dialDrag(px: number, py: number): void {
    if (!this.canAim()) return;
    const r = this.L.rects.dial as Rect;
    const a = this.link.match.activeAnt;
    const d = dialAim(
      r.x + r.w / 2,
      r.y + r.h / 2,
      px,
      py,
      this.aim().powerMille,
      (a?.facing ?? 1) as 1 | -1,
    );
    this.setAim({ angleDeci: d.angleDeci });
    this.applyFacing(d.facing);
  }

  private pickWeapon(w: WeaponId): void {
    if (!this.canAim()) return;
    const chip = this.chipOf(w);
    if (chip) {
      // DR-152: pressing a chip shows its tab ("Tunnel Grub / Unlocks at Level 14"); a tap arms
      // its one shot, a tap on the armed chip disarms it (Seed again), a tried chip only shows.
      this.notices.push({
        text: t('hud.chipTab', {
          name: t(`weapon.${w}`),
          unlocks: t('hud.unlocksAt', { n: this.link.level0?.practice?.sneakUnlocks[w] ?? 0 }),
        }),
        priority: 'info',
        kind: 'toast',
        ms: NOTICE.toastMs,
      });
      if (chip === 'hidden' || chip === 'tried') return;
      this.startTimer();
      this.link.weapon[this.team] = chip === 'armed' ? 'seed' : w;
      return;
    }
    const ammo = this.link.match.ammo[this.team]?.[w] ?? 0;
    if (!(ammo > 0)) return;
    this.startTimer();
    this.link.weapon[this.team] = w;
    if (this.team === L0_PLAYER) this.clearNew(w);
    if (w !== 'seed') this.tipInput(w);
  }

  /** The Sneak Shot chip state of a weapon for the player in Practice, or null. */
  private chipOf(w: WeaponId): SneakChip | null {
    const p = this.link.level0?.practice;
    if (!p || this.team !== L0_PLAYER || !(w in p.sneakShots)) return null;
    return sneakChip(this.link.match, p, w, this.weapon());
  }

  /** Opens or closes the weapon tray above the weapon button (OVR-019). */
  private setTray(open: boolean): void {
    this.trayOpen = open;
    this.trayPanel?.setVisible(open);
    // DR-152: before the offer the Sneak Shot slots are not there.
    this.trayList.forEach((w, i) => {
      this.slots[i]?.setOpen(open && this.chipOf(w) !== 'hidden');
    });
  }

  private toggleTray(): void {
    if (!this.canAim() && !this.trayOpen) return;
    this.startTimer();
    this.setTray(!this.trayOpen);
  }

  private cycleWeapon(dir: 1 | -1): void {
    if (!this.canAim()) return;
    const pool = this.link.match.ammo[this.team];
    if (!pool) return;
    // Only the tray's weapons (A3); the Sneak Shot chips are armed by a tap, never cycled to.
    const list = this.trayList.filter((w) => this.chipOf(w) === null);
    const n = list.length;
    const i0 = list.indexOf(this.weapon());
    for (let k = 1; k <= n; k++) {
      const w = list[(i0 + dir * k + n * 2) % n] as WeaponId;
      if (pool[w] > 0) {
        this.startTimer();
        this.link.weapon[this.team] = w;
        return;
      }
    }
  }

  private recentre(): void {
    const a = this.link.match.activeAnt;
    if (a) this.link.cam.recentre({ x: a.x, y: a.y - ANT_CAPSULE.centreUp }, this.time.now);
  }

  // ------------------------------------------------------------------ keys

  private bindKeys(): void {
    const down = (e: KeyboardEvent) => {
      if (this.link.paused || modalOpen() || htmlOverlayOpen()) return;
      if (this.wcard?.isOpen) {
        // The weapon card (DR-142) has the keys: Enter / Space is Try it (its default focus),
        // Esc / B is Later. Nothing reaches the battle under it.
        e.preventDefault();
        if (e.repeat) return;
        if (e.key === 'Enter' || e.key === ' ' || e.code === 'NumpadEnter') this.wcard.close('try');
        else if (e.key === 'Escape' || e.key === 'b' || e.key === 'B') this.wcard.close('later');
        return;
      }
      const a = actionOf(e);
      if (e.key !== 'Shift') this.shiftPending = false;
      if (!a) return;
      if (
        a === 'fire' ||
        a === 'nextWeapon' ||
        e.key.startsWith('Arrow') ||
        e.key.startsWith('Page')
      )
        e.preventDefault();
      if (e.repeat) return; // key repeat is ignored; held actions use their own repeat
      if (e.key === 'Shift') {
        // Shift is also the modifier for "+": it hops on release when no other key came (PROGRESS stage 5).
        this.shiftPending = true;
        return;
      }
      this.act(a, true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        if (this.shiftPending && !this.link.paused) this.act('hop', true);
        this.shiftPending = false;
        return;
      }
      const a = actionOf(e);
      if (a && HELD.has(a)) this.act(a, false);
    };
    const blur = () => this.releaseAll();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    this.unsubs.push(() => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    });
  }

  /** Releases every held key and button (pause, blur, rebuild). */
  releaseAll(): void {
    for (const r of Object.values(this.reps)) r.up();
    this.walkHeld = { left: false, right: false, last: 0 };
    for (const b of Object.values(this.ctl)) b.cancel();
    this.dial?.cancel();
    this.slider?.cancel();
    // A touch held across Pause must be lifted before it aims again (DR-171).
    this.drag = null;
  }

  private act(a: BattleAction, on: boolean): void {
    const pick = pickIndex(a);
    if (pick >= 0) {
      // Keys 1–6 pick the tray's slots in reading order (DR-121, DR-152).
      const w = this.trayList[pick];
      if (w) this.pickWeapon(w);
      return;
    }
    switch (a) {
      case 'walkLeft':
        this.setWalk('left', on);
        return;
      case 'walkRight':
        this.setWalk('right', on);
        return;
      case 'angleUp':
      case 'angleDown':
      case 'powerUp':
      case 'powerDown':
        if (on) this.reps[a]?.down(performance.now());
        else this.reps[a]?.up();
        return;
      case 'fire':
        this.fire();
        return;
      case 'hop':
      case 'flip':
        this.jump(a);
        return;
      case 'turn':
        this.turnAround();
        return;
      case 'prevWeapon':
        this.cycleWeapon(-1);
        return;
      case 'nextWeapon':
        this.cycleWeapon(1);
        return;
      case 'recentre':
        this.recentre();
        return;
      case 'pause':
        this.link.openPause();
        return;
      case 'fullscreen':
        if (this.scale.isFullscreen) this.scale.stopFullscreen();
        else this.scale.startFullscreen();
        return;
      case 'level0Next':
        // DR-151: the Next pill's key; only while the pill shows.
        if (this.nextBtn?.visible) this.link.level0?.next();
        return;
      case 'dotCard':
        // A tap on the card closes it; on the bubble it reopens the card for 8 s (DR-151).
        if (this.dotCard && this.tips.view()) this.tips.tap(this.time.now);
        return;
    }
  }

  // ----------------------------------------------------------- world drags

  private bindWorld(): void {
    this.input.on(
      'pointerdown',
      (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
        if (over.length > 0 || this.drag || this.link.paused) return;
        if (this.time.now < this.coinUntil) {
          this.coinUntil = 0;
          return;
        }
        const q = logicalPoint(this, p);
        this.tap = { id: p.id, x: q.x, y: q.y };
        if (this.trayOpen) {
          // A touch outside the tray closes it and does nothing else.
          this.setTray(false);
          this.tap = null;
          return;
        }
        const m = this.link.match;
        const a = m.activeAnt;
        const v = this.link.view();
        if (this.canAim() && a) {
          const c = worldToScreen(v, a.x, a.y - ANT_CAPSULE.centreUp);
          if (Math.hypot(q.x - c.x, q.y - c.y) / v.zoom <= SLING.grabR) {
            this.drag = { id: p.id, mode: 'sling', sx: q.x, sy: q.y, lx: q.x, ly: q.y };
            return;
          }
        }
        if (m.phase === 'aim')
          this.drag = { id: p.id, mode: 'pan', sx: q.x, sy: q.y, lx: q.x, ly: q.y };
      },
    );
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const d = this.drag;
      if (!d || d.id !== p.id || !p.isDown) return;
      const q = logicalPoint(this, p);
      if (d.mode === 'pan') {
        const z = this.link.view().zoom;
        this.link.cam.panBy(-(q.x - d.lx) / z, -(q.y - d.ly) / z);
      } else {
        const a = this.link.match.activeAnt;
        const s = slingAim(d.sx, d.sy, q.x, q.y, (a?.facing ?? 1) as 1 | -1);
        if (s) {
          this.setAim({ angleDeci: s.angleDeci, powerMille: s.powerMille });
          this.applyFacing(s.facing);
        }
      }
      d.lx = q.x;
      d.ly = q.y;
    });
    const end = (p: Phaser.Input.Pointer) => {
      if (this.drag?.id === p.id) this.drag = null;
      const tp = this.tap;
      if (tp?.id !== p.id) return;
      this.tap = null;
      const q = logicalPoint(this, p);
      if (!this.link.paused && Math.hypot(q.x - tp.x, q.y - tp.y) < SLING.deadZone) this.tapAt(q);
    };
    this.input.on('pointerup', end);
    this.input.on('pointerupoutside', end);
    this.input.on(
      'wheel',
      (
        _p: Phaser.Input.Pointer,
        over: Phaser.GameObjects.GameObject[],
        _dx: number,
        dy: number,
      ) => {
        // Wheel over the world cycles weapons (DR-121); the dial and slider handle their own.
        if (over.length === 0 && dy !== 0) this.cycleWeapon(dy > 0 ? 1 : -1);
      },
    );
  }

  /**
   * A tap on the world (OVR-018, D03; OVR-014): on the active ant it starts a
   * waiting timer; on another ant it opens or closes that ant's tag.
   */
  private tapAt(q: { x: number; y: number }): void {
    if (q.x < worldOffset() || q.x > worldOffset() + 960) return;
    const m = this.link.match;
    const v = this.link.view();
    const inside = (i: number) => {
      const a = m.ants[i];
      if (!a || !isActive(a)) return false;
      const r = this.antScreenRect(v, a.x, a.y);
      return q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y && q.y <= r.y + r.h;
    };
    if (m.phase !== 'matchEnd' && inside(m.turns.ant)) {
      this.startTimer();
      return;
    }
    for (let i = 0; i < m.ants.length; i++) {
      if (i === m.turns.ant || !inside(i)) continue;
      if (this.shownTags.has(i)) this.shownTags.delete(i);
      else this.shownTags.add(i);
      return;
    }
  }

  // ----------------------------------------------------------------- frame

  override update(time: number): void {
    this.sync(time);
  }

  private sync(now: number): void {
    const link = this.link;
    const m = link.match;
    const turns = m.turns;
    const phase = m.phase;
    const team = turns.team;
    const ant = m.activeAnt;
    const v = link.view();

    // Input repeats and the held walk (a held state, DR-015).
    if (!link.paused) {
      // Stepper repeats run on real time (DR-121 rates are per second of the player's hold).
      const real = performance.now();
      for (const r of Object.values(this.reps)) r.update(real);
    }
    const botTurn = this.botTurn();
    const want = this.canMove() || (phase === 'turnStart' && !botTurn) ? this.walkDir() : 0;
    if (
      !botTurn &&
      want !== turns.heldDir &&
      !(this.walkSent.dir === want && this.walkSent.tick === m.tick)
    ) {
      if (this.canMove() || phase === 'turnStart' || want === 0) {
        this.push({ kind: 'walk', dir: want });
        this.walkSent = { dir: want, tick: m.tick };
      }
    }

    this.consumeEvents(now);

    // Who is up.
    const names = link.names;
    const name = names[team] ?? '';
    const retreat = phase === 'resolve' && turns.retreatLeft > 0;
    const plateText = retreat
      ? t('hud.runForCover')
      : t(name.endsWith('s') ? 'hud.turnOfS' : 'hud.turnOf', { name });
    if (plateText !== this.plateText) {
      this.plateText = plateText;
      this.plate.setTeam(team, plateText);
    }
    let timer: number | null = null;
    if (retreat) {
      this.plate.setTimer('retreat', Math.ceil(turns.retreatLeft / 60));
    } else if (
      phase === 'resolve' ||
      phase === 'turnEnd' ||
      phase === 'matchEnd' ||
      turns.timerLeft === null
    ) {
      this.plate.setTimer('hidden', 0);
    } else {
      timer = Math.ceil(turns.timerLeft / 60);
      this.plate.setTimer('turn', timer);
    }
    this.frame?.show(team);
    for (const p of this.pills) {
      let hp = 0;
      for (const a of m.ants) if (a.team === p.team && isActive(a)) hp += a.hp;
      p.sync(hp, p.team === team && phase !== 'matchEnd');
    }
    const boss = m.boss ? bossView(m.boss) : null;
    if (boss && this.bossPlate)
      this.bossPlate.sync(
        boss.hp,
        this.bossPlate.team === team && phase !== 'matchEnd',
        boss.phase,
      );

    // Wind and effects (DR-125, DR-127). A change pops the gauge and shows a notice (OVR-018, D10).
    const gauge = m.world.wind.gauge(m.tick);
    const windLv = Math.round(gauge.level);
    // Only a TurnStart change is news; a wind that moves within a turn (Oscillate) is not.
    if (!Number.isNaN(this.lastWind) && windLv !== this.lastWind && phase === 'turnStart') {
      const sign = windLv > 0 ? `+${windLv}` : windLv < 0 ? `−${-windLv}` : '0';
      const up = Math.round(gauge.vertical);
      const text =
        up === 0
          ? t('hud.wind', { v: sign })
          : windLv === 0
            ? t(up > 0 ? 'hud.windUp' : 'hud.windDown', { n: Math.abs(up) })
            : t(up > 0 ? 'hud.windSideUp' : 'hud.windSideDown', { v: sign, n: Math.abs(up) });
      this.notices.push({
        text,
        priority: 'info',
        kind: 'toast',
        ms: NOTICE.toastMs,
      });
    }
    this.lastWind = windLv;
    this.wind.show(
      windLv,
      gauge.vertical,
      gauge.gust && windAngle(gauge.level, gauge.vertical) !== null ? m.turns.turn : null,
    );
    const chips: EffectChip[] = [];
    // DR-126: the boss's Next chip leads the row until the trick fires, then a solid chip.
    if (boss?.next)
      chips.push({
        text: t(boss.next.level === null ? 'hud.bossNext' : 'hud.bossNextAt', {
          trick: t(`bossTrick.${boss.next.name}` as StringKey),
          v: signedLevel(boss.next.level ?? 0),
          n: boss.next.inTurns,
        }),
        style: 'next',
      });
    if (boss?.active)
      chips.push({
        text: t(boss.active.backLevel === null ? 'hud.bossActive' : 'hud.bossActiveBack', {
          trick: t(`bossTrick.${boss.active.name}` as StringKey),
          v: signedLevel(boss.active.backLevel ?? 0),
          n: boss.active.roundsLeft,
        }),
        style: 'solid',
      });
    // DR-125: the "Gust" chip on a gust turn (dashed the turn before), "Up" / "Down" in a swirl.
    for (const c of windChips(gauge)) {
      if (c.kind === 'gust') chips.push({ text: t('hud.gust'), style: 'gust' });
      else if (c.kind === 'gustNext')
        chips.push({ text: t('hud.gustNext', { n: signedLevel(c.level) }), style: 'next' });
      else if (c.kind === 'calmNext') chips.push({ text: t('hud.calmNext'), style: 'next' });
      else chips.push({ text: t(`hud.${c.kind}`), style: c.kind, n: c.level });
    }
    // DR-125: the "Updraft" chip while a Column pulls, "×2" while a boss trick multiplies it.
    const col = columnState(m.world.wind, m.tick);
    if (col.zones.some((z) => z.dir < 0))
      chips.push({
        text: col.mul === 1 ? t('hud.updraft') : t('hud.updraftMul', { n: col.mul }),
        style: 'updraft',
      });
    // Not over a gust: arrows that point against a strong wind that blows now would mislead.
    this.wind.showGhost(gauge.gust ? null : (boss?.next?.level ?? null));
    const round = turns.round;
    const dewFrom = turns.rules.dewFromRound;
    if (round >= dewFrom) chips.push(t('hud.dewRising'));
    else if (round >= dewFrom - 3) chips.push(t('hud.dewIn', { n: dewFrom - round }));
    this.effects.show(chips);

    // Move bar: next to the ant, only while it walks, jumps or runs for cover (OVR-018, D08).
    const retreatF = retreat && turns.retreatLen > 0 ? turns.retreatLeft / turns.retreatLen : null;
    const moving =
      !!ant && isActive(ant) && this.canMove() && (turns.heldDir !== 0 || ant.state === 'air');
    const barOn = !!ant && isActive(ant) && (moving || (retreat && ant.budget > 0));
    this.moveBar.setVisible(barOn);
    if (barOn && ant) {
      const r = this.L.rects.moveBar as Rect;
      const feet = worldToScreen(v, ant.x, ant.y);
      const bx = Math.min(screenSize.w - 16 - r.w, Math.max(16, feet.x - r.w / 2));
      const by = Math.min(524 - r.h, feet.y + 8);
      this.moveBar.setPosition(Math.round((bx - r.x) * 2) / 2, Math.round((by - r.y) * 2) / 2);
      this.moveBar.show(ant.budget, retreatF);
    }
    const weapon = this.weapon();
    const pool = m.ammo[team];
    this.trayList.forEach((w, i) => {
      const chip = this.chipOf(w);
      const unlock = this.link.level0?.practice?.sneakUnlocks[w];
      if (chip && chip !== 'hidden') {
        this.slots[i]?.show({
          weapon: w,
          ammo: pool?.[w] ?? 0,
          selected: chip === 'armed',
          sneak: chip,
          ribbon: chip === 'tried' ? t('hud.tried') : t('hud.sneakRibbon', { n: unlock ?? '' }),
        });
      } else this.slots[i]?.show({ weapon: w, ammo: pool?.[w] ?? 0, selected: w === weapon });
    });
    this.weaponBtn.show({ weapon, ammo: pool?.[weapon] ?? 0, selected: false });
    // In a bot's turn the dial and slider mirror the bot's aim (DR-129).
    const aim = (botTurn ? link.bot?.aim : null) ?? this.aim();
    const facing = (ant?.facing ?? 1) as 1 | -1;
    this.dial.show(aim.angleDeci, facing);
    this.slider.show(aim.powerMille);

    // Control states.
    const gate = this.gateUp();
    const canAim = this.canAim();
    const canMove = this.canMove();
    const shotTaken = phase === 'fire' || phase === 'resolve';
    const aimDim = botTurn ? BOT_MIRROR : shotTaken ? RETREAT_DIM : 1;
    const airborne = ant?.state !== 'ground';
    const budget = ant?.budget ?? 0;
    const antRect = ant ? this.antScreenRect(v, ant.x, ant.y) : null;
    const over = (r: Rect) =>
      antRect !== null &&
      r.x < antRect.x + antRect.w &&
      antRect.x < r.x + r.w &&
      r.y < antRect.y + antRect.h &&
      antRect.y < r.y + r.h;
    const fade = (id: string, base: number) => {
      const r = this.L.rects[id] as Rect;
      return Math.min(base, over(r) ? OVER_ANT_ALPHA : 1);
    };
    this.weaponBtn.setLive(canAim).setDim(fade('weapon', aimDim));
    this.dial.setLive(canAim).setDim(fade('dial', aimDim));
    this.slider.setLive(canAim).setDim(fade('power', aimDim));
    this.slots.forEach((s) => {
      s.setLive(canAim);
    });
    for (const id of STEP_IDS) this.ctl[id]?.setLive(canAim).setDim(fade(id, aimDim));
    this.fireBtn.setLive(canAim).setDim(fade('fire', aimDim));
    const ringFire = turns.ring.pending.some((c) => c.kind === 'fire');
    this.fireBtn.setFireState(canAim ? (ringFire ? 'queued' : 'ready') : 'disabled', now);
    const moveIds: [string, number][] = [
      ['walkL', 0],
      ['walkR', 0],
      ['hop', HOP_COST],
      ['flip', FLIP_COST],
    ];
    for (const [id, cost] of moveIds) {
      const b = this.ctl[id];
      if (!b) continue;
      b.setLive(canMove);
      b.setStone(canMove && (airborne || (cost > 0 ? budget < cost : budget <= 0)));
      b.setDim(fade(id, 1));
    }
    this.pause.setAlpha(fade('pause', 1));
    const antOff = antRect
      ? antRect.x + antRect.w < worldOffset() ||
        antRect.x > worldOffset() + 960 ||
        antRect.y + antRect.h < 0 ||
        antRect.y > 540
      : false;
    // Compare with where the camera can actually centre (it is clamped to the world).
    const goal = ant ? clampCentre(ant.x, ant.y - ANT_CAPSULE.centreUp, v.zoom) : null;
    const far = goal ? Math.hypot(v.cx - goal.x, v.cy - goal.y) > 120 : false;
    const findOn = phase === 'aim' && !!ant && isActive(ant) && (far || antOff);
    this.find.setVisible(findOn);

    // The gate (DR-183, J46): after the 500 ms pan, locked for 400 ms; never during the coin pop.
    const coin = now < this.coinUntil;
    const gateShow = gate && !coin && turns.phaseTick >= GATE_PAN_TICKS;
    if (gateShow && this.gateShownAt < 0) this.gateShownAt = performance.now();
    if (!gateShow) this.gateShownAt = -1;
    this.gate.show(gateShow, team, this.gateLocked());

    // Notices: the coin flip first, then the queue (held during the gate and Pause).
    if (coin) {
      this.noticeView.show(t('hud.goesFirst', { name }), 'banner', teamFill(team));
    } else if (this.ended) {
      // The match-end banner stays.
    } else {
      const n = this.notices.update(now, gate || link.paused);
      this.noticeView.show(n ? n.text : null, n?.kind ?? 'banner');
    }
    if (phase === 'matchEnd' && !this.ended) this.showEnd();

    // Aim preview (drawn by Battle in the world, DR-129) and the sling band.
    link.preview =
      canAim && ant
        ? { ant: turns.ant, weapon, angleDeci: aim.angleDeci, powerMille: aim.powerMille }
        : null;
    this.band.clear();
    if (this.drag?.mode === 'sling' && ant) {
      const c = worldToScreen(v, ant.x, ant.y - ANT_CAPSULE.centreUp);
      this.band.lineStyle(6, color.ink, 1).lineBetween(c.x, c.y, this.drag.lx, this.drag.ly);
      this.band.lineStyle(2, color.secondary, 1).lineBetween(c.x, c.y, this.drag.lx, this.drag.ly);
    }

    this.syncLevel0(now);
    this.syncCampaign(now);
    this.syncTags(now, v);
    this.syncEdges(v);
    this.flushDamage(now, v);
    this.children.each((c) => {
      if (c instanceof DamagePop || c instanceof AntPop) {
        const p = worldToScreen(v, c.worldX, c.worldY);
        c.setPosition(p.x, p.y - (c instanceof DamagePop ? c.rise : 0));
      }
    });
  }

  private antScreenRect(v: { cx: number; cy: number; zoom: number }, x: number, y: number): Rect {
    const feet = worldToScreen(v, x, y);
    const w = ANT_SIDE.w * v.zoom;
    const h = ANT_SIDE.h * v.zoom;
    return { x: feet.x - w / 2, y: feet.y - h, w, h };
  }

  private syncTags(now: number, v: { cx: number; cy: number; zoom: number }): void {
    const m = this.link.match;
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    const activeIdx = m.phase === 'matchEnd' ? -1 : m.turns.ant;
    m.ants.forEach((a, i) => {
      const tag = this.tags[i];
      if (!tag) return;
      const active = i === activeIdx && isActive(a);
      // Only the active ant's tag, a tapped one, or a knock-out (OVR-018, D03).
      const want = active || this.shownTags.has(i) || !isActive(a);
      if (!want) {
        tag.setVisible(false);
        return;
      }
      if (!tag.finished) tag.setVisible(true);
      const feet = worldToScreen(v, a.x, a.y);
      const size = active ? { w: 96, h: 40 } : { w: 76, h: 32 };
      let y = feet.y - ANT_SIDE.h * v.zoom - 12;
      // Tags stay over the world strip (OVR-013).
      const x = Math.min(
        worldOffset() + 960 - size.w / 2,
        Math.max(worldOffset() + size.w / 2, feet.x),
      );
      // Overlapping tags are offset 36 px (DR-128).
      for (let k = 0; k < 4; k++) {
        const hitTag = placed.some(
          (p) => Math.abs(p.x - x) < (p.w + size.w) / 2 && Math.abs(p.y - y) < (p.h + size.h) / 2,
        );
        if (!hitTag) break;
        y -= 36;
      }
      placed.push({ x, y, ...size });
      tag.show(
        { x, y, team: a.team, hp: Math.max(0, Math.round(a.hp)), active, ko: !isActive(a) },
        now,
      );
    });
  }

  private syncEdges(v: { cx: number; cy: number; zoom: number }): void {
    const m = this.link.match;
    const body = m.shot?.bodies[0];
    if (body) {
      const p = worldToScreen(v, body.p.x, body.p.y);
      const c = screenToWorld(
        v,
        Math.min(worldOffset() + 936, Math.max(worldOffset() + 24, p.x)),
        Math.min(350, Math.max(188, p.y)),
      );
      this.edgeShot.point(p.x, p.y, Math.hypot(body.p.x - c.x, body.p.y - c.y));
    } else {
      this.edgeShot.setVisible(false);
    }
    const ant = m.activeAnt;
    this.edgeAnt.forEach((e, team) => {
      if (!ant || ant.team !== team || !isActive(ant) || m.phase === 'matchEnd') {
        e.setVisible(false);
        return;
      }
      const p = worldToScreen(v, ant.x, ant.y - ANT_CAPSULE.centreUp);
      const c = screenToWorld(
        v,
        Math.min(worldOffset() + 936, Math.max(worldOffset() + 24, p.x)),
        Math.min(350, Math.max(188, p.y)),
      );
      e.point(p.x, p.y, Math.hypot(ant.x - c.x, ant.y - ANT_CAPSULE.centreUp - c.y));
    });
  }

  // ---------------------------------------------------------------- events

  private consumeEvents(now: number): void {
    const m = this.link.match;
    const ev = m.events;
    for (; this.eventIndex < ev.length; this.eventIndex++) {
      const e = ev[this.eventIndex] as MatchEvent;
      switch (e.kind) {
        case 'phase':
          if (e.phase === 'turnStart') {
            this.plate.dropIn();
            this.releaseAll();
          }
          if (e.phase !== 'aim' && this.trayOpen) this.setTray(false);
          if (e.phase === 'turnEnd') this.shownTags.clear();
          break;
        case 'dew':
          if (!this.dewSeen) {
            this.dewSeen = true;
            this.notices.push({
              text: t('hud.dewFirst'),
              priority: 'suddenDeath',
              kind: 'banner',
              ms: NOTICE.toastMs,
            });
          }
          break;
        case 'reject':
          if (e.command === 'fire') this.fireBtn.reject();
          break;
        case 'timeout': {
          const a = m.ants[e.ant];
          if (a)
            this.add.existing(
              new AntPop(this, a.x, a.y - ANT_SIDE.h - 56, t('hud.tooSlow')).setDepth(D.world),
            );
          break;
        }
        case 'pickup':
          if (e.pickup === 'honey') {
            const a = m.ants[e.ant];
            if (a)
              new DamagePop(
                this,
                a.x,
                a.y - ANT_SIDE.h - 52,
                `+${HONEY_HEAL}`,
                40,
                color.heal,
              ).setDepth(D.world);
          }
          break;
        case 'bossTelegraph':
        case 'bossPhase': {
          const b = m.boss ? bossView(m.boss) : null;
          if (!b) break;
          // DR-126: the telegraph banner (1200 ms) and the phase banner (1600 ms).
          this.notices.push(
            e.kind === 'bossTelegraph'
              ? {
                  text: t(cueLine(b.next ?? e), {
                    boss: t(b.nameKey as StringKey),
                    cue: t(b.cueKey as StringKey),
                    turns:
                      b.next?.inTurns === 1
                        ? t('hud.turnOne')
                        : t('hud.turns', { n: b.next?.inTurns ?? 2 }),
                  }),
                  priority: 'telegraph',
                  kind: 'banner',
                  ms: NOTICE.telegraphMs,
                }
              : {
                  text: t('hud.bossPhase', { n: e.phase }),
                  priority: 'phase',
                  kind: 'banner',
                  ms: NOTICE.phaseMs,
                },
          );
          break;
        }
        case 'dewWarning':
          this.notices.push({
            text: t('hud.dewIn', { n: m.turns.rules.dewFromRound - e.round }),
            priority: 'suddenDeath',
            kind: 'banner',
            ms: NOTICE.toastMs,
          });
          break;
        default:
          break;
      }
    }
    const shots = m.shot ? [...m.shots, m.shot] : m.shots;
    for (const shot of shots) {
      const from = this.shotSeen.get(shot) ?? 0;
      for (let i = from; i < shot.events.length; i++) {
        const se = shot.events[i];
        if (se?.kind !== 'blast') continue;
        for (const h of se.hits) {
          if (h.dmg <= 0) continue;
          const p = this.pending.get(h.ant) ?? { dmg: 0, direct: false, t0: now };
          p.dmg += h.dmg;
          p.direct ||= se.blast.direct === h.ant;
          this.pending.set(h.ant, p);
        }
      }
      this.shotSeen.set(shot, shot.events.length);
    }
  }

  private flushDamage(now: number, _v: { cx: number; cy: number; zoom: number }): void {
    const m = this.link.match;
    for (const [i, p] of this.pending) {
      if (now - p.t0 < SUM_MS) continue;
      this.pending.delete(i);
      const a = m.ants[i];
      if (!a) continue;
      const n = Math.round(p.dmg);
      const text = p.direct ? `−${n}!` : `−${n}`;
      new DamagePop(
        this,
        a.x,
        a.y - ANT_SIDE.h - 52,
        text,
        p.direct ? 56 : 40,
        color['meaning-white'],
      ).setDepth(D.world);
    }
  }

  private showEnd(): void {
    this.ended = true;
    const r = this.link.match.result;
    const winner = r?.winner ?? null;
    const name = winner === null ? '' : (this.link.names[winner] ?? '');
    this.noticeView.show(
      winner === null ? t('hud.draw') : t('hud.wins', { name }),
      'banner',
      winner === null ? 'ink' : teamFill(winner),
    );
    // From the menus the match end hands over to Results, which has Rematch (DR-145).
    if (this.link.handoff) return;
    new Button(this, {
      id: 'rematch',
      rect: this.L.rects.gate as Rect,
      label: t('hud.rematch'),
      onActivate: () => this.link.restart(),
    }).setDepth(D.gate);
  }

  // ------------------------------------------------------------------ hook

  private installHook(): void {
    window.__hud = {
      ready: true,
      rects: () => ({
        ...this.L.rects,
        // The weapon card's buttons while it is up (DR-142), in HUD screen coordinates.
        ...(this.wcard?.isOpen
          ? { wcardLater: this.wcard.rects.later, wcardTry: this.wcard.rects.try }
          : {}),
      }),
      controls: () => [...this.L.controls],
      builds: () => this.buildCount,
      faceBounds: (id) => {
        const face = id === 'level0Next' ? this.nextBtn?.face : undefined;
        if (!face?.scene) return null;
        const b = face.getBounds();
        return { x: b.x, y: b.y, w: b.width, h: b.height };
      },
      antScreen: (i) => {
        const a = this.link.match.ants[i];
        return a ? worldToScreen(this.link.view(), a.x, a.y - ANT_CAPSULE.centreUp) : null;
      },
      state: () => {
        const m = this.link.match;
        const pool = m.ammo[m.turns.team] ?? {};
        const ids = [
          'dial',
          'power',
          'fire',
          'weapon',
          'walkL',
          'walkR',
          'hop',
          'flip',
          'slot0',
          ...STEP_IDS,
        ];
        const active: Record<string, boolean> = {};
        const alpha: Record<string, number> = {};
        for (const id of ids) {
          const o =
            id === 'dial'
              ? this.dial
              : id === 'power'
                ? this.slider
                : id === 'fire'
                  ? this.fireBtn
                  : id === 'slot0'
                    ? this.slots[0]
                    : id === 'weapon'
                      ? this.weaponBtn
                      : this.ctl[id];
          alpha[id] = o?.alpha ?? 0;
        }
        active.aim = this.canAim();
        active.move = this.canMove();
        return {
          phase: m.phase,
          team: m.turns.team,
          ant: m.turns.ant,
          weapon: this.weapon(),
          aim: this.aim(),
          facing: m.activeAnt?.facing ?? 0,
          fire: this.fireBtn.fireState,
          gate: this.gate.visible,
          gateLocked: this.gate.visible && this.gate.alpha < 1,
          coin: this.time.now < this.coinUntil,
          plate: this.plateText,
          wind: m.world.wind.gauge(m.tick).level,
          windUp: m.world.wind.gauge(m.tick).vertical,
          timer: m.turns.timerLeft === null ? null : Math.ceil(m.turns.timerLeft / 60),
          timerStarted: m.turns.timerStarted,
          tags: this.tags.map((tg) => tg.visible),
          moveBar: this.moveBar.visible,
          noticeText: this.notices.current?.text ?? null,
          noticeDrawn: [...this.noticeView.drawn],
          trayOpen: this.trayOpen,
          tray: [...this.trayList],
          teamMax: [this.link.teamMax[0], this.link.teamMax[1]],
          find: this.find.visible,
          preview: this.link.preview !== null,
          bot: this.link.bot
            ? {
                turn: this.botTurn(),
                mirror: this.link.bot.aim ? { ...this.link.bot.aim } : null,
              }
            : null,
          ammo: { ...pool },
          active,
          alpha,
          shown: { ...this.dial.shownAim, powerMille: this.slider.shownPower },
          notice: this.noticeView.visible ? 'shown' : null,
          ended: this.ended,
          campaign: this.campaign
            ? {
                cards: [...this.campaign.cards],
                dot: this.tips.view(),
                gaugeRing: this.gaugeRing?.visible ?? false,
                weaponCard: this.wcard?.isOpen ? this.wcard.weapon : null,
                newTag: this.newWeapon,
                pulse: this.campaign.pulse,
                pulsing: this.slots.some((sl) => sl.pulsing),
              }
            : null,
          boss: m.boss
            ? (() => {
                const b = bossView(m.boss);
                return {
                  name: t(b.nameKey as StringKey),
                  hp: b.hp,
                  maxHp: b.maxHp,
                  segments: b.segments,
                  phase: b.phase,
                  plate: this.bossPlate?.visible ?? false,
                  next: b.next
                    ? { trick: b.next.name, level: b.next.level, mul: b.next.mul }
                    : null,
                  active: b.active
                    ? {
                        trick: b.active.name,
                        level: b.active.level,
                        mul: b.active.mul,
                        roundsLeft: b.active.roundsLeft,
                      }
                    : null,
                  ghost: this.wind.ghost,
                };
              })()
            : null,
          chips: [...this.effects.shown],
          level0: this.link.level0
            ? {
                next: this.nextBtn?.visible ?? false,
                chips: Object.fromEntries(
                  SNEAK_WEAPONS.map((w) => [w, this.chipOf(w) ?? 'hidden']),
                ) as Record<string, SneakChip>,
                dot: this.tips.view(),
                oneTry: this.oneTryPill !== null,
              }
            : null,
        };
      },
    };
  }

  /** For the hook: is a logical point over a control? */
  controlAt(x: number, y: number): string | null {
    for (const id of this.L.controls) if (hit(this.L.rects[id] as Rect, x, y)) return id;
    return null;
  }
}
