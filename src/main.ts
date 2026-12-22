import * as Phaser from 'phaser';
import { type AudioEngine, engine } from './audio';
import { wireAudio } from './audio/wire';
import { buildGameConfig, REG_RENDER_SCALE } from './boot/config';
import { LOGICAL_H, parseScaleOverride, pickRenderScale } from './boot/renderScale';
import { SCENE } from './game/flow';
import { acquireInputLock, bindInputSink, bindOverlayNav } from './html/overlayState';
import { applyDisplay } from './html/settingsLogic';
import { setLocale, t } from './i18n';
import { REG_SAVE, SaveService } from './save/service';
import { SaveStore } from './save/store';
import { Album } from './scenes/Album';
import { Battle } from './scenes/Battle';
import { Boot } from './scenes/Boot';
import { Comic } from './scenes/Comic';
import { Hud } from './scenes/Hud';
import { LevelSelect } from './scenes/LevelSelect';
import { Pause } from './scenes/Pause';
import { Preload } from './scenes/Preload';
import { Results } from './scenes/Results';
import { Title } from './scenes/Title';
import { TwoPlayerSetupScene } from './scenes/TwoPlayerSetup';
import { UiLab } from './scenes/UiLab';
import { Wardrobe } from './scenes/Wardrobe';
import { LayoutService, REG_LAYOUT, screenSize, screenWidthFor, setScreenWidth } from './ui/layout';
import { NavHost, REG_NAV } from './ui/navHost';
import { type RotateGate, watchRotate } from './ui/rotate';
import { font } from './ui/theme';

declare global {
  interface Window {
    /** Set by the inline script in index.html (DR-175). */
    __antsFatal?: (detail: unknown, body?: string) => void;
    /** Test hook for Playwright. */
    __ants?: {
      game: Phaser.Game;
      renderScale: number;
      layout: LayoutService;
      nav: NavHost;
      save: SaveService;
      rotate: RotateGate;
      audio: AudioEngine;
    };
  }
}

/** DR-018: the page never zooms, scrolls or bounces. */
function blockBrowserGestures(): void {
  const stop = (e: Event) => e.preventDefault();
  // The HTML overlays (Settings, the licence text) scroll by touch; only the
  // canvas and the page behind them never do.
  const stopMove = (e: Event) => {
    if (e.target instanceof Element && e.target.closest('.overlay')) return;
    e.preventDefault();
  };
  document.addEventListener('touchmove', stopMove, { passive: false });
  document.addEventListener('gesturestart', stop);
  document.addEventListener('dblclick', stop);
}

/** Canvas text needs the web fonts to be ready before the first draw. */
async function loadFonts(): Promise<void> {
  await Promise.all([
    document.fonts.load(`400 56px "${font.display}"`),
    document.fonts.load(`700 22px "${font.body}"`),
    document.fonts.load(`800 18px "${font.body}"`),
  ]);
}

/**
 * OVR-013 (D01 A): the first tap after the page loads asks for full screen
 * and a landscape lock. Errors are ignored (iPhone Safari has no page full
 * screen). Touch screens only, so a desktop keeps its window (F still
 * toggles, DR-121); never under test automation. It does not ask again in
 * this load.
 */
function fullscreenOnFirstTap(): void {
  if (navigator.webdriver || !window.matchMedia?.('(pointer: coarse)').matches) return;
  const root = document.documentElement;
  const go = () => {
    document.removeEventListener('pointerup', go, true);
    if (document.fullscreenElement || !root.requestFullscreen) return;
    root
      .requestFullscreen({ navigationUI: 'hide' })
      .then(() => {
        const o = screen.orientation as ScreenOrientation & {
          lock?: (o: string) => Promise<void>;
        };
        return o?.lock?.('landscape');
      })
      .catch(() => {});
  };
  document.addEventListener('pointerup', go, true);
}

function hideSplash(): void {
  const splash = document.getElementById('splash');
  if (!splash) return;
  splash.setAttribute('aria-busy', 'false');
  splash.classList.add('is-leaving');
  window.setTimeout(() => {
    splash.hidden = true;
  }, 250);
}

