import { Builder, DYE, Kind, curve, loft, sheet, surface, tube, wheelLathe, type P3, type Surface } from './mesh';

/** People, boats and small traffic. Same units and axes as the bike. */

const UP: P3 = [0, 0, 1];
const bamboo: Surface = { color: '#8a6d4c', kind: Kind.cloth, gloss: 0.1 };

/** A neighbour, drawn as simply as a figure in a background painting. Feet (or seat) at the origin's height. */
export function person(b: Builder, at: P3, yaw: number, pose: 'sit' | 'stand' | 'lean', shirt: string, trousers: string, scale = 1, dyed = false) {
  const skin: Surface = { color: '#8a5a3e', kind: Kind.cloth, gloss: 0.1 };
  const top: Surface = { color: shirt, kind: Kind.cloth, gloss: 0.1, flap: dyed ? DYE.a : undefined };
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

/** How wide and how deep the hull is `u` metres from its middle, and where its edge runs. */
const LONG = 4.3;
const hullAt = (u: number) => {
  const k = Math.abs(u) / LONG;
  const bow = u > 0 ? k : k * 0.94;
  return { half: 0.46 * (1 - bow ** 2.8), keel: -0.16 + 0.98 * bow ** 3.4, edge: 0.44 + (u > 0 ? 0.80 : 0.52) * bow ** 2.6 };
};

/**
 * Double-outrigger fishing boat, waterline at y = 0. `hull` and `trim` paint
 * it. A narrow hull drawn up at both ends, three bent arms, and a bamboo float
 * on each side. `out` adds a lantern and someone aft.
 */
export function addBangka(b: Builder, hull: string, trim: string, out: boolean, dyed = false) {
  const paint: Surface = { color: hull, kind: Kind.cloth, gloss: 0.5, flap: dyed ? DYE.a : undefined };
  const second: Surface = { color: trim, kind: Kind.cloth, gloss: 0.4, flap: dyed ? DYE.b : undefined };
  const inner: Surface = { color: '#4a382e', kind: Kind.cloth };
  const stops = [-1, -0.86, -0.62, -0.3, 0, 0.3, 0.62, 0.86, 1].map((k) => k * LONG);
  const line = (side: number, k: number, out2 = 0) => stops.map((u): P3 => {
    const { half, keel, edge } = hullAt(u);
    return [side * (half * Math.sin(Math.min(1, k * 1.12) * Math.PI / 2) + out2), keel + (edge - keel) * k ** 1.5, u];
  });
  // Planks up to the painted band, the band, and the inside.
  b.add(sheet([line(-1, 0.80), line(-1, 0.45), line(1, 0), line(1, 0.45), line(1, 0.80)], 8, 20), paint);
  b.add(sheet([line(1, 0.80, 0.008), line(1, 1, 0.018)], 1, 20), second, { mirror: true });
  b.add(sheet([line(-1, 0.98, -0.02), line(-1, 0.55, -0.03), line(1, 0.55, -0.03), line(1, 0.98, -0.02)], 3, 14), inner);
  b.add(tube(line(1, 1.0, 0.02), 0.032, 20, 5), second, { mirror: true });
  // Stem and stern posts.
  b.add(tube([[0, hullAt(LONG).edge - 0.12, LONG - 0.12], [0, hullAt(LONG).edge + 0.24, LONG + 0.10]], [0.05, 0.03], 2, 6), second);
  b.add(tube([[0, hullAt(-LONG).edge - 0.10, -LONG + 0.10], [0, hullAt(-LONG).edge + 0.12, -LONG - 0.04]], [0.05, 0.03], 2, 6), second);
  for (const u of [-2.5, -0.4, 1.2, 2.7]) b.box(-hullAt(u).half * 0.92, hullAt(u).half * 0.92, 0.34, 0.38, u - 0.14, u + 0.14, bamboo);
  // Arms lashed over the hull, bending down to the floats.
  const pole: Surface = { color: '#d8cdb4', kind: Kind.cloth, gloss: 0.1 };
  for (const u of [-2.1, 0.2, 2.1]) {
    b.add(tube([[-2.72, 0.02, u], [-2.62, 0.26, u], [-2.3, 0.44, u], [-1.2, 0.54, u], [0, 0.57, u], [1.2, 0.54, u], [2.3, 0.44, u], [2.62, 0.26, u], [2.72, 0.02, u]], 0.04, 16, 5), pole);
    for (const s of [-1, 1]) b.box(s * 2.72 - 0.07, s * 2.72 + 0.07, -0.02, 0.12, u - 0.08, u + 0.08, inner, { same: s > 0 });
  }
  b.add(tube([[2.72, 0.03, -3.3], [2.72, 0.0, 0], [2.72, 0.06, 2.6], [2.66, 0.24, 3.7]], [0.05, 0.062, 0.055, 0.03], 9, 6), pole, { mirror: true });
  b.add(tube([[1.9, 0.52, -2.6], [1.9, 0.52, 2.6]], 0.022, 1, 4), pole, { mirror: true });
  // The engine and its long shaft.
  b.box(-0.17, 0.17, 0.32, 0.66, -3.0, -2.6, { color: '#3a3f4a', kind: Kind.metal, gloss: 0.6 });
  b.add(tube([[0.12, 0.45, -3.0], [0.20, 0.30, -4.0], [0.22, -0.18, -5.0]], 0.022, 3, 4), { color: '#59606c', kind: Kind.metal, gloss: 0.6 });
  if (!out) return;
  b.add(tube([[0, 0.35, -0.5], [0, 2.05, -0.5]], 0.03, 1, 5), { color: '#6b5a52', kind: Kind.cloth });
  b.add(loft([{ at: [0, 1.72, -0.5], w: 0.05, h: 0.05 }, { at: [0, 1.84, -0.5], w: 0.12, h: 0.12 }, { at: [0, 1.98, -0.5], w: 0.05, h: 0.05 }], 6, 10, [0, 0, 1]), { color: '#ffb861', kind: Kind.glow, level: 9 });
  person(b, [0, -0.02, -1.35], 0, 'sit', '#4d5f86', '#2c2a38');
}

/** The white one in the middle of the bay: a cloth roof on six posts over the seats. */
export function ferry() {
  const b = new Builder();
  addBangka(b, '#e9e6de', '#2f6fae', false);
  const sail: Surface = { color: '#e4e0d6', kind: Kind.cloth, gloss: 0.1 };
  const post: Surface = { color: '#b9b2a4', kind: Kind.cloth, gloss: 0.2 };
  for (const u of [-1.9, 0, 1.8]) b.add(tube([[0.52, 0.42, u], [0.60, 1.62, u]], 0.024, 1, 5), post, { mirror: true });
  const row = (u: number, up: number): P3[] => [[-0.86, 1.36 + up, u], [-0.80, 1.60 + up, u], [-0.42, 1.80 + up, u], [0, 1.88 + up, u], [0.42, 1.80 + up, u], [0.80, 1.60 + up, u], [0.86, 1.36 + up, u]];
  b.add(sheet([row(-2.3, 0.03), row(-1.0, -0.04), row(0, 0.02), row(1.0, -0.04), row(2.2, 0.06)], 12, 14), sail);
  b.add(tube(row(2.2, 0.065), 0.02, 12, 4), post);
  b.add(tube(row(-2.3, 0.035), 0.02, 12, 4), post);
  // Seats, bags, a rolled sheet, and the one who runs it.
  for (const u of [-1.3, 0.6]) b.box(-0.42, 0.42, 0.50, 0.56, u - 0.16, u + 0.16, { color: '#c08a4a', kind: Kind.cloth });
  b.add(loft([{ at: [0.1, 0.52, 2.3], w: 0.05, h: 0.05 }, { at: [0.1, 0.60, 2.6], w: 0.22, h: 0.18 }, { at: [0.05, 0.66, 3.0], w: 0.08, h: 0.08 }], 5, 8), { color: '#3a76b8', kind: Kind.cloth });
  b.box(-0.26, 0.10, 0.44, 0.74, 1.5, 1.9, { color: '#d06a2c', kind: Kind.cloth });
  person(b, [0, 0.02, -2.2], 0, 'sit', '#c23a2c', '#2c2a38', 0.94);
  b.add(tube([[0, 0.9, 2.4], [0, 2.5, 2.3]], 0.016, 1, 4), post);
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

/** A boat whose hull and trim are painted per copy. */
export function boat(out: boolean) {
  const b = new Builder();
  addBangka(b, '#ffffff', '#ffffff', out, true);
  if (!out) {
    // Tarpaulin on a ridge pole, a net in the bow.
    b.add(sheet([[[-0.62, 0.80, -1.8], [-0.34, 1.10, -1.8], [0, 1.26, -1.8], [0.34, 1.10, -1.8], [0.62, 0.80, -1.8]], [[-0.62, 0.82, 0.3], [-0.34, 1.08, 0.3], [0, 1.28, 0.3], [0.34, 1.08, 0.3], [0.62, 0.82, 0.3]]], 3, 8), { color: '#3a6fb0', kind: Kind.cloth, gloss: 0.3 });
    b.add(loft([{ at: [0, 0.40, 1.5], w: 0.05, h: 0.05 }, { at: [0, 0.52, 2.0], w: 0.26, h: 0.20 }, { at: [0, 0.60, 2.7], w: 0.10, h: 0.10 }], 6, 9), { color: '#4d8a5a', kind: Kind.cloth });
  }
  return b.build();
}

/** Someone with a line out over the water, sitting on the wall and facing +x. */
export function fisher() {
  const b = new Builder();
  person(b, [0, 0.30, 0], Math.PI / 2, 'sit', '#ffffff', '#2f3550', 1, true);
  b.add(tube([[0.30, 0.86, 0.05], [1.7, 1.85, 0.18], [3.1, 2.45, 0.30]], [0.016, 0.010, 0.005], 8, 4), bamboo);
  b.add(tube([[3.1, 2.45, 0.30], [3.5, 0.9, 0.34], [3.7, -1.6, 0.36]], 0.004, 6, 3), { color: '#c9cbe0', kind: Kind.cloth });
  return b.build();
}

const rubber: Surface = { color: '#15141a', kind: Kind.cloth, gloss: 0.3 };
const chrome: Surface = { color: '#a4a9b8', kind: Kind.metal, gloss: 1 };

function smallWheel(b: Builder, x: number, u: number, r: number) {
  b.add(wheelLathe([[-0.035, r - 0.05], [-0.04, r - 0.015], [0, r], [0.04, r - 0.015], [0.035, r - 0.05]], 6, 20, [x, r, u]), rubber, { closed: true });
  for (let i = 0; i < 5; i++) {
    const a = i * 0.628;
    b.add(tube([[x, r + Math.sin(a) * (r - 0.05), u + Math.cos(a) * (r - 0.05)], [x, r - Math.sin(a) * (r - 0.05), u - Math.cos(a) * (r - 0.05)]], 0.012, 1, 4), { color: '#6a6c78', kind: Kind.cloth, gloss: 0.4 });
  }
}

/** The small motorcycle everyone has. */
function addMotorbike(b: Builder, paint: string, rider: boolean) {
  const look: Surface = { color: paint, kind: Kind.paint, gloss: 0.7 };
  smallWheel(b, 0, 0.62, 0.29);
  smallWheel(b, 0, -0.58, 0.29);
  b.add(loft([{ at: [0, 0.80, 0.42], w: 0.10, h: 0.13, n: 3 }, { at: [0, 0.60, 0.22], w: 0.12, h: 0.16, n: 3 }, { at: [0, 0.52, -0.10], w: 0.11, h: 0.13, n: 3 }, { at: [0, 0.68, -0.55], w: 0.10, h: 0.09, n: 3 }, { at: [0, 0.80, -0.88], w: 0.05, h: 0.04, n: 3 }], 12, 12), look);
  b.add(loft([{ at: [0, 0.80, 0.02], w: 0.09, h: 0.03 }, { at: [0, 0.82, -0.30], w: 0.13, h: 0.05 }, { at: [0, 0.86, -0.78], w: 0.09, h: 0.04 }], 6, 10), rubber);
  b.add(tube([[0.05, 0.29, 0.62], [0.05, 0.90, 0.40]], 0.022, 1, 6), chrome, { mirror: true });
  b.add(tube([[-0.32, 1.02, 0.26], [0, 0.98, 0.36], [0.32, 1.02, 0.26]], 0.015, 6, 5), rubber);
  b.add(tube([[0.12, 0.30, 0.05], [0.14, 0.26, -0.40], [0.14, 0.32, -0.82]], [0.02, 0.035, 0.04], 6, 7), chrome);
  b.add(surface((a, t) => [Math.cos(t * 6.2832) * 0.075 * a, 0.90 + Math.sin(t * 6.2832) * 0.075 * a, 0.50 + 0.03 * (1 - a * a)], 2, 12), { color: '#fff0cf', kind: Kind.glow, level: 7 });
  b.add(loft([{ at: [0, 0.80, -0.90], w: 0.05, h: 0.025 }, { at: [0, 0.80, -0.93], w: 0.04, h: 0.02 }], 1, 8), { color: '#ff2a1c', kind: Kind.glow, level: 3 });
  if (!rider) return;
  person(b, [0, 0.36, -0.22], 0, 'sit', '#ffffff', '#33405e', 1, true);
}

export function motorbike() {
  const b = new Builder();
  addMotorbike(b, '#a3262b', false);
  return b.build();
}

/** A motorcycle with a covered sidecar on its right: the neighbourhood's taxi. */
export function tricycle() {
  const b = new Builder();
  addMotorbike(b, '#2458a8', true);
  const paint: Surface = { color: '#ffffff', kind: Kind.paint, gloss: 0.7, flap: DYE.b };
  smallWheel(b, 1.18, -0.28, 0.27);
  b.box(0.30, 1.10, 0.30, 0.42, -0.85, 0.62, paint);
  b.box(0.30, 0.36, 0.42, 0.86, -0.85, 0.30, paint);
  b.box(1.04, 1.10, 0.42, 0.86, -0.85, 0.30, paint);
  b.box(0.36, 1.04, 0.42, 1.55, -0.86, -0.80, paint);
  b.box(0.36, 1.04, 0.42, 0.66, -0.80, -0.32, { color: '#5c2622', kind: Kind.cloth });
  b.add(sheet([[[0.32, 0.42, 0.62], [0.70, 0.42, 0.70], [1.08, 0.42, 0.62]], [[0.32, 0.90, 0.72], [0.70, 0.92, 0.80], [1.08, 0.90, 0.72]]], 3, 6), paint);
  for (const [x, u] of [[0.33, -0.82], [1.07, -0.82], [0.33, 0.55], [1.07, 0.55]]) b.add(tube([[x, 0.80, u], [x, 1.60, u]], 0.018, 1, 5), chrome);
  b.add(sheet([[[-0.42, 1.58, -1.05], [0.35, 1.76, -1.05], [1.18, 1.58, -1.05]], [[-0.42, 1.62, -0.1], [0.35, 1.80, -0.1], [1.18, 1.62, -0.1]], [[-0.42, 1.56, 0.80], [0.35, 1.72, 0.80], [1.18, 1.56, 0.80]]], 6, 10), paint, { lip: 0.03 });
  for (const [i, c] of ['#ff3b30', '#ffc02e', '#2fe0a0', '#38a8ff'].entries()) b.add(tube([[0.0 + i * 0.26, 1.60, 0.80], [0.12 + i * 0.26, 1.62, 0.80]], 0.02, 1, 5), { color: c, kind: Kind.glow, level: 3 });
  person(b, [0.70, 0.18, -0.52], 0, 'sit', '#d8b04a', '#2d2b3a');
  return b.build();
}
