/** Where a wind prop (the kite, the screen door) can stand in open air. Pure: no Phaser. */
export interface AirBox {
  /** The x it would like, and the range it may use. */
  want: number;
  from: number;
  to: number;
  /** Half its width, and its top and bottom y: all of that must be open air. */
  half: number;
  top: number;
  bottom: number;
  /** When set, the ground must be whole at this y, over the full width: nothing stands on a hole. */
  floor?: number;
}

/** The free x nearest to `want` on this ground (`want` itself when nothing in range is free). */
export function airSpot(solid: (x: number, y: number) => boolean, b: AirBox): number {
  const free = (x: number) => {
    for (let dx = -b.half; dx <= b.half; dx += 2) {
      if (b.floor !== undefined && !solid(x + dx, b.floor)) return false;
      for (let y = b.top; y <= b.bottom; y += 4) if (solid(x + dx, y)) return false;
    }
    return true;
  };
  const far = Math.max(b.want - b.from, b.to - b.want);
  for (let d = 0; d <= far; d++)
    for (const x of [b.want + d, b.want - d]) if (x >= b.from && x <= b.to && free(x)) return x;
  return b.want;
}
