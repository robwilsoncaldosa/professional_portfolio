import { Builder, DYE, Kind, loft, sheet, surface, tube, type P3, type Surface } from './mesh';
import { person } from './props';

/** Fixed luck: the same bay on every visit. */
export const chance = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * The houses along the water, eight kinds of them. Every house stands with
 * its front at x = 0, looking toward +x over the street; u runs along the
 * street with the middle of the house at 0. Walls take their colour per copy.
 */
const UP: P3 = [0, 0, 1];
export const cloth = (color: string, gloss = 0, level = 1): Surface => ({ color, kind: Kind.cloth, gloss, level });
export const shine = (color: string, level: number): Surface => ({ color, kind: Kind.glow, level });
export const wood = cloth('#6b4c3a');
export const iron = cloth('#24222b', 0.3);
const wallA = (level = 1): Surface => ({ ...cloth('#ffffff', 0, level), flap: DYE.a });
const wallB = (level = 1): Surface => ({ ...cloth('#ffffff', 0, level), flap: DYE.b });
const gloom = cloth('#15121c');
const trim = cloth('#cfc6b6', 0.1, 0.85);
const CURTAINS = ['#c9543c', '#5f8fc0', '#d9a83a', '#7fa65c', '#8a5fb0'];
const GOODS = ['#d8402f', '#2f7fd0', '#f0bd34', '#3fa055', '#ef7a26', '#c8c4d0', '#8a4fc0'];
const DEEP = 6;

function windowAt(b: Builder, x: number, u: number, y: number, w: number, h: number, lit: number, curtain = 0, bars = true) {
  b.quad([x + 0.012, y + h, u - w / 2], [x + 0.012, y + h, u + w / 2], [x + 0.012, y, u - w / 2], [x + 0.012, y, u + w / 2], lit ? shine(lit > 1 ? '#dfe9ff' : '#ffac4c', lit > 1 ? 1.25 : 1.5 * lit) : gloom);
  if (lit) {
    const c = cloth(CURTAINS[curtain % 5], 0, 1.4);
    b.quad([x + 0.018, y + h, u - w / 2], [x + 0.018, y + h, u - w * 0.16], [x + 0.018, y, u - w / 2], [x + 0.018, y, u - w * 0.30], c);
    b.quad([x + 0.018, y + h, u + w * 0.22], [x + 0.018, y + h, u + w / 2], [x + 0.018, y, u + w * 0.34], [x + 0.018, y, u + w / 2], c);
  }
  b.box(x, x + 0.06, y - 0.07, y, u - w / 2 - 0.06, u + w / 2 + 0.06, trim);
  b.box(x, x + 0.06, y + h, y + h + 0.06, u - w / 2 - 0.06, u + w / 2 + 0.06, trim, { same: true });
  b.box(x, x + 0.06, y, y + h, u - w / 2 - 0.06, u - w / 2, trim, { same: true });
  b.box(x, x + 0.06, y, y + h, u + w / 2, u + w / 2 + 0.06, trim, { same: true });
  if (!bars) return;
  const n = Math.max(3, Math.round(w / 0.2));
  for (let i = 0; i <= n; i++) {
    const p = u - w / 2 + (w * i) / n;
    b.quad([x + 0.12, y + h, p - 0.011], [x + 0.12, y + h, p + 0.011], [x + 0.12, y, p - 0.011], [x + 0.12, y, p + 0.011], iron, { same: i > 0 });
  }
  for (const k of [0.05, 0.5, 0.95]) b.quad([x + 0.12, y + h * k + 0.012, u - w / 2], [x + 0.12, y + h * k + 0.012, u + w / 2], [x + 0.12, y + h * k - 0.012, u - w / 2], [x + 0.12, y + h * k - 0.012, u + w / 2], iron, { same: true });
}

