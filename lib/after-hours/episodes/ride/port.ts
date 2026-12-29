import { APRON, PORT_GAP, PORT_LAMP, ROAD } from './route';
import { Builder, loft, surface, tube, type P3, type Surface } from './mesh';
import { person } from './props';
import { chance, cloth, iron, shine, wood } from './town';

/** The yard where the ride begins. x is metres right of the road, u metres along it. */
const UP: P3 = [0, 0, 1];
const concrete = cloth('#6f6c7c');
const steel = cloth('#3d6f9e', 0.4);
const HALL = { x0: -40, x1: -8.6, u0: -42, u1: 25, eave: 5.2, ridge: 9.0 };

function tin(b: Builder, x0: number, y0: number, x1: number, y1: number, u0: number, u1: number, color: string) {
  // Sheets of slightly different age; wide ribs are enough at this size.
  const bays = 9;
  for (let i = 0; i < bays; i++) {
    const a = u0 + ((u1 - u0) * i) / bays;
    const c = u0 + ((u1 - u0) * (i + 1)) / bays;
    const row = (x: number, y: number) => Array.from({ length: 17 }, (_, k) => [x, y + (k % 2 ? 0.07 : 0), a + ((c - a) * k) / 16]);
    b.add([row(x0, y0), row(x1, y1)], { ...cloth(color, 0.35), level: 0.82 + 0.3 * ((i * 0.618 + 0.2) % 1) }, { same: i > 0 });
  }
}

function tub(b: Builder, x: number, y: number, u: number, color: string, full: boolean) {
  b.add(loft([{ at: [x, y, u], w: 0.24, h: 0.24 }, { at: [x, y + 0.27, u], w: 0.31, h: 0.31 }, { at: [x, y + 0.29, u], w: 0.335, h: 0.335 }, { at: [x, y + 0.27, u], w: 0.30, h: 0.30 }, { at: [x, y + 0.20, u], w: 0.28, h: 0.28 }], 5, 14, UP), cloth(color, 0.6));
  b.add(loft([{ at: [x, y + 0.21, u], w: 0.28, h: 0.28 }, { at: [x, y + (full ? 0.30 : 0.20), u], w: 0.02, h: 0.02 }], 3, 10, UP), cloth(full ? '#a9bfd8' : '#1b2334', full ? 0.9 : 0.2));
}

function stack(b: Builder, x: number, u: number, n: number, seed: number) {
  const colors = ['#1f5fb4', '#d2452a', '#e6a92a', '#2f8a57'];
  for (let i = 0; i < n; i++) tub(b, x + 0.02 * Math.sin(i * 5 + seed), i * 0.17, u + 0.02 * Math.cos(i * 3 + seed), colors[(seed + (i >> 1)) % 4], i === n - 1 && seed % 2 === 0);
}

/** White foam boxes, the kind fish travels in. */
function boxes(b: Builder, x: number, u: number, cols: number, high: number) {
  for (let c = 0; c < cols; c++) {
    // Foam boxes as they get dropped: two sizes, none quite in line, some with the lid off and ice in them.
    let y = 0;
    const layers = high - ((c * 2 + high) % 3);
    for (let h = 0; h < layers; h++) {
      const n = x * 3.7 + c * 5.3 + h * 2.9;
      const wide = chance(n) < 0.35 ? 0.25 : 0.31;
      const tall = chance(n + 1) < 0.4 ? 0.21 : 0.29;
      const open = h === layers - 1 && chance(n + 2) < 0.6;
      b.place([x + c * 0.70 + (chance(n + 3) - 0.5) * 0.08, y, u + (chance(n + 4) - 0.5) * 0.14], (chance(n + 5) - 0.5) * 0.30, () => {
        b.box(-wide, wide, 0, tall, -0.21, 0.21, cloth(chance(n + 6) < 0.3 ? '#d9cfb4' : '#e4e2da', 0.1), { same: h > 0 });
        if (open) b.box(-wide + 0.04, wide - 0.04, tall, tall + 0.03, -0.17, 0.17, cloth('#9fc4ea', 0.8, 1.1));
        else b.box(-wide - 0.015, wide + 0.015, tall, tall + 0.06, -0.225, 0.225, cloth('#c3bfb4', 0.1));
      });
      y += tall + 0.06;
    }
  }
}

