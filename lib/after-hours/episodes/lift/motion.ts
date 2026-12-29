import { clamp01, mix, smooth } from './math';
import { hang, reach, swing, type HangExtras } from './moves';
import { SIZE, type Stance } from './stance';

/**
 * Movement is worked out once, when the scene loads, and only read after
 * that. A track holds a stance for every moment of a range with all corners
 * rounded off, so that no limb ever changes its speed from one frame to the
 * next, and reading it allocates nothing.
 */

export type Key = readonly [at: number, stance: Stance];
/** Writes the stance at this moment into `out`. */
export type Track = (at: number, out: number[]) => void;

export const blank = (): number[] => Array.from({ length: SIZE }, () => 0);

/** `out` may be one of the two. */
export function blend(out: number[], a: Stance, b: Stance, t: number) {
  for (let i = 0; i < SIZE; i++) out[i] = a[i] + (b[i] - a[i]) * t;
}

/** Either one is enough; both together never add up to more than 1, and there is no corner where one overtakes the other. */
export const either = (a: number, b: number) => a + b - a * b;

/**
 * One line through all keys. He passes through a stance at the speed that
 * leads on to the next one, and only comes to rest where he turns back or
 * where two keys are the same.
 */
export function flow(keys: readonly Key[]): (at: number) => Stance {
  const last = keys.length - 1;
  const slope = keys.map(([at, now], k) => {
    if (k === 0 || k === last) return now.map(() => 0);
    const [before, a] = keys[k - 1];
    const [after, b] = keys[k + 1];
    const h0 = at - before;
    const h1 = after - at;
    return now.map((value, i) => {
      const d0 = (value - a[i]) / h0;
      const d1 = (b[i] - value) / h1;
      return d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
    });
  });
  return (at) => {
    const next = keys.findIndex(([when]) => when > at);
    if (next === 0) return keys[0][1];
    if (next < 0) return keys[last][1];
    const [from, a] = keys[next - 1];
    const [to, b] = keys[next];
    const h = to - from;
    const t = (at - from) / h;
    const u = 1 - t;
    return a.map((value, i) => u * u * (1 + 2 * t) * value + t * t * (3 - 2 * t) * b[i] + h * t * u * (u * slope[next - 1][i] - t * slope[next][i]));
  };
}

const SAMPLES = 280;

/** @param soft how far a corner is rounded, in units of the range */
export function bake(from: number, to: number, stanceAt: (at: number) => Stance, soft: number): Track {
  const step = (to - from) / (SAMPLES - 1);
  const wide = Math.ceil((3 * soft) / step);
  const rows = Array.from({ length: SAMPLES + 2 * wide }, (_, i) => stanceAt(from + (i - wide) * step));
  const kernel = Array.from({ length: 2 * wide + 1 }, (_, i) => Math.exp(-0.5 * (((i - wide) * step) / soft) ** 2));
  const total = kernel.reduce((sum, weight) => sum + weight, 0);
  const table = new Float32Array(SAMPLES * SIZE);
  for (let row = 0; row < SAMPLES; row++) {
    for (let k = 0; k < kernel.length; k++) {
      const source = rows[row + k];
      for (let i = 0; i < SIZE; i++) table[row * SIZE + i] += (source[i] * kernel[k]) / total;
    }
  }
  return (at, out) => {
    const x = clamp01((at - from) / (to - from)) * (SAMPLES - 1);
    const row = Math.min(SAMPLES - 2, Math.floor(x));
    const t = x - row;
    const b = row * SIZE;
    const a = Math.max(0, row - 1) * SIZE;
    const c = b + SIZE;
    const d = Math.min(SAMPLES - 1, row + 2) * SIZE;
    const wa = 0.5 * t * (t * (2 - t) - 1);
    const wb = 0.5 * (t * t * (3 * t - 5) + 2);
    const wc = 0.5 * t * (t * (4 - 3 * t) + 1);
    const wd = 0.5 * t * t * (t - 1);
    for (let i = 0; i < SIZE; i++) out[i] = wa * table[a + i] + wb * table[b + i] + wc * table[c + i] + wd * table[d + i];
  };
}

const calm = bake(0, 1, (u) => hang(clamp01(u)), 0.012);
/** What strain or a kick adds to that. */
const added = (extras: HangExtras) =>
  bake(0, 1, (u) => {
    const without = hang(clamp01(u));
    return hang(clamp01(u), extras).map((value, i) => value - without[i]);
  }, 0.012);
const straining = added({ strain: 1 });
const kicks = [added({ kick: 1 }), added({ kick: -1 })] as const;
const extra = blank();

/** On the bar: how high, how hard, and which leg looks for help. */
export function hangAt(out: number[], u: number, strain: number, kick: number) {
  calm(u, out);
  straining(u, extra);
  for (let i = 0; i < SIZE; i++) out[i] += extra[i] * strain;
  // Squared, so that a leg sets off gently each time.
  kicks[kick > 0 ? 0 : 1](u, extra);
  for (let i = 0; i < SIZE; i++) out[i] += extra[i] * kick * kick;
}

const up = blank();

/**
 * From where the scroll has him to where the visitor's hold has him.
 * @param onBar 1 he hangs already, 0 he stands and has to jump first
 */
export function holdOn(out: number[], grab: number, pull: number, strain: number, kick: number, onBar: number) {
  if (grab <= 0) return;
  hangAt(up, pull, strain, kick);
  const direct = smooth(grab, 0, 0.7);
  // One curve from the ground to the bar, by way of a swing of the arms.
  const t = smooth(grab, 0, 1);
  const u = 1 - t;
  for (let i = 0; i < SIZE; i++) {
    const jumping = u * u * u * out[i] + 3 * u * u * t * swing[i] + 3 * u * t * t * reach[i] + t * t * t * up[i];
    out[i] = mix(jumping, mix(out[i], up[i], direct), onBar);
  }
}