function doorAt(b: Builder, u: number, open: boolean, w = 0.86) {
  b.quad([0.015, 2.08, u - w / 2], [0.015, 2.08, u + w / 2], [0.015, 0.08, u - w / 2], [0.015, 0.08, u + w / 2], open ? shine('#ffa144', 1.0) : cloth('#5a4238'));
  if (open) {
    b.quad([0.02, 1.15, u - w / 2], [0.02, 1.15, u - w * 0.1], [0.02, 0.08, u - w / 2], [0.02, 0.08, u - w * 0.1], cloth('#3a1d18'));
    b.box(0, 0.80, 0.10, 2.05, u + w / 2, u + w / 2 + 0.04, cloth('#7a4f38'));
  }
  b.box(0, 0.07, 0.08, 2.15, u - w / 2 - 0.07, u - w / 2, wood);
  b.box(0, 0.07, 0.08, 2.15, u + w / 2, u + w / 2 + 0.07, wood, { same: true });
  b.box(0, 0.07, 2.08, 2.16, u - w / 2 - 0.07, u + w / 2 + 0.07, wood, { same: true });
  b.box(0, 0.34, 0, 0.09, u - w / 2 - 0.1, u + w / 2 + 0.1, cloth('#77727e'));
}

/** Corrugated tin from the eave at x0 to the back at x1. */
function tin(b: Builder, x0: number, x1: number, u0: number, u1: number, y0: number, y1: number, color: string) {
  const cols = Math.round((u1 - u0) / 0.26);
  const row = (x: number, y: number) => Array.from({ length: cols + 1 }, (_, i) => [x, y + (i % 2 ? 0.035 : 0), u0 + ((u1 - u0) * i) / cols]);
  b.add([row(x0, y0), row(x1, y1)], cloth(color, 0.35));
  b.quad([x0 + 0.005, y0 + 0.04, u0], [x0 + 0.005, y0 + 0.04, u1], [x0 + 0.005, y0 - 0.06, u0], [x0 + 0.005, y0 - 0.06, u1], cloth('#3a2a2c'));
}

function gable(b: Builder, x0: number, x1: number, u0: number, u1: number, y: number, rise: number, color: string, wall: Surface) {
  const m = (x0 + x1) / 2;
  tin(b, x0 + 0.55, m, u0 - 0.15, u1 + 0.15, y - 0.16, y + rise, color);
  tin(b, x1 - 0.3, m, u0 - 0.15, u1 + 0.15, y - 0.1, y + rise, color);
  for (const u of [u0 + 0.02, u1 - 0.02]) b.add([[[x0, y, u], [x1, y, u]], [[m, y + rise - 0.05, u], [m, y + rise - 0.05, u]]], wall);
}

function pot(b: Builder, x: number, u: number, size: number, seed: number, y = 0) {
  b.add(loft([{ at: [x, y, u], w: 0.08 * size, h: 0.08 * size }, { at: [x, y + 0.18 * size, u], w: 0.11 * size, h: 0.11 * size }], 1, 7, UP), cloth(seed % 3 ? '#a5492c' : '#c7ccd0'));
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + seed;
    const l = (0.26 + 0.12 * Math.sin(i * 3.1 + seed)) * size;
    const tip: P3 = [x + Math.cos(a) * l * 0.8, y + 0.17 * size + l * (0.8 + 0.4 * Math.sin(i + seed)), u + Math.sin(a) * l * 0.8];
    const mid = (s: number): P3 => [x + Math.cos(a) * l * 0.4 - Math.sin(a) * 0.05 * size * s, (y + 0.17 * size + tip[1]) / 2 + 0.05, u + Math.sin(a) * l * 0.4 + Math.cos(a) * 0.05 * size * s];
    b.add([[[x, y + 0.16 * size, u], [...mid(1)]], [[...mid(-1)], [...tip]]], cloth(i % 2 ? '#2f6a3a' : '#5a9440'));
  }
}

const WASH = ['#e8e2ea', '#d1432f', '#2f6fc0', '#e8b23a', '#5f9a4a', '#ef7a26', '#4a4f8a', '#e8d8b8'];

