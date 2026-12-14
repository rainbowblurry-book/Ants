/**
 * Save status rules (DR-173), pure and clocked in ms.
 *
 * - The acorn-check disc shows for 1200 ms after each write that was kept.
 * - If storage is off (the probe or a write failed) the banner shows until the
 *   player closes it; it comes back next session.
 */
export const DISC_MS = 1200;

export class SaveStatusModel {
  private discUntil = -1;
  private off: boolean;
  private dismissed = false;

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
    return this.off && !this.dismissed;
  }

  dismiss(): void {
    this.dismissed = true;
  }
}
