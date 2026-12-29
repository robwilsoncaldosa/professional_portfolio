import { Builder, Kind, curve, loft, sheet, surface, tube, type P3, type Surface } from './mesh';

/** Models that stand along the road. Same units and axes as the bike. */

const concrete: Surface = { color: '#7d7a90', kind: Kind.cloth, gloss: 0 };
const galvanised: Surface = { color: '#83869a', kind: Kind.cloth, gloss: 0.4 };

export function lampPost() {
  const b = new Builder();
  b.add(tube([[5.35, 0.2, 0], [5.35, 4, 0], [5.33, 7.4, 0], [5.05, 8.55, 0], [4.35, 8.92, 0], [3.25, 9.0, 0]], [0.105, 0.085, 0.062, 0.055, 0.05, 0.045], 24, 8), galvanised, { closed: true });
  b.add(loft([{ at: [5.35, 0.25, 0], w: 0.16, h: 0.16, n: 4 }, { at: [5.35, 0.75, 0], w: 0.13, h: 0.13, n: 4 }], 2, 12, [0, 0, 1]), galvanised);
  b.add(loft([{ at: [3.45, 9.01, 0], w: 0.07, h: 0.03 }, { at: [3.1, 9.0, 0], w: 0.15, h: 0.05, n: 3 }, { at: [2.6, 8.98, 0], w: 0.13, h: 0.035, n: 3 }], 6, 12), galvanised);
  b.add(sheet([[[2.62, 8.94, -0.10], [3.12, 8.945, -0.12]], [[2.62, 8.94, 0.10], [3.12, 8.945, 0.12]]], 1, 1), { color: '#ffc885', kind: Kind.glow, level: 7 });
  return b.build();
}

export function railPost() {
  const b = new Builder();
  b.add(loft([
    { at: [0.02, 0.34, 0], w: 0.055, h: 0.075, n: 4 }, { at: [0.02, 0.60, 0], w: 0.045, h: 0.065, n: 4 },
    { at: [-0.03, 0.92, 0], w: 0.035, h: 0.055, n: 4 }, { at: [-0.035, 0.96, 0], w: 0.005, h: 0.01, n: 4 },
  ], 6, 10, [0, 0, 1]), galvanised);
  return b.build();
}