/** Clothes on a line between two points. */
export function washing(b: Builder, from: P3, to: P3, n: number, seed: number) {
  const at = (k: number, drop = 0): P3 => [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k - 0.5 * k * (1 - k) - drop, from[2] + (to[2] - from[2]) * k];
  b.add(tube([0, 0.5, 1].map((k) => at(k)), 0.008, 6, 3), cloth('#cfcbd6'));
  const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
  for (let i = 0; i < n; i++) {
    const k = (i + 0.6) / (n + 0.2);
    const w = (0.40 + 0.14 * ((i + seed) % 2)) / length / 2;
    const h = 0.55 + 0.16 * ((i * 2 + seed) % 3);
    const look: Surface = { ...cloth(WASH[(i * 3 + seed * 2) % 8]), flap: (_x, y) => Math.max(0, Math.min(1, (from[1] - y) / h)) };
    b.add(sheet([[at(k - w), at(k), at(k + w)], [at(k - w * 0.95, h * 0.55), at(k, h * 0.5), at(k + w * 0.95, h * 0.55)], [at(k - w * 1.02, h), at(k, h * 0.97), at(k + w, h)]], 3, 3), look);
    if ((i + seed) % 2 === 0) for (const s of [-1, 1]) b.quad(at(k + s * w), at(k + s * w * 1.7, 0.16), at(k + s * w * 0.95, h * 0.3), at(k + s * w * 1.55, 0.32), look, { same: true });
  }
}

/** A floor slab that leans out over the street, with a rail and something hung over it. */
function balcony(b: Builder, y: number, u0: number, u1: number, reach: number, seed: number) {
  b.box(0, reach, y - 0.14, y, u0, u1, cloth('#8d8894'));
  b.box(reach - 0.05, reach, y + 0.86, y + 0.92, u0, u1, trim);
  const n = Math.round((u1 - u0) / 0.17);
  for (let i = 0; i <= n; i++) {
    const u = u0 + ((u1 - u0) * i) / n;
    b.quad([reach - 0.02, y + 0.88, u - 0.014], [reach - 0.02, y + 0.88, u + 0.014], [reach - 0.02, y, u - 0.014], [reach - 0.02, y, u + 0.014], trim, { same: true });
  }
  for (const u of [u0, u1]) b.box(0, reach, y + 0.84, y + 0.92, u - 0.02, u + 0.02, trim, { same: true });
  for (let i = 0; i < 3; i++) {
    const u = u0 + (u1 - u0) * (0.2 + 0.26 * i);
    b.add(sheet([[[reach - 0.16, y + 0.60, u - 0.2], [reach - 0.16, y + 0.60, u + 0.2]], [[reach, y + 0.95, u - 0.21], [reach, y + 0.95, u + 0.2]], [[reach + 0.03, y + 0.25, u - 0.2], [reach + 0.03, y + 0.32, u + 0.21]]], 5, 2), cloth(WASH[(i * 3 + seed) % 8]));
  }
}

function tank(b: Builder, x: number, y: number, u: number) {
  for (const [dx, du] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) b.box(x + dx - 0.03, x + dx + 0.03, y, y + 0.8, u + du - 0.03, u + du + 0.03, iron);
  b.add(loft([{ at: [x, y + 0.8, u], w: 0.48, h: 0.48 }, { at: [x, y + 1.75, u], w: 0.48, h: 0.48 }, { at: [x, y + 1.98, u], w: 0.12, h: 0.12 }], 4, 14, UP), cloth('#2a62b8', 0.5));
}

function aerial(b: Builder, x: number, y: number, u: number) {
  b.add(tube([[x, y, u], [x, y + 1.9, u]], 0.018, 1, 4), iron);
  for (let i = 0; i < 5; i++) b.quad([x - 0.012, y + 1.86 - i * 0.13, u - 0.4 + i * 0.05], [x - 0.012, y + 1.86 - i * 0.13, u + 0.4 - i * 0.05], [x + 0.012, y + 1.835 - i * 0.13, u - 0.4 + i * 0.05], [x + 0.012, y + 1.835 - i * 0.13, u + 0.4 - i * 0.05], iron);
}

