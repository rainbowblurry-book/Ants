/**
 * Title (UI.md §4.2, DR-093, DR-095): the logo, Play or Continue, 2 Players, Settings,
 * a sound toggle, fullscreen, the version, and the two hero ants.
 *
 * Play or Continue opens the map; a saved campaign match asks "Resume your match?"
 * first (Resume or Map). A new save opens the map with the Level 0 panel up (DR-150).
 * Not built yet, and so left out: the seed arc every 6 s between the hero ants.
 */
import { buildId } from '../game/build';
import { BUILT_LEVELS } from '../game/campaign';
import { SCENE } from '../game/flow';
import { level0AutoOpen } from '../game/level0';
import { frontierLevel, hasProgress } from '../game/progress';
import { slotLevel } from '../game/resume';
import { isStandalone, needsInstallHint, openInstallSheet } from '../html/installSheet';
import { openSettings } from '../html/settings';
import { t } from '../i18n';
import { readSlots } from '../save/matchSlot';
import { image, tex } from '../ui/assets';
import { ConfirmModal } from '../ui/ConfirmModal';
import type { Button, IconButton } from '../ui/components';
import { MenuScene } from '../ui/menu';
import type { SceneKey } from '../ui/nav';
import { resumeWithCard } from '../ui/resumeFlow';
import { attachSaveStatus } from '../ui/saveStatus';
import { BitmapLabel, bodyText } from '../ui/text';
import { type ColorToken, color, cssColor } from '../ui/theme';

export const TITLE_KEY = 'title';

export class Title extends MenuScene {
  protected readonly navKey: SceneKey = 'title';
  protected readonly bg: ColorToken = 'ink-soft';
  private soundBtn!: IconButton;
  private fs: IconButton | null = null;
  /** Where focus lands after a rebuild that Settings caused. */
  private refocus: string | null = null;

  constructor() {
    super(TITLE_KEY);
  }

  protected build(): void {
    this.host.arrive('title', 'set');
    const save = this.svc.save;
    const cont = hasProgress(save);
    const R = this.edgeR;

    // Logo (48,24,460,180), tilted -4 degrees, with the plum outline.
    const logoText = t('title.logo').toUpperCase();
    const logo = new BitmapLabel(
      this,
      48 + 230,
      24 + 90,
      logoText,
      'display',
      color.secondary,
      color.ink,
    );
    logo.setTextOrigin(0.5, 0.5);
    const w64 = logo.measure(logoText, 64);
    logo.setFontSize(Math.min(170, Math.floor((420 / w64) * 64)));
    logo.setAngle(-4);
    const tag = new BitmapLabel(this, 56, 232, t('title.tagline'), 'label', color.panel);
    tag.setTextOrigin(0, 0.5);
    tag.fitTo(t('title.tagline'), 440);

    // Hero ants: 112 tall, feet at y 430.
    const blue = image(this, 150, 430, 'ant.hero.blue.cocky');
    blue.setDisplaySize((112 * 128) / 160, 112);
    const amber = image(this, 470, 430, 'ant.hero.amber.idle');
    amber.setDisplaySize((112 * 128) / 160, 112).setFlipX(true);

    // Buttons 320x72 at the right edge.
    const x = R - 320;
    const play = this.button(
      'play',
      { x, y: 168, w: 320, h: 72 },
      cont ? t('title.continue') : t('title.play'),
      'primary',
      () => this.onPlay(),
    );
    if (cont) this.levelPill(play, frontierLevel(save, BUILT_LEVELS));
    const two = this.button(
      'two',
      { x, y: 252, w: 320, h: 72 },
      t('title.twoPlayers'),
      'info',
      () => this.goTo(SCENE.twoPlayerSetup, undefined),
    );
    this.iconBeside(two, 'ui.icon.people');
    const set = this.button(
      'settings',
      { x, y: 336, w: 320, h: 72 },
      t('title.settings'),
      'secondary',
      () => this.openSettings(),
    );
    this.iconBeside(set, 'ui.icon.gear');

    // Corners: sound at the top left, fullscreen at the top right.
    this.soundBtn = this.iconButton(
      'sound',
      { x: this.edgeL, y: 16, w: 64, h: 64 },
      this.soundIcon(),
      () => this.toggleSound(),
    );
    this.buildFullscreen();

    bodyText(
      this,
      this.edgeL,
      506,
      t('title.version', { id: buildId() }),
      'caption',
      cssColor.panel,
    );

    this.facts.cont = cont;
    this.focus.focus(this.refocus ?? 'play');
    this.refocus = null;
    attachSaveStatus(this, this.svc, { focus: this.focus });
  }

