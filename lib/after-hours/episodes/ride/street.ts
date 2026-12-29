import { Builder, Kind, loft, sheet, surface, tube, wheelLathe, type P3, type Surface } from './mesh';
import { addBangka, person } from './props';
import { PARKED, STREET_HALF, STREET_LENGTH } from './shared';

/**
 * A street in Pasil at dusk, from the fishing quay to the coast road. x is
 * metres right of its centre line, u metres toward the coast road (0 at the
 * junction, negative behind).
 */
const UP: P3 = [0, 0, 1];
const cloth = (color: string, gloss = 0, level = 1): Surface => ({ color, kind: Kind.cloth, gloss, level });
const shine = (color: string, level: number): Surface => ({ color, kind: Kind.glow, level });
const wood = cloth('#6b4c3a');
const iron = cloth('#24222b', 0.3);
const gloom = cloth('#1a151d');

interface House {
  side: -1 | 1;
  u0: number;
  u1: number;
  wall: string;
  upper: string;
  roof: string;
  /** Height of the ground floor and of the whole wall. */
  low: number;
  tall: number;
  /** How far the upper floor hangs over the street. */
  over: number;
  /** Which openings are lit: door, ground window, upper window. */
  lit: readonly [boolean, boolean, boolean];
  store?: boolean;
  awning?: string;
}

const HOUSES: readonly House[] = [
  // Right-hand side, walking back from the coast road to the quay.
  { side: 1, u0: -6.4, u1: -0.6, wall: '#7f9a94', upper: '#8f7a5e', roof: '#8a4433', low: 2.6, tall: 5.0, over: 0.35, lit: [false, true, true], awning: '#6a7480' },
  { side: 1, u0: -11.6, u1: -6.5, wall: '#b08478', upper: '#b08478', roof: '#5d7384', low: 2.7, tall: 2.9, over: 0, lit: [true, false, false] },
  { side: 1, u0: -18.0, u1: -11.8, wall: '#8d8a92', upper: '#6d8a9c', roof: '#8c5140', low: 2.7, tall: 5.3, over: 0.4, lit: [false, true, false], awning: '#8a4a3a' },
  { side: 1, u0: -23.6, u1: -18.2, wall: '#c0ab84', upper: '#7a5d49', roof: '#6f7680', low: 2.5, tall: 4.9, over: 0.3, lit: [true, false, true] },
  { side: 1, u0: -29.6, u1: -23.8, wall: '#6f8f7a', upper: '#6f8f7a', roof: '#89483a', low: 2.7, tall: 3.0, over: 0, lit: [false, true, false], awning: '#58718a' },
  { side: 1, u0: -35.4, u1: -29.8, wall: '#8c7f96', upper: '#59626f', roof: '#4d6377', low: 2.6, tall: 5.2, over: 0.35, lit: [false, false, true] },
  { side: 1, u0: -41.6, u1: -35.6, wall: '#a3705a', upper: '#7b8f86', roof: '#87493a', low: 2.75, tall: 5.1, over: 0.25, lit: [false, false, true], store: true },
  { side: 1, u0: -47.4, u1: -41.8, wall: '#7894a4', upper: '#7894a4', roof: '#7d7466', low: 2.6, tall: 2.9, over: 0, lit: [true, false, false], awning: '#77505a' },
  { side: 1, u0: -53.4, u1: -47.6, wall: '#b59a7a', upper: '#80604a', roof: '#5f7788', low: 2.6, tall: 5.0, over: 0.4, lit: [false, true, true] },
  { side: 1, u0: -59.4, u1: -53.6, wall: '#86938a', upper: '#a5786c', roof: '#8b4a38', low: 2.6, tall: 4.9, over: 0.3, lit: [true, false, true] },
  { side: 1, u0: -64.8, u1: -59.6, wall: '#9b8577', upper: '#9b8577', roof: '#6b7480', low: 2.6, tall: 2.9, over: 0, lit: [false, true, false] },
  // Left-hand side.
  { side: -1, u0: -7.0, u1: -0.8, wall: '#a88f6c', upper: '#a88f6c', roof: '#5b7080', low: 2.7, tall: 3.0, over: 0, lit: [true, false, false], awning: '#884a3c' },
  { side: -1, u0: -13.0, u1: -7.2, wall: '#73869c', upper: '#7d6350', roof: '#8a4a3a', low: 2.6, tall: 5.1, over: 0.35, lit: [false, true, false] },
  { side: -1, u0: -18.8, u1: -13.2, wall: '#b57f74', upper: '#b57f74', roof: '#74787e', low: 2.6, tall: 2.9, over: 0, lit: [false, true, false] },
  { side: -1, u0: -25.0, u1: -19.0, wall: '#7f9484', upper: '#8f7d92', roof: '#8a4c3c', low: 2.7, tall: 5.2, over: 0.4, lit: [true, false, true] },
  { side: -1, u0: -31.0, u1: -25.2, wall: '#c2ad88', upper: '#6c5444', roof: '#567184', low: 2.6, tall: 4.9, over: 0.3, lit: [true, true, false], awning: '#6a7480' },
  { side: -1, u0: -36.8, u1: -31.2, wall: '#85808e', upper: '#85808e', roof: '#8b5140', low: 2.7, tall: 2.95, over: 0, lit: [false, true, false] },
  { side: -1, u0: -43.0, u1: -37.0, wall: '#6d8c96', upper: '#977a5c', roof: '#6b747e', low: 2.6, tall: 5.0, over: 0.35, lit: [false, false, true], awning: '#8a4a3a' },
  { side: -1, u0: -49.0, u1: -43.2, wall: '#b08a6c', upper: '#74868c', roof: '#884839', low: 2.6, tall: 5.1, over: 0.3, lit: [true, false, true] },
  { side: -1, u0: -54.6, u1: -49.2, wall: '#88957c', upper: '#88957c', roof: '#5d7486', low: 2.6, tall: 2.9, over: 0, lit: [false, true, false] },
  { side: -1, u0: -60.4, u1: -54.8, wall: '#a07a80', upper: '#7a604c', roof: '#8a4c3a', low: 2.6, tall: 4.8, over: 0.3, lit: [true, false, true] },
];

