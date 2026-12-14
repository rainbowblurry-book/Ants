/**
 * A record of every text fit (DR-087), for the pseudo-locale check
 * (UI.md §6 check 4): a Playwright run with `?lang=en-XA` walks the screens
 * and fails if any text overflowed its box or took a forbidden ellipsis.
 * The log is small (the last 400 fits) and has no effect on the game.
 */
export interface FitRecord {
  text: string;
  role: string;
  /** The widest line after fitting, and the width it had to stay in. */
  width: number;
  max: number;
  lines: number;
  maxLines: number;
  overflow: boolean;
  ellipsis: boolean;
  ellipsisAllowed: boolean;
}

const LIMIT = 400;
const log: FitRecord[] = [];

export function logFit(rec: FitRecord): void {
  log.push(rec);
  if (log.length > LIMIT) log.shift();
}

/** A fit that broke a rule: overflowed, wrapped past its lines, or ellipsized where it may not. */
export function problems(): FitRecord[] {
  return log.filter(
    (r) =>
      r.overflow ||
      r.width > r.max + 0.5 ||
      r.lines > r.maxLines ||
      (r.ellipsis && !r.ellipsisAllowed),
  );
}

export function fitRecords(): readonly FitRecord[] {
  return log;
}

export function clearFits(): void {
  log.length = 0;
}

declare global {
  interface Window {
    __fit?: { problems(): FitRecord[]; all(): FitRecord[]; clear(): void };
  }
}

if (typeof window !== 'undefined') {
  window.__fit = { problems, all: () => [...log], clear: clearFits };
}