function awning(b: Builder, u: number, w: number, y: number, color: string) {
  tin(b, 1.05, 0, u - w / 2, u + w / 2, y - 0.32, y, color);
  for (const s of [-1, 1]) b.add(tube([[1.0, y - 0.34, u + s * (w / 2 - 0.1)], [0, y - 0.72, u + s * (w / 2 - 0.1)]], 0.016, 1, 3), iron);
}

const boards = (b: Builder, x: number, u0: number, u1: number, y0: number, y1: number) => {
  for (let y = y0 + 0.24; y < y1 - 0.1; y += 0.3) b.box(x, x + 0.018, y, y + 0.03, u0, u1, wallB(0.55), { same: true });
};

/** The shell every house shares: a masonry ground floor and up to two more. Returns the height of the wall. */
function block(b: Builder, w: number, floors: readonly number[], over = 0, timber = true) {
  let y = 0;
  floors.forEach((h, i) => {
    const look = i === 0 ? wallA() : wallB();
    const x = i === 0 ? 0 : over;
    b.box(-DEEP, x, y, y + h, -w / 2, w / 2, look);
    if (i === 0) b.box(0, 0.015, 0, 0.45, -w / 2, w / 2, wallA(0.6), { same: true });
    else if (timber) boards(b, x, -w / 2, w / 2, y, y + h);
    y += h;
  });
  return y;
}

function shopFront(b: Builder, u0: number, u1: number) {
  b.quad([0.012, 2.25, u0], [0.012, 2.25, u1], [0.012, 0.98, u0], [0.012, 0.98, u1], shine('#ffb452', 1.6));
  for (const [row, y] of [1.05, 1.42, 1.80].entries()) {
    b.box(0.02, 0.035, y - 0.03, y, u0, u1, cloth('#7a4326'));
    const n = Math.round((u1 - u0) / 0.24);
    for (let i = 0; i < n; i++) {
      const u = u0 + ((i + 0.5) * (u1 - u0)) / n;
      const tall = 0.15 + 0.12 * Math.abs(Math.sin(i * 7.3 + row * 2.1));
      b.quad([0.04, y + tall, u - 0.07], [0.04, y + tall, u + 0.07], [0.04, y, u - 0.07], [0.04, y, u + 0.07], cloth(GOODS[(i * 3 + row * 2) % 7], 0.2, 1.5));
    }
  }
  // Strips of sachets from the lintel, and the grille.
  for (let i = 0; i < 8; i++) for (let k = 0; k < 4 + (i % 3); k++) {
    const u = u0 + 0.2 + (i * (u1 - u0 - 0.4)) / 7;
    b.quad([0.13, 2.21 - k * 0.12, u - 0.05], [0.13, 2.21 - k * 0.12, u + 0.05], [0.13, 2.11 - k * 0.12, u - 0.05], [0.13, 2.11 - k * 0.12, u + 0.05], cloth(GOODS[(i * 2 + (k >> 1)) % 7], 0.3, 1.35));
  }
  const bars = Math.round((u1 - u0) / 0.2);
  for (let i = 0; i <= bars; i++) {
    const u = u0 + ((u1 - u0) * i) / bars;
    b.quad([0.10, 2.25, u - 0.01], [0.10, 2.25, u + 0.01], [0.10, 0.98, u - 0.01], [0.10, 0.98, u + 0.01], iron, { same: i > 0 });
  }
  b.box(0, 0.36, 0.90, 0.98, u0 - 0.12, u1 + 0.12, wood);
  b.box(0, 0.025, 0.42, 0.90, u0 - 0.05, u1 + 0.05, cloth('#c4452c'));
  b.box(0, 0.03, 0.42, 0.55, u0 - 0.05, u1 + 0.05, cloth('#e8b848'), { same: true });
}

type House = { width: number; build: (b: Builder) => void };

