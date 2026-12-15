/**
 * Stage 7 steps 5 and 6: Settings state, text size, install detection, save
 * status rules, the overlay focus trap, the licence generator, the manifest
 * and the icons. DOM-free: the DOM parts are walked by the e2e suite.
 */
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { trapIndex } from '../src/html/overlayKit.ts';
import { isIos, isStandalone, needsInstallHint, type PlatformEnv } from '../src/html/platform.ts';
import {
  applyDisplay,
  CREDITS,
  changeSettings,
  clampVolume,
  resetTips,
  sanitise,
  TIP_PREFIX,
  textScale,
} from '../src/html/settingsLogic.ts';
import { allStrings } from '../src/i18n/index.ts';
import { SaveService } from '../src/save/service.ts';
import { MemoryStore, SaveStore } from '../src/save/store.ts';
import { reducedMotion, setReducedMotion } from '../src/ui/motion.ts';
import { DISC_MS, resetSessionDismissal, SaveStatusModel } from '../src/ui/saveStatusModel.ts';
import { buildThirdParty, type Lock, runtimeDeps } from '../tools/gen-licenses.ts';
import { buildManifest, DEFAULT_SCOPE, ICONS, iconSvg, writePwa } from '../tools/gen-pwa.ts';
import { loadTheme } from '../tools/gen-theme.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const service = () => new SaveService(new SaveStore(new MemoryStore()));

describe('Settings state changes (DR-170)', () => {
  it('writes each change through the save service', () => {
    const s = service();
    expect(changeSettings(s, { music: 30, assist: true, relaxedTurns: true })).toBe(true);
    expect(s.settings.music).toBe(30);
    expect(s.settings.assist).toBe(true);
    expect(s.settings.relaxedTurns).toBe(true);
    expect(s.settings.sfx).toBe(80);
  });

  it('clamps volumes to 0..100 and drops invalid values', () => {
    expect(clampVolume(150)).toBe(100);
    expect(clampVolume(-4)).toBe(0);
    expect(clampVolume(Number.NaN)).toBe(0);
    const bad = sanitise({
      textSize: 'huge' as never,
      reducedMotion: 'maybe' as never,
      assist: 'yes' as never,
    });
    expect(bad).toEqual({});
    const s = service();
    changeSettings(s, { sfx: 250 });
    expect(s.settings.sfx).toBe(100);
  });

  it('applies reduced motion and text size at once, through the one settings listener', () => {
    const s = service();
    s.onSettings((st) => applyDisplay(st));
    changeSettings(s, { reducedMotion: 'on' });
    expect(reducedMotion()).toBe(true);
    changeSettings(s, { reducedMotion: 'off' });
    expect(reducedMotion()).toBe(false);
    setReducedMotion('auto');
  });

  it('Reset tips removes tip ids and nothing else', () => {
    const s = service();
    s.update((v) => {
      v.unlocks = [`${TIP_PREFIX}aim`, 'sticker.1', `${TIP_PREFIX}wind`];
    });
    resetTips(s);
    expect(s.save.unlocks).toEqual(['sticker.1']);
  });

  it('Reset progress keeps the settings (DR-170)', () => {
    const s = service();
    changeSettings(s, { music: 10 });
    s.update((v) => {
      v.comicsSeen = ['1'];
    });
    s.reset();
    expect(s.save.comicsSeen).toEqual([]);
    expect(s.settings.music).toBe(10);
  });
});

describe('Text size (J34)', () => {
  it('maps Normal to 1.0 and Large to 1.2', () => {
    expect(textScale('normal')).toBe(1);
    expect(textScale('large')).toBe(1.2);
  });
  it('sets --text-scale on the root', () => {
    const set = new Map<string, string>();
    applyDisplay(
      { textSize: 'large', reducedMotion: 'auto' },
      { style: { setProperty: (k, v) => set.set(k, v) } },
    );
    expect(set.get('--text-scale')).toBe('1.2');
  });
  it('sets data-reduced-motion on the root for the HTML animations (J35)', () => {
    const attrs = new Map<string, string>();
    const root = {
      style: { setProperty: () => {} },
      setAttribute: (k: string, v: string) => attrs.set(k, v),
    };
    applyDisplay({ textSize: 'normal', reducedMotion: 'on' }, root);
    expect(attrs.get('data-reduced-motion')).toBe('on');
    applyDisplay({ textSize: 'normal', reducedMotion: 'off' }, root);
    expect(attrs.get('data-reduced-motion')).toBe('off');
  });
  it('changeSettings itself does not apply display effects (one path, no triple apply)', () => {
    const s = service();
    setReducedMotion('auto');
    changeSettings(s, { reducedMotion: 'on' });
    expect(reducedMotion()).toBe(false);
  });
});

