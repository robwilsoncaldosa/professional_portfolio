import { Builder, Kind, curve, loft, sheet, surface, tube, type P3, type Surface } from './mesh';

/** Models that stand along the road. Same units and axes as the bike. */

const UP: P3 = [0, 0, 1];
const concrete: Surface = { color: '#7d7a90', kind: Kind.cloth, gloss: 0 };
const galvanised: Surface = { color: '#83869a', kind: Kind.cloth, gloss: 0.4 };
const bamboo: Surface = { color: '#8a6d4c', kind: Kind.cloth, gloss: 0.1 };
const nipa: Surface = { color: '#6a5238', kind: Kind.cloth, gloss: 0 };

/** A neighbour, drawn as simply as a figure in a background painting. Feet (or seat) at the origin's height. */
export function person(b: Builder, at: P3, yaw: number, pose: 'sit' | 'stand' | 'lean', shirt: string, trousers: string, scale = 1) {
  const skin: Surface = { color: '#8a5a3e', kind: Kind.cloth, gloss: 0.1 };
  const top: Surface = { color: shirt, kind: Kind.cloth, gloss: 0.1 };
  const legs: Surface = { color: trousers, kind: Kind.cloth, gloss: 0.1 };
  b.place(at, yaw, () => {
    const hip = pose === 'sit' ? 0.48 : 0.84;
    if (pose === 'sit') {
      b.add(tube([[0.09, hip, -0.04], [0.10, hip + 0.03, 0.22], [0.11, hip - 0.02, 0.40], [0.11, 0.22, 0.42], [0.11, 0.05, 0.40]], [0.085, 0.08, 0.066, 0.05, 0.042], 10, 7), legs, { mirror: true });
      b.add(tube([[0.11, 0.04, 0.38], [0.12, 0.035, 0.52]], [0.036, 0.028], 2, 6), skin, { mirror: true });
    } else {
      b.add(tube([[0.08, hip, 0], [0.095, 0.44, 0.02], [0.09, 0.08, -0.01]], [0.09, 0.066, 0.048], 6, 7), legs, { mirror: true });
      b.add(tube([[0.09, 0.05, -0.03], [0.10, 0.04, 0.14]], [0.040, 0.030], 2, 6), skin, { mirror: true });
    }
    const f = pose === 'lean' ? 0.10 : 0.02;
    b.add(loft([
      { at: [0, hip - 0.05, 0], w: 0.150, h: 0.110 }, { at: [0, hip + 0.16, f * 0.4], w: 0.150, h: 0.115 }, { at: [0, hip + 0.36, f * 0.8], w: 0.178, h: 0.110 },
      { at: [0, hip + 0.47, f], w: 0.140, h: 0.085 }, { at: [0, hip + 0.53, f], w: 0.055, h: 0.052 },
    ], 8, 10, UP), top);
    const hand: P3 = pose === 'sit' ? [0.13, hip + 0.06, 0.30] : pose === 'lean' ? [0.12, hip + 0.20, 0.36] : [0.23, hip - 0.06, 0.06];
    b.add(tube([[0.165, hip + 0.45, f], [0.225, hip + 0.22, f * 0.6 + 0.02]], [0.056, 0.048], 3, 7), top, { mirror: true });
    b.add(tube([[0.222, hip + 0.24, f * 0.6 + 0.02], [(0.225 + hand[0]) / 2 + 0.02, (hip + 0.22 + hand[1]) / 2 - 0.02, (f * 0.6 + hand[2]) / 2], hand], [0.036, 0.032, 0.028], 5, 6), skin, { mirror: true });
    b.add(tube([[0, hip + 0.50, f], [0, hip + 0.60, f + 0.01]], 0.045, 2, 7), skin);
    const head = (r: number, y: number, u: number, look: Surface, to = 1) =>
      b.add(surface((a, t) => {
        const q = t * Math.PI * 2;
        // Hair is cut short over the brow and longer at the neck.
        const p = (to < 1 ? (to - 0.13 * Math.cos(q)) * a : a) * Math.PI;
        return [Math.sin(q) * Math.sin(p) * r * 0.86, y + Math.cos(p) * r * 1.12, u + Math.cos(q) * Math.sin(p) * r];
      }, 7, 12), look);
    head(0.105, hip + 0.70, f + 0.02, skin);
    head(0.116, hip + 0.715, f + 0.004, { color: '#1a161c', kind: Kind.cloth, gloss: 0.2 }, 0.52);
  }, scale);
}