export const HOUSES: readonly House[] = [
  // Three floors and a balcony.
  { width: 5.2, build(b) {
    const top = block(b, 5.2, [2.9, 2.8, 2.6], 0, false);
    doorAt(b, 1.5, true);
    windowAt(b, 0, -0.9, 1.0, 1.7, 1.05, 1, 0);
    balcony(b, 2.95, -2.4, 2.4, 0.95, 1);
    doorAtHeight(b, 2.95, -1.2, true);
    windowAt(b, 0, 1.0, 3.85, 1.5, 1.1, 1, 1, false);
    windowAt(b, 0, -1.2, 6.5, 1.2, 1.1, 1, 2);
    windowAt(b, 0, 1.1, 6.5, 1.3, 1.1, 0, 2);
    tin(b, 0.8, -DEEP - 0.2, -2.8, 2.8, top + 0.15, top + 1.1, '#8a3a26');
    aerial(b, -2, top + 0.6, 1.6);
    pot(b, 0.25, 0.4, 1.3, 2);
    pot(b, 0.25, 0.85, 1.0, 5);
  } },
  // Two floors, the upper one in timber and leaning out.
  { width: 6.2, build(b) {
    const top = block(b, 6.2, [2.65, 2.7], 0.45);
    doorAt(b, -1.9, false);
    windowAt(b, 0, 0.7, 1.05, 1.5, 1.0, 1, 3);
    for (let i = 0; i < 5; i++) b.box(0, 0.42, 2.5, 2.65, -2.6 + i * 1.25, -2.48 + i * 1.25, wood);
    windowAt(b, 0.45, -1.4, 3.5, 1.7, 1.15, 1, 4, false);
    windowAt(b, 0.45, 1.4, 3.5, 1.7, 1.15, 0, 4, false);
    gable(b, 0.45, -DEEP, -3.1, 3.1, top, 1.3, '#4a617c', wallB(0.8));
    washing(b, [0.75, 3.15, -2.6], [0.75, 3.15, 0.2], 4, 2);
    for (let i = 0; i < 4; i++) pot(b, 0.22, 1.7 + i * 0.4, 1.1 + 0.3 * Math.sin(i * 2), i * 3);
  } },
  // The store, with its bench and its people.
  { width: 6.4, build(b) {
    const top = block(b, 6.4, [2.8, 2.6], 0.25);
    shopFront(b, -2.5, 1.5);
    doorAt(b, 2.45, true, 0.8);
    for (let i = 0; i < 6; i++) b.quad([0, 2.66, -2.9 + i * 0.86], [0, 2.66, -2.06 + i * 0.86], [1.35, 2.32, -2.9 + i * 0.86], [1.35, 2.32, -2.06 + i * 0.86], cloth(i % 2 ? '#e0cfa8' : '#c23a24', 0.2));
    for (const u of [-2.85, 2.2]) b.add(tube([[1.3, 2.33, u], [1.3, 0, u]], 0.028, 1, 5), wood);
    b.add(loft([{ at: [0.75, 2.30, -0.5], w: 0.025, h: 0.025 }, { at: [0.75, 2.20, -0.5], w: 0.065, h: 0.065 }, { at: [0.75, 2.11, -0.5], w: 0.02, h: 0.02 }], 4, 8, UP), shine('#ffd98a', 11));
    b.box(0.35, 0.75, 0.40, 0.46, 1.0, 2.1, wood);
    for (const u of [1.1, 2.0]) b.box(0.4, 0.7, 0, 0.4, u - 0.04, u + 0.04, wood);
    person(b, [0.55, -0.04, 1.5], Math.PI / 2 - 0.2, 'sit', '#5f8fc0', '#3a3344');
    person(b, [0.85, 0, -1.2], -Math.PI / 2, 'lean', '#e8c878', '#33405e');
    windowAt(b, 0.25, -1.3, 3.6, 1.7, 1.1, 1, 0, false);
    windowAt(b, 0.25, 1.5, 3.6, 1.4, 1.1, 1, 2, false);
    gable(b, 0.25, -DEEP, -3.2, 3.2, top, 1.2, '#8a3f2a', wallB(0.8));
  } },
  // Concrete, still being built upward: a roof terrace with rods, a tank and washing.
  { width: 5.6, build(b) {
    const top = block(b, 5.6, [2.9, 2.9], 0, false);
    doorAt(b, -1.8, true);
    awning(b, 0.9, 2.4, 2.75, '#2f6a9c');
    windowAt(b, 0, 0.9, 1.0, 1.8, 1.0, 1, 1);
    windowAt(b, 0, -1.3, 3.8, 1.3, 1.1, 2, 1);
    windowAt(b, 0, 1.2, 3.8, 1.5, 1.1, 1, 3);
    b.box(-0.12, 0, top, top + 0.85, -2.8, 2.8, wallA(0.9));
    b.box(-DEEP, -DEEP + 2.6, top, top + 2.4, -2.8, 0.4, wallB(0.9));
    tin(b, -DEEP + 3.0, -DEEP - 0.2, -3.0, 0.7, top + 2.35, top + 2.75, '#7a7f88');
    for (const u of [-2.65, 2.65]) {
      b.box(-0.35, -0.05, top, top + 1.5, u - 0.14, u + 0.14, cloth('#8d8894'));
      for (const d of [-0.09, 0.09]) b.add(tube([[-0.2 + d, top + 1.5, u + d], [-0.2 + d * 1.6, top + 2.4, u + d]], 0.012, 1, 3), iron);
    }
    tank(b, -3.4, top, 1.7);
    washing(b, [-0.6, top + 1.75, -2.5], [-0.6, top + 1.75, 2.5], 6, 1);
    pot(b, 0.25, 2.3, 1.4, 4);
  } },
  // One low house with a shack on its roof.
  { width: 4.8, build(b) {
    block(b, 4.8, [2.7]);
    doorAt(b, 1.4, false);
    windowAt(b, 0, -0.8, 1.05, 1.5, 0.95, 1, 2);
    awning(b, -0.8, 2.0, 2.45, '#9a4a2a');
    tin(b, 0.55, -2.6, -2.55, 2.55, 2.72, 3.1, '#8d6a4a');
    b.box(-DEEP, -1.7, 2.7, 5.1, -2.2, 1.9, wallB());
    boards(b, -1.7, -2.2, 1.9, 2.7, 5.1);
    windowAt(b, -1.7, 0.1, 3.7, 1.4, 0.9, 1, 4, false);
    tin(b, -1.1, -DEEP - 0.2, -2.5, 2.2, 5.05, 5.7, '#8a3f2a');
    aerial(b, -3, 5.4, -1);
    for (let i = 0; i < 5; i++) pot(b, 0.24 + 0.1 * (i % 2), -2.1 + i * 0.42, 1.2 + 0.3 * Math.sin(i * 2.3), i * 2 + 1);
  } },
  // Three narrow floors, the top in timber.
  { width: 4.4, build(b) {
    const top = block(b, 4.4, [2.8, 2.6, 2.5], 0.35);
    doorAt(b, 1.2, true);
    windowAt(b, 0, -0.7, 1.05, 1.2, 1.0, 0, 0);
    windowAt(b, 0.35, -0.8, 3.6, 1.5, 1.05, 1, 1);
    windowAt(b, 0.35, 1.2, 3.6, 0.9, 1.05, 1, 4);
    windowAt(b, 0.35, 0.1, 6.15, 1.9, 1.05, 1, 2, false);
    tin(b, 1.0, -DEEP - 0.2, -2.45, 2.45, top - 0.05, top + 0.9, '#55708a');
    washing(b, [0.7, 5.75, -2.0], [0.7, 5.75, 2.0], 5, 3);
    b.box(0.35, 0.80, 3.05, 3.45, 0.85, 1.55, cloth('#c9ccd4'));
  } },
  // A place to eat: an open front, a counter of pots, two tables.
  { width: 6.0, build(b) {
    const top = block(b, 6.0, [2.9, 2.7], 0.3);
    b.quad([0.01, 2.45, -2.6], [0.01, 2.45, 2.6], [0.01, 0.05, -2.6], [0.01, 0.05, 2.6], shine('#ff9c3c', 1.25));
    b.box(0.02, 0.04, 1.5, 2.45, 0.6, 2.4, cloth('#7a3a22', 0, 1.6));
    b.box(0.1, 0.55, 0, 0.9, -2.4, -0.2, cloth('#c23a24'));
    b.box(0.08, 0.58, 0.9, 0.96, -2.45, -0.15, cloth('#d9d2c6', 0.5));
    for (let i = 0; i < 4; i++) b.add(loft([{ at: [0.33, 0.96, -2.15 + i * 0.52], w: 0.17, h: 0.17 }, { at: [0.33, 1.16, -2.15 + i * 0.52], w: 0.19, h: 0.19 }, { at: [0.33, 1.17, -2.15 + i * 0.52], w: 0.02, h: 0.02 }], 3, 10, UP), cloth('#b9bcc6', 0.8));
    tin(b, 1.5, 0, -2.9, 2.9, 2.42, 2.78, '#2f6a9c');
    for (const u of [-2.8, 2.8]) b.add(tube([[1.42, 2.4, u], [1.42, 0, u]], 0.03, 1, 5), iron);
    for (const u of [-1.4, 1.2]) b.add(loft([{ at: [0.8, 2.36, u], w: 0.02, h: 0.02 }, { at: [0.8, 2.26, u], w: 0.065, h: 0.065 }, { at: [0.8, 2.17, u], w: 0.02, h: 0.02 }], 4, 8, UP), shine('#ffd98a', 11));
    b.box(0.35, 1.05, 0.68, 0.73, 0.5, 1.7, cloth('#2f7fd0'));
    b.box(0.66, 0.74, 0, 0.68, 1.05, 1.15, iron);
    person(b, [0.72, -0.05, 0.25], 0, 'sit', '#d1432f', '#2d2b3a');
    person(b, [0.72, -0.05, 1.98], Math.PI, 'sit', '#e8e2ea', '#33405e');
    person(b, [-0.05, 0, -1.5], Math.PI / 2, 'lean', '#f0d9a0', '#3a3344');
    windowAt(b, 0.3, -1.3, 3.75, 1.5, 1.1, 1, 0, false);
    windowAt(b, 0.3, 1.3, 3.75, 1.5, 1.1, 0, 0, false);
    gable(b, 0.3, -DEEP, -3.0, 3.0, top, 1.2, '#7a7f88', wallB(0.8));
  } },
  // Plaster front with a stair up the side.
  { width: 6.6, build(b) {
    b.box(-DEEP, 0, 0, 5.5, -3.3, 1.9, wallA());
    b.box(0, 0.015, 0, 0.45, -3.3, 1.9, wallA(0.6), { same: true });
    b.box(-DEEP, -1.6, 0, 5.5, 1.9, 3.3, wallA(0.8));
    for (let i = 0; i < 9; i++) b.box(-1.55, -0.25, 0, 0.3 * (i + 1), 3.25 - 0.15 * i - 0.15, 3.25 - 0.15 * i, cloth('#8d8894'), { same: i > 0 });
    doorAt(b, 0.9, false);
    windowAt(b, 0, -1.4, 1.0, 1.8, 1.05, 1, 4);
    windowAt(b, 0, -2.0, 3.7, 1.2, 1.1, 1, 2);
    windowAt(b, 0, 0.4, 3.7, 1.5, 1.1, 1, 2);
    balcony(b, 2.8, 1.9, 3.3, 0, 4);
    gable(b, 0, -DEEP, -3.3, 3.3, 5.5, 1.5, '#8a3a26', wallA(0.8));
    awning(b, -1.4, 2.3, 2.6, '#c79a3a');
    pot(b, 0.25, -2.9, 1.5, 3);
  } },
];

