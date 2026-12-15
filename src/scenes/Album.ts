/**
 * Sticker album (UI.md §4.9, DR-160): a book of 13 pages x 6 slots. Page 0 is the Porch bonus
 * (Brave Scout), pages 1 to 3 are Jungle Home (the L2, L7 and L10 rewards), pages 4 to 12 are
 * biomes 2 to 10 (their first level). Arrows, Left and Right, and a swipe flip; the flip takes
 * 320 ms (instant under reduced motion).
 *
 * STAND-INS: the docs name no sticker but Brave Scout, so a page's slots are "Sticker N" drawn as
 * simple shapes (standin.* in en.json). A whole page is earned at once; Page 0 holds only Brave
 * Scout. The NEW pill shows on the page opened from "See in album" for that visit only (the save
 * keeps no "seen" flag). Not built: a toast for a slot's source, slot focus (Left and Right flip
 * pages, as the docs say, so slots take no focus).
 */
import type * as Phaser from 'phaser';
import { type AlbumData, SCENE } from '../game/flow';
import {
  ALBUM_PAGES,
  ALBUM_SLOTS,
  ALBUM_TOTAL,
  type AlbumPageDef,
  albumCount,
  albumPages,
  earnedSlots,
  ownsGold,
} from '../game/rewards';
import { t } from '../i18n';
import { Panel } from '../ui/components';
import { MenuScene } from '../ui/menu';
import { motionMs, reducedMotion } from '../ui/motion';
import type { BackSource, NavAction, SceneKey } from '../ui/nav';
import { attachSaveStatus } from '../ui/saveStatus';
import { padlock, silhouette, stickerArt } from '../ui/standins';
import { BitmapLabel, bodyFit } from '../ui/text';
import { type ColorToken, color, cssColor } from '../ui/theme';

export const ALBUM_KEY = 'album';

const BOOK = { x: 96, y: 88, w: 768, h: 368 };
const SLOT = { w: 224, h: 140, xs: [120, 368, 616], ys: [148, 304] };

export class Album extends MenuScene {
  protected readonly navKey: SceneKey = 'album';
  protected readonly bg: ColorToken = 'ink-soft';
  private page = 0;
  private dataIn: AlbumData = {};
  private pageLayer!: Phaser.GameObjects.Container;
  private pageLabel!: BitmapLabel;
  private nameLabel!: BitmapLabel;
  private flipping = false;
  private swipe: { x: number; t: number } | null = null;
  private pages: AlbumPageDef[] = [];
  private newPage = -1;

  constructor() {
    super(ALBUM_KEY);
  }

  protected build(data: unknown): void {
    this.dataIn = (data as AlbumData | undefined) ?? {};
    this.pages = albumPages();
    this.page = Math.max(0, Math.min(ALBUM_PAGES - 1, this.dataIn.page ?? 0));
    this.newPage = this.dataIn.page ?? -1;
    this.flipping = false;
    this.swipe = null;
    this.host.arrive('album', 'set');
    const save = this.svc.save;

    this.backButton();
    const title = new BitmapLabel(this, 480, 40, t('album.title'), 'title', color.panel);
    title.setTextOrigin(0.5, 0.5);
    title.fitTo(t('album.title'), 420);
    const count = t('album.count', { n: albumCount(save), max: ALBUM_TOTAL });
    const cl = new BitmapLabel(this, this.edgeR, 40, count, 'label', color.panel);
    cl.setTextOrigin(1, 0.5);
    cl.fitTo(count, 160);
    this.facts.count = albumCount(save);
    this.facts.total = ALBUM_TOTAL;

    new Panel(this, BOOK, 6);
    this.nameLabel = new BitmapLabel(this, 480, 118, '', 'label', color.ink);
    this.nameLabel.setTextOrigin(0.5, 0.5);
    this.pageLabel = new BitmapLabel(this, 480, 482, '', 'label', color.panel);
    this.pageLabel.setTextOrigin(0.5, 0.5);
    this.iconButton(
      'albumPrev',
      { x: this.edgeL + 4, y: 238, w: 64, h: 64 },
      'ui.icon.chevron-l',
      () => this.flip(-1),
    );
    this.iconButton(
      'albumNext',
      { x: this.edgeR - 68, y: 238, w: 64, h: 64 },
      'ui.icon.chevron-r',
      () => this.flip(1),
    );
    this.bindFlipInput();
    this.buildPage();
    attachSaveStatus(this, this.svc, { focus: this.focus });
  }