/** Curved street lamp for the coast road; the post stands at x = 0 and leans over the lanes toward -x. */
export function lampPost() {
  const b = new Builder();
  b.add(tube([[0, 0, 0], [0, 4, 0], [-0.02, 7.4, 0], [-0.30, 8.55, 0], [-1.0, 8.92, 0], [-2.1, 9.0, 0]], [0.105, 0.085, 0.062, 0.055, 0.05, 0.045], 22, 8), galvanised, { closed: true });
  b.add(loft([{ at: [0, 0.05, 0], w: 0.17, h: 0.17, n: 4 }, { at: [0, 0.55, 0], w: 0.13, h: 0.13, n: 4 }], 2, 12, UP), galvanised);
  b.add(loft([{ at: [-1.9, 9.01, 0], w: 0.07, h: 0.03 }, { at: [-2.25, 9.0, 0], w: 0.15, h: 0.05, n: 3 }, { at: [-2.75, 8.98, 0], w: 0.13, h: 0.035, n: 3 }], 6, 12), galvanised);
  b.quad([-2.73, 8.94, -0.10], [-2.23, 8.945, -0.12], [-2.73, 8.94, 0.10], [-2.23, 8.945, 0.12], { color: '#ffc885', kind: Kind.glow, level: 7 });
  return b.build();
}

/** The long bridge out to Cordova: two leaning-leg towers and a deck, in half-size metres. y = 0 is the deck. */
export const SPAN = 100;
export function bridge() {
  const b = new Builder();
  const lamp: Surface = { color: '#ffe2b0', kind: Kind.glow, level: 1.7 };
  for (const x of [-SPAN, SPAN]) b.place([x, 0, 0], Math.PI / 2, () => {
    b.add(loft([
      { at: [10.4, -30, 0], w: 2.2, h: 2.6, n: 5 }, { at: [8.0, -1, 0], w: 1.4, h: 1.9, n: 5 }, { at: [6.9, 12, 0], w: 1.2, h: 1.7, n: 5 },
      { at: [3.9, 28, 0], w: 1.1, h: 1.6, n: 5 }, { at: [0.8, 41, 0], w: 1.1, h: 1.5, n: 5 },
    ], 12, 12, UP), concrete, { mirror: true });
    b.add(loft([{ at: [0, 39, 0], w: 1.7, h: 1.6, n: 5 }, { at: [0, 44, 0], w: 1.35, h: 1.5, n: 5 }, { at: [0, 63, 0], w: 0.95, h: 1.2, n: 5 }, { at: [0, 63.4, 0], w: 0.3, h: 0.4, n: 5 }], 8, 12, UP), concrete);
    b.box(-0.24, 0.24, 63, 70, -0.24, 0.24, lamp);
    b.box(-1.9, 1.9, 67.0, 67.5, -0.24, 0.24, lamp);
  });
  b.box(-330, 330, -1.8, -0.2, -5.2, 5.2, concrete);
  // The approach comes down to the land on the Cebu side.
  b.add(loft([[328, -1.0], [400, -3.4], [480, -10], [560, -19], [650, -29]].map(([x, y]) => ({ at: [x, y, 0] as P3, w: 5.2, h: 0.8, n: 6 })), 14, 12), concrete);
  for (const [x, y] of [[360, -2], [410, -4], [460, -8.4], [510, -13.4], [560, -19]]) b.box(x - 1.2, x + 1.2, -30, y - 0.6, -2.4, 2.4, concrete);
  for (let i = 0; i < 14; i++) if (Math.abs(i - 6.5) > 3.2) b.box(-306 + i * 47 - 1.2, -306 + i * 47 + 1.2, -30, -1.8, -2.4, 2.4, concrete);
  for (let i = 0; i < 44; i++) for (const u of [-5, 5]) b.box(-322 + i * 15 - 0.32, -322 + i * 15 + 0.32, 3.4, 3.95, u - 0.3, u + 0.3, { ...lamp, color: '#ffbe72', level: 3 });
  return b.build();
}