/** A door on an upper floor. */
function doorAtHeight(b: Builder, y: number, u: number, open: boolean) {
  b.place([0, y - 0.06, 0], 0, () => doorAt(b, u, open));
}

/** What stands behind the first row: plain walls, a few windows, a roof. */
export const BEHIND: readonly ((b: Builder) => void)[] = [
  (b) => {
    b.box(-4, 4, 0, 9.2, -3.6, 3.6, wallA(0.9));
    for (let i = 0; i < 6; i++) flat(b, 4, -2.3 + (i % 3) * 2.3, 4.6 + (i > 2 ? 2.7 : 0), i % 4 !== 1);
    tin(b, 4.5, -4.3, -3.9, 3.9, 9.2, 10.2, '#8a3a26');
    tank(b, -1, 9.6, 1.5);
  },
  (b) => {
    b.box(-4, 4, 0, 11.4, -3, 3, wallB(0.9));
    for (let i = 0; i < 6; i++) flat(b, 4, -1.4 + (i % 2) * 2.8, 4.4 + (i >> 1) * 2.7, i % 3 !== 2);
    b.box(-4, 4, 11.4, 12.1, -3, 3, wallB(0.7));
    b.box(-3, 0.5, 11.4, 13.4, -2, 1, wallA(0.8));
    aerial(b, 2, 12, -1.5);
  },
  (b) => {
    b.box(-3.5, 3.5, 0, 7.4, -4, 4, wallB(0.9));
    for (let i = 0; i < 4; i++) flat(b, 3.5, -2.9 + i * 1.9, 5.2, i !== 2);
    gable(b, 3.5, -3.5, -4, 4, 7.4, 1.6, '#4a617c', wallB(0.75));
  },
];

