/**
 * Sticker album (UI.md §4.9, DR-160): a book of 13 pages x 6 slots. Page 0 is the Porch bonus
 * (Brave Scout), pages 1 to 3 are Jungle Home (the L2, L7 and L10 rewards), pages 4 to 12 are
 * biomes 2 to 10 (their first level). Arrows, Left and Right, and a swipe flip; the flip takes
 * 320 ms (instant under reduced motion).
 *
 * STAND-INS: the docs name no sticker but Brave Scout, so a page's slots are "Sticker N" drawn as
 * simple shapes (standin.* in en.json). A whole page is earned at once; Page 0 holds only Brave
 * Scout, so it draws that one slot and the count's total is what can be earned (73). The NEW pill shows on the page opened from "See in album" for that visit only (the save
 * keeps no "seen" flag). Not built: a toast for a slot's source, slot focus (Left and Right flip
 * pages, as the docs say, so slots take no focus).
 */
import type * as Phaser from 'phaser';
import { type AlbumData, SCENE } from '../game/flow';
import {
  ALBUM_PAGES,
  ALBUM_TOTAL,
  type AlbumPageDef,
  albumCount,
  albumPages,
  earnedSlots,
  ownsGold,
  pageSlots,
} from '../game/rewards';
import { htmlOverlayOpen } from '../html/overlayState';
import { t } from '../i18n';
import { Panel } from '../ui/components';
import { MenuScene } from '../ui/menu';
import { motionMs, reducedMotion } from '../ui/motion';
import type { BackSource, NavAction, SceneKey } from '../ui/nav';
import { PagerFocus } from '../ui/pagerFocus';
import { actionPill } from '../ui/RewardRow';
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

  /** Left and Right flip pages, so they never move the focus; Tab still does (PagerFocus). */
  override init(data?: unknown): void {
    super.init(data);
    this.focus = new PagerFocus();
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
      if (htmlOverlayOpen()) return;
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
    this.facts.flipping = true;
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
            this.facts.flipping = false;
          },
        });
      },
    });
  }

  /**
   * The slots of the current page. The layer scales about the book's centre for the flip. Page 0
   * draws the Brave Scout slot only (OVR-038); the other five places stay blank, with no hint.
   */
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
    // Page 0's one sticker comes from the Level 0 Preview: no "Level N" hint there.
    const hint = def.index === 0 ? '' : t('album.hintLevel', { n: def.level });
    const slots = pageSlots(def);
    for (let i = 0; i < slots; i++) {
      const cx = (SLOT.xs[i % 3] as number) + SLOT.w / 2 - (BOOK.x + BOOK.w / 2);
      const cy = (SLOT.ys[Math.floor(i / 3)] as number) + SLOT.h / 2;
      const card = this.add.container(cx, cy);
      // Inner cards have radius 16 (UI.md §1.1, §1.4: no sharp corners).
      const face = this.add.graphics();
      card.add(face);
      if (earned[i]) {
        face
          .fillStyle(color.secondary, 1)
          .fillRoundedRect(-SLOT.w / 2, -SLOT.h / 2, SLOT.w, SLOT.h, 16);
        face
          .lineStyle(4, color.ink, 1)
          .strokeRoundedRect(-SLOT.w / 2, -SLOT.h / 2, SLOT.w, SLOT.h, 16);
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
        if (def.index === this.newPage && this.newPage >= 0)
          card.add(actionPill(this, -SLOT.w / 2 + 36, -SLOT.h / 2 + 16, t('album.new')));
      } else {
        face
          .fillStyle(color.disabled, 0.35)
          .fillRoundedRect(-SLOT.w / 2, -SLOT.h / 2, SLOT.w, SLOT.h, 16);
        face
          .lineStyle(3, color.disabled, 1)
          .strokeRoundedRect(-SLOT.w / 2, -SLOT.h / 2, SLOT.w, SLOT.h, 16);
        const sil = silhouette(this, 96);
        sil.setPosition(0, -14);
        card.add(sil);
        if (hint)
          card.add(
            bodyFit(this, -SLOT.w / 2 + 8, 36, hint, 'caption', cssColor.ink, SLOT.w - 16, 1, true),
          );
      }
      this.pageLayer.add(card);
    }
    this.facts.page = this.page;
    this.facts.earned = earned;
    this.facts.slots = slots;
    this.facts.locked = locked;
    this.facts.isNew = def.index === this.newPage;
    this.facts.pageName = name;
    if (locked) this.pageLayer.add(this.lockTag(t('album.lockedPage', { n: def.level })));
  }

  /**
   * A locked page's sign: a padlock and "Clear Level N" on a panel tag, in the gutter between
   * the two slot rows (y 288..304) so it covers no slot's text.
   */
  private lockTag(text: string): Phaser.GameObjects.Container {
    const H = 36;
    const cy = SLOT.ys[1] as number;
    const c = this.add.container(0, cy - 8);
    const lbl = bodyFit(this, 0, 0, text, 'body', cssColor.ink, 420);
    const w = 16 + 24 + 8 + lbl.width + 16;
    const g = this.add.graphics();
    g.fillStyle(color.panel, 1).fillRoundedRect(-w / 2, -H / 2, w, H, 8);
    g.lineStyle(3, color.ink, 1).strokeRoundedRect(-w / 2, -H / 2, w, H, 8);
    const lock = padlock(this, 24).setPosition(-w / 2 + 16 + 12, 0);
    lbl.setPosition(-w / 2 + 16 + 24 + 8, -lbl.height / 2);
    c.add([g, lock, lbl]);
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