const DEEP = 5.4;

function tinRoof(b: Builder, side: number, near: number, far: number, u0: number, u1: number, eave: number, rise: number, color: string) {
  const cols = Math.round((u1 - u0) / 0.11);
  const row = (d: number, y: number) => Array.from({ length: cols + 1 }, (_, i) => [side * (STREET_HALF + d), y + (i % 2 ? 0.026 : 0), u0 + ((u1 - u0) * i) / cols]);
  const look = cloth(color, 0.35);
  const middle = (near + far) / 2;
  b.add([row(near, eave), row(middle, eave + rise)], look);
  b.add([row(middle, eave + rise), row(far, eave - 0.05)], look);
  // Patches, as every tin roof has.
  const at = (k: number, d: number): P3 => [side * (STREET_HALF + near + (middle - near) * d), eave + rise * d + 0.04, u0 + (u1 - u0) * k];
  b.quad(at(0.55, 0.72), at(0.78, 0.72), at(0.55, 0.28), at(0.78, 0.28), cloth('#8d8f98', 0.4));
}

function windowOn(b: Builder, side: number, d: number, u: number, y: number, w: number, h: number, lit: boolean, curtain: string) {
  const x = (o: number) => side * (STREET_HALF + d - o);
  b.quad([x(0.012), y + h, u - w / 2], [x(0.012), y + h, u + w / 2], [x(0.012), y, u - w / 2], [x(0.012), y, u + w / 2], lit ? shine('#ffb765', 1.25) : gloom);
  if (lit) {
    b.quad([x(0.018), y + h, u - w / 2], [x(0.018), y + h, u - w * 0.16], [x(0.018), y, u - w / 2], [x(0.018), y, u - w * 0.30], cloth(curtain, 0, 1.4));
    b.quad([x(0.018), y + h, u + w * 0.20], [x(0.018), y + h, u + w / 2], [x(0.018), y, u + w * 0.32], [x(0.018), y, u + w / 2], cloth(curtain, 0, 1.4));
  }
  const frame = cloth('#d2c8b8', 0.1, 0.8);
  for (const [a, c, e, f] of [[u - w / 2 - 0.05, u + w / 2 + 0.05, y - 0.07, y], [u - w / 2 - 0.05, u + w / 2 + 0.05, y + h, y + h + 0.06], [u - w / 2 - 0.05, u - w / 2, y, y + h], [u + w / 2, u + w / 2 + 0.05, y, y + h]]) {
    b.box(Math.min(x(0), x(0.05)), Math.max(x(0), x(0.05)), e, f, a, c, frame, { same: true });
  }
  // Grille, bowed out a little so plants can stand on the sill.
  const bars = Math.max(4, Math.round(w / 0.19));
  for (let i = 0; i <= bars; i++) {
    const p = u - w / 2 + (w * i) / bars;
    b.add(tube([[x(0.04), y + h - 0.02, p], [x(0.15), y + h * 0.80, p], [x(0.15), y + 0.05, p], [x(0.04), y, p]], 0.011, 6, 4), iron);
  }
  for (const k of [0.06, 0.45]) b.add(tube([[x(0.15), y + h * k, u - w / 2], [x(0.15), y + h * k, u + w / 2]], 0.011, 1, 4), iron);
}

function pot(b: Builder, x: number, y: number, u: number, size: number, seed: number) {
  b.add(loft([{ at: [x, y, u], w: 0.07 * size, h: 0.07 * size }, { at: [x, y + 0.17 * size, u], w: 0.10 * size, h: 0.10 * size }, { at: [x, y + 0.165 * size, u], w: 0.01, h: 0.01 }], 4, 9, UP), cloth(seed % 3 ? '#9a5238' : '#c7ccd0'));
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + seed;
    const l = (0.24 + 0.12 * Math.sin(i * 3.1 + seed)) * size;
    const tip: P3 = [x + Math.cos(a) * l * 0.8, y + 0.17 * size + l * (0.8 + 0.4 * Math.sin(i + seed)), u + Math.sin(a) * l * 0.8];
    const base: P3 = [x, y + 0.16 * size, u];
    const mid = (s: number): P3 => [(base[0] + tip[0]) / 2 - Math.sin(a) * 0.05 * size * s, (base[1] + tip[1]) / 2 + 0.05, (base[2] + tip[2]) / 2 + Math.cos(a) * 0.05 * size * s];
    b.add([[[...base], [...mid(1)]], [[...mid(-1)], [...tip]]], cloth(i % 2 ? '#3f6a46' : '#5a8a52'));
  }
}