/** Inclined pylon: two legs lean together into one mast, with the small cross Cebu's bridge carries. */
export function pylon() {
  const b = new Builder();
  b.add(loft([
    { at: [9.4, -32, 0], w: 1.9, h: 2.2, n: 5 }, { at: [7.2, -1, 0], w: 1.15, h: 1.5, n: 5 }, { at: [6.3, 12, 0], w: 0.95, h: 1.3, n: 5 },
    { at: [3.6, 28, 0], w: 0.9, h: 1.25, n: 5 }, { at: [0.75, 41, 0], w: 0.95, h: 1.25, n: 5 },
  ], 14, 16, [0, 0, 1]), concrete, { mirror: true });
  b.add(loft([{ at: [0, 39, 0], w: 1.5, h: 1.3, n: 5 }, { at: [0, 44, 0], w: 1.15, h: 1.25, n: 5 }, { at: [0, 63, 0], w: 0.8, h: 1.0, n: 5 }, { at: [0, 63.4, 0], w: 0.3, h: 0.4, n: 5 }], 10, 16, [0, 0, 1]), concrete);
  b.add(loft([{ at: [-7.4, -2.4, 0], w: 1.0, h: 1.0, n: 5 }, { at: [7.4, -2.4, 0], w: 1.0, h: 1.0, n: 5 }], 2, 12), concrete);
  b.add(loft([{ at: [0, 63, 0], w: 0.18, h: 0.18, n: 5 }, { at: [0, 68.5, 0], w: 0.18, h: 0.18, n: 5 }], 1, 8, [0, 0, 1]), { color: '#ffe2b0', kind: Kind.glow, level: 1.9 });
  b.add(loft([{ at: [-1.35, 66.7, 0], w: 0.18, h: 0.18, n: 5 }, { at: [1.35, 66.7, 0], w: 0.18, h: 0.18, n: 5 }], 1, 8), { color: '#ffe2b0', kind: Kind.glow, level: 1.9 });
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
export function bangka() {
  const b = new Builder();
  b.add(sheet([-1, -0.55, 0, 0.55, 1].map((side) => [-3.9, -2.4, 0, 2.4, 3.9].map((u): P3 => {
    const w = 0.42 * (1 - (Math.abs(u) / 4.05) ** 2.6);
    const keel = -0.12 + 0.75 * (Math.abs(u) / 3.9) ** 3;
    const gunwale = 0.42 + 0.62 * (Math.abs(u) / 3.9) ** 2.4;
    return [side * w, keel + (gunwale - keel) * Math.abs(side) ** 1.6, u];
  })), 10, 24), { color: '#e4ded4', kind: Kind.cloth, gloss: 0.4 });
  b.add(tube([[0.40, 0.42, -2.2], [0.44, 0.40, 0], [0.40, 0.42, 2.2]], 0.045, 10, 6), { color: '#c8452f', kind: Kind.cloth }, { mirror: true });
  for (const u of [-1.5, 1.4]) {
    b.add(tube([[-2.5, 0.02, u], [-1.4, 0.62, u], [0, 0.72, u], [1.4, 0.62, u], [2.5, 0.02, u]], 0.04, 16, 5), { color: '#6b5a52', kind: Kind.cloth });
  }
  b.add(tube([[2.5, 0.02, -2.9], [2.5, 0.0, 0], [2.5, 0.10, 2.9]], 0.06, 8, 6), { color: '#b9ad98', kind: Kind.cloth }, { mirror: true });
  b.add(tube([[0, 0.35, -0.5], [0, 2.05, -0.5]], 0.03, 1, 5), { color: '#6b5a52', kind: Kind.cloth });
  b.add(loft([{ at: [0, 1.72, -0.5], w: 0.05, h: 0.05 }, { at: [0, 1.84, -0.5], w: 0.12, h: 0.12 }, { at: [0, 1.98, -0.5], w: 0.05, h: 0.05 }], 6, 10, [0, 0, 1]), { color: '#ffb861', kind: Kind.glow, level: 9 });
  // One person sitting aft.
  b.add(loft([{ at: [0, 0.35, -1.3], w: 0.20, h: 0.18 }, { at: [0, 0.72, -1.27], w: 0.22, h: 0.16 }, { at: [0, 0.98, -1.22], w: 0.12, h: 0.10 }, { at: [0, 1.04, -1.20], w: 0.06, h: 0.06 }], 8, 10, [0, 0, 1]), { color: '#33304a', kind: Kind.cloth });
  b.add(surface((a, t) => [Math.sin(t * 6.2832) * Math.sin(a * Math.PI) * 0.105, 1.17 + Math.cos(a * Math.PI) * 0.125, -1.18 + Math.cos(t * 6.2832) * Math.sin(a * Math.PI) * 0.11], 6, 10), { color: '#2a2230', kind: Kind.cloth });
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

/** Lean-to garage the bike starts in. Door opening at u = 0, room behind it. */
export function garage() {
  const b = new Builder();
  const wall: Surface = { color: '#6b6276', kind: Kind.cloth, gloss: 0 };
  const flat = (a: P3, c: P3, d: P3, e: P3, look: Surface) => b.add(sheet([[a, c], [d, e]], 1, 1), look);
  const W = 3.3;
  const H = 3.0;
  const D = -7.2;
  flat([-W, 0, D], [-W, 0, 0], [-W, H, D], [-W, H, 0], wall);
  flat([W, 0, D], [W, 0, 0], [W, H, D], [W, H, 0], wall);
  flat([-W, 0, D], [W, 0, D], [-W, H, D], [W, H, D], { ...wall, color: '#5a5266' });
  flat([-W, H, D], [W, H, D], [-W, H, 0], [W, H, 0], { ...wall, color: '#4b4558' });
  // Street side.
  for (const s of [-1, 1]) flat([s * W, 0, 0.02], [s * 9, 0, 0.02], [s * W, 5.2, 0.02], [s * 9, 5.2, 0.02], wall);
  flat([-W, 2.75, 0.02], [W, 2.75, 0.02], [-W, 5.2, 0.02], [W, 5.2, 0.02], wall);
  // Roof beams.
  for (let i = 0; i < 4; i++) b.add(loft([{ at: [-W, 2.9, -1.2 - i * 1.7], w: 0.07, h: 0.12, n: 6 }, { at: [W, 2.9, -1.2 - i * 1.7], w: 0.07, h: 0.12, n: 6 }], 1, 8), { color: '#4a3f4a', kind: Kind.cloth });
  // Shelf with boxes and tins, a spare tyre, a stool.
  const block = (x: number, y: number, u: number, w: number, h: number, d: number, color: string) =>
    b.add(loft([{ at: [x, y, u], w, h: d, n: 9 }, { at: [x, y + h, u], w, h: d, n: 9 }, { at: [x, y + h + 0.002, u], w: 0.001, h: 0.001, n: 9 }], 2, 16, [0, 0, 1]), { color, kind: Kind.cloth, gloss: 0.2 });
  for (const y of [0.55, 1.15, 1.75]) block(1.75, y, -6.75, 1.25, 0.05, 0.26, '#574a4c');
  for (const x of [0.56, 2.94]) block(x, 0, -6.75, 0.035, 2.2, 0.24, '#3d3843');
  [[0.95, 0.60, 0.26, 0.34, '#7a5b43'], [1.6, 0.60, 0.20, 0.24, '#46505f'], [2.35, 0.60, 0.32, 0.30, '#6b4a3d'], [0.85, 1.20, 0.13, 0.24, '#8a3a33'], [1.2, 1.20, 0.11, 0.19, '#3d6a70'], [1.9, 1.20, 0.30, 0.32, '#7a5b43'], [2.6, 1.20, 0.16, 0.22, '#58506b'], [1.1, 1.80, 0.28, 0.22, '#46505f'], [2.2, 1.80, 0.36, 0.26, '#6b5a43']].forEach(([x, y, w, h, c]) =>
    block(x as number, y as number, -6.75, w as number, h as number, 0.2, c as string));
  for (let i = 0; i < 3; i++) {
    b.add(surface((a, t) => {
      const p = a * Math.PI * 2;
      const q = t * Math.PI * 2;
      return [-2.55 + Math.cos(q) * (0.235 + Math.cos(p) * 0.075), 0.09 + i * 0.155 + Math.sin(p) * 0.075, -6.2 + Math.sin(q) * (0.235 + Math.cos(p) * 0.075)];
    }, 10, 26), { color: '#2a2832', kind: Kind.cloth, gloss: 0.4 });
  }
  // Pegboard of tools on the left wall and a high window letting in blue.
  flat([-1.9, 1.15, -7.14], [-0.35, 1.15, -7.14], [-1.9, 2.1, -7.14], [-0.35, 2.1, -7.14], { color: '#7a6a5c', kind: Kind.cloth });
  for (let i = 0; i < 6; i++) b.add(tube([[-1.7 + i * 0.23, 1.95, -7.10], [-1.7 + i * 0.23, 1.62 - 0.12 * Math.sin(i * 2.1), -7.10]], [0.028, 0.016 + 0.02 * (i % 2)], 3, 6), { color: '#3a3844', kind: Kind.cloth });
  return b.build();
}
