/**
 * Battle scene (stages 4 to 6, HANDOFF §3): draws the sim with the manifest
 * art and runs the M1 two-player hot seat, and bot turns (stage 6).
 *
 * The scene owns a Match and runs it on a fixed 60 Hz step (PLAN §1). It only
 * reads sim state and sends commands through `match.push` (DR-010), so
 * replays and resume stay exact. The Hud scene (stage 5) runs above it and
 * shares a `BattleLink`; Pause is an overlay scene (DR-171). The match is a
 * versus match on the stand-in Jungle Home arena (OVR-009) until the level
 * pipeline exists (stage 8). It is saved at every TurnEnd (DR-047).
 *
 * Query switches (dev and tests): `?static=1` draws one frame of the dev
 * arena that never steps and has no HUD (the stage 4 checks); `?mem` prints
 * texture memory (DR-014); `?seed=N` fixes the match seed; `?hand=left`
 * mirrors the HUD (Settings arrive in stage 7); `?assist=1` turns on the
 * 1.0 s aim preview; `?bot=N` (and `&boss=1`) makes Amber a bot at AI level
 * N (OVR-020, until the stage 7 menus).
 */
import * as Phaser from 'phaser';
import { BOT_SIMS_PER_FRAME } from '../ai/bot';
import { ANT_SIDE, ATLASES, MAX_RESIDENT_PAGES, terrainPalette } from '../assets/manifest';
import { audioBattle, audioBattleEnd, audioFrame } from '../audio';
import { applyLogicalCamera, REG_RENDER_SCALE } from '../boot/config';
import type { RenderScale } from '../boot/renderScale';
import { startWeapon, teamMaxHp } from '../game/battleStart';
import { shownAim } from '../game/botAim';
import { botSetup, parseBotConfig } from '../game/botConfig';
import { type BotPhase, BotPlayer, thinkFor } from '../game/botPlayer';
import { buildId } from '../game/build';
import {
  botOf,
  campaignMatch,
  LEVEL0_PREFIX,
  type Level0Def,
  type LevelDef,
  level0Bot,
  level0Def,
  level0Match,
  levelDef,
} from '../game/campaign';
import { type BattleStart, type CampaignResult, type ResultData, SCENE } from '../game/flow';
import {
  canRestart,
  type PreviewOutcome,
  settlePractice,
  settlePreview,
  startPreview,
  trialsDoneAt,
  trialsTried,
} from '../game/level0';
import { savesMatch, settleCampaign } from '../game/matchEnd';
import { finishOf, versusResult } from '../game/results';
import { versusMatch } from '../game/twoPlayer';
import { openSettings } from '../html/settings';
import type { AimPreview, BattleLink } from '../hud/link';
import { t } from '../i18n';
import { AimMemory, DEFAULT_AIM } from '../input/aim';
import { loadedLevel } from '../levels/store';
import { addBackdrop, backdropLook } from '../render/backdrop';
import { dropOtherArt, groundArt, loadBiomeArt } from '../render/biomeArt';
import { CameraDirector } from '../render/camera';
import { KITE_BIOME, type KiteState, KiteView, kiteSpot, kiteState } from '../render/kite';
import { FixedStep } from '../render/loop';
import { moodOf, plantSpots, SceneryView } from '../render/scenery';
import {
  DOOR_BIOME,
  type DoorState,
  doorSpot,
  doorState,
  ScreenDoorView,
} from '../render/screenDoor';
import { AntSprite, PickupSprites, ShotSprites, type Snapshot, snapshot } from '../render/sprites';
import { SunflowerView, sunflowerAngle, sunflowerSpots } from '../render/sunflower';
import { TerrainHdView } from '../render/terrainHdView';
import { TerrainView } from '../render/terrainView';
import { type ColumnState, ColumnView, columnState } from '../render/updraft';
import { clearSlot, slotOf, writeSlot } from '../save/matchSlot';
import { defaultTwoPlayer, type TwoPlayerSetup } from '../save/schema';
import { REG_SAVE, type SaveService } from '../save/service';
import type { SaveStore } from '../save/store';
import { bossView } from '../sim/boss';
import type { CommandBody } from '../sim/commands';
import { Match } from '../sim/match';
import { ANT_CAPSULE, GRAVITY, launchVelocity } from '../sim/physics';
import { Material, type Rect } from '../sim/terrain';
import type { MatchEvent } from '../sim/turn';
import { muzzle, WEAPONS } from '../sim/weapons/index';
import { CALM } from '../sim/wind';
import { image, loadSharedAssets } from '../ui/assets';
import { modalOpen } from '../ui/ConfirmModal';
import { type LayoutService, REG_LAYOUT, worldOffset } from '../ui/layout';
import { reducedMotion } from '../ui/motion';
import { type NavHost, REG_NAV } from '../ui/navHost';
import { color, tokens } from '../ui/theme';
import { transition } from '../ui/transition';
import { devArenaAnts, devArenaGrid } from './devArena';
import { HUD_KEY, type Hud } from './Hud';
import { PAUSE_KEY, type Pause } from './Pause';

export const BATTLE_KEY = 'battle';

/** DR-129 bot crosshair (r 18, 4 ticks) and power bar (16x72), placeholder art. */
const BOT_CROSS = { r: 18, stroke: 4, outline: 2, tickIn: 10, tickOut: 26 } as const;
const BOT_BAR = { w: 16, h: 72, outline: 3 } as const;
/** Solver sims per tick when a test steps the sim through the hook (no frames run between). */
const HOOK_SIMS = BOT_SIMS_PER_FRAME;
/** How long the end banner shows before Results takes over (render time, ms). */
const END_HOLD_MS = 1600;

