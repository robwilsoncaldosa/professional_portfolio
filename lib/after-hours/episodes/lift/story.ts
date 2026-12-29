/** Scroll to story. Pure functions of progress, so scrubbing is always stable. */

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const span = (x: number, a: number, b: number) => clamp01((x - a) / (b - a));
export const smooth = (x: number, a: number, b: number) => {
  const t = span(x, a, b);
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const PLATES_LAND = 0.112;
export const IMPACT = 0.868;

export interface Beat {
  /** Opening brush stroke, 0..1.  */
  stroke: number;
  /** How far the brush stroke has worn off the bar. */
  worn: number;
  /** Distance the plates still have to travel, metres. */
  slide: number;
  /** Time since the plates landed, 0..1. */
  landed: number;
  /** Figure and landscape inked in, 0..1. */
  draw: number;
  sun: number;
  /** Bar height, 0 floor to 1 lockout. */
  rise: number;
  /** Droop of the bar ends. */
  bend: number;
  /** How hard the page itself strains, 0..1. */
  strain: number;
  /** Share of the weight in the hands, for the readout. */
  load: number;
  focus: number;
  turn: number;
  shock: number;
  flood: number;
  /** Tone behind the text: 0 paper, 1 black. */
  page: number;
  rep: 'Set up' | 'Pull' | 'Lockout' | 'Drop';
}

export function beatAt(p: number): Beat {
  const slideT = span(p, 0.05, PLATES_LAND);
  // The bar leaves the floor slowly, sticks at the knee, then the hips finish it.
  const pull = span(p, 0.285, 0.65);
  const lifted = clamp01(0.62 * pull * pull * (3 - 2 * pull) + 0.38 * Math.pow(pull, 1.7));
  const fall = span(p, 0.81, IMPACT);
  const after = span(p, IMPACT, 0.93);
  const tension = smooth(p, 0.2, 0.3);
  const ring = after > 0 && after < 1 ? -0.055 * Math.exp(-after * 4) * Math.cos(after * 15) : 0;
  const turn = smooth(p, 0.565, 0.625);
  return {
    stroke: span(p, 0.004, 0.075),
    worn: smooth(p, 0.105, 0.165),
    slide: 2.1 * (1 - slideT * slideT * slideT),
    landed: span(p, PLATES_LAND, 0.17),
    draw: span(p, 0.105, 0.2),
    sun: smooth(p, 0.13, 0.2),
    rise: lifted * (1 - fall * fall),
    bend: 0.012 + 0.075 * tension * (1 - fall) + ring,
    strain: smooth(p, 0.22, 0.42) * (1 - smooth(p, 0.62, 0.66)),
    load: smooth(p, 0.2, 0.42) * (1 - fall),
    focus: span(p, 0.34, 0.63),
    turn,
    page: clamp01(turn / 0.7),
    shock: span(p, IMPACT, 0.955),
    flood: span(p, IMPACT + 0.012, 0.995),
    rep: p < 0.2 ? 'Set up' : p < 0.65 ? 'Pull' : p < 0.8 ? 'Lockout' : 'Drop',
  };
}
