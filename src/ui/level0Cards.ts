/**
 * The Level 0 modal cards (DR-153, J40): "Ready for a peek at Level 70?" after Part 1, and the
 * Preview intro card with its three expectation rows, plus the launch of the Preview match
 * (resume a saved one, or replace another level's saved match, DR-173).
 *
 * Both cards are Sheets: a 70% plum scrim, a trapped focus scope and a back layer. On the Ready
 * card Esc only moves the focus to Skip (it never activates it).
 *
 * STAND-IN art: Dot is the aim face on an `info` disc; the row icons are existing UI icons.
 */
import type * as Phaser from 'phaser';
import type { BattleStart } from '../game/flow';
import {
  isPreviewSlot,
  type PreviewIntroState,
  READY_BODY,
  READY_BUTTONS_Y,
  READY_CARD,
  REG_PRACTICE_FIRST,
} from '../game/level0';
import { slotLevel } from '../game/resume';
import { t } from '../i18n';
import { readSlots } from '../save/matchSlot';
import type { SaveStore } from '../save/store';
import { image } from './assets';
import { ConfirmModal } from './ConfirmModal';
import { Button, JellyBox, Panel } from './components';
import type { FocusManager } from './focus';
import type { Nav } from './nav';
import { resumeWithCard } from './resumeFlow';
import { Sheet } from './sheet';
import { BitmapLabel, bodyFit } from './text';
import { color, cssColor } from './theme';

export interface CardHost {
  scene: Phaser.Scene;
  focus: FocusManager;
  nav: Nav | null;
}

/** Dot's disc (DR-151: a `sky-400` disc, plum 4; the stand-in uses `info`). */
export function dotDisc(
  scene: Phaser.Scene,
  x: number,
  y: number,
  d: number,
): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  c.add(scene.add.circle(0, 0, d / 2, color.info).setStrokeStyle(4, color.ink));
  c.add(image(scene, 0, 0, 'dot.avatar').setDisplaySize(d * 0.75, d * 0.75));
  return c;
}

/**
 * A Lilita title on up to `maxLines` lines (BitmapLabel is one line): words are packed greedily
 * at `size`, and each line is then shrunk to fit if it must.
 */
export function titleLines(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  maxW: number,
  size: number,
  maxLines = 2,
  lineH = size * 1.1,
): BitmapLabel[] {
  const probe = new BitmapLabel(scene, 0, 0, '', 'title', color.ink);
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && probe.measure(next, size) > maxW && lines.length < maxLines - 1) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  probe.destroy();
  return lines.map((line, i) => {
    const l = new BitmapLabel(scene, x, y + i * lineH, line, 'title', color.ink);
    l.setTextOrigin(0, 0.5);
    l.setFontSize(size);
    if (l.measure(line, size) > maxW) l.fitTo(line, maxW);
    return l;
  });
}

// ------------------------------------------------------------- Ready card

const READY = READY_CARD;

export interface ReadyCardOptions extends CardHost {
  onGo: () => void;
  onSkip: () => void;
  /**
   * The player's first Part 1 (DR-153 behaviour: Esc only focuses Skip, Skip leads to Level 1).
   * Absent: read from the registry, where Part 1 put it when it started (CP1 B5).
   */
  first?: boolean;
  /** A replay's way back to the map. Absent: the scene's own back rule (Results: the map). */
  onBack?: () => void;
}

/**
 * DR-153 Ready card (192,112,576,316): Dot 96, a 2-line title (40), the body (22), Skip
 * (`secondary`) and Go (`action`) 256x72, gap 16. Go has the focus; on the first Part 1 Esc
 * focuses Skip and Skip goes on to Level 1. On a replay (CP1 B5) Skip, Esc and back return to
 * the map, so a player who came from the map is never pushed into Level 1.
 */
