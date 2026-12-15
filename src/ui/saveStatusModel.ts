/**
 * Save status rules (DR-173), pure and clocked in ms.
 *
 * - The acorn-check disc shows for 1200 ms after each write that was kept.
 * - If storage is off (the probe or a write failed) the banner shows until the
 *   player closes it; it stays closed for the rest of the session and comes back next session.
 */
export const DISC_MS = 1200;

/** The player closed the banner: it stays closed for the session, on every screen (DR-173). */
let dismissedThisSession = false;

/** Tests, and a new page load (the module is fresh then anyway). */
export function resetSessionDismissal(): void {
  dismissedThisSession = false;
}

export class SaveStatusModel {
  private discUntil = -1;
  private off: boolean;

  /** `persistent` is the save service's value at attach time (the boot probe). */
  constructor(persistent: boolean) {
    this.off = !persistent;
  }

  /** A write finished; `kept` says whether it reached the device. */
  onWrite(kept: boolean, now: number): void {
    if (kept) {
      this.discUntil = now + DISC_MS;
    } else {
      this.off = true;
      this.discUntil = -1;
    }
  }

  discVisible(now: number): boolean {
    return now < this.discUntil;
  }

  bannerVisible(): boolean {
    return this.off && !dismissedThisSession;
  }

  /** `onThisScreen` is false on Results: the banner is for Title and LevelSelect only (DR-173). */
  showBanner(onThisScreen: boolean): boolean {
    return onThisScreen && this.bannerVisible();
  }

  dismiss(): void {
    dismissedThisSession = true;
  }
}