  private levelPill(btn: Button, level: number): void {
    const g = this.add.graphics();
    g.fillStyle(color.panel, 1).fillRoundedRect(86, -14, 56, 28, 14);
    g.lineStyle(3, color.ink, 1).strokeRoundedRect(86, -14, 56, 28, 14);
    const pill = new BitmapLabel(this, 114, -3, t('title.level', { n: level }), 'label', color.ink);
    pill.setTextOrigin(0.5, 0.5);
    pill.fitTo(t('title.level', { n: level }), 50);
    btn.face.add([g, pill]);
    // Make room: the label moves left of the pill.
    btn.label.setX(btn.label.x - 30);
  }

  private soundIcon(): string {
    return this.svc.settings.muted ? 'ui.icon.sound-off' : 'ui.icon.sound-on';
  }

  private toggleSound(): void {
    this.svc.update((s) => {
      s.settings.muted = !s.settings.muted;
    });
    this.facts.muted = this.svc.settings.muted;
    this.soundBtn.glyph.setTexture(...tex(this.soundIcon()));
  }

  private buildFullscreen(): void {
    if (isStandalone()) return;
    const hint = needsInstallHint();
    const can = !!document.documentElement.requestFullscreen;
    if (!hint && !can) return;
    const icon = hint
      ? 'ui.icon.phone-plus'
      : document.fullscreenElement
        ? 'ui.icon.fullscreen-exit'
        : 'ui.icon.fullscreen-enter';
    this.fs = this.iconButton(
      'fullscreen',
      { x: this.edgeR - 64, y: 16, w: 64, h: 64 },
      icon,
      () => {
        if (hint) {
          this.focus.enabled = false;
          openInstallSheet(() => {
            this.focus.enabled = true;
          });
          return;
        }
        if (document.fullscreenElement) void document.exitFullscreen();
        else
          void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
      },
    );
    if (!hint) {
      const on = () => {
        const k = document.fullscreenElement
          ? 'ui.icon.fullscreen-exit'
          : 'ui.icon.fullscreen-enter';
        this.fs?.glyph.setTexture(...tex(k));
      };
      document.addEventListener('fullscreenchange', on);
      this.events.once('shutdown', () => document.removeEventListener('fullscreenchange', on));
    }
  }

  private openSettings(): void {
    this.focus.enabled = false;
    openSettings({
      save: this.svc,
      game: this.game,
      onClose: () => {
        this.focus.enabled = true;
        // "Erase" in Settings changes what Title shows (Continue, the level pill): build it again.
        if (hasProgress(this.svc.save) !== this.facts.cont) {
          this.refocus = 'settings';
          this.scene.restart();
          return;
        }
        this.focus.focus('settings');
      },
    });
  }

  private onPlay(): void {
    const slot = readSlots(this.svc.store).campaign;
    const level = slot ? slotLevel(slot) : null;
    if (slot && level !== null) {
      ConfirmModal.open(this, {
        title: t('title.resumeTitle'),
        body: t('levelSelect.level', { n: level }),
        confirm: t('title.resume'),
        cancel: t('title.map'),
        style: 'primary',
        focus: this.focus,
        nav: this.host.nav,
        // "Map" is its own button; Esc, B, a scrim tap and nav back only close the card.
        onCancel: () => this.toMap(),
        onDismiss: () => {},
        onConfirm: () =>
          resumeWithCard(this, this.focus, this.host.nav, slot, {
            onOk: (match) => {
              this.host.arrive('levelSelect', 'forward');
              this.goTo(
                SCENE.battle,
                {
                  kind: 'campaign',
                  level,
                  resumed: { match, relaxed: slot.relaxed, botMemory: slot.botMemory },
                },
                'forward',
              );
            },
            onRestart: () => {
              this.host.arrive('levelSelect', 'forward');
              this.goTo(SCENE.battle, { kind: 'campaign', level }, 'forward');
            },
          }),
      });
      return;
    }
    this.toMap();
  }

  private toMap(): void {
    // DR-150: Level 0 opens by itself only while progress, p1Done and previewResult are empty.
    this.goTo(SCENE.levelSelect, { open0: level0AutoOpen(this.svc.save) });
  }
}
