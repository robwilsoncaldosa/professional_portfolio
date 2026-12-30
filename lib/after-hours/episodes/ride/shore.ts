import { Builder, DYE, loft, tube, type P3, type Surface } from './mesh';
import { chance, cloth, iron, shine, wood } from './town';

/**
 * The low shore across the bay: tin-roofed houses packed along the waterline
 * and the long roofs of a market. They are only ever seen from the road, some
 * seventy metres off, so each is a few dozen faces. x points at the water.
 */
const UP: P3 = [0, 0, 1];
const TIN = ['#8f4c2e', '#8b9096', '#426f98', '#4f7c60', '#b0a898', '#6f4636', '#a3a7a6'];
const wallA: Surface = { ...cloth('#ffffff'), flap: DYE.a };
const wallB: Surface = { ...cloth('#ffffff', 0, 0.85), flap: DYE.b };
const dark = cloth('#191521');

/** One dwelling: a box, a roof that leans one way or two, and openings. */
function hut(b: Builder, n: number, u: number, w: number, x: number, deep: number, foot: number, tall: number) {
  const wall = chance(n) < 0.5 ? wallA : wallB;
  const roof = cloth(TIN[Math.floor(chance(n + 0.4) * TIN.length)], 0.3);
  const [u0, u1] = [u - w / 2, u + w / 2];
  const top = foot + tall;
  b.box(x - deep, x, foot, top, u0, u1, wall);
  const eave = 0.35 + 0.35 * chance(n + 0.7);
  if (chance(n + 0.2) < 0.55) {
    const rise = 0.5 + 0.7 * chance(n + 0.9);
    b.quad([x - deep - 0.2, top + rise, u0 - 0.2], [x - deep - 0.2, top + rise, u1 + 0.2], [x + eave, top - 0.05, u0 - 0.2], [x + eave, top - 0.05, u1 + 0.2], roof);
    b.quad([x + eave, top - 0.05, u0 - 0.2], [x + eave, top - 0.05, u1 + 0.2], [x + eave, top - 0.2, u0 - 0.2], [x + eave, top - 0.2, u1 + 0.2], dark, { same: true });
    for (const v of [u0, u1]) b.quad([x - deep, top + rise, v], [x - deep, top + rise, v], [x - deep, top, v], [x, top, v], wall, { same: true });
  } else {
    // Ridge toward the water: the gable shows.
    const rise = 0.8 + 0.6 * chance(n + 0.9);
    for (const [a, c] of [[u0 - 0.25, u], [u1 + 0.25, u]]) b.quad([x - deep, top + rise, c], [x + eave, top + rise, c], [x - deep, top - 0.12, a], [x + eave, top - 0.12, a], roof, { same: a > u });
    b.quad([x, top + rise - 0.05, u], [x, top + rise - 0.05, u], [x, top, u0], [x, top, u1], wall);
  }
  // Rust, a patch of newer tin.
  const floors = tall > 3.6 ? 2 : 1;
  for (let f = 0; f < floors; f++) {
    const y = foot + 0.75 + f * 2.35;
    const count = Math.max(1, Math.round(w / 1.9));
    for (let i = 0; i < count; i++) {
      const v = u0 + (w * (i + 0.5)) / count;
      const k = chance(n * 3 + i * 1.7 + f * 5);
      const h = k > 0.75 && f === 0 ? 1.7 : 0.85;
      const from = h > 1 ? y - 0.7 : y;
      b.quad([x + 0.03, from + h, v - 0.45], [x + 0.03, from + h, v + 0.45], [x + 0.03, from, v - 0.45], [x + 0.03, from, v + 0.45], k < 0.42 ? shine(k < 0.1 ? '#dfe9ff' : '#ffac4c', 1.5) : dark);
    }
    if (f > 0) b.box(x, x + 0.7, y - 0.95, y - 0.85, u0, u1, wood);
  }
}

