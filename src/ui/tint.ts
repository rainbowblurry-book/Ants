/** `a` moved a share `k` (0 to 1) of the way to `b`: extra tints come from theme colours (DR-088). */
export function mix(a: number, b: number, k: number): number {
  let out = 0;
  for (const s of [16, 8, 0]) {
    const x = (a >> s) & 255;
    const y = (b >> s) & 255;
    out |= Math.round(x + (y - x) * k) << s;
  }
  return out;
}
