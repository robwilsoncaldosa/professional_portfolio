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

const heightAt = (sheet: Sheet, v: number) => mix(sheet.bottom, sheet.top, v);
/** Where the slanted gutter is at this height, 0..1 from the bottom. */
const gutterAt = (sheet: Sheet, v: number) => mix(sheet.left, sheet.right, mix(sheet.split[1], sheet.split[0], v));

/**
 * Corners of a slot, clockwise from the top left, of which only the part
 * from `from` to `to` shows: downwards for the tall one, left to right for
 * the others.
 */
export function placePanel(out: Quad, sheet: Sheet, slot: Slot, from: number, to: number) {
  const { left, right } = sheet;
  const [tl, tr, br, bl] = out;
  if (slot === 'tall') {
    const upper = 1 - from;
    const lower = 1 - to;
    tl.set(left, heightAt(sheet, upper));
    tr.set(gutterAt(sheet, upper) - GUTTER / 2, heightAt(sheet, upper));
    br.set(gutterAt(sheet, lower) - GUTTER / 2, heightAt(sheet, lower));
    bl.set(left, heightAt(sheet, lower));
    return;
  }
  const rung = RUNGS[slot];
  const above = slot === 'top' ? 0 : GUTTER / 2;
  const below = slot === 'low' ? 0 : GUTTER / 2;
  const startX = gutterAt(sheet, rung[0]) + GUTTER / 2;
  const startY = heightAt(sheet, rung[0]) - above;
  const endY = heightAt(sheet, rung[1]) - above;
  const footX = gutterAt(sheet, rung[3]) + GUTTER / 2;
  const footY = heightAt(sheet, rung[3]) + below;
  const toeY = heightAt(sheet, rung[2]) + below;
  tl.set(mix(startX, right, from), mix(startY, endY, from));
  tr.set(mix(startX, right, to), mix(startY, endY, to));
  br.set(mix(footX, right, to), mix(footY, toeY, to));
  bl.set(mix(footX, right, from), mix(footY, toeY, from));
}

/** Lets a panel grow until it is the page. Its edge never crosses the words: that side, left or on narrow pages the top, only joins in at the very end. */
export function growPanel(quad: Quad, aspect: number, grown: number) {
  if (grown <= 0) return;
  const g = clamp01(grown);
  for (let i = 0; i < 4; i++) {
    const corner = quad[i];
    const onLeft = i % 3 === 0;
    const x = (aspect / 2 + 0.01) * (onLeft ? -1 : 1);
    const waits = g < 1 && (aspect < 1 ? i < 2 : onLeft);
    corner.set(waits && aspect >= 1 ? corner.x : mix(corner.x, x, g), waits && aspect < 1 ? corner.y : mix(corner.y, i < 2 ? 0.51 : -0.51, g));
  }
}