const flat = (b: Builder, x: number, u: number, y: number, lit: boolean) =>
  b.quad([x + 0.02, y + 1.15, u - 0.6], [x + 0.02, y + 1.15, u + 0.6], [x + 0.02, y, u - 0.6], [x + 0.02, y, u + 0.6], lit ? shine('#ffac4c', 1.5) : gloom);

export const build = (draw: (b: Builder) => void) => {
  const b = new Builder();
  draw(b);
  return b.build();
};

/** Plants in tins on the sea wall. */
export const potted = () => build((b) => {
  for (let i = 0; i < 4; i++) pot(b, 0.03 * Math.sin(i * 4), -0.75 + i * 0.5, 1.15 + 0.35 * Math.sin(i * 2.7), i * 5 + 1);
});

/** Bamboo rack with the day's washing, drying in the wind off the water. */
export const rack = () => build((b) => {
  for (const u of [-1.6, 1.6]) for (const s of [-1, 1]) b.add(tube([[s * 0.35, -0.2, u], [-s * 0.06, 1.75, u]], 0.025, 1, 5), cloth('#8a6d4c'));
  washing(b, [0, 1.62, -1.6], [0, 1.62, 1.6], 5, 4);
});

/** Electric post on the side of the houses, its lamp reaching over the street. The foot stands at x = 0. */
export const post = () => build((b) => {
  b.add(tube([[0, 0, 0], [0, 4.5, 0], [0.03, 8.4, 0]], [0.13, 0.11, 0.085], 3, 8), cloth('#77727e'));
  b.box(-0.8, 0.85, 7.5, 7.62, -0.05, 0.05, wood);
  b.box(-0.55, 0.6, 6.8, 6.9, -0.05, 0.05, wood);
  b.add(loft([{ at: [0.3, 6.0, 0], w: 0.17, h: 0.17 }, { at: [0.3, 6.6, 0], w: 0.17, h: 0.17 }], 1, 9, UP), cloth('#4a4852'));
  b.add(tube([[0.05, 5.0, 0], [0.5, 5.55, 0], [1.15, 5.6, 0]], 0.028, 6, 5), iron);
  b.add(loft([{ at: [1.0, 5.6, 0], w: 0.07, h: 0.04 }, { at: [1.3, 5.58, 0], w: 0.14, h: 0.06, n: 3 }, { at: [1.6, 5.55, 0], w: 0.10, h: 0.04, n: 3 }], 4, 9), iron);
  b.quad([1.05, 5.52, -0.12], [1.58, 5.50, -0.10], [1.05, 5.52, 0.12], [1.58, 5.50, 0.10], shine('#ffb347', 9));
  // A coil of spare cable.
  b.add(surface((a, t) => [-0.12 + Math.cos(a * 6.2832) * 0.02, 5.9 + Math.sin(t * 6.2832) * (0.24 + Math.sin(a * 6.2832) * 0.03), Math.cos(t * 6.2832) * (0.24 + Math.sin(a * 6.2832) * 0.03)], 3, 12), iron);
});