/**
 * The scene list. Without a query the game starts at Boot (the splash and the
 * "Tap to play" gate) and walks the screen map (DR-012). Two dev and test
 * entries stay: `?scene=battle` starts a Battle directly (hot seat, or the
 * `?bot`, `?seed`, `?static` switches of stages 4 to 6), and `?scene=uilab`
 * opens the UI foundation gallery.
 */
function pickScenes(): Phaser.Types.Scenes.SceneType[] {
  const scene = new URLSearchParams(location.search).get('scene');
  if (scene === 'uilab') return [UiLab];
  if (scene === 'battle') return [Battle, Hud, Pause];
  return [
    Boot,
    Preload,
    Title,
    LevelSelect,
    TwoPlayerSetupScene,
    Comic,
    Album,
    Wardrobe,
    Battle,
    Hud,
    Pause,
    Results,
  ];
}

/** A running Battle lands on Pause (DR-171); anywhere else nothing happens. */
function pauseBattle(game: Phaser.Game): void {
  if (game.scene.isActive(SCENE.battle)) (game.scene.getScene(SCENE.battle) as Battle).openPause();
}

/**
 * DR-094: the rotate overlay is HTML; here the game freezes behind it. Input is
 * ignored from portrait until 400 ms after the overlay hides. OVR-035: back in
 * landscape, a running Battle lands on Pause (DR-171), so a turn never runs on
 * unseen; menus simply resume.
 */
function startRotate(game: Phaser.Game): RotateGate {
  let release: (() => void) | null = null;
  const { gate } = watchRotate({
    pause: () => game.pause(),
    resume: () => {
      game.resume();
      pauseBattle(game);
    },
    blockInput: (on) => {
      if (on === (release !== null)) return;
      if (on) release = acquireInputLock('rotate');
      else {
        release?.();
        release = null;
      }
    },
  });
  return gate;
}

async function boot(): Promise<void> {
  blockBrowserGestures();
  fullscreenOnFirstTap();
  await loadFonts();
  const params = new URLSearchParams(location.search);
  const lang = params.get('lang');
  if (lang) setLocale(lang);

  const save = new SaveService(new SaveStore(() => window.localStorage));
  // The one place display settings reach the page and the game (text size, reduced motion).
  applyDisplay(save.settings);
  save.onSettings(applyDisplay);
  const nav = new NavHost();
  nav.attach();
  bindOverlayNav(nav.nav);

  // Performance mode (DR-013) is a Settings switch; it is read here, at load.
  const s =
    parseScaleOverride(location.search) ??
    pickRenderScale(window.devicePixelRatio, save.settings.performanceMode);

  // OVR-013: W follows the viewport's shape; LayoutService keeps it current.
  setScreenWidth(screenWidthFor({ w: window.innerWidth, h: window.innerHeight }));
  const game = new Phaser.Game({
    ...buildGameConfig(s, pickScenes(), screenSize.w),
    callbacks: {
      // Before any scene starts, so every scene can read S, the save and the nav.
      preBoot: (g) => {
        g.registry.set(REG_RENDER_SCALE, s);
        g.registry.set(REG_SAVE, save);
        g.registry.set(REG_NAV, nav);
      },
    },
  });
  game.canvas.setAttribute('aria-label', t('a11y.canvas'));
  // The shared input lock (overlays and the rotate gate) drives Phaser's capture.
  bindInputSink((enabled) => {
    game.input.enabled = enabled;
    if (game.input.keyboard) game.input.keyboard.enabled = enabled;
  });
  const layout = new LayoutService(
    s,
    () => game.canvas,
    (w) => game.scale.setGameSize(w * s, LOGICAL_H * s),
  );
  layout.start();
  game.registry.set(REG_LAYOUT, layout);
  // The dev entries have no Boot: the splash leaves when their scene is ready.
  if (params.get('scene') === 'battle' || params.get('scene') === 'uilab') {
    game.events.once('battle-ready', hideSplash);
    game.events.once('uilab-ready', hideSplash);
  }
  wireAudio(game, save, () => pauseBattle(game));
  window.__ants = {
    game,
    renderScale: s,
    layout,
    nav,
    save,
    rotate: startRotate(game),
    audio: engine,
  };
}

boot().catch((err: unknown) => {
  window.__antsFatal?.(err instanceof Error ? (err.stack ?? err.message) : err);
});