export interface BattleHook {
  ready: boolean;
  tick(): number;
  phase(): string;
  push(cmd: CommandBody): boolean;
  /** Steps the sim n ticks at once (tests), then redraws. */
  stepTicks(n: number): void;
  /** RGBA of a world pixel in the terrain chunks. */
  terrainPixel(x: number, y: number): [number, number, number, number];
  chunkCount(): number;
  terrainCosts(): { ms: number; chunks: number }[];
  residentAtlasPages(): number;
  maxResidentPages: number;
  textureMB(): number;
  camera(): { cx: number; cy: number; zoom: number };
  antScreen(i: number): { x: number; y: number } | null;
  shots(): number;
  /** The command log (what `match.push` accepted). */
  log(): { kind: string; tick: number }[];
  /** Sim state of an ant (e2e). */
  ant(
    i: number,
  ): { x: number; y: number; vy: number; state: string; hp: number; team: number } | null;
  /** Match events so far, flattened (e2e). */
  events(): { kind: string; tick: number; phase?: string; command?: string; why?: string }[];
  blasts(): number;
  lastBlast(): { x: number; y: number; r: number } | null;
  /** Holds the camera at a view (tests); `null` hands it back to the director. */
  freezeCamera(view: { cx: number; cy: number; zoom: number } | null): void;
  /**
   * Reads the next rendered frame back and counts pixels in a world rect that
   * are not `rgb` (the spike's seam check, now on the real terrain).
   */
  seamCheck(
    world: { x: number; y: number; w: number; h: number },
    rgb: number,
  ): Promise<{ bad: number; checked: number; samples: number[][] }>;
  /** The `?bot` driver (proposed OVR-020), or null in a hot-seat match. */
  bot(): BotHook | null;
  /**
   * Test hook: knocks out every ant of a team and runs the sim until the match is decided,
   * so an e2e walk reaches Results without playing. It breaks replay determinism on purpose.
   */
  knockOut(team: number): void;
  /** The Column zones drawn now (DR-125). */
  columns(): ColumnState;
  /** Where the Garden's sunflowers look (degrees on screen), or null without them. */
  sunflowers(): number | 'calm' | null;
  /** What Picnic Park's kite and the Porch's screen door show, or null in the other biomes. */
  kite(): KiteState | null;
  door(): DoorState | null;
  /** What started this Battle: `campaign:N`, `versus`, or `dev` (the direct-entry path). */
  mode(): string;
}

export interface BotHook {
  team: number;
  level: number;
  boss: boolean;
  /** The driver's phase this turn; null outside the bot's turn (DR-066). */
  phase: BotPhase | null;
  /** The phases of the current or last bot turn, in order. */
  history: BotPhase[];
  plan: {
    weapon: string;
    facing: number;
    angleDeci: number;
    powerMille: number;
    target: number;
    thinkTicks: number;
    settleTicks: number;
    wobbleDeci: number;
    move: { dir: number; px: number } | null;
  } | null;
  /** What the crosshair, bar and HUD mirror show now (DR-129), or null. */
  shown: { angleDeci: number; powerMille: number } | null;
  /** The crosshair and the power bar are on screen. */
  crosshair: boolean;
  bar: boolean;
  memory: Record<string, number | boolean>;
  lastOutcome: Record<string, number | boolean> | null;
}

declare global {
  interface Window {
    __battle?: BattleHook;
  }
}

/** Texture bytes as w·h·4 over every texture source (DR-014). */
export function textureBytes(textures: Phaser.Textures.TextureManager): number {
  let bytes = 0;
  for (const key of textures.getTextureKeys()) {
    const t = textures.get(key);
    for (const src of t.source) bytes += src.width * src.height * 4;
  }
  return bytes;
}

function randomSeed(): number {
  // Render-side randomness picks the seed; the sim itself never calls Math.random (DR-011).
  return Math.floor(Math.random() * 0x7fffffff);
}

export class Battle extends Phaser.Scene {
  private s: RenderScale = 1;
  private match!: Match;
  private terrain!: TerrainView | TerrainHdView;
  /** The 3D backdrop (OVR-059), or null where a biome still has the flat one. */
  private scenery: SceneryView | null = null;
  /** The Column zones (DR-125): the Camp's smoke updraft. */
  private columns!: ColumnView;
  /** The Garden's sunflowers: they look where the next wind blows (DR-032). */
  private sunflowers!: SunflowerView;
  /** Picnic Park's kite and the Porch's screen door: the next gust and its side (DR-032). */
  private kite: KiteView | null = null;
  private door: ScreenDoorView | null = null;
  private ants: AntSprite[] = [];
  private shotsView!: ShotSprites;
  private pickups!: PickupSprites;
  private dew!: Phaser.GameObjects.Rectangle;
  private cam!: CameraDirector;
  private loop = new FixedStep();
  private prev: Snapshot | null = null;
  private alpha = 1;
  private staticMode = false;
  /** The angle the preview shows, for the aiming ant's arm (OVR-061). */
  private aimDeci = DEFAULT_AIM.angleDeci;
  private eventIndex = 0;
  private shotEventIndex = new WeakMap<object, number>();
  private blastCount = 0;
  private lastBlastAt: { x: number; y: number; r: number } | null = null;
  private frozen: { cx: number; cy: number; zoom: number } | null = null;
  private memText: HTMLElement | null = null;
  private frameMs: number[] = [];
  private link: BattleLink | null = null;
  private applied = { cx: 480, cy: 270, zoom: 1 };
  private dots: Phaser.GameObjects.Image[] = [];
  private ring!: Phaser.GameObjects.Image;
  private setup: TwoPlayerSetup = defaultTwoPlayer();
  private store: SaveStore | null = null;
  private svc: SaveService | null = null;
  private host: NavHost | null = null;
  /** What the menus handed over, or null on the dev direct-entry path (`?scene=battle`). */
  private start: BattleStart | null = null;
  private level: LevelDef | null = null;
  /** Level 0 (DR-070): Practice or the Level 70 Preview, or null. */
  private level0: Level0Def | null = null;
  /** The Preview's result, saved when the match is decided (DR-154). */
  private previewOut: PreviewOutcome | null = null;
  private matchSeed = 0;
  private relaxed = false;
  private names: [string, string] = ['Blue Caps', 'Amber Caps'];
  /** Scene time the match end hands over to Results, or 0. */
  private finishAt = 0;
  private finishing = false;
  /** The slot is rewritten after the bot's `report()` (OVR-029). */
  private rewriteSlot = false;
  /** The campaign result, written to the save at matchEnd (so the slot never goes without it). */
  private settled: CampaignResult | null = null;
  /** The dev direct entry has pushed its history entry (a Restart must not push another). */
  private devArrived = false;
  /** Focus was lost during Resume's ready delay: land on Pause again (DR-171). */
  private interrupted = false;
  /** `?bot` (OVR-020): the driver of the bot team, or null. */
  private bot: BotPlayer | null = null;
  /** DR-129 bot aim: the crosshair in place of the ring, and the power bar behind the ant. */
  private crosshair!: Phaser.GameObjects.Graphics;
  private powerBar!: Phaser.GameObjects.Graphics;
  private botShown: { angleDeci: number; powerMille: number } | null = null;

  constructor() {
    super(BATTLE_KEY);
  }

  init(data?: BattleStart): void {
    // Phaser reuses the scene instance on restart: reset every per-run field.
    // Phaser hands an auto-started scene `{}`: only a real BattleStart counts.
    this.start = data && 'kind' in data ? data : null;
    this.bot = null;
    this.botShown = null;
    this.level = null;
    this.level0 = null;
    this.previewOut = null;
    this.finishAt = 0;
    this.finishing = false;
    this.rewriteSlot = false;
    this.settled = null;
    this.loop = new FixedStep();
    this.prev = null;
    this.alpha = 1;
    this.eventIndex = 0;
    this.shotEventIndex = new WeakMap();
    this.blastCount = 0;
    this.lastBlastAt = null;
    this.frozen = null;
    this.frameMs = [];
    this.link = null;
    this.interrupted = false;
    this.store = null;
    this.memText = null;
  }