export function openReadyCard(o: ReadyCardOptions): Sheet {
  const { scene } = o;
  let done = false;
  const end = (act: () => void) => {
    if (done) return;
    done = true;
    sheet.close();
    act();
  };
  const first = o.first ?? scene.registry.get(REG_PRACTICE_FIRST) !== false;
  // Back runs the scene's rule after this frame, once the sheet's back layer is gone.
  const back =
    o.onBack ??
    (o.nav
      ? () => {
          const nav = o.nav;
          scene.time.delayedCall(0, () => nav?.goBack('esc'));
        }
      : o.onSkip);
  const sheet = new Sheet(scene, {
    focus: o.focus,
    nav: o.nav,
    scrimDismiss: false,
    keepOpen: first,
    onDismiss: () => {
      if (first) {
        o.focus.focus('ready-skip');
        return;
      }
      if (done) return;
      done = true;
      back();
    },
  });
  sheet.put(new Panel(scene, READY, 8), 1);
  sheet.put(dotDisc(scene, READY.x + 24 + 48, READY.y + 24 + 48, 96), 2);
  const tx = READY.x + 144;
  const tw = READY.x + READY.w - 24 - tx;
  for (const l of titleLines(scene, tx, READY.y + 48, t('ready.title'), tw, 40)) sheet.put(l, 2);
  // The body runs the card's full width under Dot and the title, so a long locale keeps to
  // 3 lines above the buttons (B8).
  const body = READY_BODY;
  sheet.put(bodyFit(scene, body.x, body.y, t('ready.body'), 'body', cssColor.ink, body.w, 3), 2);
  const by = READY_BUTTONS_Y;
  const bx = 480 - (256 * 2 + 16) / 2;
  sheet.put(
    new Button(scene, {
      id: 'ready-skip',
      rect: { x: bx, y: by, w: 256, h: 72 },
      label: t('ready.skip'),
      variant: 'secondary',
      focus: o.focus,
      onActivate: () => end(first ? o.onSkip : back),
    }),
    3,
  );
  sheet.put(
    new Button(scene, {
      id: 'ready-go',
      rect: { x: bx + 256 + 16, y: by, w: 256, h: 72 },
      label: t('ready.go'),
      variant: 'primary',
      focus: o.focus,
      onActivate: () => end(o.onGo),
    }),
    3,
  );
  o.focus.focus('ready-go');
  return sheet;
}

// ------------------------------------------------------------- intro card

const INTRO = { x: 160, y: 70, w: 640, h: 400 };

export interface PreviewIntroOptions extends CardHost {
  state: PreviewIntroState;
  /** The numbers of row 2 (from the Preview file). */
  numbers: { ants: number; rivals: number; hp: number };
  onGo: () => void;
  onNotNow: () => void;
}

/**
 * DR-153 intro card (160,70,640,400): the title (40) and a raspberry "ONE TRY" ribbon, three
 * rows (icon 48, text 22, 64 high), "Let's go!" (`action`) and "Not now" (`secondary`). A saved
 * match swaps "Let's go!" for "Resume"; a replay adds "(replay)" and "Rewards already collected."
 */
