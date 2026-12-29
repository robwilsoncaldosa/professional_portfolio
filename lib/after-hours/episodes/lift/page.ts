import { clamp01, mix } from './math';
import type { Quad } from './panel-pass';
import type { Slot } from './story';

/** The panel grid, in units of the page height with the origin in the middle. Text and tally own the rest. */
export interface Sheet {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Where the slanted gutter crosses the top and the bottom, 0..1 across. */
  split: readonly [number, number];
}

export function sheetFor(aspect: number): Sheet {
  return aspect < 1
    ? { left: 0.02 - aspect / 2, right: aspect / 2 - 0.02, top: 0.115, bottom: -0.408, split: [0.47, 0.41] }
    : { left: -0.108 * aspect, right: 0.473 * aspect, top: 0.408, bottom: -0.408, split: [0.385, 0.33] };
}

const GUTTER = 0.013;
/** Where the gutters between the three wide panels meet the slanted one, and the right edge. */
const RUNGS = { top: [1, 1, 0.695, 0.66], middle: [0.695, 0.66, 0.325, 0.365], low: [0.325, 0.365, 0, 0] } as const;

/**
 * Corners of a slot, clockwise from the top left, of which only the part
 * from `from` to `to` shows: downwards for the tall one, left to right for
 * the others.
 */
export function placePanel(out: Quad, sheet: Sheet, slot: Slot, from: number, to: number) {
  const { left, right, top, bottom, split } = sheet;
  const [tl, tr, br, bl] = out;
  const x = (u: number) => mix(left, right, u);
  const y = (v: number) => mix(bottom, top, v);
  const edge = (v: number) => mix(split[1], split[0], v);
  if (slot === 'tall') {
    const upper = 1 - from;
    const lower = 1 - to;
    tl.set(left, y(upper));
    tr.set(x(edge(upper)) - GUTTER / 2, y(upper));
    br.set(x(edge(lower)) - GUTTER / 2, y(lower));
    bl.set(left, y(lower));
    return;
  }
  const [tlv, trv, brv, blv] = RUNGS[slot];
  const above = slot === 'top' ? 0 : GUTTER / 2;
  const below = slot === 'low' ? 0 : GUTTER / 2;
  const start = [x(edge(tlv)) + GUTTER / 2, y(tlv) - above] as const;
  const foot = [x(edge(blv)) + GUTTER / 2, y(blv) + below] as const;
  const upper = (t: number, corner: Quad[number]) => corner.set(mix(start[0], right, t), mix(start[1], y(trv) - above, t));
  const lower = (t: number, corner: Quad[number]) => corner.set(mix(foot[0], right, t), mix(foot[1], y(brv) + below, t));
  upper(from, tl);
  upper(to, tr);
  lower(to, br);
  lower(from, bl);
}

/** Lets a panel grow until it is the page. `keepLeft`: on wide pages it leaves the words alone until it is all of it. */
export function growPanel(quad: Quad, aspect: number, grown: number, keepLeft: boolean) {
  if (grown <= 0) return;
  const g = clamp01(grown);
  const x = aspect / 2 + 0.01;
  const corners = [[-x, 0.51], [x, 0.51], [x, -0.51], [-x, -0.51]] as const;
  quad.forEach((corner, i) => {
    const still = keepLeft && g < 1 && i % 3 === 0;
    corner.set(still ? corner.x : mix(corner.x, corners[i][0], g), mix(corner.y, corners[i][1], g));
  });
}