/** Everything on the apron that never moves. */
/** Quay and market hall. */
export function buildMarket() {
  const b = new Builder();
  b.along(ROAD, () => {
    // Quay: kerb, face, fenders and bollards.
    const quay = (points: readonly (readonly [number, number])[], look: Surface) => {
      const rows = Array.from({ length: 34 }, (_, i) => APRON.from + i * 4);
      points.slice(1).forEach(([x, y], i) => b.add(rows.map((u) => [[points[i][0], points[i][1], u], [x, y, u]]), look, { same: i > 0 }));
    };
    quay([[7.5, 0], [7.5, 0.24], [8.2, 0.24], [8.2, -3]], cloth('#a39a52'));
    for (let u = APRON.from + 6; u < 80; u += 9) {
      b.add(loft([{ at: [7.0, 0, u], w: 0.17, h: 0.17 }, { at: [7.0, 0.32, u], w: 0.13, h: 0.13 }, { at: [7.0, 0.40, u], w: 0.24, h: 0.24 }, { at: [7.0, 0.50, u], w: 0.2, h: 0.2 }, { at: [7.0, 0.52, u], w: 0.02, h: 0.02 }], 6, 10, UP), cloth('#c08a24', 0.3));
      b.add(tube([[7.05, 0.3, u], [8.4, 0.12, u + 0.8], [9.6, -0.5, u + 1.6]], 0.022, 6, 4), cloth('#b8a47c'));
      b.add(surface((a, t) => [8.32 + 0.12 * Math.sin(a * 6.2832), -0.62 + Math.sin(t * 6.2832) * (0.34 + 0.12 * Math.cos(a * 6.2832)), u + 4 + Math.cos(t * 6.2832) * (0.34 + 0.12 * Math.cos(a * 6.2832))], 5, 12), cloth('#17161c'));
    }
    b.box(APRON.left, 8.2, -3, 0, APRON.from - 0.3, APRON.from, concrete);

    // The market hall: a big roof on posts.
    const { x0, x1, u0, u1, eave, ridge } = HALL;
    const mid = (x0 + x1) / 2;
    tin(b, x1 + 1.6, eave - 0.35, mid + 2.4, ridge - 0.7, u0 - 1, u1 + 1, '#a03a24');
    tin(b, x0 - 1.6, eave - 0.35, mid - 2.4, ridge - 0.7, u0 - 1, u1 + 1, '#a03a24');
    tin(b, mid + 3.0, ridge + 0.35, mid, ridge + 1.0, u0, u1, '#7d3021');
    tin(b, mid - 3.0, ridge + 0.35, mid, ridge + 1.0, u0, u1, '#7d3021');
    b.box(mid + 2.4, mid + 2.5, ridge - 0.7, ridge + 0.3, u0, u1, shine('#ffd28a', 0.8));
    b.box(x1 + 1.55, x1 + 1.66, eave - 0.75, eave - 0.28, u0 - 1, u1 + 1, cloth('#d8cfae'));
    for (const u of [u0, u1]) {
      b.add([[[x1 + 1.2, eave - 0.3, u], [x0 - 1.2, eave - 0.3, u]], [[mid + 2.4, ridge - 0.8, u], [mid - 2.4, ridge - 0.8, u]]], cloth('#33506c'));
    }
    const posts = 10;
    for (let i = 0; i <= posts; i++) {
      const u = u0 + ((u1 - u0) * i) / posts;
      for (const x of [x1, x1 - 11, x0 + 11, x0]) {
        b.box(x - 0.17, x + 0.17, 0, eave - 0.1, u - 0.17, u + 0.17, cloth('#cfd2da'), { same: true });
        b.box(x - 0.19, x + 0.19, 0, 1.1, u - 0.19, u + 0.19, steel, { same: true });
      }
      // Truss.
      b.add(tube([[x1 + 1.2, eave - 0.3, u], [mid, ridge - 0.7, u], [x0 - 1.2, eave - 0.3, u]], 0.07, 2, 4), steel);
      b.add(tube([[x1, eave - 0.3, u], [x0, eave - 0.3, u]], 0.07, 1, 4), steel, { same: true });
      for (let k = 1; k < 8; k++) {
        const x = x1 - ((x1 - x0) * k) / 8;
        const top = eave + (ridge - eave) * (1 - Math.abs(k - 4) / 4) - 0.5;
        b.add(tube([[x, eave - 0.3, u], [x + (k < 4 ? -2 : k > 4 ? 2 : 0), top, u]], 0.045, 1, 3), steel, { same: true });
      }
      if (i < posts) for (const x of [x1 - 4.5, mid, x0 + 4.5]) {
        b.box(x - 0.7, x + 0.7, eave - 0.52, eave - 0.45, u + 2.9, u + 3.05, shine('#e6f0ff', 5));
      }
    }
    // Tables, tubs and ice under it.
    for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) {
      const x = x1 - 5 - r * 8;
      const u = u0 + 5 + i * 9.4;
      b.box(x - 0.8, x + 0.8, 0.78, 0.86, u - 2.6, u + 2.6, cloth('#b9c3d2', 0.7));
      for (const s of [-2.3, 2.3]) b.box(x - 0.7, x + 0.7, 0, 0.78, u + s - 0.05, u + s + 0.05, concrete, { same: true });
      for (let k = 0; k < 4; k++) b.place([x, 0.86, u - 1.9 + k * 1.25], 0, () => tub(b, 0, 0, 0, ['#1f5fb4', '#d2452a', '#e6a92a'][(i + k + r) % 3], (i + k) % 2 === 0));
    }
    b.add(loft([{ at: [-12.2, 0, 1], w: 1.5, h: 1.9 }, { at: [-12.2, 0.5, 1.1], w: 1.0, h: 1.3 }, { at: [-12.1, 0.95, 1.2], w: 0.06, h: 0.06 }], 5, 9, UP), cloth('#c4d6ee', 0.7, 1.2));

  });
  return b.build();
}