export function palm() {
  const b = new Builder();
  const trunk: P3[] = [[0, -2.5, 0], [0.25, 0.5, 0.05], [0.75, 3.2, 0.1], [0.95, 5.8, 0.1], [0.85, 7.6, 0]];
  b.add(tube(trunk, [0.24, 0.19, 0.15, 0.125, 0.12], 16, 8), { color: '#3a3040', kind: Kind.cloth, gloss: 0 });
  for (let i = 0; i < 13; i++) {
    const a = i * 2.399;
    const lift = 0.9 - (i / 13) * 1.5;
    const reach = 2.5 + 0.7 * Math.sin(i * 5.1);
    const spine = curve([0, 0.33, 0.66, 1].map((k) => [
      0.85 + Math.cos(a) * reach * k, 7.6 + lift * reach * k * 0.75 - k * k * reach * (0.75 + 0.2 * Math.sin(i * 3.3)), Math.sin(a) * reach * k,
    ]), 12);
    for (const side of [-1, 1]) {
      b.add(spine.map((p, k) => {
        const t = k / 12;
        const w = 0.62 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) ** 0.8 + 0.02;
        // Alternating reach leaves a feathered edge, like leaflets cut with one stroke.
        const cutEdge = k % 2 ? 1 : 0.42;
        return [p, [p[0] - Math.sin(a) * side * w * cutEdge + Math.cos(a) * 0.12, p[1] - w * 0.75 * cutEdge, p[2] + Math.cos(a) * side * w * cutEdge + Math.sin(a) * 0.12]];
      }), { color: i % 3 ? '#23402f' : '#2f5238', kind: Kind.cloth, gloss: 0.2, level: 1 });
    }
  }
  return b.build();
}

/** Double-outrigger fishing boat with its lantern lit. Sits on y = 0. */
/** `hull` and `trim` paint it; a lantern and someone aft only on boats that are out on the water. */
export function addBangka(b: Builder, hull: string, trim: string, out: boolean) {
  b.add(sheet([-1, -0.55, 0, 0.55, 1].map((side) => [-3.9, -2.4, 0, 2.4, 3.9].map((u): P3 => {
    const w = 0.42 * (1 - (Math.abs(u) / 4.05) ** 2.6);
    const keel = -0.12 + 0.75 * (Math.abs(u) / 3.9) ** 3;
    const gunwale = 0.42 + 0.62 * (Math.abs(u) / 3.9) ** 2.4;
    return [side * w, keel + (gunwale - keel) * Math.abs(side) ** 1.6, u];
  })), 10, 24), { color: hull, kind: Kind.cloth, gloss: 0.4 });
  b.add(tube([[0.40, 0.42, -2.2], [0.44, 0.40, 0], [0.40, 0.42, 2.2]], 0.045, 10, 6), { color: trim, kind: Kind.cloth }, { mirror: true });
  for (const u of [-1.5, 1.4]) {
    b.add(tube([[-2.5, 0.02, u], [-1.4, 0.62, u], [0, 0.72, u], [1.4, 0.62, u], [2.5, 0.02, u]], 0.04, 16, 5), { color: '#6b5a52', kind: Kind.cloth });
  }
  b.add(tube([[2.5, 0.02, -2.9], [2.5, 0.0, 0], [2.5, 0.10, 2.9]], 0.06, 8, 6), { color: '#b9ad98', kind: Kind.cloth }, { mirror: true });
  if (!out) return;
  b.add(tube([[0, 0.35, -0.5], [0, 2.05, -0.5]], 0.03, 1, 5), { color: '#6b5a52', kind: Kind.cloth });
  b.add(loft([{ at: [0, 1.72, -0.5], w: 0.05, h: 0.05 }, { at: [0, 1.84, -0.5], w: 0.12, h: 0.12 }, { at: [0, 1.98, -0.5], w: 0.05, h: 0.05 }], 6, 10, [0, 0, 1]), { color: '#ffb861', kind: Kind.glow, level: 9 });
  person(b, [0, -0.02, -1.35], 0, 'sit', '#4d5f86', '#2c2a38');
}

export function bangka() {
  const b = new Builder();
  addBangka(b, '#e4ded4', '#c8452f', true);
  return b.build();
}