function shirtOnLine(b: Builder, at: P3, across: P3, w: number, h: number, color: string, sleeves: boolean) {
  const flap = (_x: number, y: number) => 0.9 * Math.max(0, at[1] - y) / h;
  const p = (k: number, y: number): P3 => [at[0] + across[0] * k, at[1] - y, at[2] + across[2] * k];
  const look: Surface = { ...cloth(color), flap };
  b.add(sheet([[p(-w / 2, 0), p(0, 0.03), p(w / 2, 0)], [p(-w * 0.46, h * 0.5), p(0, h * 0.5), p(w * 0.46, h * 0.5)], [p(-w * 0.5, h), p(0, h * 0.97), p(w * 0.48, h)]], 5, 5), look);
  if (sleeves) for (const s of [-1, 1]) b.quad(p(s * w * 0.48, 0), p(s * w * 0.80, 0.14), p(s * w * 0.46, h * 0.30), p(s * w * 0.72, 0.30), look, { same: true });
}

function buildHouse(b: Builder, h: House, index: number) {
  const { side, u0, u1 } = h;
  const w = u1 - u0;
  const X = (d: number) => side * (STREET_HALF + d);
  const span = (d0: number, d1: number): [number, number] => [Math.min(X(d0), X(d1)), Math.max(X(d0), X(d1))];
  const two = h.tall > 3.5;
  const base = cloth(h.wall);
  b.box(...span(0, DEEP), 0, h.low, u0, u1, base);
  // Damp line along the foot of the wall and a doorstep.
  b.box(...span(-0.012, 0.02), 0, 0.42, u0, u1, cloth(h.wall, 0, 0.62));
  if (two) {
    const upper = cloth(h.upper);
    b.box(...span(-h.over, DEEP), h.low, h.tall, u0 + 0.05, u1 - 0.05, upper);
    // Lapped boards.
    for (let y = h.low + 0.22; y < h.tall - 0.1; y += 0.24) b.box(...span(-h.over - 0.018, -h.over), y, y + 0.03, u0 + 0.05, u1 - 0.05, cloth(h.upper, 0, 0.55), { same: true });
    if (h.over > 0) for (let k = 0; k < 4; k++) b.box(...span(-h.over + 0.04, 0.2), h.low - 0.14, h.low, u0 + 0.4 + (k * (w - 0.9)) / 3, u0 + 0.5 + (k * (w - 0.9)) / 3, wood);
  }
  tinRoof(b, side, -h.over - 0.6, DEEP + 0.4, u0 - 0.12, u1 + 0.12, h.tall - 0.02, two ? 1.05 : 1.2, h.roof);
  // Gable ends seen along the street.
  for (const u of [u0 + 0.05, u1 - 0.05]) b.add([[[X(-h.over), h.tall, u], [X(DEEP), h.tall, u]], [[X((DEEP - h.over) / 2), h.tall + 0.95, u], [X((DEEP - h.over) / 2), h.tall + 0.95, u]]], cloth(two ? h.upper : h.wall, 0, 0.8));

  const curtains = ['#c96a5c', '#7fa3b8', '#d6b064', '#8fae7c', '#b58ab0'];
  if (two) windowOn(b, side, -h.over, u0 + w * 0.36, h.low + 0.75, 1.35, 1.05, h.lit[2], curtains[index % 5]);
  if (two) windowOn(b, side, -h.over, u0 + w * 0.78, h.low + 0.80, 0.85, 0.95, index % 3 === 0 && h.lit[2], curtains[(index + 2) % 5]);

  if (h.store) return;
  // Door, half of them standing open on a lit room.
  const du = u0 + w * (index % 2 ? 0.24 : 0.74);
  b.quad([X(-0.015), 2.05, du - 0.42], [X(-0.015), 2.05, du + 0.42], [X(-0.015), 0.10, du - 0.42], [X(-0.015), 0.10, du + 0.42], h.lit[0] ? shine('#ffab58', 0.95) : cloth('#5a4238'));
  b.box(...span(-0.05, 0.02), 0.10, 2.12, du - 0.49, du - 0.42, wood, { same: true });
  b.box(...span(-0.05, 0.02), 0.10, 2.12, du + 0.42, du + 0.49, wood, { same: true });
  b.box(...span(-0.05, 0.02), 2.05, 2.14, du - 0.49, du + 0.49, wood, { same: true });
  if (h.lit[0]) {
    b.box(...span(-0.82, 0), 0.12, 2.03, du + 0.42, du + 0.46, cloth('#7a5a48'));
    // Someone's silhouette of a home: a cabinet and a hanging lamp inside.
    b.quad([X(-0.02), 1.15, du - 0.42], [X(-0.02), 1.15, du - 0.12], [X(-0.02), 0.10, du - 0.42], [X(-0.02), 0.10, du - 0.12], cloth('#3a2320'));
  } else {
    for (const y of [0.35, 1.15]) b.box(...span(-0.03, -0.01), y, y + 0.65, du - 0.30, du + 0.30, cloth('#6e5346'), { same: true });
  }
  b.box(...span(-0.45, 0), 0, 0.10, du - 0.55, du + 0.55, cloth('#77727e'));
  const wu = u0 + w * (index % 2 ? 0.68 : 0.30);
  windowOn(b, side, 0, wu, 1.05, 1.25, 0.95, h.lit[1], curtains[(index + 1) % 5]);
  if (h.awning) {
    const cols = 16;
    b.add([[-0.02, 2.42], [-0.95, 2.12]].map(([d, y]) => Array.from({ length: cols + 1 }, (_, i) => [X(d), y + (i % 2 ? 0.02 : 0), wu - 1.05 + (2.1 * i) / cols])), cloth(h.awning, 0.3));
    for (const s of [-0.95, 0.95]) b.add(tube([[X(-0.90), 2.13, wu + s], [X(-0.02), 1.72, wu + s]], 0.016, 1, 4), iron);
  }
  for (let i = 0; i < 3 + (index % 3); i++) pot(b, X(-0.18 - 0.05 * (i % 2)), 0, wu - 0.75 + i * 0.36, 1 + 0.3 * Math.sin(i * 2 + index), index * 3 + i);
}

