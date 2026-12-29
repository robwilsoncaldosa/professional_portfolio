/** Camera keyframe: position, look-at, vertical fov, and where the subject sits in the frame (NDC offset). */
export type Key = readonly [at: number, x: number, y: number, z: number, lx: number, ly: number, lz: number, fov: number, sx: number, sy: number];

/** Smooth path through uneven keys (finite-difference Hermite); flat at both ends. */
export function follow(keys: readonly Key[], p: number, out: number[]): number[] {
  let i = 0;
  while (i < keys.length - 2 && p > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1];
  const before = keys[i - 1], after = keys[i + 2];
  const span = b[0] - a[0];
  const t = Math.min(1, Math.max(0, (p - a[0]) / span));
  const t2 = t * t, t3 = t2 * t;
  for (let c = 1; c < 10; c++) {
    const ma = before ? ((b[c] - before[c]) / (b[0] - before[0])) * span : 0;
    const mb = after ? ((after[c] - a[c]) / (after[0] - a[0])) * span : 0;
    out[c - 1] = (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * ma + (-2 * t3 + 3 * t2) * b[c] + (t3 - t2) * mb;
  }
  return out;
}