  private bindFlipInput(): void {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') this.flip(-1);
      else if (e.key === 'ArrowRight') this.flip(1);
    };
    window.addEventListener('keydown', key);
    this.events.once('shutdown', () => window.removeEventListener('keydown', key));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: unknown[]) => {
      this.swipe = over.length === 0 ? { x: p.x, t: p.downTime } : null;
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const s = this.swipe;
      this.swipe = null;
      if (!s) return;
      const dx = (p.x - s.x) / this.cameras.main.zoom;
      if (Math.abs(dx) >= 48) this.flip(dx < 0 ? 1 : -1);
    });
  }

  private flip(d: 1 | -1): void {
    const next = this.page + d;
    if (this.flipping || next < 0 || next >= ALBUM_PAGES) return;
    this.page = next;
    if (reducedMotion()) {
      this.buildPage();
      return;
    }
    // 320 ms: scaleX 1 to 0 in 160, swap, 0 to 1 in 160.
    this.flipping = true;
    const half = motionMs(160);
    this.tweens.add({
      targets: this.pageLayer,
      scaleX: 0,
      duration: half,
      onComplete: () => {
        this.buildPage();
        this.pageLayer.setScale(0, 1);
        this.tweens.add({
          targets: this.pageLayer,
          scaleX: 1,
          duration: half,
          onComplete: () => {
            this.flipping = false;
          },
        });
      },
    });
  }

  /** The slots of the current page. The layer scales about the book's centre for the flip. */
  private buildPage(): void {
    this.pageLayer?.destroy(true);
    this.pageLayer = this.add.container(BOOK.x + BOOK.w / 2, 0);
    const save = this.svc.save;
    const def = this.pages[this.page] as AlbumPageDef;
    const earned = earnedSlots(save, def);
    const name =
      def.jungleNo > 0
        ? t('album.jungle', { biome: t('biome.1'), n: def.jungleNo })
        : t(`biome.${def.biome}` as 'biome.1');
    this.nameLabel.fitTo(name, 560);
    this.pageLabel.fitTo(t('album.page', { n: this.page + 1, max: ALBUM_PAGES }), 400);
    const gold = def.id !== null && ownsGold(save, def.id);
    const locked = def.id !== null && !earned.some(Boolean);
    const hint = def.level === 0 ? t('album.hintPreview') : t('album.hintLevel', { n: def.level });
    for (let i = 0; i < ALBUM_SLOTS; i++) {
      const cx = (SLOT.xs[i % 3] as number) + SLOT.w / 2 - (BOOK.x + BOOK.w / 2);
      const cy = (SLOT.ys[Math.floor(i / 3)] as number) + SLOT.h / 2;
      const card = this.add.container(cx, cy);
      if (earned[i]) {
        card.add(
          this.add.rectangle(0, 0, SLOT.w, SLOT.h, color.secondary).setStrokeStyle(4, color.ink),
        );
        const art = stickerArt(this, i, 96, gold);
        art.setPosition(0, -14);
        card.add(art);
        const nm = this.stickerName(def, i);
        const cap = bodyFit(
          this,
          -SLOT.w / 2 + 8,
          36,
          nm,
          'caption',
          cssColor.ink,
          SLOT.w - 16,
          1,
          true,
        );
        card.add(cap);
        if (def.index === this.newPage && this.newPage >= 0) card.add(this.newPill());
      } else {
        card.add(
          this.add
            .rectangle(0, 0, SLOT.w, SLOT.h, color.disabled, 0.35)
            .setStrokeStyle(3, color.disabled),
        );
        const sil = silhouette(this, 96);
        sil.setPosition(0, -14);
        card.add(sil);
        card.add(
          bodyFit(this, -SLOT.w / 2 + 8, 36, hint, 'caption', cssColor.ink, SLOT.w - 16, 1, true),
        );
        if (locked && i === 0) {
          const lock = padlock(this, 32);
          lock.setPosition(SLOT.w / 2 - 24, SLOT.h / 2 - 24);
          card.add(lock);
        }
      }
      this.pageLayer.add(card);
    }
    this.facts.page = this.page;
    this.facts.earned = earned;
    this.facts.locked = locked;
    this.facts.isNew = def.index === this.newPage;
    this.facts.pageName = name;
    if (locked) {
      const lbl = bodyFit(
        this,
        0,
        BOOK.y + BOOK.h - 30,
        t('album.lockedPage', { n: def.level }),
        'body',
        cssColor.ink,
        480,
      );
      lbl.setX(-lbl.width / 2);
      this.pageLayer.add(lbl);
    }
  }

  private newPill(): Phaser.GameObjects.Container {
    const c = this.add.container(-SLOT.w / 2 + 40, -SLOT.h / 2 + 18);
    c.add(this.add.rectangle(0, 0, 64, 26, color.action).setStrokeStyle(3, color.ink));
    const l = new BitmapLabel(this, 0, 0, t('album.new'), 'label', color['meaning-white']);
    l.setTextOrigin(0.5, 0.5);
    l.fitTo(t('album.new'), 54);
    c.add(l);
    return c;
  }

  /** Brave Scout has its name; every other sticker is a stand-in until the docs name them. */
  private stickerName(def: AlbumPageDef, slot: number): string {
    if (def.index === 0) return t('sticker.braveScout');
    return t('standin.sticker', { n: slot + 1 });
  }

  protected override onBack(action: NavAction, source: BackSource): void {
    if (action.kind !== 'goto') return;
    // From "See in album" on Results there is one more history entry to drop.
    this.goBackTo(SCENE.levelSelect, this.dataIn.from === 'results' ? 2 : 1, source);
  }
}