/** The neighbourhood store: a wide grilled counter, strips of sachets, shelves and one good lamp. */
function buildStore(b: Builder, h: House) {
  const X = (d: number) => h.side * (STREET_HALF + d);
  const a = h.u0 + 1.0;
  const c = h.u1 - 1.5;
  const box = (d0: number, d1: number, y0: number, y1: number, u0: number, u1: number, look: Surface, same = false) => b.box(Math.min(X(d0), X(d1)), Math.max(X(d0), X(d1)), y0, y1, u0, u1, look, { same });
  b.quad([X(-0.01), 2.25, a], [X(-0.01), 2.25, c], [X(-0.01), 0.98, a], [X(-0.01), 0.98, c], shine('#ffc887', 1.35));
  // Shelves of jars and tins.
  const goods = ['#d8483a', '#3f8fc0', '#e8c04a', '#4fa06a', '#e07a3a', '#c8c4d0', '#9a5fb0'];
  for (const [row, y] of [1.10, 1.45, 1.80].entries()) {
    box(-0.03, -0.012, y - 0.03, y, a + 0.05, c - 0.05, cloth('#7a4a30'), true);
    for (let i = 0; i < 17; i++) {
      const u = a + 0.12 + (i * (c - a - 0.24)) / 16;
      const tall = 0.13 + 0.10 * Math.abs(Math.sin(i * 7.3 + row * 2.1));
      box(-0.035, -0.012, y, y + tall, u - 0.060, u + 0.060, cloth(goods[(i * 3 + row * 2) % 7], 0.2, 1.5));
    }
  }
  // Sachet strips from the lintel.
  for (let i = 0; i < 9; i++) {
    const u = a + 0.16 + i * 0.40;
    for (let k = 0; k < 4 + (i % 3); k++) box(-0.13, -0.12, 2.12 - k * 0.115, 2.21 - k * 0.115, u - 0.05, u + 0.05, cloth(goods[(i * 2 + (k >> 1)) % 7], 0.3, 1.35));
  }
  const bars = 21;
  for (let i = 0; i <= bars; i++) {
    const u = a + ((c - a) * i) / bars;
    if (Math.abs(i - 10) > 1) b.add(tube([[X(-0.09), 2.25, u], [X(-0.09), 0.98, u]], 0.009, 1, 4), iron);
  }
  for (const y of [1.36, 1.92]) b.add(tube([[X(-0.09), y, a], [X(-0.09), y, c]], 0.009, 1, 4), iron);
  box(-0.36, 0, 0.90, 0.98, a - 0.12, c + 0.12, wood);
  // Painted front below the counter: plain bands of colour, no words.
  box(-0.02, 0, 0.42, 0.90, a - 0.05, c + 0.05, cloth('#c25a3c'));
  box(-0.025, 0, 0.42, 0.54, a - 0.05, c + 0.05, cloth('#e0c06a'), true);
  // Jars on the counter, one with bread.
  for (let i = 0; i < 4; i++) b.add(loft([{ at: [X(-0.22), 0.98, a + 0.35 + i * 0.30], w: 0.085, h: 0.085 }, { at: [X(-0.22), 1.18, a + 0.35 + i * 0.30], w: 0.085, h: 0.085 }, { at: [X(-0.22), 1.22, a + 0.35 + i * 0.30], w: 0.06, h: 0.06 }, { at: [X(-0.22), 1.22, a + 0.35 + i * 0.30], w: 0.005, h: 0.005 }], 6, 10, UP), cloth(['#d8b06a', '#c8604a', '#e8dcc0', '#7fae8a'][i], 0.5, 1.2));
  // Awning in two colours of tin, and the lamp under it.
  for (let i = 0; i < 6; i++) {
    const u = h.u0 + 0.35 + i * 0.86;
    b.quad([X(-0.0), 2.62, u], [X(-0.0), 2.62, u + 0.84], [X(-1.25), 2.30, u], [X(-1.25), 2.30, u + 0.84], cloth(i % 2 ? '#c9bfae' : '#b5483a', 0.2));
  }
  for (const u of [h.u0 + 0.4, h.u1 - 0.5]) b.add(tube([[X(-1.22), 2.31, u], [X(-1.22), 0, u]], 0.028, 1, 6), wood);
  b.add(tube([[X(-0.65), 2.44, -38.2], [X(-0.65), 2.26, -38.2]], 0.008, 1, 4), iron);
  b.add(loft([{ at: [X(-0.65), 2.27, -38.2], w: 0.025, h: 0.025 }, { at: [X(-0.65), 2.19, -38.2], w: 0.062, h: 0.062 }, { at: [X(-0.65), 2.11, -38.2], w: 0.02, h: 0.02 }], 6, 10, UP), shine('#ffe2ae', 9));
  // The owner behind the counter, a neighbour buying something, another on the bench.
  b.add(loft([{ at: [X(-0.05), 0.98, -38.9], w: 0.03, h: 0.20 }, { at: [X(-0.05), 1.36, -38.9], w: 0.03, h: 0.19 }, { at: [X(-0.05), 1.44, -38.9], w: 0.02, h: 0.06 }], 6, 10, UP), cloth('#5f7f8c'));
  b.add(surface((r, t) => [X(-0.06), 1.56 + Math.cos(t * 6.2832) * 0.125 * r, -38.9 + Math.sin(t * 6.2832) * 0.10 * r], 2, 14), cloth('#4a3028'));
  person(b, [X(-0.72), 0, -39.9], h.side * (Math.PI / 2), 'lean', '#d8cdb4', '#4a5a80');
  const bench = -36.1;
  b.box(Math.min(X(-0.62), X(-0.24)), Math.max(X(-0.62), X(-0.24)), 0.40, 0.45, bench - 0.75, bench + 0.62, wood);
  for (const u of [bench - 0.62, bench + 0.5]) box(-0.58, -0.28, 0, 0.40, u - 0.04, u + 0.04, wood);
  person(b, [X(-0.36), -0.04, bench - 0.30], -h.side * (Math.PI / 2 - 0.25), 'sit', '#8aa0b8', '#3a3344');
  pot(b, X(-0.25), 0, -40.9, 1.5, 5);
  pot(b, X(-0.30), 0, -41.3, 1.1, 9);
}

