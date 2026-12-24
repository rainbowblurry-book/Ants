/**
 * Wardrobe (UI.md §4.9, DR-161, DR-162, DR-163, DR-164): each of 4 ants gets one trinket, one dance
 * and one nickname. A tap equips at once (no Save button); the same trinket may be on two ants;
 * tapping the equipped item again, or the first "None" cell, removes it. Locked items are shown
 * with a padlock and a tap says where they come from ("Clear Level N").
 *
 * Layout: back at (16,16); ant tabs 16,88,168x96; preview 200,88,400x408 with the hero at 1.5x and an
 * "In battle" strip 216,352,368x92; options 616,88,328x408 with Trinket / Dance / Name tabs.
 *
 * STAND-INS: trinket, dance and weapon art are simple shapes (src/ui/standins.ts); the trinket sits
 * at a fixed spot just outside the sprite (real per-frame anchors come with the ant art, DR-162);
 * the strip is `move-fill` green (the docs' leaf-400 is not a semantic colour), so its "In battle"
 * label is panel text on an ink tag: neither ink nor white text passes on that green (J29). The item
 * area is paged when its items do not fit (OVR-053, in place of the docs' drag scroll). Not built:
 * the "new" dot on items.
 */
import type * as Phaser from 'phaser';
import { ANT_SIDE, HERO_TRINKET_AT, SIDE_TRINKET_AT } from '../assets/manifest';
import { SCENE } from '../game/flow';
import {
  DANCE_ROWS,
  DANCES,
  danceRowBand,
  equipDance,
  equipTrinket,
  goldId,
  isGoldId,
  itemPage,
  owns,
  ownsGold,
  PAGER_Y,
  pageOf,
  plainId,
  sourceLevel,
  TRINKET_CELLS,
  TRINKETS,
  tabWidths,
  WARDROBE_SLOTS,
  wardrobeSlot,
} from '../game/rewards';
import { t } from '../i18n';
import { image } from '../ui/assets';
import { JellyBox, Panel } from '../ui/components';
import { playDance } from '../ui/dance';
import { roleFloor, roleSize } from '../ui/fitText';
import { MenuScene } from '../ui/menu';
import { NicknamePicker } from '../ui/NicknamePicker';
import type { BackSource, NavAction, SceneKey } from '../ui/nav';
import { attachSaveStatus } from '../ui/saveStatus';
import { danceIcon, padlock, silhouette, trinketIcon } from '../ui/standins';
import { BitmapLabel, bodyFit } from '../ui/text';
import { type ColorToken, color, cssColor } from '../ui/theme';

export const WARDROBE_KEY = 'wardrobe';

type Tab = 'trinket' | 'dance' | 'name';

const PREVIEW = { x: 200, y: 88, w: 400, h: 408 };
const STRIP = { x: 216, y: 352, w: 368, h: 92 };
const OPT = { x: 616, y: 88, w: 328, h: 408 };
const HERO = { x: 400, y: 108 + 225, w: 180, h: 225 };
const HERO_TRINKET = {
  x: HERO.x + HERO.w * (HERO_TRINKET_AT.x - 0.5),
  y: HERO.y - HERO.h * (1 - HERO_TRINKET_AT.y),
  size: 42,
};
/** The side ant sits right of centre so the "In battle" tag (left) never meets its trinket. */
const SIDE = { x: 440, y: 432 };
const SIDE_TRINKET = {
  x: SIDE.x + ANT_SIDE.w * (SIDE_TRINKET_AT.x - 0.5),
  y: SIDE.y - ANT_SIDE.h * (1 - SIDE_TRINKET_AT.y),
  size: 20,
};
/** Dance rows (DR-164, B11): the row and its replay button are separate hit rects, gap 8. */
const DANCE_ROW = { w: 224, h: 72, gap: 8, replay: 64 };
/** Option tabs share the panel width, gap 8; each label keeps 8 px either side. */
const TAB = { h: 64, gap: 8, pad: 8 };