/** Long-nosed jeepney, seen mostly from behind and beside. No lettering anywhere. */
export function jeepney() {
  const b = new Builder();
  const red: Surface = { color: '#b3262b', kind: Kind.paint, gloss: 0.9 };
  const cream: Surface = { color: '#e8d6a8', kind: Kind.paint, gloss: 0.7 };
  const teal: Surface = { color: '#1d7f8c', kind: Kind.paint, gloss: 0.9 };
  const chrome: Surface = { color: '#a4a9b8', kind: Kind.metal, gloss: 1 };
  const dark: Surface = { color: '#14131b', kind: Kind.cloth, gloss: 0.3 };
  const box = (x: number, w: number, y0: number, y1: number, u0: number, u1: number, look: Surface, n = 8, mirror = false) =>
    b.add(loft([
      { at: [x, (y0 + y1) / 2, u0], w: w * 0.97, h: ((y1 - y0) / 2) * 0.97, n }, { at: [x, (y0 + y1) / 2, u0 + 0.03], w, h: (y1 - y0) / 2, n },
      { at: [x, (y0 + y1) / 2, u1 - 0.03], w, h: (y1 - y0) / 2, n }, { at: [x, (y0 + y1) / 2, u1], w: w * 0.97, h: ((y1 - y0) / 2) * 0.97, n },
    ], 3, 28), look, { mirror });
  // Lower body in stacked bands of colour.
  box(0, 0.98, 0.52, 0.80, -3.0, 1.25, teal);
  box(0, 0.995, 0.80, 1.02, -3.0, 1.25, red);
  box(0, 0.985, 1.02, 1.30, -3.0, 1.25, cream);
  // Open side windows: a dark cabin behind chrome pillars, warm light inside.
  box(0, 0.90, 1.30, 1.98, -2.92, 1.15, { color: '#5a3518', kind: Kind.glow, level: 0.55 });
  for (let i = 0; i < 7; i++) box(0.955, 0.028, 1.28, 2.0, -2.92 + i * 0.655, -2.85 + i * 0.655, chrome, 6, true);
  // Passengers as simple shoulders and heads against the cabin light.
  for (let i = 0; i < 5; i++) {
    const u = -2.45 + i * 0.66;
    b.add(loft([{ at: [0.80, 1.28, u], w: 0.13, h: 0.2 }, { at: [0.79, 1.50, u], w: 0.12, h: 0.18 }, { at: [0.78, 1.60, u], w: 0.05, h: 0.07 }, { at: [0.78, 1.70, u], w: 0.09, h: 0.10 }, { at: [0.78, 1.82, u], w: 0.03, h: 0.04 }], 12, 10, [0, 0, 1]), dark, { mirror: true });
  }
  // Roof with a rounded edge, rack and light strips.
  const roof = (u: number, w: number, h: number) => ({ at: [0, 2.03 + h * 0.4, u] as P3, w, h, n: 3.2 });
  b.add(loft([roof(-3.16, 0.98, 0.07), roof(-3.08, 1.04, 0.11), roof(-2.2, 1.05, 0.125), roof(-1.2, 1.05, 0.13), roof(-0.2, 1.05, 0.13), roof(0.7, 1.05, 0.125), roof(1.5, 1.04, 0.11), roof(1.66, 0.98, 0.07)], 21, 28), red);
  b.add(tube([[0.92, 2.36, -2.8], [0.94, 2.38, -0.8], [0.92, 2.36, 1.0]], 0.022, 8, 6), chrome, { mirror: true });
  for (let i = 0; i < 5; i++) b.add(tube([[0.92, 2.18, -2.7 + i * 0.9], [0.92, 2.37, -2.7 + i * 0.9]], 0.018, 1, 5), chrome, { mirror: true });
  const bulbs = ['#ff3b30', '#ffc02e', '#2fe0a0', '#38a8ff', '#ff4fa0'];
  for (let i = 0; i < 16; i++) {
    b.add(tube([[1.052, 2.02, -2.95 + i * 0.285], [1.052, 2.02, -2.83 + i * 0.285]], 0.022, 1, 6), { color: bulbs[i % 5], kind: Kind.glow, level: 4.2 }, { mirror: true });
  }
  for (let i = 0; i < 8; i++) {
    b.add(tube([[-0.84 + i * 0.24, 2.03, -3.135], [-0.74 + i * 0.24, 2.03, -3.135]], 0.024, 1, 6), { color: bulbs[(i + 2) % 5], kind: Kind.glow, level: 4.2 });
  }
  // Rear: open doorway, step, tail lamps, mud flaps.
  box(0, 0.40, 0.62, 1.96, -3.035, -2.99, { color: '#8a5426', kind: Kind.glow, level: 0.5 }, 6);
  box(0.44, 0.030, 0.55, 2.0, -3.07, -3.0, chrome, 6, true);
  box(0, 0.42, 0.42, 0.50, -3.35, -2.95, chrome, 6);
  b.add(surface((a, t) => [0.74 + Math.cos(t * 6.2832) * 0.085 * a, 0.92 + Math.sin(t * 6.2832) * 0.085 * a, -3.04 - 0.02 * (1 - a)], 2, 16), { color: '#ff1d14', kind: Kind.glow, level: 4.5 }, { mirror: true });
  b.add(surface((a, t) => [0.74 + Math.cos(t * 6.2832) * 0.055 * a, 1.13 + Math.sin(t * 6.2832) * 0.055 * a, -3.04 - 0.02 * (1 - a)], 2, 14), { color: '#ff8a1c', kind: Kind.glow, level: 2.6 }, { mirror: true });
  // Nose: hood, grille, fenders, round lamps.
  b.add(loft([{ at: [0, 0.98, 1.2], w: 0.72, h: 0.36, n: 4 }, { at: [0, 0.95, 2.1], w: 0.66, h: 0.34, n: 4 }, { at: [0, 0.93, 2.45], w: 0.60, h: 0.31, n: 4 }], 8, 24), chrome);
  b.add(loft([{ at: [0.80, 0.70, 1.2], w: 0.20, h: 0.10 }, { at: [0.82, 0.92, 1.75], w: 0.20, h: 0.10 }, { at: [0.82, 0.78, 2.3], w: 0.19, h: 0.09 }], 10, 14), red, { mirror: true });
  box(0, 0.92, 0.42, 0.56, 2.42, 2.56, chrome, 5);
  b.add(surface((a, t) => [0.66 + Math.cos(t * 6.2832) * 0.11 * a, 0.86 + Math.sin(t * 6.2832) * 0.11 * a, 2.48 + 0.04 * (1 - a * a)], 3, 16), { color: '#fff0cf', kind: Kind.glow, level: 5 }, { mirror: true });
  // Windscreen.
  box(0, 0.86, 1.34, 1.94, 1.18, 1.24, { color: '#2a2436', kind: Kind.glass, gloss: 0.8 }, 6);
  // Wheels.
  for (const u of [-2.0, 1.75]) {
    b.add(loft([{ at: [0.66, 0.36, u], w: 0.33, h: 0.33 }, { at: [0.70, 0.36, u], w: 0.36, h: 0.36 }, { at: [0.88, 0.36, u], w: 0.36, h: 0.36 }, { at: [0.92, 0.36, u], w: 0.32, h: 0.32 }, { at: [0.925, 0.36, u], w: 0.01, h: 0.01 }], 8, 22), dark, { mirror: true });
    b.add(loft([{ at: [0.925, 0.36, u], w: 0.19, h: 0.19 }, { at: [0.95, 0.36, u], w: 0.10, h: 0.10 }, { at: [0.955, 0.36, u], w: 0.005, h: 0.005 }], 4, 16), chrome, { mirror: true });
  }
  return b.build();
}

