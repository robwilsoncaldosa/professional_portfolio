export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const span = (x: number, a: number, b: number) => clamp01((x - a) / (b - a));
export const smooth = (x: number, a: number, b: number) => {
  const t = span(x, a, b);
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