export function openPreviewIntro(o: PreviewIntroOptions): Sheet {
  const { scene } = o;
  let done = false;
  const end = (act: () => void) => {
    if (done) return;
    done = true;
    sheet.close();
    act();
  };
  const sheet = new Sheet(scene, {
    focus: o.focus,
    nav: o.nav,
    onDismiss: () => {
      done = true;
      o.onNotNow();
    },
  });
  sheet.put(new Panel(scene, INTRO, 8), 1);
  const title = o.state.replay ? t('intro.titleReplay') : t('intro.title');
  const ribbonW = 168;
  const head = new BitmapLabel(scene, INTRO.x + 32, INTRO.y + 36, title, 'title', color.ink);
  head.setTextOrigin(0, 0.5);
  head.fitTo(title, INTRO.w - 64 - ribbonW - 16);
  sheet.put(head, 2);
  const rx = INTRO.x + INTRO.w - 32 - ribbonW;
  sheet.put(
    new JellyBox(
      scene,
      { x: rx, y: INTRO.y + 14, w: ribbonW, h: 44 },
      { fill: 'action', shade: 'action-shade', radius: 16, shadowY: 3 },
    ),
    2,
  );
  const ribbon = new BitmapLabel(
    scene,
    rx + ribbonW / 2,
    INTRO.y + 34,
    t('intro.ribbon'),
    'label',
    // J29: text on `action` is ink, never white.
    color.ink,
  );
  ribbon.setTextOrigin(0.5, 0.5);
  ribbon.fitTo(t('intro.ribbon'), ribbonW - 16);
  sheet.put(ribbon, 3);
  const rows: [string, string][] = [
    ['ui.icon.hand', t('intro.row1')],
    ['ui.badge.blue', t('intro.row2', o.numbers)],
    ['ui.icon.bolt', t('intro.row3')],
  ];
  if (o.state.replay) rows.push(['ui.icon.check', t('intro.collected')]);
  rows.forEach(([icon, text], i) => {
    const y = INTRO.y + 62 + i * 64;
    const img = image(scene, INTRO.x + 56, y + 32, icon).setDisplaySize(48, 48);
    if (icon.startsWith('ui.icon.')) img.setTint(color.ink);
    sheet.put(img, 2);
    sheet.put(bodyFit(scene, INTRO.x + 96, y + 4, text, 'body', cssColor.ink, INTRO.w - 128, 2), 2);
  });
  const by = INTRO.y + INTRO.h - 8 - 72;
  const goW = 280;
  const noW = 200;
  const bx = 480 - (goW + noW + 16) / 2;
  sheet.put(
    new Button(scene, {
      id: 'intro-not-now',
      rect: { x: bx, y: by, w: noW, h: 72 },
      label: t('intro.notNow'),
      variant: 'secondary',
      focus: o.focus,
      onActivate: () => end(o.onNotNow),
    }),
    3,
  );
  sheet.put(
    new Button(scene, {
      id: 'intro-go',
      rect: { x: bx + noW + 16, y: by, w: goW, h: 72 },
      label: o.state.resume ? t('save.resume') : t('intro.go'),
      variant: 'primary',
      focus: o.focus,
      onActivate: () => end(o.onGo),
    }),
    3,
  );
  o.focus.focus('intro-go');
  return sheet;
}

// ------------------------------------------------------------- launching

export interface PreviewLaunch extends CardHost {
  store: SaveStore | null;
  /** Starts the Battle (the caller's goTo). */
  start: (data: BattleStart) => void;
}

/** Is a Preview match saved in the campaign slot? */
export function previewSaved(store: SaveStore | null): boolean {
  return store !== null && isPreviewSlot(readSlots(store).campaign);
}

/**
 * Starts the Preview: a saved Preview match resumes (Quit and Resume keep the same match,
 * DR-070); a saved match of another level asks first, as Play does (DR-173).
 */
export function launchPreview(o: PreviewLaunch): void {
  const fresh = () => o.start({ kind: 'level0', part: 'preview' });
  const slot = o.store ? readSlots(o.store).campaign : undefined;
  if (!slot) {
    fresh();
    return;
  }
  if (isPreviewSlot(slot)) {
    resumeWithCard(o.scene, o.focus, o.nav, slot, {
      onOk: (match) =>
        o.start({
          kind: 'level0',
          part: 'preview',
          resumed: { match, relaxed: slot.relaxed, botMemory: slot.botMemory },
        }),
      onRestart: fresh,
    });
    return;
  }
  ConfirmModal.open(o.scene, {
    title: t('save.startNew'),
    body: t('save.replaceBody', { level: slotLevel(slot) ?? 0 }),
    confirm: t('save.startNew'),
    cancel: t('modal.cancel'),
    style: 'destructive',
    focus: o.focus,
    nav: o.nav,
    onConfirm: fresh,
  });
}