/** A small car coming the other way, nose toward +u. */
export function car() {
  const b = new Builder();
  const body: Surface = { color: '#5d6275', kind: Kind.paint, gloss: 0.45 };
  const dark: Surface = { color: '#17161e', kind: Kind.glass, gloss: 0.7 };
  const section = (u: number, y: number, h: number, w: number, n = 4) => ({ at: [0, y, u] as P3, w, h, n });
  b.add(loft([section(-2.05, 0.68, 0.18, 0.74), section(-1.95, 0.62, 0.34, 0.84), section(-1.0, 0.59, 0.40, 0.88), section(0.4, 0.58, 0.39, 0.88), section(1.5, 0.54, 0.33, 0.85), section(1.98, 0.55, 0.20, 0.78), section(2.06, 0.54, 0.12, 0.70)], 20, 24), body);
  b.add(loft([section(-1.85, 1.0, 0.12, 0.66), section(-1.30, 1.20, 0.30, 0.68), section(-0.4, 1.24, 0.32, 0.70), section(0.35, 1.16, 0.26, 0.70), section(1.05, 0.94, 0.08, 0.72)], 16, 22), dark);
  b.add(sheet([[[-0.60, 1.50, -1.35], [0, 1.545, -1.35], [0.60, 1.50, -1.35]], [[-0.62, 1.54, -0.5], [0, 1.585, -0.5], [0.62, 1.54, -0.5]], [[-0.60, 1.44, 0.18], [0, 1.48, 0.18], [0.60, 1.44, 0.18]]], 6, 6), body, { lip: 0.03 });
  // A dark arch in the bodywork, and the wheel set just inside its edge.
  for (const u of [-1.3, 1.3]) b.add(loft([{ at: [0.60, 0.36, u], w: 0.38, h: 0.38 }, { at: [0.885, 0.36, u], w: 0.38, h: 0.38 }, { at: [0.886, 0.36, u], w: 0.01, h: 0.01 }], 4, 22, UP), { ...dark, kind: Kind.cloth, gloss: 0 }, { mirror: true });
  for (const u of [-1.3, 1.3]) b.add(loft([{ at: [0.70, 0.32, u], w: 0.30, h: 0.30 }, { at: [0.74, 0.32, u], w: 0.32, h: 0.32 }, { at: [0.885, 0.32, u], w: 0.31, h: 0.31 }, { at: [0.90, 0.32, u], w: 0.17, h: 0.17 }, { at: [0.90, 0.32, u], w: 0.01, h: 0.01 }], 8, 18), { color: '#15141a', kind: Kind.cloth, gloss: 0.4 }, { mirror: true });
  b.add(loft([{ at: [0.40, 0.66, 2.02], w: 0.04, h: 0.05 }, { at: [0.55, 0.67, 2.03], w: 0.06, h: 0.075 }, { at: [0.72, 0.69, 1.96], w: 0.04, h: 0.05 }], 6, 10), { color: '#fff3d8', kind: Kind.glow, level: 9 }, { mirror: true });
  b.add(loft([{ at: [0.46, 0.80, -2.04], w: 0.03, h: 0.05 }, { at: [0.72, 0.80, -1.98], w: 0.03, h: 0.05 }], 2, 8), { color: '#ff2a1c', kind: Kind.glow, level: 4 }, { mirror: true });
  return b.build();
}

