/**
 * PWA files (DR-018, DR-096), generated into public/ by `npm run assets`:
 *
 *   manifest.webmanifest
 *   icon-192.png, icon-512.png   "any": a rounded plate with transparent corners
 *   icon-maskable-512.png        full bleed, the face inside the central 80% circle
 *   apple-touch-icon.png         180, full bleed and opaque (iOS fills transparent black)
 *   favicon.svg, favicon-32.png
 *
 * Colours come from theme.json, the art is the blue-cap ant face of
 * art/ants-v2/face-cocky.svg. No colour literal lives here (DR-088). There is no
 * service worker yet (stage 13). Run with `node tools/gen-pwa.ts`.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { resolveAntV2 } from './draw-ants-v2.ts';
import { loadTheme, resolveSemanticColors, type ThemeJson } from './gen-theme.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
export const PWA_OUT = join(root, 'public');

/** The same default as vite.config.ts (base '/'); CI sets BASE_PATH to /Ants/ for GitHub Pages (DR-017, DR-096). */
export const DEFAULT_SCOPE = '/';

export const DESCRIPTION = 'Small ants. Big shots. A turn-based ant artillery game.';

export interface IconSpec {
  file: string;
  size: number;
  kind: 'any' | 'maskable' | 'apple';
}

export const ICONS: readonly IconSpec[] = [
  { file: 'icon-192.png', size: 192, kind: 'any' },
  { file: 'icon-512.png', size: 512, kind: 'any' },
  { file: 'icon-maskable-512.png', size: 512, kind: 'maskable' },
  { file: 'apple-touch-icon.png', size: 180, kind: 'apple' },
];

/** The plate of an "any" icon: corner radius is 22% of the size (DR-096). */
export const PLATE_RADIUS = 0.22;
/** Outline is 4% of the size (DR-096). */
export const OUTLINE = 0.04;

interface Manifest {
  id: string;
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  scope: string;
  display: string;
  display_override: string[];
  orientation: string;
  background_color: string;
  theme_color: string;
  lang: string;
  categories: string[];
  icons: { src: string; sizes: string; type: string; purpose: string }[];
}

/** The manifest (DR-096, DR-018). Colours: the `ink` token, #2E1A47 in theme.json. */
export function buildManifest(theme: ThemeJson, scope: string = DEFAULT_SCOPE): Manifest {
  const ink = resolveSemanticColors(theme).ink?.hex;
  if (!ink) throw new Error('gen-pwa: theme has no ink colour');
  return {
    id: scope,
    name: 'ANTS!',
    short_name: 'ANTS!',
    description: DESCRIPTION,
    start_url: scope,
    scope,
    display: 'fullscreen',
    display_override: ['fullscreen', 'standalone'],
    orientation: 'landscape',
    background_color: ink,
    theme_color: ink,
    lang: 'en',
    categories: ['games'],
    icons: ICONS.filter((i) => i.kind !== 'apple').map((i) => ({
      src: i.file,
      sizes: `${i.size}x${i.size}`,
      type: 'image/png',
      purpose: i.kind,
    })),
  };
}

/** Everything inside the face's own 100 viewBox, with theme tokens still as var(--x). */
function faceInner(): string {
  const svg = resolveAntV2(readFileSync(join(root, 'art/ants-v2/face-cocky.svg'), 'utf8'))
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();
  const m = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(svg);
  if (!m?.[1]) throw new Error('gen-pwa: face-cocky.svg has no body');
  return m[1];
}

function tokenise(svg: string, theme: ThemeJson): string {
  const colors = resolveSemanticColors(theme);
  return svg.replace(/var\(--([a-z0-9-]+)\)/g, (_m, name: string) => {
    const c = colors[name];
    if (!c) throw new Error(`gen-pwa: unknown token --${name}`);
    return c.hex;
  });
}

/**
 * The icon art at `size` px. "any" has a plate with transparent corners;
 * maskable and apple are full bleed. The face is scaled so it stays inside the
 * safe circle on the full-bleed kinds.
 */
export function iconSvg(
  theme: ThemeJson,
  kind: IconSpec['kind'] | 'favicon',
  size: number = 512,
): string {
  const fullBleed = kind === 'maskable' || kind === 'apple';
  const faceScale = fullBleed ? 0.68 : 0.78;
  const face = size * faceScale;
  const at = (size - face) / 2;
  const stroke = size * OUTLINE;
  const radius = size * PLATE_RADIUS;
  const plate = fullBleed
    ? `<rect width="${size}" height="${size}" fill="var(--secondary)"/>`
    : `<rect x="${stroke / 2}" y="${stroke / 2}" width="${size - stroke}" height="${size - stroke}" rx="${radius}" fill="var(--secondary)" stroke="var(--ink)" stroke-width="${stroke}"/>`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    plate +
    `<svg x="${at}" y="${at}" width="${face}" height="${face}" viewBox="0 0 100 100">${faceInner()}</svg>` +
    `</svg>`;
  return tokenise(svg, theme);
}

function png(svg: string, size: number): Buffer {
  return new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
}

export function writePwa(
  out: string = PWA_OUT,
  scope: string = process.env.BASE_PATH ?? DEFAULT_SCOPE,
): string[] {
  const theme = loadTheme();
  mkdirSync(out, { recursive: true });
  const written: string[] = [];
  const put = (name: string, data: string | Buffer) => {
    writeFileSync(join(out, name), data);
    written.push(name);
  };
  put('manifest.webmanifest', `${JSON.stringify(buildManifest(theme, scope), null, 2)}\n`);
  for (const i of ICONS) put(i.file, png(iconSvg(theme, i.kind, i.size), i.size));
  put('favicon.svg', iconSvg(theme, 'favicon', 64));
  put('favicon-32.png', png(iconSvg(theme, 'favicon', 64), 32));
  return written;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = writePwa();
  console.log(`pwa: ${files.join(', ')}`);
}