describe('Install and standalone detection (DR-095)', () => {
  const env = (o: Partial<PlatformEnv>): PlatformEnv => ({
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64)',
    platform: 'Linux x86_64',
    maxTouchPoints: 0,
    navigatorStandalone: false,
    displayModeApp: false,
    fullscreenApi: true,
    ...o,
  });
  it('recognises iPhone, iPad and iPadOS as a Mac', () => {
    expect(isIos(env({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)' }))).toBe(true);
    expect(isIos(env({ platform: 'MacIntel', maxTouchPoints: 5 }))).toBe(true);
    expect(isIos(env({ platform: 'MacIntel', maxTouchPoints: 0 }))).toBe(false);
    expect(isIos(env({}))).toBe(false);
  });
  it('standalone is navigator.standalone or a display-mode match', () => {
    expect(isStandalone(env({}))).toBe(false);
    expect(isStandalone(env({ navigatorStandalone: true }))).toBe(true);
    expect(isStandalone(env({ displayModeApp: true }))).toBe(true);
  });
  it('the hint sheet is for iPhone without the Fullscreen API, never when installed', () => {
    const phone = { userAgent: 'Mozilla/5.0 (iPhone)', fullscreenApi: false };
    expect(needsInstallHint(env(phone))).toBe(true);
    expect(needsInstallHint(env({ ...phone, navigatorStandalone: true }))).toBe(false);
    expect(needsInstallHint(env({ ...phone, fullscreenApi: true }))).toBe(false);
  });
});

describe('Focus trap', () => {
  it('wraps in both directions and starts at the ends', () => {
    expect(trapIndex(3, 2, false)).toBe(0);
    expect(trapIndex(3, 0, true)).toBe(2);
    expect(trapIndex(3, 1, false)).toBe(2);
    expect(trapIndex(3, -1, false)).toBe(0);
    expect(trapIndex(3, -1, true)).toBe(2);
    expect(trapIndex(0, 0, false)).toBe(-1);
  });
});

describe('Save status (DR-173)', () => {
  beforeEach(resetSessionDismissal);
  it('shows the disc for 1200 ms after a kept write', () => {
    const m = new SaveStatusModel(true);
    expect(m.discVisible(0)).toBe(false);
    m.onWrite(true, 1000);
    expect(DISC_MS).toBe(1200);
    expect(m.discVisible(2199)).toBe(true);
    expect(m.discVisible(2200)).toBe(false);
    expect(m.bannerVisible()).toBe(false);
  });
  it('shows the banner when storage is off, until closed', () => {
    expect(new SaveStatusModel(false).bannerVisible()).toBe(true);
    const m = new SaveStatusModel(true);
    m.onWrite(false, 0);
    expect(m.bannerVisible()).toBe(true);
    expect(m.discVisible(1)).toBe(false);
    m.dismiss();
    expect(m.bannerVisible()).toBe(false);
  });
  it('a closed banner stays closed on the next screen, and Results never shows it', () => {
    const a = new SaveStatusModel(false);
    expect(a.showBanner(true)).toBe(true);
    expect(a.showBanner(false)).toBe(false);
    a.dismiss();
    // Another screen builds a new model: the session's dismissal still holds.
    expect(new SaveStatusModel(false).showBanner(true)).toBe(false);
    resetSessionDismissal();
    expect(new SaveStatusModel(false).showBanner(true)).toBe(true);
  });
  it('follows the real service: a blocked store reports not kept', () => {
    const blocked = new SaveService(
      new SaveStore(() => {
        throw new Error('blocked');
      }),
    );
    const m = new SaveStatusModel(blocked.persistent);
    blocked.onWrite((kept) => m.onWrite(kept, 0));
    blocked.update(() => {});
    expect(m.bannerVisible()).toBe(true);
  });
});

describe('Copy', () => {
  it('has the new keys and the credit line', () => {
    const all = allStrings();
    expect(all).toContain('Made by BlurryRainbow');
    expect(all).toContain(
      'Reloads the game. Uses a lighter picture. Use it if the game feels slow.',
    );
    expect(all).toContain('Saving is off on this device.');
  });
});

describe('Licences (DR-174)', () => {
  const lock: Lock = {
    packages: {
      '': { version: '0.0.0' },
      'node_modules/phaser': { version: '3.90.0', license: 'MIT' },
      'node_modules/phaser/node_modules/inner': { version: '1.0.0', license: 'ISC' },
      'node_modules/vite': { version: '8.0.0', license: 'MIT', dev: true },
      'node_modules/opt': { version: '2.0.0', license: 'MIT', devOptional: true },
      'node_modules/nolicence': { version: '1.2.3' },
    },
  };
  it('lists runtime packages only, sorted, with their licence field', () => {
    expect(runtimeDeps(lock).map((d) => `${d.name} ${d.version} ${d.license}`)).toEqual([
      'inner 1.0.0 ISC',
      'nolicence 1.2.3 UNKNOWN',
      'phaser 3.90.0 MIT',
    ]);
  });
  it('writes the fonts and points at the texts', () => {
    const text = buildThirdParty(lock);
    expect(text).toContain('- phaser 3.90.0 (MIT)');
    expect(text).not.toContain('vite');
    expect(text).toContain('Lilita One (SIL OFL 1.1)');
    expect(text).toContain('Nunito (SIL OFL 1.1)');
  });
  it('puts each runtime package licence text in the file (MIT needs the notice)', () => {
    const text = buildThirdParty(lock, (n) => (n === 'phaser' ? 'MIT PHASER NOTICE' : null));
    expect(text).toContain('MIT PHASER NOTICE');
    expect(text).toContain('No licence file ships with this package');
    expect(text).not.toContain('vite 8.0.0');
    const real = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as Lock;
    const full = buildThirdParty(real);
    expect(full).toContain('Richard Davey');
    expect(full).toContain('eventemitter3 ');
  });
  it('the real lock lists Phaser, and the credits version matches the pin', () => {
    const real = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as Lock;
    const phaser = runtimeDeps(real).find((d) => d.name === 'phaser');
    expect(phaser?.license).toBe('MIT');
    expect(CREDITS[0]?.version).toBe(phaser?.version);
  });
  it('the default manifest scope is the same as vite base (cp0 fix 10)', () => {
    const cfg = readFileSync(join(root, 'vite.config.ts'), 'utf8');
    expect(cfg).toContain("process.env.BASE_PATH ?? '/'");
    expect(buildManifest(loadTheme()).scope).toBe('/');
  });
  it('ships the licence texts, and each credit row has a file', () => {
    for (const c of CREDITS) {
      const file = join(root, 'public/licenses', c.file);
      expect(existsSync(file), c.file).toBe(true);
      expect(readFileSync(file, 'utf8').length).toBeGreaterThan(500);
    }
    expect(readFileSync(join(root, 'public/licenses/MIT-Phaser.txt'), 'utf8')).toContain(
      'MIT License',
    );
    expect(readFileSync(join(root, 'public/licenses/OFL-Nunito.txt'), 'utf8')).toContain(
      'SIL OPEN FONT LICENSE',
    );
  });
});

describe('PWA manifest and icons (DR-096, DR-018)', () => {
  const theme = loadTheme();
  const m = buildManifest(theme, '/Ants/');
  it('has the fields of DR-096', () => {
    expect(m.name).toBe('ANTS!');
    expect(m.short_name).toBe('ANTS!');
    expect(m.start_url).toBe('/Ants/');
    expect(m.scope).toBe('/Ants/');
    expect(m.id).toBe('/Ants/');
    // vite.config.ts defaults base to '/', so a local build gets an in-scope manifest; CI sets BASE_PATH.
    expect(DEFAULT_SCOPE).toBe('/');
    expect(m.display).toBe('fullscreen');
    expect(m.display_override).toEqual(['fullscreen', 'standalone']);
    expect(m.orientation).toBe('landscape');
    expect(m.lang).toBe('en');
    expect(m.categories).toEqual(['games']);
    expect(m.description).toBe('Small ants. Big shots. A turn-based ant artillery game.');
  });
  it('takes its colours from the ink token', () => {
    expect(m.theme_color).toBe('#2E1A47');
    expect(m.background_color).toBe('#2E1A47');
  });
  it('lists 192 and 512 any plus a 512 maskable icon', () => {
    expect(m.icons.map((i) => `${i.sizes} ${i.purpose}`)).toEqual([
      '192x192 any',
      '512x512 any',
      '512x512 maskable',
    ]);
  });
  it('the scope follows the base path', () => {
    expect(buildManifest(theme, '/play/').start_url).toBe('/play/');
  });
  it('index.html links the manifest, apple icon and theme colour', () => {
    const html = readFileSync(join(root, 'index.html'), 'utf8');
    expect(html).toContain('rel="manifest"');
    expect(html).toContain('rel="apple-touch-icon"');
    expect(html).toContain('name="theme-color"');
  });
  it('generates every file, with PNG signatures and the right sizes', () => {
    const out = mkdtempSync(join(tmpdir(), 'ants-pwa-'));
    const written = writePwa(out, '/Ants/');
    for (const f of [
      'manifest.webmanifest',
      'favicon.svg',
      'favicon-32.png',
      ...ICONS.map((i) => i.file),
    ]) {
      expect(written).toContain(f);
    }
    for (const i of ICONS) {
      const buf = readFileSync(join(out, i.file));
      expect([...buf.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
      expect(buf.readUInt32BE(16)).toBe(i.size);
      expect(buf.readUInt32BE(20)).toBe(i.size);
    }
    expect(JSON.parse(readFileSync(join(out, 'manifest.webmanifest'), 'utf8')).scope).toBe(
      '/Ants/',
    );
  });
  it('maskable art is full bleed; the "any" plate leaves the corners clear', () => {
    expect(iconSvg(theme, 'maskable', 512)).toContain('<rect width="512" height="512"');
    expect(iconSvg(theme, 'any', 512)).toContain('rx="112.64"');
  });
});