/** Someone fishing from the sea wall, legs over the edge, looking out toward -x. */
export function fisher() {
  const b = new Builder();
  person(b, [0, 0.02, 0], -Math.PI / 2, 'sit', '#a8473a', '#2f3550');
  b.add(tube([[-0.30, 0.56, 0.05], [-1.7, 1.55, 0.18], [-3.1, 2.15, 0.30]], [0.016, 0.010, 0.005], 12, 5), bamboo);
  b.add(tube([[-3.1, 2.15, 0.30], [-3.5, 0.6, 0.34], [-3.7, -1.9, 0.36]], 0.004, 8, 4), { color: '#c9cbe0', kind: Kind.cloth });
  b.add(loft([{ at: [0.12, 0.46, 0.75], w: 0.12, h: 0.12 }, { at: [0.12, 0.72, 0.75], w: 0.15, h: 0.15 }, { at: [0.12, 0.70, 0.75], w: 0.01, h: 0.01 }], 6, 12, UP), { color: '#3a6fb0', kind: Kind.cloth, gloss: 0.4 });
  return b.build();
}

/** A row of houses on stilts over the water, joined by a bamboo walkway. Water at y = 0; doors face +x. */
export function stiltHouses() {
  const b = new Builder();
  const dark: Surface = { color: '#2b232b', kind: Kind.cloth, gloss: 0 };
  const plans: [number, number, number, number, string, string][] = [
    [0, -15, 4.6, 2.3, '#6d8f8a', '#8f4334'], [-2.2, -8.4, 4.0, 2.2, '#8c6b4f', '#6d747f'], [0.6, -1.6, 5.0, 2.4, '#b89a72', '#3f6a8c'], [-1.4, 5.6, 4.2, 2.2, '#7b6c84', '#93503a'], [0.2, 12.6, 4.8, 2.5, '#87986e', '#767a86'],
  ];
  plans.forEach(([x, u, w, h, wall, roof], i) => {
    const y = 1.55;
    const d = 3.8;
    const look: Surface = { color: wall, kind: Kind.cloth, gloss: 0 };
    b.box(x - d, x, y, y + h, u, u + w, look);
    for (let k = 1; k < 7; k++) b.box(x - 0.01, x + 0.02, y + (h / 7) * k - 0.02, y + (h / 7) * k + 0.015, u, u + w, { ...look, level: 0.6 }, { same: true });
    const tin: Surface = { color: roof, kind: Kind.cloth, gloss: 0.3 };
    const ridge = y + h + 0.95;
    b.quad([x - d / 2, ridge, u - 0.35], [x - d / 2, ridge, u + w + 0.35], [x + 0.75, y + h - 0.08, u - 0.35], [x + 0.75, y + h - 0.08, u + w + 0.35], tin);
    b.quad([x - d / 2, ridge, u - 0.35], [x - d / 2, ridge, u + w + 0.35], [x - d - 0.5, y + h - 0.08, u - 0.35], [x - d - 0.5, y + h - 0.08, u + w + 0.35], tin, { same: true });
    for (const e of [u, u + w]) b.add([[[x - d, y + h, e], [x, y + h, e]], [[x - d / 2, ridge - 0.02, e], [x - d / 2, ridge - 0.02, e]]], { ...look, level: 0.8 });
    // Window and door glow over the water.
    b.box(x, x + 0.03, y + 0.95, y + 1.65, u + 0.6, u + 1.5, { color: i % 2 ? '#ffb45a' : '#ffd08a', kind: Kind.glow, level: 1.7 });
    b.box(x, x + 0.03, y + 0.05, y + 1.85, u + w - 1.5, u + w - 0.7, i === 2 || i === 4 ? { color: '#ffa950', kind: Kind.glow, level: 1.2 } : dark);
    for (const px of [x - d + 0.2, x - d / 2, x - 0.15, x + 1.0]) for (const pu of [u + 0.15, u + w / 2, u + w - 0.15]) b.add(tube([[px, y + 0.1, pu], [px + 0.05, -0.6, pu + 0.04]], 0.075, 1, 5), dark);
    b.box(x, x + 1.35, y - 0.10, y, u - 0.3, u + w + 0.3, bamboo);
  });
  b.box(0.6, 1.8, 1.42, 1.52, -16, 18, bamboo);
  for (let i = 0; i < 14; i++) b.add(tube([[1.7, 2.25, -16 + i * 2.6], [1.72, -0.6, -16 + i * 2.6]], 0.05, 1, 5), dark);
  b.add(tube([[1.7, 2.2, -16], [1.7, 2.22, 0], [1.7, 2.2, 17.8]], 0.035, 6, 5), bamboo);
  // Washing on the rail.
  ['#d8d2de', '#b8503e', '#3e6f9c', '#d9b35a'].forEach((c, i) => b.quad([1.75, 2.2, -4 + i * 0.95], [1.75, 2.2, -3.3 + i * 0.95], [1.75, 1.55, -4 + i * 0.95], [1.75, 1.6, -3.3 + i * 0.95], { color: c, kind: Kind.cloth }));
  person(b, [1.1, 1.52, 9.4], Math.PI / 2, 'stand', '#c9b46a', '#39415c');
  b.place([4.6, 0.05, -6], 0.35, () => addBangka(b, '#3f7f9c', '#e9e2d0', false), 0.8);
  b.place([4.2, 0.05, 6.5], -0.2, () => addBangka(b, '#d9d2c6', '#3c8a5a', false), 0.8);
  return b.build();
}