/** A stretch of shore about ten metres wide: huts on legs, a walkway, things left out. */
export function shanty(kind: number) {
  const b = new Builder();
  const c = (k: number) => chance(kind * 17.3 + k);
  let u = -5.4;
  for (let i = 0; u < 4.4; i++) {
    const w = 2.6 + 1.9 * c(i);
    hut(b, kind * 7 + i, u + w / 2, w, 0.4 * c(i + 3) - 0.2, 3.6, 0.25 + 0.3 * c(i + 6), c(i + 9) < 0.45 ? 4.5 + 0.5 * c(i + 1) : 2.3 + 0.6 * c(i + 2));
    u += w + 0.15;
  }
  // Second line of roofs looking over the first.
  for (let i = 0; i < 2; i++) hut(b, kind * 11 + i + 40, -2.7 + i * 5.2, 4.4, -4.2, 3.6, 0.6, 4.6 + 1.6 * c(i + 20));
  b.box(-0.2, 1.5, 0.12, 0.24, -5.3, 5.3, wood);
  for (let i = 0; i < 6; i++) for (const x of [0.1, 1.35]) b.box(x - 0.07, x + 0.07, -3, 0.15, -5 + i * 2 - 0.07, -5 + i * 2 + 0.07, dark, { same: i > 0 });
  b.quad([-0.3, 0.12, -5.4], [-0.3, 0.12, 5.4], [-0.3, -2.4, -5.4], [-0.3, -2.4, 5.4], cloth('#3c3644'));
  // Washing, a pole with a wire, drums.
  const wash = ['#e8e2ea', '#d1432f', '#2f6fc0', '#e8b23a', '#5f9a4a'];
  for (let i = 0; i < 5; i++) b.quad([1.45, 1.9, -3.8 + i * 0.7], [1.45, 1.9, -3.3 + i * 0.7], [1.5, 1.1 + 0.2 * c(i + 30), -3.8 + i * 0.7], [1.5, 1.15, -3.3 + i * 0.7], cloth(wash[(i + kind) % 5]));
  b.box(-1.8, -1.68, 0, 8.2 + c(41), 4.5, 4.62, iron);
  b.box(-1.76, -1.72, 7.4, 7.5, 3.6, 5.5, iron, { same: true });
  b.add(loft([{ at: [0.7, 0.24, 2.6], w: 0.3, h: 0.3 }, { at: [0.7, 1.05, 2.6], w: 0.3, h: 0.3 }, { at: [0.7, 1.06, 2.6], w: 0.02, h: 0.02 }], 2, 8, UP), cloth(kind % 2 ? '#2f6fc0' : '#c9542c', 0.4));
  return b.build();
}