/** Out on the apron: what the last boats brought in, nets, lamps and carts. */
export function buildApron() {
  const b = new Builder();
  b.along(ROAD, () => {
    for (const [x, u, n, seed] of [[5.6, 20, 7, 0], [5.0, 21, 5, 1], [5.9, 22, 3, 2], [-4.9, 21, 6, 3], [-5.6, 21.7, 8, 0], [-5.0, 22.6, 4, 1], [5.7, 60, 6, 2], [5.1, 60.8, 4, 3], [5.6, 6, 5, 1], [-6.2, -6, 7, 2], [-6.9, -5.4, 5, 0]] as const) stack(b, x, u, n, seed);
    boxes(b, -6.4, 14.6, 3, 4);
    boxes(b, 4.4, 24.6, 3, 3);
    boxes(b, 4.6, 64, 3, 4);
    boxes(b, -7.4, 1, 3, 5);
    for (const [x, u] of [[5.3, 27.2], [4.7, 28.0], [5.7, 28.2], [-4.2, 23.4], [5.2, 66.4]]) tub(b, x, 0, u, '#1f5fb4', true);
    // Net drying over a rail, floats on its edge.
    b.add(surface((a, t) => [6.5 - Math.sin(a * 3.1) * 0.5, 0.95 * Math.sin(a * 3.1) + 0.02, 44 + t * 5], 7, 12), cloth('#2f7d5a'));
    for (let i = 0; i < 9; i++) b.add(loft([{ at: [6.5, 0.05, 44.2 + i * 0.6], w: 0.02, h: 0.02 }, { at: [6.5, 0.14, 44.2 + i * 0.6], w: 0.09, h: 0.09 }, { at: [6.5, 0.23, 44.2 + i * 0.6], w: 0.02, h: 0.02 }], 3, 6, UP), cloth('#e0762a'));

    // Flood lamps on tall poles.
    for (let i = -2; i < 3; i++) {
      const u = (i + 0.5) * PORT_GAP;
      if (u > 72) continue;
      const x = PORT_LAMP.lat;
      b.add(tube([[x, 0, u], [x, PORT_LAMP.y + 0.6, u]], [0.10, 0.07], 1, 7), iron);
      b.box(x - 1.1, x + 1.1, PORT_LAMP.y + 0.3, PORT_LAMP.y + 0.38, u - 0.04, u + 0.04, iron);
      for (const s of [-1, 1]) {
        b.box(x + s * 0.95 - 0.26, x + s * 0.95 + 0.26, PORT_LAMP.y + 0.1, PORT_LAMP.y + 0.3, u - 0.16, u + 0.16, iron);
        b.box(x + s * 0.95 - 0.22, x + s * 0.95 + 0.22, PORT_LAMP.y + 0.04, PORT_LAMP.y + 0.1, u - 0.13, u + 0.13, shine('#ffbf5e', 9));
      }
    }
    // A hand cart, left where the work stopped.
    b.place([-4.8, 0, 17], 0.5, () => {
      b.box(-0.45, 0.45, 0.42, 0.50, -0.9, 0.9, wood);
      for (const x of [-0.4, 0.4]) b.add(tube([[x, 0.5, -0.9], [x, 0.78, -1.5]], 0.025, 1, 5), wood);
      for (const x of [-0.5, 0.5]) b.add(surface((a, t) => [x, 0.24 + Math.sin(t * 6.2832) * 0.24 * a, 0.2 + Math.cos(t * 6.2832) * 0.24 * a], 1, 14), cloth('#17161c'));
      boxes(b, -0.05, 0.3, 1, 2);
    });
  });
  return b.build();
}

/** Someone at work: standing, or walking with a tub on the shoulder. */
export const worker = (carrying: boolean) => {
  const b = new Builder();
  person(b, [0, 0, 0], 0, 'stand', '#ffffff', '#2d3350', 1, true);
  if (carrying) {
    b.place([0.02, 1.58, 0.02], 0, () => tub(b, 0, 0, 0, '#1f5fb4', true));
    b.add(tube([[0.2, 1.28, 0], [0.34, 1.52, 0.02], [0.30, 1.72, 0.03]], [0.05, 0.042, 0.032], 4, 6), { ...cloth('#8a5a3e'), flap: undefined }, { mirror: true });
  }
  return b.build();
};