/** Pedicab: a bicycle with a covered sidecar. */
function pedicab(b: Builder, at: P3, yaw: number) {
  const paint = cloth('#2f7f8f', 0.5);
  const wheel = (x: number, u: number) => {
    b.add(wheelLathe([[-0.018, 0.29], [-0.018, 0.315], [0, 0.33], [0.018, 0.315], [0.018, 0.29]], 6, 26, [x, 0.33, u]), cloth('#19181e', 0.3), { closed: true });
    for (let i = 0; i < 6; i++) b.add(tube([[x, 0.33 + Math.sin(i * 0.524) * 0.30, u + Math.cos(i * 0.524) * 0.30], [x, 0.33 - Math.sin(i * 0.524) * 0.30, u - Math.cos(i * 0.524) * 0.30]], 0.005, 1, 3), cloth('#a4a8b4', 0.4));
  };
  b.place(at, yaw, () => {
    wheel(0, 0.55);
    wheel(0, -0.50);
    wheel(1.12, -0.32);
    const bar = (points: P3[], r = 0.018) => b.add(tube(points, r, 4, 6), paint);
    bar([[0, 0.33, -0.50], [0, 0.30, -0.05], [0, 0.78, -0.18], [0, 0.33, -0.50]]);
    bar([[0, 0.30, -0.05], [0, 0.72, 0.36]]);
    bar([[0, 0.72, -0.16], [0, 0.78, 0.34]]);
    bar([[0, 0.33, 0.55], [0, 0.66, 0.40], [0, 0.98, 0.32]]);
    bar([[-0.26, 1.00, 0.20], [0, 0.99, 0.33], [0.26, 1.00, 0.20]]);
    b.add(loft([{ at: [0, 0.86, -0.30], w: 0.07, h: 0.03 }, { at: [0, 0.87, -0.18], w: 0.06, h: 0.03 }, { at: [0, 0.86, -0.06], w: 0.02, h: 0.02 }], 5, 9), cloth('#1d1a20'));
    b.box(0.32, 1.06, 0.34, 0.42, -0.72, 0.34, paint);
    b.box(0.32, 0.37, 0.42, 0.74, -0.72, 0.30, paint);
    b.box(1.01, 1.06, 0.42, 0.74, -0.72, 0.30, paint);
    b.box(0.37, 1.01, 0.42, 1.10, -0.74, -0.68, cloth('#e0b24a'));
    b.box(0.37, 1.01, 0.42, 0.58, -0.68, -0.26, cloth('#a3403a'));
    for (const [x, u] of [[0.34, -0.70], [1.04, -0.70], [0.34, 0.28], [1.04, 0.28]]) bar([[x, 0.70, u], [x, 1.62, u]], 0.013);
    b.add(sheet([[[0.22, 1.58, -0.86], [0.69, 1.74, -0.86], [1.16, 1.58, -0.86]], [[0.22, 1.60, 0.0], [0.69, 1.78, 0.0], [1.16, 1.60, 0.0]], [[0.22, 1.56, 0.50], [0.69, 1.70, 0.50], [1.16, 1.56, 0.50]]], 6, 10), cloth('#e0b24a'), { lip: 0.02 });
    for (let i = 0; i < 7; i++) b.quad([0.22 + i * 0.134, 1.57 + 0.12 * Math.sin(((i + 0.5) / 7) * Math.PI), 0.50], [0.354 + i * 0.134, 1.57 + 0.12 * Math.sin(((i + 0.5) / 7) * Math.PI), 0.50], [0.27 + i * 0.134, 1.44 + 0.12 * Math.sin(((i + 0.5) / 7) * Math.PI), 0.50], [0.30 + i * 0.134, 1.44 + 0.12 * Math.sin(((i + 0.5) / 7) * Math.PI), 0.50], cloth(['#d8483a', '#3f8fc0', '#4fa06a'][i % 3]));
  });
}