export class Wardrobe extends MenuScene {
  protected readonly navKey: SceneKey = 'wardrobe';
  protected readonly bg: ColorToken = 'ink-soft';
  private ant = 0;
  private tab: Tab = 'trinket';
  /** The item page of the open tab. */
  /** The shown page of a list; null opens it at the equipped item. */
  private page: number | null = null;
  private dyn: Phaser.GameObjects.GameObject[] = [];
  private hero: Phaser.GameObjects.Image | null = null;
  private side: Phaser.GameObjects.Image | null = null;
  private toast: BitmapLabel | null = null;

  constructor() {
    super(WARDROBE_KEY);
  }

  protected build(): void {
    this.ant = 0;
    this.tab = 'trinket';
    this.page = null;
    this.dyn = [];
    this.hero = null;
    this.side = null;
    this.toast = null;
    this.host.arrive('wardrobe', 'set');
    this.backButton();
    const title = new BitmapLabel(this, 480, 40, t('wardrobe.title'), 'title', color.panel);
    title.setTextOrigin(0.5, 0.5);
    title.fitTo(t('wardrobe.title'), 420);
    new Panel(this, PREVIEW, 6);
    new Panel(this, OPT, 6);
    this.refresh();
    attachSaveStatus(this, this.svc, { focus: this.focus });
  }

  private get save() {
    return this.svc.save;
  }

  private slot() {
    return wardrobeSlot(this.save, this.ant);
  }

  /** Rebuilds the parts that change, keeping the focus on the same control. */
  private refresh(): void {
    const had = this.focus.current?.id ?? null;
    for (const o of this.dyn) {
      this.tweens.killTweensOf(o);
      o.destroy();
    }
    this.dyn = [];
    this.hero = null;
    this.side = null;
    this.buildTabs();
    this.buildPreview();
    this.buildOptions();
    const w = this.slot();
    this.facts.ant = this.ant;
    this.facts.tab = this.tab;
    this.facts.trinket = w.trinket;
    this.facts.dance = w.dance;
    this.facts.nickname = w.nickname;
    if (had && this.focus.rectOf(had)) this.focus.focus(had);
    else this.focus.focus(`ant${this.ant}`);
  }

