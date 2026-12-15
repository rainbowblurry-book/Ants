/**
 * Level files on disk, for the Node tools and tests (the game fetches the
 * same files with the Phaser loader). Reads `public/levels/`, checks the file
 * set against the catalog, and fills the level store.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEVEL_DIR, LEVEL_KEYS, levelJsonPath, levelMaskPath } from '../src/levels/catalog.ts';
import type { LevelFile } from '../src/levels/schema.ts';
import { type LoadedLevel, registerLevel } from '../src/levels/store.ts';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const PUBLIC = join(ROOT, 'public');

export function jsonFile(key: string): string {
  return join(PUBLIC, levelJsonPath(key));
}

export function maskFile(key: string): string {
  return join(PUBLIC, levelMaskPath(key));
}

export function readLevelJson(key: string): LevelFile {
  return JSON.parse(readFileSync(jsonFile(key), 'utf8')) as LevelFile;
}

export function readMask(key: string): Uint8Array {
  return new Uint8Array(readFileSync(maskFile(key)));
}

/** Files in public/levels that the catalog does not list, and listed keys with no JSON. */
export function catalogMismatch(): string[] {
  const names = readdirSync(join(PUBLIC, LEVEL_DIR)).sort();
  const out: string[] = [];
  const known = new Set(LEVEL_KEYS.flatMap((k) => [`${k}.json`, `${k}.mask`]));
  for (const n of names) if (!known.has(n)) out.push(`not in the catalog: ${n}`);
  for (const k of LEVEL_KEYS) if (!names.includes(`${k}.json`)) out.push(`missing: ${k}.json`);
  return out;
}

/** Loads every catalog level from disk into the store (checksums are checked there). */
export function loadAllLevels(): LoadedLevel[] {
  return LEVEL_KEYS.map((k) => registerLevel(k, readLevelJson(k), readMask(k)));
}

/**
 * JSON with short objects and arrays kept on one line (≤ 96 chars), so the
 * level files stay readable after the compiler writes the checksum.
 */
export function formatJson(value: unknown, indent = ''): string {
  const flat = inline(value);
  if (typeof value !== 'object' || value === null || flat.length + indent.length <= 96) return flat;
  const inner = `${indent}  `;
  if (Array.isArray(value)) {
    return `[\n${value.map((v) => inner + formatJson(v, inner)).join(',\n')}\n${indent}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).filter(
    ([, v]) => v !== undefined,
  );
  return `{\n${entries
    .map(([k, v]) => `${inner}${JSON.stringify(k)}: ${formatJson(v, inner)}`)
    .join(',\n')}\n${indent}}`;
}

function inline(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(inline).join(', ')}]`;
  if (typeof value === 'object' && value !== null) {
    const parts = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${JSON.stringify(k)}: ${inline(v)}`);
    return parts.length === 0 ? '{}' : `{ ${parts.join(', ')} }`;
  }
  return JSON.stringify(value) ?? 'null';
}
