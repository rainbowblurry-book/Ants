/**
 * Level mask compiler (DR-025, J19; PLAN §8 pipeline).
 *
 *   node tools/mask-compiler.ts          compile every level recipe in public/levels/
 *                                        to its RLE .mask and write the checksum into
 *                                        the level JSON (npm run levels)
 *   node tools/mask-compiler.ts --check  compile in memory and fail (exit 1) if a mask
 *                                        or a checksum on disk differs (npm run assets,
 *                                        so the build never ships a stale mask)
 *
 * Same recipe, same bytes: the compiler is integer-only (src/levels/kits).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { LEVEL_KEYS } from '../src/levels/catalog.ts';
import { compileMask, maskChecksum } from '../src/levels/compile.ts';
import { catalogMismatch, formatJson, jsonFile, maskFile, readLevelJson } from './levelFiles.ts';

export interface CompileReport {
  key: string;
  bytes: number;
  checksum: string;
  /** What differs from the files on disk (empty when up to date). */
  stale: string[];
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Compiles every level. With `write`, updates the .mask files and checksums on disk. */
export function compileAll(write: boolean): CompileReport[] {
  return LEVEL_KEYS.map((key) => {
    const file = readLevelJson(key);
    const mask = compileMask(file);
    const checksum = maskChecksum(mask);
    const stale: string[] = [];
    const path = maskFile(key);
    const onDisk = existsSync(path) ? new Uint8Array(readFileSync(path)) : null;
    if (!onDisk || !sameBytes(onDisk, mask)) stale.push('mask bytes');
    if (file.checksum !== checksum) stale.push(`checksum ${file.checksum} != ${checksum}`);
    if (write && stale.length > 0) {
      writeFileSync(path, mask);
      writeFileSync(jsonFile(key), `${formatJson({ ...file, checksum })}\n`);
    }
    return { key, bytes: mask.length, checksum, stale };
  });
}

function main(): void {
  const check = process.argv.includes('--check');
  const bad = catalogMismatch();
  if (bad.length > 0) {
    console.error(`levels: ${bad.join('; ')}`);
    process.exit(1);
  }
  const reports = compileAll(!check);
  const stale = reports.filter((r) => r.stale.length > 0);
  for (const r of reports) {
    const note = r.stale.length > 0 ? (check ? ` STALE (${r.stale.join(', ')})` : ' written') : '';
    console.log(`${r.key}: ${r.bytes} bytes, ${r.checksum}${note}`);
  }
  if (check && stale.length > 0) {
    console.error(
      `levels: ${stale.length} level mask(s) out of date. Run "npm run levels" and commit the result.`,
    );
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