/** Electric posts and everything people have hung between them. */
function buildWires(b: Builder) {
  const wire = cloth('#15131a');
  const posts = [-66, -48.6, -30.2, -11.7];
  const sag = (from: P3, to: P3, drop: number, r = 0.012) => {
    const at = (k: number): P3 => [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k - drop * 4 * k * (1 - k), from[2] + (to[2] - from[2]) * k];
    b.add(tube([0, 0.2, 0.4, 0.6, 0.8, 1].map(at), r, 12, 4), wire);
  };
  posts.forEach((u, i) => {
    b.add(tube([[-2.72, 0, u], [-2.70, 4, u], [-2.66, 8.2, u]], [0.13, 0.11, 0.085], 6, 8), cloth('#5e5a66'));
    b.box(-3.5, -1.85, 7.45, 7.56, u - 0.05, u + 0.05, wood);
    b.box(-3.2, -2.1, 6.75, 6.84, u - 0.05, u + 0.05, wood);
    b.add(loft([{ at: [-2.42, 6.2, u], w: 0.16, h: 0.16 }, { at: [-2.42, 6.75, u], w: 0.16, h: 0.16 }], 2, 9, UP), cloth('#4a4852'));
    // A coil of spare cable.
    b.add(surface((a, t) => [-2.66 + Math.cos(a * 6.2832) * 0.02 - 0.12, 5.55 + Math.sin(t * 6.2832) * (0.24 + Math.sin(a * 6.2832) * 0.03), u + Math.cos(t * 6.2832) * (0.24 + Math.sin(a * 6.2832) * 0.03)], 4, 18), wire);
    const next = posts[i + 1] ?? -1;
    for (const [x, y, d] of [[-3.4, 7.6, 0.5], [-2.7, 7.6, 0.62], [-1.95, 7.6, 0.45], [-3.1, 6.9, 0.7], [-2.2, 6.9, 0.85], [-2.55, 5.9, 0.95], [-2.62, 5.6, 0.75]] as const) sag([x, y, u], i < posts.length - 1 ? [x, y, next] : [-3.4 + (x + 2.7) * 0.2, 4.4 - (7.6 - y) * 0.1, next], d);
    // Drops to the houses, both sides.
    for (const [du, y, x] of [[-5, 4.9, 2.7], [3, 4.7, 2.7], [8, 3.2, 3.0], [-9, 3.1, 3.0]] as const) sag([-2.6, 6.7, u], [x, y, u + du], 0.35);
    for (const [du, y] of [[-6, 4.6], [5, 4.6]] as const) sag([-2.6, 6.5, u], [-2.8, y, u + du], 0.3);
  });
}

