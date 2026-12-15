/**
 * public/licenses/THIRD_PARTY.txt (DR-174), generated from package-lock.json.
 *
 * Lists every package the game ships at run time (not the dev tools) with its
 * version and licence field, then the two bundled fonts. The licence texts
 * themselves (OFL-LilitaOne.txt, OFL-Nunito.txt, MIT-Phaser.txt) are copied
 * files beside it. Run with `node tools/gen-licenses.ts`.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
export const LICENSES_OUT = join(root, 'public/licenses');

interface LockPackage {
  version?: string;
  license?: string;
  dev?: boolean;
  devOptional?: boolean;
  optional?: boolean;
  peer?: boolean;
}

export interface Lock {
  packages: Record<string, LockPackage>;
}

export interface Dep {
  name: string;
  version: string;
  license: string;
}

/** Fonts are self-hosted files, not npm runtime packages (DR-174). */
export const FONTS: readonly Dep[] = [
  { name: 'Lilita One', version: '', license: 'SIL OFL 1.1' },
  { name: 'Nunito', version: '', license: 'SIL OFL 1.1' },
];

/** Runtime dependencies in the lock: every package without a dev flag, sorted by name. */
export function runtimeDeps(lock: Lock): Dep[] {
  const out: Dep[] = [];
  for (const [path, p] of Object.entries(lock.packages)) {
    if (path === '' || p.dev || p.devOptional) continue;
    const name = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
    out.push({ name, version: p.version ?? '?', license: p.license ?? 'UNKNOWN' });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** The LICENSE file of an installed package, or null (MIT needs its notice to travel, DR-174). */
export function licenceTextOf(
  name: string,
  modules: string = join(root, 'node_modules'),
): string | null {
  const dir = join(modules, name);
  if (!existsSync(dir)) return null;
  const file = readdirSync(dir).find((f) => /^(licen[sc]e|copying)(\..*)?$/i.test(f));
  return file ? readFileSync(join(dir, file), 'utf8').trim() : null;
}

export function buildThirdParty(
  lock: Lock,
  textOf: (name: string) => string | null = (n) => licenceTextOf(n),
): string {
  const lines = ['ANTS! third-party software and fonts', ''];
  const deps = runtimeDeps(lock);
  lines.push('Libraries the game runs on:');
  for (const d of deps) lines.push(`- ${d.name} ${d.version} (${d.license})`);
  lines.push('', 'Fonts (self-hosted):');
  for (const f of FONTS) lines.push(`- ${f.name} (${f.license})`);
  lines.push(
    '',
    'Licence texts: MIT-Phaser.txt, OFL-LilitaOne.txt and OFL-Nunito.txt in this folder.',
    '',
  );
  for (const d of deps) {
    const text = textOf(d.name);
    lines.push('='.repeat(72), `${d.name} ${d.version} (${d.license})`, '='.repeat(72));
    lines.push(
      text ?? `(No licence file ships with this package; licence field: ${d.license}.)`,
      '',
    );
  }
  return lines.join('\n');
}

export function writeThirdParty(out: string = LICENSES_OUT): void {
  const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as Lock;
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'THIRD_PARTY.txt'), buildThirdParty(lock));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeThirdParty();
  console.log('licenses: THIRD_PARTY.txt');
}