/** The market behind its wall: long pale roofs and three blue vaults, trees between them. */
export function buildSheds() {
  const b = new Builder();
  const pale = cloth('#b7ad99', 0.25);
  const shade = cloth('#5d5a66');
  const shed = (u0: number, u1: number, x: number, deep: number, eave: number, ridge: number, look: Surface) => {
    b.quad([x - deep / 2, ridge, u0], [x - deep / 2, ridge, u1], [x + 0.8, eave - 0.2, u0], [x + 0.8, eave - 0.2, u1], look);
    b.quad([x - deep - 0.8, eave - 0.2, u0], [x - deep - 0.8, eave - 0.2, u1], [x - deep / 2, ridge, u0], [x - deep / 2, ridge, u1], look, { same: true });
    for (const u of [u0 + 0.4, u1 - 0.4]) {
      b.quad([x - deep / 2, ridge - 0.1, u], [x - deep / 2, ridge - 0.1, u], [x - deep, eave, u], [x, eave, u], shade);
      b.quad([x - deep, eave, u], [x, eave, u], [x - deep, 0, u], [x, 0, u], shade, { same: true });
    }
    b.quad([x, eave, u0 + 0.4], [x, eave, u1 - 0.4], [x, 0, u0 + 0.4], [x, 0, u1 - 0.4], shade);
    // Light under the eaves, broken by posts.
    b.quad([x + 0.02, eave - 0.3, u0 + 1], [x + 0.02, eave - 0.3, u1 - 1], [x + 0.02, eave - 1.5, u0 + 1], [x + 0.02, eave - 1.5, u1 - 1], shine('#ffb45a', 1.3));
    for (let u = u0 + 2; u < u1 - 1; u += 3.4) b.box(x + 0.02, x + 0.2, 0, eave, u - 0.12, u + 0.12, cloth('#cfd2da'));
    // Seams between the sheets.
    for (let u = u0 + 4; u < u1 - 1; u += 4.6) b.quad([x - deep / 2, ridge + 0.03, u - 0.08], [x - deep / 2, ridge + 0.03, u + 0.08], [x + 0.8, eave - 0.16, u - 0.08], [x + 0.8, eave - 0.16, u + 0.08], shade);
  };
  shed(-34, -8, 0, 15, 4.4, 7.2, pale);
  shed(9, 38, -1, 16, 4.6, 7.6, cloth('#a99c86', 0.25));
  shed(-20, 24, -19, 14, 6.2, 9.0, cloth('#8e9298', 0.3));
  for (let i = 0; i < 3; i++) {
    const u = -4.6 + i * 5;
    const arc = (x: number) => Array.from({ length: 9 }, (_, k): P3 => [x, 3.6 + 2.6 * Math.sin((k / 8) * Math.PI), u - 2.4 * Math.cos((k / 8) * Math.PI)]);
    b.add([arc(-13), arc(0.8)].map((row) => row.map((p) => [...p])), cloth(i === 1 ? '#3f93b8' : '#2f78a8', 0.5));
    b.add([arc(0.7).map((p) => [...p]), arc(0.7).map((p) => [p[0], 3.4, p[2]])], cloth('#d9dde0'));
    b.quad([0.5, 3.5, u - 2.3], [0.5, 3.5, u + 2.3], [0.5, 0, u - 2.3], [0.5, 0, u + 2.3], shade);
  }
  // The long wall along the water, painted panels on it that say nothing.
  b.box(4.6, 5, -0.4, 1.9, -36, 40, cloth('#a59a88'));
  for (let u = -33; u < 38; u += 5.2) b.box(5, 5.03, 0.1, 1.7, u - 0.07, u + 0.07, shade, { same: true });
  for (const [u, look] of [[-22, '#d9d4c8'], [-14.5, '#4f86a8'], [14, '#c8a24a'], [29, '#d9d4c8']] as const) b.box(5, 5.05, 0.5, 1.5, u, u + 3.4, cloth(look));
  // Rubble below it.
  for (let i = 0; i < 46; i++) {
    const u = -36 + i * 1.65 + chance(i);
    const r = 0.35 + 0.6 * chance(i * 2.3);
    b.place([5.6 + 1.6 * chance(i * 3.1), -1.75 + 0.5 * chance(i * 1.3), u], chance(i * 5) * 3, () => b.box(-r, r, 0, r * 1.1, -r * 0.8, r * 0.8, cloth(i % 3 ? '#4a4553' : '#5f5863')));
  }
  // Round trees.
  for (const [x, u, r] of [[3, -6.6, 2.0], [2.6, 11.5, 2.3], [3.2, 14.6, 1.7], [2, 36, 2.2], [2.6, -30, 1.9]]) {
    b.add(tube([[x, 0, u], [x, 2.6, u]], 0.18, 1, 5), wood);
    for (let k = 0; k < 4; k++) b.add(loft([-1, -0.6, 0, 0.6, 1].map((v) => ({ at: [x + Math.sin(k * 2.4) * r * 0.5, 3.6 + (k % 2) * 0.7 + v * r * 0.62, u + Math.cos(k * 2.4) * r * 0.55] as P3, w: r * 0.75 * Math.sqrt(Math.max(0.02, 1 - v * v)), h: r * 0.75 * Math.sqrt(Math.max(0.02, 1 - v * v)) })), 5, 8, UP), cloth(k % 2 ? '#2c4a34' : '#3d5f3a'));
  }
  return b.build();
}