function buildQuay(b: Builder) {
  const end = -STREET_LENGTH;
  const slab = cloth('#6f6b78');
  // Concrete lip over the water, tyres as fenders, two bollards.
  b.box(-26, 14, -2.2, 0.02, end - 0.6, end, slab);
  b.box(-26, 14, 0.02, 0.24, end - 0.6, end - 0.25, cloth('#87828e'));
  for (let i = 0; i < 9; i++) {
    b.add(surface((a, t) => {
      const p = a * Math.PI * 2;
      const q = t * Math.PI * 2;
      return [-13 + i * 3 + Math.cos(q) * (0.27 + Math.cos(p) * 0.09), -0.45 + Math.sin(q) * (0.27 + Math.cos(p) * 0.09), end - 0.68 + Math.sin(p) * 0.08];
    }, 7, 16), cloth('#1c1a21', 0.3));
  }
  for (const x of [-3.4, 1.9]) b.add(loft([{ at: [x, 0.02, end + 0.55], w: 0.15, h: 0.15 }, { at: [x, 0.40, end + 0.55], w: 0.12, h: 0.12 }, { at: [x, 0.46, end + 0.55], w: 0.19, h: 0.19 }, { at: [x, 0.54, end + 0.55], w: 0.19, h: 0.19 }, { at: [x, 0.55, end + 0.55], w: 0.01, h: 0.01 }], 10, 12, UP), cloth('#d9a935', 0.3));
  // Ground behind the left-hand houses, out to the shore.
  b.quad([-26, 0.01, end], [-3, 0.01, end], [-26, 0.01, 2], [-3, 0.01, 2], slab);
  b.box(-26.5, -26, -2.2, 0.25, end, 2, slab);
  // Boats at the quay: one small and yellow, the rest at rest.
  const row: [number, number, number, string, string, number][] = [
    [-0.6, end - 3.4, 1.38, '#e2b32e', '#2f6f4a', 0.72], [-6.8, end - 4.6, 1.75, '#d8d2c8', '#b8432f', 0.95], [5.6, end - 5.0, 1.5, '#3f86a8', '#e8e2d2', 0.9],
    [-13.5, end - 6.5, 1.2, '#cfc6b6', '#2f7f8f', 1], [1.6, end - 11, 0.5, '#d9d4cc', '#3c8a5a', 0.95], [-8.6, end - 15, 0.9, '#5a9a86', '#e8e2d2', 1], [11, end - 12, 0.2, '#c8bfae', '#a83a32', 1],
  ];
  for (const [x, u, yaw, hull, trim, size] of row) b.place([x, -1.72, u], yaw, () => addBangka(b, hull, trim, false), size);
  // Nets drying, fish crates, blue drums.
  b.add(sheet([[[-4.8, 1.55, end + 2.2], [-3.9, 1.35, end + 2.5], [-3.0, 1.55, end + 2.8]], [[-4.9, 0.7, end + 2.5], [-3.9, 0.55, end + 2.8], [-2.9, 0.7, end + 3.1]], [[-5.0, 0.05, end + 2.9], [-3.9, 0.05, end + 3.2], [-2.8, 0.05, end + 3.5]]], 6, 10), cloth('#3f7a74'));
  for (const p of [[-4.8, end + 2.2], [-3.0, end + 2.8]] as const) b.add(tube([[p[0], 0, p[1]], [p[0], 1.6, p[1]]], 0.03, 1, 5), wood);
  for (let i = 0; i < 5; i++) b.box(2.0 + (i % 2) * 0.62, 2.56 + (i % 2) * 0.62, (i >> 1) * 0.28, (i >> 1) * 0.28 + 0.26, end + 2.6, end + 3.4, cloth(['#3a7fb0', '#c8503c', '#d9c9a0'][i % 3]));
  drum(b, 3.3, end + 1.6);
  drum(b, 3.9, end + 2.0);
  // One lamp on a post lights the quay.
  b.add(tube([[-2.4, 0, -66.4], [-2.4, 4.2, -66.4], [-2.2, 4.6, -66.1]], 0.05, 6, 6), iron);
  b.add(loft([{ at: [-2.2, 4.62, -66], w: 0.05, h: 0.05 }, { at: [-2.2, 4.52, -66], w: 0.17, h: 0.17 }, { at: [-2.2, 4.44, -66], w: 0.13, h: 0.13 }, { at: [-2.2, 4.42, -66], w: 0.01, h: 0.01 }], 6, 10, UP), shine('#ffd79a', 8));
  person(b, [-1.4, 0, end + 1.5], 2.6, 'stand', '#b8c0c8', '#33405e');
  person(b, [0.6, 0, end + 1.2], 3.4, 'stand', '#8f4a3c', '#2d2b3a', 0.96);
}

function drum(b: Builder, x: number, u: number) {
  const ring = (y: number, r: number) => ({ at: [x, y, u] as P3, w: r, h: r });
  b.add(loft([ring(0, 0.27), ring(0.28, 0.285), ring(0.31, 0.30), ring(0.34, 0.285), ring(0.60, 0.285), ring(0.63, 0.30), ring(0.66, 0.285), ring(0.90, 0.27), ring(0.901, 0.01)], 26, 14, UP), cloth('#2a5f9c', 0.5));
}

/** The two walls that face the coast road, seen as he rides out. */
function buildCorners(b: Builder) {
  for (const [h, tint] of [[HOUSES[0], '#8c3f38'], [HOUSES[11], '#3f6f78']] as const) {
    const X = (d: number) => h.side * (STREET_HALF + d);
    const u = h.u1;
    const wall = (d0: number, d1: number, y0: number, y1: number, out: number, look: Surface, same = false) =>
      b.box(Math.min(X(d0), X(d1)), Math.max(X(d0), X(d1)), y0, y1, u, u + out, look, { same });
    wall(0, DEEP, 0, 0.95, 0.012, cloth(tint));
    wall(0, DEEP, 0.95, 1.03, 0.016, cloth('#cfc6b4'), true);
    // One window with its shutters open, a pipe, drying mats and plants.
    wall(1.5, 2.9, 1.35, 2.25, 0.02, shine('#ffb765', 1.2));
    for (let i = 0; i <= 7; i++) wall(1.5 + i * 0.2 - 0.012, 1.5 + i * 0.2 + 0.012, 1.35, 2.25, 0.07, iron, true);
    wall(1.42, 2.98, 1.27, 1.35, 0.10, cloth('#cfc6b4'));
    wall(1.42, 2.98, 2.25, 2.32, 0.10, cloth('#cfc6b4'), true);
    wall(0.85, 1.42, 1.32, 2.28, 0.05, cloth('#4f7a6c'));
    wall(2.98, 3.55, 1.32, 2.28, 0.05, cloth('#4f7a6c'), true);
    b.add(tube([[X(0.35), 0, u + 0.07], [X(0.35), h.tall, u + 0.07]], 0.045, 1, 7), cloth('#77727e', 0.3));
    for (let i = 0; i < 6; i++) pot(b, X(1.1 + i * 0.55), 0, u + 0.30, 1.25 + 0.4 * Math.sin(i * 2.3), i * 2 + h.side);
    b.box(Math.min(X(3.9), X(4.9)), Math.max(X(3.9), X(4.9)), 0, 0.42, u + 0.12, u + 0.62, wood);
  }
}