/** Seafood place on the beach: nipa roof on posts, a grill, two tables. Open side toward +x (the road), 13 m long. */
export function stall() {
  const b = new Builder();
  const lampLook: Surface = { color: '#ffd293', kind: Kind.glow, level: 7 };
  for (const x of [-4.4, -0.2]) for (const u of [-4.2, 0, 4.2]) b.add(tube([[x, -1.2, u], [x, 2.55, u]], 0.075, 1, 7), bamboo);
  const layers = 5;
  for (const side of [1, -1]) for (let i = 0; i < layers; i++) {
    const a = i / layers;
    const c = (i + 1.25) / layers;
    const at = (k: number, u: number): P3 => [-2.3 + side * k * 3.05, 4.25 - k * 1.95 + (i % 2) * 0.012, u];
    const n = 22;
    b.add([0, 1].map((r) => Array.from({ length: n + 1 }, (_, j) => {
      const p = at(r ? c + (j % 2) * 0.035 : a, -5.1 + (10.2 * j) / n);
      return [p[0], p[1] + (r ? 0.03 : 0.05), p[2]];
    })), { ...nipa, color: i % 2 ? '#6a5238' : '#5a452f' });
  }
  // Counter with the day's catch on ice, menu board without writing.
  b.box(-3.9, -3.2, -0.2, 0.92, -3.9, 0.4, { color: '#8f5a3a', kind: Kind.cloth });
  b.box(-3.95, -3.1, 0.92, 0.99, -4.0, 0.5, { color: '#c9d4de', kind: Kind.cloth, gloss: 0.6 });
  for (let i = 0; i < 9; i++) b.add(loft([{ at: [-3.8, 1.03, -3.7 + i * 0.45], w: 0.01, h: 0.01 }, { at: [-3.6, 1.05, -3.7 + i * 0.45], w: 0.06, h: 0.045 }, { at: [-3.35, 1.03, -3.7 + i * 0.45], w: 0.02, h: 0.02 }, { at: [-3.26, 1.03, -3.7 + i * 0.45], w: 0.055, h: 0.01 }], 6, 7), { color: i % 3 ? '#8f9db4' : '#d4705a', kind: Kind.metal, gloss: 1 });
  b.box(-4.5, -4.44, 1.15, 2.15, -3.4, -0.8, { color: '#d9a55a', kind: Kind.glow, level: 0.7 });
  // Charcoal grill by the road.
  b.box(-1.0, -0.45, 0.55, 0.82, 2.6, 4.0, { color: '#26242c', kind: Kind.cloth });
  b.box(-0.96, -0.49, 0.80, 0.835, 2.66, 3.94, { color: '#ff5a1e', kind: Kind.glow, level: 3.2 });
  for (const u of [2.7, 3.9]) b.box(-0.98, -0.47, -0.2, 0.55, u - 0.03, u + 0.03, { color: '#26242c', kind: Kind.cloth });
  person(b, [-1.5, -0.12, 3.3], Math.PI / 2, 'lean', '#e6e0d6', '#33405e');
  person(b, [-4.15, -0.1, -2.2], Math.PI / 2, 'stand', '#c7574a', '#2d2b3a');
  for (const u of [-2.6, 1.0]) {
    b.box(-2.3, -1.5, 0.60, 0.66, u - 0.55, u + 0.55, bamboo);
    b.add(tube([[-1.9, -0.2, u], [-1.9, 0.6, u]], 0.05, 1, 6), bamboo);
    b.box(-2.95, -2.65, 0.32, 0.38, u - 0.6, u + 0.6, bamboo);
    b.box(-1.15, -0.85, 0.32, 0.38, u - 0.6, u + 0.6, bamboo);
  }
  person(b, [-2.8, -0.1, -2.7], Math.PI / 2, 'sit', '#5f86a8', '#2d2b3a');
  person(b, [-1.0, -0.1, -2.4], -Math.PI / 2, 'sit', '#d8c26a', '#39415c');
  person(b, [-2.8, -0.1, 1.2], Math.PI / 2, 'sit', '#8a5f9a', '#2d2b3a');
  for (const u of [-2.6, 1.6]) {
    b.add(tube([[-2.2, 3.4, u], [-2.2, 2.42, u]], 0.012, 1, 4), galvanised);
    b.add(loft([{ at: [-2.2, 2.44, u], w: 0.03, h: 0.03 }, { at: [-2.2, 2.34, u], w: 0.10, h: 0.10 }, { at: [-2.2, 2.24, u], w: 0.03, h: 0.03 }], 5, 9, UP), lampLook);
  }
  return b.build();
}

/** One span of string lights: a post at u = 0 and a sagging line of bulbs to the next one. */
export const BULB_SPAN = 11;
export function bulbs() {
  const b = new Builder();
  b.add(tube([[0, -0.6, 0], [0, 3.5, 0]], 0.05, 1, 6), bamboo);
  const at = (k: number): P3 => [0.04 * Math.sin(k * 9), 3.45 - 3.4 * k * (1 - k), k * BULB_SPAN];
  b.add(tube(Array.from({ length: 13 }, (_, i) => at(i / 12)), 0.010, 24, 4), { color: '#1c1a22', kind: Kind.cloth });
  for (let i = 0; i < 13; i++) {
    const [x, y, u] = at((i + 0.5) / 13);
    b.add(loft([{ at: [x, y - 0.02, u], w: 0.02, h: 0.02 }, { at: [x, y - 0.09, u], w: 0.052, h: 0.052 }, { at: [x, y - 0.16, u], w: 0.015, h: 0.015 }], 4, 7, UP), { color: '#ffc473', kind: Kind.glow, level: 7 });
  }
  return b.build();
}