  private keep<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.dyn.push(o);
    return o;
  }

  private nameOf(slotNo: number): string {
    const n = this.save.wardrobe[String(slotNo)]?.nickname;
    return n ? t(n as 'nick.01') : t('wardrobe.ant', { n: slotNo + 1 });
  }

  // ----------------------------------------------------------------- ant tabs

  private buildTabs(): void {
    for (let i = 0; i < WARDROBE_SLOTS; i++) {
      const rect = { x: this.edgeL, y: 88 + i * 104, w: 168, h: 96 };
      const b = this.button(`ant${i}`, rect, '', i === this.ant ? 'primary' : 'secondary', () => {
        if (this.ant !== i) this.page = null;
        this.ant = i;
        this.refresh();
      });
      const side = image(this, -48, 14, 'ant.side.blue.idle').setDisplaySize(56, 51);
      const nm = bodyFit(this, -14, -30, this.nameOf(i), 'caption', cssColor.ink, 92, 1, true);
      b.face.add([side, nm]);
      const tr = this.save.wardrobe[String(i)]?.trinket;
      if (tr) {
        const ic = trinketIcon(this, tr, 28);
        ic.setPosition(48, 16);
        b.face.add(ic);
      }
      this.keep(b);
    }
  }

  // ------------------------------------------------------------------ preview

  private buildPreview(): void {
    const w = this.slot();
    this.hero = this.keep(
      image(this, HERO.x, HERO.y, 'ant.hero.blue.cocky').setDisplaySize(HERO.w, HERO.h),
    );
    if (w.trinket) {
      this.keep(
        trinketIcon(this, w.trinket, HERO_TRINKET.size).setPosition(HERO_TRINKET.x, HERO_TRINKET.y),
      );
    }
    this.keep(
      new JellyBox(this, STRIP, { fill: 'move-fill', shade: null, radius: 16, shadowY: 3 }),
    );
    // "In battle" on an ink tag: no text on the green strip (J29: ink 4.35, white 3.57 there).
    const cap = new BitmapLabel(this, 0, 0, t('wardrobe.inBattle'), 'label', color.panel);
    cap.setTextOrigin(0, 0.5);
    cap.fitTo(t('wardrobe.inBattle'), 140);
    const tag = { x: STRIP.x + 8, y: STRIP.y + 8, w: Math.ceil(cap.fill.width) + 16, h: 36 };
    this.keep(
      this.add.graphics().fillStyle(color.ink, 1).fillRoundedRect(tag.x, tag.y, tag.w, tag.h, 8),
    );
    cap.setPosition(tag.x + 8, tag.y + tag.h / 2);
    this.keep(cap);
    // The label was made first, to measure it: put it back over its tag.
    this.children.bringToTop(cap);
    this.facts.inBattleTag = tag;
    this.side = this.keep(image(this, SIDE.x, SIDE.y, 'ant.side.blue.idle'));
    if (w.trinket) {
      this.keep(
        trinketIcon(this, w.trinket, SIDE_TRINKET.size).setPosition(SIDE_TRINKET.x, SIDE_TRINKET.y),
      );
    }
    // The Gold toggle (DR-162): a 64x64 switch between the plain and the gold item.
    if (w.trinket && ownsGold(this.save, plainId(w.trinket))) {
      const gold = isGoldId(w.trinket);
      this.hit['gold-toggle'] = { x: PREVIEW.x + PREVIEW.w - 72, y: PREVIEW.y + 8, w: 64, h: 64 };
      const b = this.button(
        'gold-toggle',
        this.hit['gold-toggle'],
        '',
        gold ? 'primary' : 'secondary',
        () => {
          const id = plainId(this.slot().trinket ?? '');
          this.svc.update((s) => equipTrinket(s, this.ant, gold ? id : goldId(id)));
          this.refresh();
        },
      );
      b.face.add(
        image(this, 0, -4, 'ui.icon.star-round').setDisplaySize(32, 32).setTint(color.ink),
      );
      this.keep(b);
    }
  }

  private playOnPreview(id: string): void {
    if (this.hero)
      playDance(
        this,
        this.hero,
        id,
        { rest: 'ant.hero.blue.cocky', peak: 'ant.hero.blue.win' },
        this.hero.scaleX,
      );
    if (this.side)
      playDance(
        this,
        this.side,
        id,
        { rest: 'ant.side.blue.idle', peak: 'ant.side.blue.hop' },
        this.side.scaleX,
      );
  }

  // ------------------------------------------------------------------ options

  private buildOptions(): void {
    const tabs: [Tab, string][] = [
      ['trinket', t('wardrobe.tabTrinket')],
      ['dance', t('wardrobe.tabDance')],
      ['name', t('wardrobe.tabName')],
    ];
    // The labels set the widths (DR-087): 104 each could not hold "Trinket" at the label floor.
    const probe = new BitmapLabel(this, 0, 0, '', 'label', color.ink);
    const widths = tabWidths(
      tabs.map(([, l]) => probe.measure(l, roleSize('label'))),
      tabs.map(([, l]) => probe.measure(l, roleFloor('label'))),
      OPT.w,
      TAB.gap,
      TAB.pad,
    );
    probe.destroy();
    let x = OPT.x;
    tabs.forEach(([id, label], i) => {
      const w = widths[i] as number;
      const rect = { x, y: OPT.y, w, h: TAB.h };
      x += w + TAB.gap;
      const b = this.button(
        `tab-${id}`,
        rect,
        '',
        this.tab === id ? 'primary' : 'secondary',
        () => {
          if (this.tab !== id) this.page = null;
          this.tab = id;
          this.refresh();
        },
      );
      // Our own label: the button's keeps 24 px a side, more than a tab can spare.
      const l = new BitmapLabel(this, 0, b.label.y, label, 'label', color.ink);
      l.setTextOrigin(0.5, 0.5);
      l.fitTo(label, w - 2 * TAB.pad);
      b.face.add(l);
      this.keep(b);
    });
    if (this.tab === 'trinket') this.buildTrinkets();
    else if (this.tab === 'dance') this.buildDances();
    else this.buildName();
  }

  private say(text: string): void {
    this.toast?.destroy();
    const l = new BitmapLabel(this, 480, 516, text, 'label', color.panel);
    l.setTextOrigin(0.5, 0.5);
    l.fitTo(text, 520);
    this.toast = l;
    this.facts.toast = text;
    this.time.delayedCall(2200, () => {
      if (this.toast === l) this.toast = null;
      l.destroy();
    });
  }

  private sourceText(id: string): string {
    const lvl = sourceLevel(id);
    return lvl > 0 ? t('source.clear', { n: lvl }) : t('source.preview');
  }

  /** The pager under a paged item area: back, "1 / 2", on (OVR-053). */
  private buildPager(page: number, pages: number): void {
    this.facts.page = page;
    this.facts.pages = pages;
    if (pages <= 1) return;
    const go = (d: number) => () => {
      this.page = (page + d + pages) % pages;
      this.refresh();
    };
    const at = (x: number) => ({ x, y: PAGER_Y, w: 64, h: 64 });
    this.keep(this.iconButton('page-prev', at(OPT.x + 12), 'ui.icon.chevron-l', go(-1)));
    this.keep(this.iconButton('page-next', at(OPT.x + OPT.w - 76), 'ui.icon.chevron-r', go(1)));
    const l = new BitmapLabel(this, OPT.x + OPT.w / 2, PAGER_Y + 30, '', 'label', color.ink);
    l.setTextOrigin(0.5, 0.5);
    l.fitTo(t('wardrobe.pageOf', { n: page + 1, max: pages }), 96);
    this.keep(l);
  }

  private buildTrinkets(): void {
    const w = this.slot();
    const worn = w.trinket ? plainId(w.trinket) : null;
    const cells: (string | null)[] = [null, ...TRINKETS.map((x) => x.id)];
    const { whole, paged } = TRINKET_CELLS;
    this.page ??= pageOf(cells.indexOf(worn), cells.length, whole, paged);
    const pg = itemPage(cells.length, this.page, whole, paged);
    cells.slice(pg.from, pg.to).forEach((id, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const rect = { x: OPT.x + 8 + col * 80, y: 168 + row * 80, w: 72, h: 72 };
      const cid = id === null ? 'trinket-none' : `trinket-${id.slice('trinket.'.length)}`;
      const have = id === null || owns(this.save, id);
      const equipped = id === null ? worn === null : worn === id;
      const b = this.button(cid, rect, '', equipped ? 'primary' : 'secondary', () => {
        if (!have) {
          this.say(this.sourceText(id as string));
          return;
        }
        // The equipped item again, or the first cell, takes it off.
        const off = id === null || worn === id;
        this.svc.update((s) => equipTrinket(s, this.ant, off ? null : (id as string)));
        this.refresh();
      });
      if (id === null)
        b.face.add(image(this, 0, -4, 'ui.icon.cross').setDisplaySize(28, 28).setTint(color.ink));
      else if (!have) {
        b.face.add(silhouette(this, 52).setPosition(0, -4));
        b.face.add(padlock(this, 24).setPosition(24, 22));
      } else {
        b.face.add(trinketIcon(this, id, 44).setPosition(0, -4));
      }
      this.keep(b);
    });
    this.buildPager(pg.page, pg.pages);
  }

  private buildDances(): void {
    const w = this.slot();
    const rows: (string | null)[] = [null, ...DANCES.map((d) => d.id)];
    const { whole, paged } = DANCE_ROWS;
    this.page ??= pageOf(rows.indexOf(w.dance ?? null), rows.length, whole, paged);
    const pg = itemPage(rows.length, this.page, whole, paged);
    rows.slice(pg.from, pg.to).forEach((id, i) => {
      const band = danceRowBand(i, pg.to - pg.from, pg.pages > 1);
      const rect = { x: OPT.x + 12, y: band.y, w: DANCE_ROW.w, h: band.h };
      const cid = id === null ? 'dance-none' : `dance-${id.slice('dance.'.length)}`;
      const have = id === null || owns(this.save, id);
      const selected = (w.dance ?? null) === id;
      const b = this.button(cid, rect, '', selected ? 'primary' : 'secondary', () => {
        if (!have) {
          this.say(this.sourceText(id as string));
          return;
        }
        this.svc.update((s) => equipDance(s, this.ant, id));
        this.refresh();
        if (id) this.playOnPreview(id);
      });
      const label =
        id === null ? t('dance.none') : t(`dance.${id.slice('dance.'.length)}` as 'dance.wiggle');
      const nm = new BitmapLabel(this, -rect.w / 2 + 68, -4, label, 'label', color.ink);
      nm.setTextOrigin(0, 0.5);
      // Up to the check (24 px, 12 from the right edge) with 8 to spare.
      nm.fitTo(label, rect.w - 68 - 12 - 24 - 8);
      b.face.add(nm);
      if (id === null)
        b.face.add(
          image(this, -rect.w / 2 + 36, -4, 'ui.icon.cross')
            .setDisplaySize(28, 28)
            .setTint(color.ink),
        );
      else if (have) b.face.add(danceIcon(this, id, 48).setPosition(-rect.w / 2 + 36, -4));
      else {
        b.face.add(silhouette(this, 48).setPosition(-rect.w / 2 + 36, -4));
        b.face.add(padlock(this, 24).setPosition(-rect.w / 2 + 48, 14));
      }
      if (selected)
        b.face.add(
          image(this, rect.w / 2 - 24, -4, 'ui.icon.check')
            .setDisplaySize(24, 24)
            .setTint(color.success),
        );
      this.keep(b);
      // The replay button (56x56 visual, hit 64x64) plays without changing the selection. It
      // sits beside the row, 8 px clear of it, so the two hit rects and focus rings never nest.
      if (id !== null && have) {
        const rr = this.iconButton(
          `replay-${id.slice('dance.'.length)}`,
          {
            x: rect.x + rect.w + DANCE_ROW.gap,
            y: rect.y + (rect.h - DANCE_ROW.replay) / 2,
            w: DANCE_ROW.replay,
            h: DANCE_ROW.replay,
          },
          'ui.icon.play',
          () => this.playOnPreview(id),
        );
        rr.setDepth(5);
        this.keep(rr);
      }
    });
    this.buildPager(pg.page, pg.pages);
  }

  private buildName(): void {
    const w = this.slot();
    const cur = w.nickname ? t(w.nickname as 'nick.01') : t('wardrobe.ant', { n: this.ant + 1 });
    const l = new BitmapLabel(this, OPT.x + OPT.w / 2, 216, cur, 'title', color.ink);
    l.setTextOrigin(0.5, 0.5);
    l.fitTo(cur, 288);
    this.keep(l);
    const have = owns(this.save, 'nickname.picker');
    const b = this.button(
      'name-change',
      { x: OPT.x + 64, y: 280, w: 200, h: 72 },
      t('wardrobe.change'),
      'primary',
      () => {
        if (!have) {
          this.say(t('source.clear', { n: sourceLevel('nickname.picker') }));
          return;
        }
        NicknamePicker.open(this, {
          focus: this.focus,
          nav: this.host.nav,
          svc: this.svc,
          slots: [this.ant],
          onClose: () => this.refresh(),
        });
      },
    );
    this.keep(b);
    if (!have) b.face.add(padlock(this, 24).setPosition(80, 18));
  }

  protected override onBack(action: NavAction, source: BackSource): void {
    if (action.kind === 'goto') this.goBackTo(SCENE.levelSelect, 1, source);
  }
}