export function buildStreet() {
  const b = new Builder();
  HOUSES.forEach((h, i) => {
    buildHouse(b, h, i);
    if (h.store) buildStore(b, h);
  });
  buildCorners(b);
  buildWires(b);
  buildQuay(b);
  pedicab(b, [-2.05, 0, -41.4], 0.12);
  drum(b, 2.62, -30.4);
  drum(b, -2.60, -34.4);
  // Washing lines across the street.
  const colours = ['#e6e0ea', '#c85a48', '#4a82a8', '#e0b85a', '#7fae8a', '#d88aa0', '#5a5f86', '#e8d8c0'];
  for (const [n, u, y] of [[0, -44.6, 4.35], [1, -56.5, 4.5], [2, -21.5, 4.5], [3, -8.8, 4.6]] as const) {
    const at = (k: number): P3 => [-2.6 + 5.3 * k, y - 0.55 * 4 * k * (1 - k) * 0.5, u + 1.2 * k];
    b.add(tube([0, 0.25, 0.5, 0.75, 1].map(at), 0.008, 10, 4), cloth('#cfcbd6'));
    for (let i = 0; i < 6; i++) shirtOnLine(b, at(0.14 + i * 0.145), [0.976, 0, 0.22], 0.44 + 0.12 * ((i + n) % 2), 0.62 + 0.14 * ((i * 2 + n) % 3), colours[(i * 3 + n * 2) % 8], (i + n) % 2 === 0);
  }
  // Fiesta flags, two zigzag lines.
  for (const [u, y] of [[-26, 5.35], [-33.5, 5.5], [-51, 5.4], [-15, 5.4]] as const) {
    const at = (k: number): P3 => [-2.8 + 5.6 * k, y - 0.8 * k * (1 - k) * 2, u + 3.4 * k];
    b.add(tube([0, 0.25, 0.5, 0.75, 1].map(at), 0.006, 10, 3), cloth('#cfcbd6'));
    for (let i = 0; i < 17; i++) {
      const p = at((i + 0.2) / 17);
      const q = at((i + 0.85) / 17);
      const m: P3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.30, (p[2] + q[2]) / 2];
      b.add([[[...p], [...q]], [[...m], [...m]]], { ...cloth(['#d8483a', '#e8c04a', '#3f8fc0', '#4fa06a', '#e8e2ea'][i % 5]), flap: (_x, yy) => (yy < p[1] - 0.2 ? 0.8 : 0) });
    }
  }
  // A star lantern in an upstairs window, as every street has in December.
  const star: P3 = [2.42, 3.95, -31.2];
  for (let i = 0; i < 5; i++) {
    const tip = (k: number, r: number): P3 => [star[0] - 0.02, star[1] + Math.cos(k * 0.6283) * r, star[2] + Math.sin(k * 0.6283) * r];
    for (const s of [-1, 1]) b.add([[[star[0] - 0.12, star[1], star[2]], [...tip(i * 2, 0.36)]], [[...tip(i * 2 + s, 0.15)], [...tip(i * 2 + s, 0.15)]]], shine((i + (s > 0 ? 1 : 0)) % 2 ? '#ff5a3c' : '#ffc24a', 2.0));
  }
  b.add(tube([[star[0], star[1] + 0.36, star[2]], [star[0] + 0.1, 5.1, star[2]]], 0.006, 1, 3), iron);
  // A hoop the children nailed to a post.
  b.box(-2.62, -2.56, 2.75, 3.45, -23.2, -22.2, cloth('#b9a88c'));
  b.add(surface((a, t) => [-2.32 + Math.cos(t * 6.2832) * 0.22 + Math.cos(a * 6.2832) * 0.012, 2.90 + Math.sin(a * 6.2832) * 0.012, -22.7 + Math.sin(t * 6.2832) * 0.22], 4, 18), cloth('#d8602f'));
  // Drain covers and a low plastic stool by the scooter.
  b.add(loft([{ at: [2.45, 0, -PARKED - 6.9], w: 0.17, h: 0.17, n: 4 }, { at: [2.45, 0.42, -PARKED - 6.9], w: 0.13, h: 0.13, n: 4 }, { at: [2.45, 0.44, -PARKED - 6.9], w: 0.01, h: 0.01, n: 4 }], 4, 14, UP), cloth('#c8453a', 0.4));
  return b.build();
}