  preload(): void {
    loadSharedAssets(this);
    if (this.isStatic()) return;
    dropOtherArt(this, this.biomeOfStart());
    loadBiomeArt(this, this.biomeOfStart());
  }

  /** The art review page (`?static=1`) keeps the plain look its checks read. */
  private isStatic(): boolean {
    return this.start === null && new URLSearchParams(location.search).get('static') === '1';
  }

  /** The biome this Battle plays in, known before the match is built. */
  private biomeOfStart(): number {
    const s = this.start;
    if (s?.kind === 'campaign') return levelDef(s.level)?.biome ?? 1;
    if (s?.kind === 'level0') return level0Def(s.part)?.file.biome ?? 1;
    return 1;
  }

  create(): void {
    this.s = this.registry.get(REG_RENDER_SCALE) as RenderScale;
    const params = new URLSearchParams(location.search);
    this.svc = (this.registry.get(REG_SAVE) as SaveService | undefined) ?? null;
    this.host = (this.registry.get(REG_NAV) as NavHost | undefined) ?? null;
    this.store = this.svc?.store ?? null;
    const menus = this.start !== null && this.svc !== null;
    this.staticMode = !menus && params.get('static') === '1';
    // The dev direct entry (`?scene=battle`): switches for the options and a bot (OVR-014/015/020).
    const botCfg = this.staticMode || menus ? null : parseBotConfig(location.search);
    this.bot = botCfg ? new BotPlayer(botCfg) : null;
    this.setup = botSetup(
      {
        ...defaultTwoPlayer(),
        passPhone: params.get('pass') === '1',
        hitOwnTeam: params.get('ff') === '1',
      },
      botCfg,
    );
    this.names = [...this.setup.names] as [string, string];
    this.ants = [];
    this.dots = [];

    const cam = this.cameras.main;
    applyLogicalCamera(cam, this.s, 1);
    // OVR-013: a new screen width moves the world strip to the middle again.
    const layoutService = this.registry.get(REG_LAYOUT) as LayoutService | undefined;
    const offResize = layoutService?.onResize(() =>
      cam.setViewport(worldOffset() * this.s, 0, 960 * this.s, 540 * this.s),
    );
    if (offResize) this.events.once(Phaser.Scenes.Events.SHUTDOWN, offResize);

    if (this.staticMode) {
      const grid = devArenaGrid();
      this.match = new Match({
        seed: params.get('seed') ?? 'stage4',
        levelId: 'dev-arena',
        terrain: grid,
        wind: CALM,
        ants: devArenaAnts(grid),
      });
    } else if (menus && this.start) {
      this.match = this.buildFromStart(this.start);
      // A fresh Preview is saved at once, so a Quit before its first TurnEnd resumes it (A6).
      if (this.start.kind === 'level0' && this.start.part === 'preview' && !this.start.resumed)
        this.writeCurrentSlot();
    } else {
      // A fresh match seed on every start (DR-182); `?seed=` fixes it for tests.
      const seedParam = params.get('seed');
      const seed = seedParam !== null && /^\d+$/.test(seedParam) ? Number(seedParam) : randomSeed();
      this.matchSeed = seed;
      this.match = new Match(versusMatch(this.setup, seed));
    }
    if (this.start?.resumed) {
      // A resumed match replays its log: the events before now are not handled again.
      this.eventIndex = this.match.events.length;
      for (const shot of [...this.match.shots, ...(this.match.shot ? [this.match.shot] : [])])
        this.shotEventIndex.set(shot, shot.events.length);
    }
    const biome = this.level?.biome ?? this.level0?.file.biome ?? 1;
    cam.setBackgroundColor(backdropLook(biome).sky);
    audioBattle(
      this.match,
      biome,
      this.level?.boss ?? false,
      this.level !== null || this.level0 !== null,
      !this.start?.resumed,
    );
    const grid = this.match.terrain;

    // The static art review keeps its plain sky.
    const flat = terrainPalette(biome);
    const art = this.staticMode ? null : groundArt(this, biome, flat);
    const whole = this.wholeGround();
    this.scenery = null;
    const mood = moodOf(this.level ? ((this.level.id - 1) % 10) + 1 : 4);
    if (art) {
      const soil = (x: number, y: number) => whole.materialAt(x, y) === Material.SOIL;
      const spots = plantSpots(whole, soil, this.match.ants);
      this.scenery = new SceneryView(this, biome, spots, reducedMotion(), mood);
    } else if (!this.staticMode) addBackdrop(this, biome);
    // Behind the terrain: a Column zone (DR-125) shows in the open air.
    this.columns = new ColumnView(this);
    // The props stand where the level's whole ground puts them, also in a resumed match.
    const solid = (x: number, y: number) => whole.solidAt(x, y);
    this.sunflowers = new SunflowerView(this, sunflowerSpots(solid));
    this.kite = biome === KITE_BIOME ? new KiteView(this, kiteSpot(solid)) : null;
    this.door = biome === DOOR_BIOME ? new ScreenDoorView(this, doorSpot(solid)) : null;
    this.terrain = art
      ? new TerrainHdView(this, grid, whole, art, this.s > 1 ? 2 : 1, this.pits())
      : new TerrainView(this, grid, flat);
    if (art) for (const img of this.terrain.images) img.setTint(mood.ground);
    this.scenery?.fit(grid);
    this.dew = this.add.rectangle(0, 540, 960, 0, color.info).setOrigin(0, 0);
    this.pickups = new PickupSprites(this);
    this.match.ants.forEach((a, i) => {
      this.ants.push(new AntSprite(this, i, a.team));
    });
    this.shotsView = new ShotSprites(this);
    // Aim preview dots and ring, in the world layer below the HUD (DR-129).
    for (let i = 0; i < 16; i++) this.dots.push(image(this, 0, 0, 'fx.aim.dot').setVisible(false));
    this.ring = image(this, 0, 0, 'fx.aim.ring').setVisible(false);
    this.crosshair = this.add.graphics().setVisible(false);
    this.powerBar = this.add.graphics().setVisible(false);
    this.drawBotArt();
    this.cam = new CameraDirector(reducedMotion() || this.staticMode);
    this.draw();

    if (params.has('mem')) {
      // A DOM line: it stays put whatever the camera zoom is. Colours are theme vars.
      const el = document.createElement('div');
      el.id = 'mem';
      el.style.cssText =
        'position:fixed;left:8px;bottom:8px;padding:2px 8px;border-radius:8px;' +
        'font:800 14px var(--font-body);color:var(--panel);background:var(--ink);pointer-events:none;z-index:5';
      document.body.appendChild(el);
      this.memText = el;
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => el.remove());
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.__battle = undefined;
      audioBattleEnd();
    });
    this.installHook();
    if (!this.staticMode) this.startHud(params);
    this.game.events.emit('battle-ready');
  }

  // ------------------------------------------------------------ stage 5

  /** The ground before any shot: a resumed match brings its craters. */
  private wholeGround(): Match['terrain'] {
    if (this.start?.resumed && this.level) return campaignMatch(this.level, this.relaxed).terrain;
    if (this.start?.resumed && this.start.kind === 'level0')
      return level0Match(this.start.part, this.relaxed).terrain;
    return this.match.terrain;
  }

  /** The holes carved into the level's ground, whose back wall shows (OVR-059). */
  private pits(): Rect[] {
    const file = (this.level && loadedLevel(this.level.key)?.file) ?? this.level0?.file;
    return (file?.terrain.stamps ?? [])
      .filter((s) => s.id === 'pit')
      .map((s) => ({ x: s.x - Math.floor((s.w ?? 0) / 2), y: s.y, w: s.w ?? 0, h: s.h ?? 0 }));
  }

  /** The match of a Battle the menus started (DR-012): a campaign level or a versus setup. */
  private buildFromStart(start: BattleStart): Match {
    const svc = this.svc as SaveService;
    if (start.kind === 'campaign') {
      const level = levelDef(start.level);
      if (!level) throw new Error(`battle: no level ${start.level}`);
      this.level = level;
      this.relaxed = start.resumed?.relaxed ?? svc.settings.relaxedTurns;
      this.bot = new BotPlayer(botOf(level));
      if (start.resumed?.botMemory) {
        this.bot.memory = { ...start.resumed.botMemory } as unknown as typeof this.bot.memory;
      }
      this.matchSeed = level.seed;
      return start.resumed?.match ?? new Match(campaignMatch(level, this.relaxed));
    }
    if (start.kind === 'level0') {
      // DR-070: Practice (AI 0) or the Preview (AI 70), from the Level 0 files.
      const def = level0Def(start.part);
      if (!def) throw new Error(`battle: no Level 0 ${start.part}`);
      this.level0 = def;
      this.relaxed = start.resumed?.relaxed ?? svc.settings.relaxedTurns;
      this.bot = new BotPlayer(level0Bot(def));
      if (start.resumed?.botMemory) {
        this.bot.memory = { ...start.resumed.botMemory } as unknown as typeof this.bot.memory;
      }
      this.matchSeed = def.seed;
      // DR-070 one attempt (CP1 A6): a fresh Preview saves the started marker first.
      if (start.part === 'preview' && !start.resumed) svc.update((sv) => void startPreview(sv));
      return start.resumed?.match ?? new Match(level0Match(start.part, this.relaxed));
    }
    this.setup = start.setup;
    this.names = [...start.setup.names] as [string, string];
    this.matchSeed = start.matchSeed ?? randomSeed();
    return start.resumed?.match ?? new Match(versusMatch(start.setup, this.matchSeed));
  }

  private startHud(params: URLSearchParams): void {
    const settings = this.svc?.settings;
    const menus = this.start !== null;
    const hint = this.start?.kind === 'campaign' && this.start.hint === true;
    const m = this.match;
    // DR-142 "Try it": the weapon is pre-selected only if the level's kit holds it (DR-072).
    const first = startWeapon(
      m,
      0,
      this.start?.kind === 'campaign' ? this.start.weapon : undefined,
    );
    const l0 = this.level0;
    const link: BattleLink = {
      match: this.match,
      names: this.names,
      versus: menus ? this.start?.kind === 'versus' : true,
      // DR-128: the bars' full length is the team's real starting HP (60 HP rivals, a 300 HP boss).
      teamMax: [teamMaxHp(m, 0), teamMaxHp(m, 1)],
      level0: l0
        ? {
            part: l0.part,
            practice: l0.file.practice ?? null,
            next: () => this.endPractice(),
          }
        : null,
      oneTry: l0 !== null && !canRestart(l0.file),
      caption: l0
        ? (round: number) =>
            t('pause.level0', {
              part: t(l0.part === 'practice' ? 'levelSelect.practice' : 'levelSelect.preview'),
              round,
            })
        : null,
      handed: menus
        ? settings?.leftHanded
          ? 'left'
          : 'right'
        : params.get('hand') === 'left'
          ? 'left'
          : 'right',
      assist: menus ? hint || (settings?.assist ?? false) : params.get('assist') === '1',
      aims: new AimMemory(),
      weapon: [first, 'seed'],
      preview: null,
      bot: this.bot ? { team: this.bot.team, level: this.bot.level, turn: false, aim: null } : null,
      view: () => this.applied,
      cam: this.cam,
      // During the bot's turn the player's commands are ignored (Pause still works).
      push: (cmd) => (this.bot?.controls(this.match) ? false : this.match.push(cmd)),
      paused: false,
      openPause: () => this.openPause(),
      resumePlay: () => this.resumePlay(),
      restart: () => this.restartMatch(),
      saving: () => this.store?.persistent ?? false,
      level: this.level?.id ?? null,
      canQuit: menus,
      quit: () => this.quit(),
      settings: (onClose) => {
        if (!this.svc) return onClose();
        openSettings({ save: this.svc, onClose, game: this.game });
      },
      handoff: menus,
    };
    this.link = link;
    this.scene.launch(HUD_KEY, link);
    this.scene.bringToTop(HUD_KEY);

    // Auto-pause (DR-171): hidden tab and blur; Android back opens Pause (DR-090). Portrait
    // freezes the whole game behind the rotate screen (DR-094, main.ts); back in landscape
    // main.ts opens Pause here (OVR-035).
    const onHidden = () => {
      if (document.visibilityState === 'hidden') this.openPause();
    };
    const onBlur = () => this.openPause();
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('blur', onBlur);
    this.host?.setHandler((a) => {
      if (a.kind === 'openPause') this.openPause();
    });
    // The dev entry has no screen before it: one history step, like any forward screen.
    if (!menus && !this.devArrived) {
      this.devArrived = true;
      this.host?.arrive('battle', 'forward');
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('blur', onBlur);
      this.host?.setHandler(null);
      this.link = null;
    });
  }

  openPause(): void {
    const link = this.link;
    if (!link || this.match.over) return;
    if (link.paused) {
      const p = this.scene.get(PAUSE_KEY) as Pause | null;
      if (p?.isResuming()) this.interrupted = true;
      return;
    }
    this.interrupted = false;
    link.paused = true;
    (this.scene.get(HUD_KEY) as Hud | null)?.releaseAll();
    this.scene.pause(HUD_KEY);
    this.scene.pause();
    this.host?.nav.pushLayer('pause', () => {
      const p = this.scene.get(PAUSE_KEY) as { resume?: () => void } | null;
      p?.resume?.();
    });
    this.scene.launch(PAUSE_KEY, link);
    this.scene.bringToTop(PAUSE_KEY);
  }

  private resumePlay(): void {
    const link = this.link;
    if (!link) return;
    this.scene.stop(PAUSE_KEY);
    if (this.interrupted) {
      // Returning from blur or a hidden tab lands on Pause, never silently running.
      this.interrupted = false;
      this.scene.launch(PAUSE_KEY, link);
      this.scene.bringToTop(PAUSE_KEY);
      return;
    }
    this.host?.nav.removeLayer('pause');
    // DR-171 / DR-015: buffered input is cleared; a logged command, so replays match.
    this.match.push({ kind: 'cancel' });
    link.paused = false;
    this.loop = new FixedStep();
    this.scene.resume();
    this.scene.resume(HUD_KEY);
  }

  private restartMatch(): void {
    // DR-070 / DR-153: the Preview has one attempt (Pause shows no Restart).
    if (this.level0 && !canRestart(this.level0.file)) return;
    // Practice keeps no slot, so it must not drop the campaign one.
    if (this.store && this.keepsSlot()) clearSlot(this.store, this.slotMode());
    this.scene.stop(PAUSE_KEY);
    this.scene.stop(HUD_KEY);
    this.host?.nav.removeLayer('pause');
    this.loop = new FixedStep();
    // A versus Restart draws a fresh match seed (DR-182); a level keeps its map and wind (DR-140).
    const again: BattleStart | undefined = this.start
      ? this.start.kind === 'campaign'
        ? { kind: 'campaign', level: this.start.level, ...(this.start.hint ? { hint: true } : {}) }
        : this.start.kind === 'level0'
          ? { kind: 'level0', part: this.start.part }
          : { kind: 'versus', setup: this.start.setup }
      : undefined;
    this.scene.restart(again);
  }

  private slotMode(): 'campaign' | 'versus' {
    return this.start?.kind === 'versus' ? 'versus' : 'campaign';
  }

  /** Does this match keep a slot? Practice does not (it never ends by itself and has no stakes). */
  private keepsSlot(): boolean {
    if (!savesMatch(this.start !== null, this.staticMode)) return false;
    return this.level0?.part !== 'practice';
  }

  /** The slot of the running match as it stands now (DR-047, OVR-029). */
  private writeCurrentSlot(): void {
    if (!this.store || !this.keepsSlot()) return;
    if (this.level0) {
      // DR-070: Quit and Resume keep the same Preview match (the campaign slot, `level-0-preview`).
      writeSlot(
        this.store,
        slotOf(this.match, buildId(), {
          mode: 'campaign',
          levelId: `${LEVEL0_PREFIX}${this.level0.part}`,
          relaxed: this.relaxed,
          botMemory: this.bot ? ({ ...this.bot.memory } as Record<string, number | boolean>) : {},
        }),
      );
      return;
    }
    if (this.start?.kind === 'campaign' && this.level) {
      writeSlot(
        this.store,
        slotOf(this.match, buildId(), {
          mode: 'campaign',
          levelId: String(this.level.id),
          relaxed: this.relaxed,
          botMemory: this.bot ? ({ ...this.bot.memory } as Record<string, number | boolean>) : {},
        }),
      );
      return;
    }
    writeSlot(
      this.store,
      slotOf(this.match, buildId(), { mode: 'versus', setup: this.setup, terrainSeed: 0 }),
    );
  }

  /**
   * DR-047: the slot is written at every TurnEnd and cleared at the end. A campaign slot also
   * keeps the bot's memory, which `report()` updates one tick after TurnEnd, so it is written
   * again then (OVR-029).
   */
  private saveAtTurnEnd(): void {
    // The dev direct entry (`?scene=battle`) never touches the saves (the versus slot is the hot seat's).
    if (!this.store || !this.keepsSlot()) return;
    if (this.match.over || this.match.result) {
      // Result first, slot second: a killed tab in the end hold loses neither (DR-047).
      const fin = finishOf(this.match);
      if (this.svc && this.start?.kind === 'campaign' && this.level && fin && !this.settled) {
        this.settled = settleCampaign(this.svc, this.level, fin);
      }
      if (this.svc && this.level0 && fin) this.settlePreviewOnce(fin.winner === 0);
      clearSlot(this.store, this.slotMode());
      return;
    }
    this.writeCurrentSlot();
    this.rewriteSlot = this.start?.kind !== 'versus';
  }

  /** The Preview result and its reward are written once (DR-154: a replay saves nothing). */
  private settlePreviewOnce(won: boolean): PreviewOutcome {
    if (!this.previewOut && this.svc) {
      let out: PreviewOutcome | null = null;
      this.svc.update((sv) => {
        out = settlePreview(sv, won);
      });
      this.previewOut = out ?? { won, replay: true, rewards: [] };
    }
    return this.previewOut ?? { won, replay: true, rewards: [] };
  }

  /**
   * Part 1 is over (DR-070): Next was pressed, or every Sneak Shot was tried. Part 1 is saved as
   * done (the trials unlock nothing), and the Ready card ("Ready for a peek at Level 70?") follows.
   */
  private endPractice(): void {
    const p = this.level0?.file.practice;
    if (!p || this.finishing || !this.svc) return;
    this.finishing = true;
    const tried = trialsTried(this.match, p);
    this.svc.update((sv) => settlePractice(sv, tried));
    this.scene.stop(PAUSE_KEY);
    this.scene.stop(HUD_KEY);
    this.host?.nav.removeLayer('pause');
    this.host?.arrive('results', 'replace');
    transition(() => this.scene.start(SCENE.results, { kind: 'practice' }));
  }

  /** Quit to map (campaign) or Setup (versus) from Pause: the slot stays (DR-171). */
  private quit(): void {
    if (!this.start || this.finishing) return;
    this.finishing = true;
    this.scene.stop(PAUSE_KEY);
    this.scene.stop(HUD_KEY);
    this.host?.nav.removeLayer('pause');
    const key = this.start.kind === 'versus' ? SCENE.twoPlayerSetup : SCENE.levelSelect;
    this.host?.nav.exit(key, 1, 'ui');
    transition(() => this.scene.start(key));
  }

  /** The match is decided: Results takes over, and the finished match leaves history (DR-090). */
  private finish(): void {
    if (this.finishing || !this.start || !this.svc) return;
    this.finishing = true;
    const svc = this.svc;
    let data: ResultData | null = null;
    if (this.start.kind === 'campaign' && this.level) {
      // Normally settled at matchEnd (saveAtTurnEnd); this covers a hand-off that came first.
      const fin = finishOf(this.match);
      data = this.settled ?? (fin ? settleCampaign(svc, this.level, fin) : null);
    } else if (this.start.kind === 'level0' && this.level0) {
      const fin = finishOf(this.match);
      if (fin) data = { kind: 'preview', ...this.settlePreviewOnce(fin.winner === 0) };
    } else if (this.start.kind === 'versus') {
      data = versusResult(this.setup, this.names, this.match, this.matchSeed);
    }
    if (this.store && (this.level0 === null || this.keepsSlot()))
      clearSlot(this.store, this.slotMode());
    this.scene.stop(PAUSE_KEY);
    this.scene.stop(HUD_KEY);
    this.host?.nav.removeLayer('pause');
    if (!data) {
      this.finishing = false;
      return;
    }
    this.host?.arrive('results', 'replace');
    const out = data;
    transition(() => this.scene.start(SCENE.results, out));
  }

  /** Test hook (`__battle.knockOut`): the team's ants fall, and the sim runs to the match end. */
  private knockOut(team: number): void {
    for (const a of this.match.ants) {
      if (a.team !== team || a.state === 'ko') continue;
      a.hp = 0;
      a.state = 'ko';
      a.koBy = 'hp';
      a.vx = 0;
      a.vy = 0;
    }
    // The turn passes at once: with the timer at 1 tick the machine ends it, and judges.
    const turns = this.match.turns;
    for (let i = 0; i < 3000 && !this.match.over; i++) {
      if (turns.phase === 'turnStart') this.match.push({ kind: 'ready' });
      if (turns.phase === 'aim') {
        this.match.push({ kind: 'ready' });
        turns.timerLeft = 1;
      }
      this.stepSim(1);
    }
    this.alpha = 1;
    this.draw(this.time.now, 0);
  }

  /**
   * DR-129: 8 dots at 0.06 s, then a ring at 0.48 s; assist 16 dots to 1.0 s. Wind is ignored.
   * A bot's preview (`bot`) has the same 8 dots and a crosshair in place of the ring.
   */
  private drawPreview(p: AimPreview | null, bot = false): void {
    const show = p !== null && !modalOpen();
    const a = show ? this.match.ants[p.ant] : undefined;
    this.crosshair.setVisible(false);
    if (!show || !a) {
      for (const d of this.dots) d.setVisible(false);
      this.ring.setVisible(false);
      return;
    }
    const assist = !bot && (this.link?.assist ?? false);
    const n = assist ? 16 : tokens.component.aimPreview.dots;
    const span = assist
      ? tokens.component.aimPreview.assistS
      : n * tokens.component.aimPreview.stepS;
    const dt = span / n;
    this.aimDeci = p.angleDeci;
    const v = launchVelocity(p.angleDeci, p.powerMille, WEAPONS[p.weapon].wMul, a.facing);
    const m0 = muzzle(a);
    const at = (t: number) => ({ x: m0.x + v.x * t, y: m0.y + v.y * t + 0.5 * GRAVITY * t * t });
    const grid = this.match.terrain;
    let stop: { x: number; y: number } | null = null;
    let prev = m0;
    for (let i = 0; i < this.dots.length; i++) {
      const d = this.dots[i] as Phaser.GameObjects.Image;
      if (i >= n || stop) {
        d.setVisible(false);
        continue;
      }
      const q = at(i * dt);
      // Stop at terrain: sample the segment from the last dot every 4 px.
      const len = Math.hypot(q.x - prev.x, q.y - prev.y);
      const steps = Math.max(1, Math.ceil(len / 4));
      for (let k = 1; k <= steps && !stop; k++) {
        const x = prev.x + ((q.x - prev.x) * k) / steps;
        const y = prev.y + ((q.y - prev.y) * k) / steps;
        if (i > 0 && grid.solidAt(Math.round(x), Math.round(y))) stop = { x, y };
      }
      prev = q;
      // Dots this close would cover the aiming ant's face; its arm points there instead (OVR-061).
      const onAnt = Math.hypot(q.x - m0.x, q.y - m0.y) < 34;
      d.setVisible(!stop && !onAnt)
        .setPosition(q.x, q.y)
        .setAlpha(i >= 8 ? 0.5 : 1);
    }
    let end = stop;
    if (!end) {
      const q = at(span);
      const len = Math.hypot(q.x - prev.x, q.y - prev.y);
      const steps = Math.max(1, Math.ceil(len / 4));
      for (let k = 1; k <= steps && !end; k++) {
        const x = prev.x + ((q.x - prev.x) * k) / steps;
        const y = prev.y + ((q.y - prev.y) * k) / steps;
        if (grid.solidAt(Math.round(x), Math.round(y))) end = { x, y };
      }
      if (!end) {
        if (bot) this.showCrosshair(q.x, q.y);
        else this.ring.setVisible(true).setPosition(q.x, q.y).setScale(0.5);
        return;
      }
    }
    // At terrain the ring squashes to 14x6 (DR-129); the crosshair stays round.
    if (bot) this.showCrosshair(end.x, end.y);
    else this.ring.setVisible(true).setPosition(end.x, end.y).setDisplaySize(28, 12);
  }

  private showCrosshair(x: number, y: number): void {
    this.ring.setVisible(false);
    this.crosshair.setVisible(true).setPosition(x, y);
  }

  /**
   * Placeholder art for the bot aim (DR-129): a crosshair r 18 with 4 ticks, amber with a
   * plum outline, and a 16x72 power bar frame. Colours are theme tokens (DR-088).
   */
  private drawBotArt(): void {
    const g = this.crosshair;
    const R = BOT_CROSS.r;
    const ticks = (w: number, c: number) => {
      g.lineStyle(w, c, 1).strokeCircle(0, 0, R);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        g.lineBetween(
          dx * BOT_CROSS.tickIn,
          dy * BOT_CROSS.tickIn,
          dx * BOT_CROSS.tickOut,
          dy * BOT_CROSS.tickOut,
        );
      }
    };
    g.clear();
    ticks(BOT_CROSS.stroke + 2 * BOT_CROSS.outline, color.ink);
    ticks(BOT_CROSS.stroke, color['team-b']);
  }

  /** The bot's power bar behind its ant (DR-129): 16x72, filled bottom up. */
  private drawPowerBar(antIndex: number, powerMille: number): void {
    const a = this.match.ants[antIndex];
    const g = this.powerBar;
    if (!a) {
      g.setVisible(false);
      return;
    }
    const { w, h, outline } = BOT_BAR;
    const x = a.x - a.facing * (ANT_SIDE.w / 2 + 4) - w / 2;
    const y = a.y - h;
    const inner = h - 2 * outline;
    const fill = Math.round(inner * Math.min(1, Math.max(0, powerMille / 1000)));
    g.clear().setVisible(true);
    g.fillStyle(color.ink, 1).fillRect(x, y, w, h);
    g.fillStyle(color.panel, 1).fillRect(x + outline, y + outline, w - 2 * outline, inner);
    if (fill > 0)
      g.fillStyle(color['team-b'], 1).fillRect(
        x + outline,
        y + outline + inner - fill,
        w - 2 * outline,
        fill,
      );
  }

  /**
   * DR-129 bot aim, and what the HUD mirrors (the link's `bot.aim`). Returns
   * true while it is the bot's turn (the player's preview is off then).
   */
  private drawBot(): boolean {
    const bot = this.bot;
    const m = this.match;
    const view = this.link?.bot;
    if (!bot) return false;
    const turn = bot.controls(m);
    const plan = bot.plan;
    let shown: { angleDeci: number; powerMille: number } | null = null;
    if (turn && plan && (bot.phase === 'aim' || bot.phase === 'fire')) {
      shown =
        bot.phase === 'aim'
          ? shownAim(plan, Math.min(plan.settleTicks, bot.aimTicks + this.alpha), reducedMotion())
          : { angleDeci: plan.angleDeci, powerMille: plan.powerMille };
    }
    this.botShown = shown;
    // The weapon button shows what the bot is about to fire.
    if (shown && plan && this.link) this.link.weapon[bot.team] = plan.weapon;
    if (view) {
      view.turn = turn;
      view.aim = shown;
    }
    const aiming = shown !== null && m.phase === 'aim' && bot.phase !== null;
    if (aiming && shown && plan) {
      this.drawPreview(
        {
          ant: m.turns.ant,
          weapon: plan.weapon,
          angleDeci: shown.angleDeci,
          powerMille: shown.powerMille,
        },
        true,
      );
      this.drawPowerBar(m.turns.ant, shown.powerMille);
    } else {
      this.powerBar.setVisible(false);
      if (turn) this.drawPreview(null);
    }
    return turn;
  }

  /** `hookSims`: tests step the bot's solver this much per tick (no frames run in between). */
  private stepSim(n: number, hookSims = 0): void {
    for (let i = 0; i < n; i++) {
      this.prev = snapshot(this.match.ants, this.match.shot?.bodies ?? []);
      if (this.bot) {
        this.bot.tick(this.match);
        if (hookSims > 0) this.bot.think(hookSims);
      }
      if (this.rewriteSlot) {
        // report() has run on the tick after TurnEnd: the memory in the slot is current now.
        this.rewriteSlot = false;
        if (!this.match.over) this.writeCurrentSlot();
      }
      this.match.step();
      this.consumeEvents(this.time.now);
    }
  }

  private consumeEvents(now: number): void {
    audioFrame(this.match);
    const ev = this.match.events;
    for (; this.eventIndex < ev.length; this.eventIndex++) {
      const e = ev[this.eventIndex] as MatchEvent;
      if (e.kind === 'phase') {
        const a = this.match.ants[e.ant];
        this.cam.onPhase(e.phase, a ? { x: a.x, y: a.y - ANT_CAPSULE.centreUp } : null, now);
        if (e.phase === 'turnEnd' || e.phase === 'matchEnd') this.saveAtTurnEnd();
      }
    }
    const shots = this.match.shot ? [...this.match.shots, this.match.shot] : this.match.shots;
    for (const shot of shots) {
      const from = this.shotEventIndex.get(shot) ?? 0;
      for (let i = from; i < shot.events.length; i++) {
        const se = shot.events[i];
        if (se?.kind === 'blast') {
          this.blastCount++;
          this.lastBlastAt = { x: se.blast.x, y: se.blast.y, r: se.blast.r };
          this.cam.onBlast({ x: se.blast.x, y: se.blast.y }, se.blast.r, now);
        }
      }
      this.shotEventIndex.set(shot, shot.events.length);
    }
  }

  /** One frame of the bot's solver, under a wall-clock deadline (DR-060: ≤ 4 ms; review P-1). */
  private thinkBot(): void {
    const bot = this.bot;
    if (!bot?.thinking || this.link?.paused) return;
    thinkFor(bot, () => performance.now());
  }

  override update(time: number, delta: number): void {
    // DR-070: once every Sneak Shot is tried, Part 1 ends on the Ready card.
    const p = this.level0?.file.practice;
    if (p && !this.finishing && !this.link?.paused && trialsDoneAt(this.match, p))
      this.endPractice();
    // From the menus the match end hands over to Results after the banner has been seen.
    if (this.start && this.match.over && !this.finishing) {
      if (this.finishAt === 0) this.finishAt = time + END_HOLD_MS;
      else if (time >= this.finishAt) this.finish();
    }
    if (!this.staticMode && !this.cam.hitStopping(time)) {
      const { steps, alpha } = this.loop.advance(delta);
      this.stepSim(steps);
      this.alpha = alpha;
      this.thinkBot();
    }
    this.draw(time, delta);
  }

  private draw(time = 0, delta = 0): void {
    const m = this.match;
    if (this.terrain.sync()) this.scenery?.fit(m.terrain);
    const aimingAnt = m.phase === 'aim' ? m.turns.ant : -1;
    const still = reducedMotion() || this.staticMode;
    m.ants.forEach((a, i) => {
      this.ants[i]?.update(a, this.prev?.ants[i], this.alpha, {
        time,
        aimDeci: i === aimingAnt ? this.aimDeci : null,
        still,
      });
    });
    this.shotsView.update(m.shot?.bodies ?? [], this.prev, this.alpha);
    this.pickups.update(m.world.pickups);
    const dewY = m.turns.dewY;
    this.columns.update(columnState(m.world.wind, m.tick), time);
    this.sunflowers.update(sunflowerAngle(m.world.wind, m.tick), delta);
    this.kite?.update(kiteState(m.world.wind.gauge(m.tick)), time);
    this.door?.update(
      doorState(m.world.wind.gauge(m.tick), m.boss ? (bossView(m.boss).next?.level ?? null) : null),
      delta,
    );
    this.dew.setPosition(0, dewY).setSize(960, Math.max(0, 540 - dewY));

    // Camera (render only).
    const body = m.shot?.bodies[0];
    let knock: { x: number; y: number } | null = null;
    let best = 0;
    for (const a of m.ants) {
      if (a.state !== 'air') continue;
      const sp = Math.hypot(a.vx, a.vy);
      if (sp > best) {
        best = sp;
        knock = { x: a.x, y: a.y };
      }
    }
    const out = this.cam.update(time, delta, {
      hitStop: this.cam.hitStopping(time),
      projectile: body ? { x: body.p.x, y: body.p.y, vx: body.p.vx, vy: body.p.vy } : null,
      retreating: m.phase === 'resolve' && m.turns.retreatLeft > 0,
      knockback: knock,
    });
    const c = this.cameras.main;
    const view = this.frozen ?? {
      cx: out.cx + out.shakeX,
      cy: out.cy + out.shakeY,
      zoom: out.zoom,
    };
    c.setZoom(this.s * view.zoom);
    c.centerOn(view.cx, view.cy);
    // What the HUD converts world points with (tags, edges, the sling).
    this.applied = { cx: view.cx, cy: view.cy, zoom: view.zoom };
    this.scenery?.update(time, delta, out.cx, m.world.wind.gauge(m.tick).level, m.terrain);
    if (!this.drawBot()) this.drawPreview(this.link?.preview ?? null);

    if (this.memText) {
      // DR-014 `?mem`, plus the median frame time for the S=2 phone check (DR-013).
      if (delta > 0) this.frameMs.push(delta);
      if (this.frameMs.length > 120) this.frameMs.shift();
      const sorted = [...this.frameMs].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
      const mb = (textureBytes(this.textures) / 1048576).toFixed(1);
      this.memText.textContent = `S=${this.s} · ${median.toFixed(1)} ms · textures ${mb} MB · atlas pages ${this.residentAtlasPages()}`;
    }
  }

  residentAtlasPages(): number {
    let n = 0;
    for (const id of Object.keys(ATLASES)) {
      if (this.textures.exists(id)) n += this.textures.get(id).source.length;
    }
    return n;
  }

  private async seamCheck(
    world: { x: number; y: number; w: number; h: number },
    rgb: number,
  ): Promise<{ bad: number; checked: number; samples: number[][] }> {
    const img = await new Promise<HTMLImageElement>((resolve) => {
      this.game.renderer.snapshot((snap) => resolve(snap as HTMLImageElement));
    });
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas is not available');
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, w, h).data;
    const cam = this.cameras.main;
    // The camera viewport is the world strip of the canvas (OVR-013): add its offset.
    const toX = (wx: number) =>
      (wx - cam.scrollX - cam.width / 2) * cam.zoom + cam.width / 2 + cam.x;
    const toY = (wy: number) =>
      (wy - cam.scrollY - cam.height / 2) * cam.zoom + cam.height / 2 + cam.y;
    // Only pixels inside the camera's viewport show the world.
    const x0 = Math.max(cam.x, Math.ceil(toX(world.x)) + 2);
    const y0 = Math.max(cam.y, Math.ceil(toY(world.y)) + 2);
    const x1 = Math.min(w, cam.x + cam.width, Math.floor(toX(world.x + world.w)) - 2);
    const y1 = Math.min(h, cam.y + cam.height, Math.floor(toY(world.y + world.h)) - 2);
    const r = (rgb >> 16) & 255;
    const g = (rgb >> 8) & 255;
    const b = rgb & 255;
    let bad = 0;
    let checked = 0;
    const samples: number[][] = [];
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * w + x) * 4;
        checked++;
        const off =
          Math.abs((px[i] ?? 0) - r) > 3 ||
          Math.abs((px[i + 1] ?? 0) - g) > 3 ||
          Math.abs((px[i + 2] ?? 0) - b) > 3;
        if (off) {
          bad++;
          if (samples.length < 5) samples.push([x, y, px[i] ?? 0, px[i + 1] ?? 0, px[i + 2] ?? 0]);
        }
      }
    }
    return { bad, checked, samples };
  }

  private installHook(): void {
    window.__battle = {
      ready: true,
      tick: () => this.match.tick,
      phase: () => this.match.phase,
      push: (cmd) => this.match.push(cmd),
      stepTicks: (n) => {
        this.stepSim(n, HOOK_SIMS);
        this.alpha = 1;
        this.draw(this.time.now, 0);
      },
      terrainPixel: (x, y) => this.terrain.pixel(x, y),
      chunkCount: () => this.terrain.chunkCount,
      terrainCosts: () => [...this.terrain.costs],
      residentAtlasPages: () => this.residentAtlasPages(),
      maxResidentPages: MAX_RESIDENT_PAGES,
      textureMB: () => textureBytes(this.textures) / 1048576,
      camera: () => ({ ...this.cam.view }),
      antScreen: (i) => {
        const a = this.match.ants[i];
        return a ? { x: a.x, y: a.y } : null;
      },
      shots: () => this.match.shots.length,
      log: () => this.match.log.map((c) => ({ ...c })),
      ant: (i) => {
        const a = this.match.ants[i];
        return a ? { x: a.x, y: a.y, vy: a.vy, state: a.state, hp: a.hp, team: a.team } : null;
      },
      events: () =>
        this.match.events.map((e) => ({
          kind: e.kind,
          tick: e.tick,
          ...(e.kind === 'phase' ? { phase: e.phase } : {}),
          ...(e.kind === 'reject' ? { command: e.command, why: e.why } : {}),
        })),
      blasts: () => this.blastCount,
      lastBlast: () => this.lastBlastAt,
      freezeCamera: (view) => {
        this.frozen = view;
        this.draw(this.time.now, 0);
      },
      seamCheck: (world, rgb) => this.seamCheck(world, rgb),
      knockOut: (team) => this.knockOut(team),
      columns: () => this.columns.shown,
      sunflowers: () => this.sunflowers.shown,
      kite: () => this.kite?.shown ?? null,
      door: () => this.door?.shown ?? null,
      mode: () =>
        this.start
          ? this.start.kind === 'campaign'
            ? `campaign:${this.start.level}`
            : this.start.kind === 'level0'
              ? `level0:${this.start.part}`
              : 'versus'
          : 'dev',
      bot: () => {
        const b = this.bot;
        if (!b) return null;
        const p = b.plan;
        return {
          team: b.team,
          level: b.level,
          boss: b.boss,
          phase: b.controls(this.match) ? b.phase : null,
          history: [...b.history],
          plan: p
            ? {
                weapon: p.weapon,
                facing: p.facing,
                angleDeci: p.angleDeci,
                powerMille: p.powerMille,
                target: p.target,
                thinkTicks: p.thinkTicks,
                settleTicks: p.settleTicks,
                wobbleDeci: p.wobbleDeci,
                move: p.move ? { ...p.move } : null,
              }
            : null,
          shown: this.botShown ? { ...this.botShown } : null,
          crosshair: this.crosshair.visible,
          bar: this.powerBar.visible,
          memory: { ...b.memory },
          lastOutcome: b.lastOutcome ? { ...b.lastOutcome } : null,
        };
      },
    };
  }
}
