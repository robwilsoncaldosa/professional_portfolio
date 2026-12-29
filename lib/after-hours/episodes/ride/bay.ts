import { COAST, DECK, HALF, HOUSES_END, LAMP_GAP, LAST, Line, PORT_END, RAMP_NORTH, RAMP_SOUTH, ROAD, SEA, TOWERS } from './route';
import { Builder, Kind, loft, tube, type P3, type Surface } from './mesh';
import { cloth, iron } from './town';

/** The road over the water: ramps on tall piers, a lower road below them, pylons behind. */
const UP: P3 = [0, 0, 1];
const pale: Surface = { color: '#a9a294', kind: Kind.cloth, gloss: 0.1 };
const under: Surface = { color: '#6c6872', kind: Kind.cloth, gloss: 0 };
const asphalt: Surface = { color: '#3a3947', kind: Kind.cloth, gloss: 0.2 };

const stations = (from: number, to: number, step: number) => {
  const n = Math.max(1, Math.ceil((to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
};

/** Pulls a cross-section along the line. Every face keeps its own normal, so concrete stays sharp. */
function sweep(b: Builder, rows: readonly number[], faces: readonly (readonly [x0: number, y0: number, x1: number, y1: number, look: Surface])[]) {
  faces.forEach(([x0, y0, x1, y1, look], i) => b.add(rows.map((u) => [[x0, y0, u], [x1, y1, u]]), look, { same: i > 0 }));
}

const DECK_HALF = 5.4;

/** Box girder with winged edges and a solid parapet. */
function deck(b: Builder, line: Line, step: number) {
  b.along(line, () => {
    const rows = stations(0, line.length, step);
    const w = DECK_HALF;
    const right: [number, number, number, number, Surface][] = [
      [2.4, -2.5, w - 0.4, -0.75, under], [w - 0.4, -0.75, w, -0.55, pale], [w, -0.55, w, 1.0, pale], [w, 1.0, w - 0.35, 1.0, pale], [w - 0.35, 1.0, w - 0.35, 0, pale],
    ];
    sweep(b, rows, [
      [-2.4, -2.5, 2.4, -2.5, under], [-w, 0, w, 0, asphalt],
      ...right, ...right.map(([x0, y0, x1, y1, look]): [number, number, number, number, Surface] => [-x1, y1, -x0, y0, look]),
    ]);
  });
}

/** Hammerhead piers: a tall shaft that opens into a cap under the girder. */
function piers(b: Builder, line: Line, gap: number, skip: (s: number) => boolean) {
  for (let s = gap * 0.4; s < line.length; s += gap) {
    if (skip(s)) continue;
    const [x, y, z] = line.spot(s);
    const top = y - 2.5;
    b.place([x, 0, -z], line.heading(s), () => {
      b.add(loft([
        { at: [0, SEA - 1, 0], w: 1.5, h: 1.05, n: 6 }, { at: [0, top - 3.2, 0], w: 1.35, h: 0.95, n: 6 }, { at: [0, top - 1.5, 0], w: 1.9, h: 1.0, n: 6 },
        { at: [0, top - 0.5, 0], w: 3.9, h: 1.05, n: 7 }, { at: [0, top, 0], w: 4.0, h: 1.05, n: 7 },
      ], 10, 16, UP), pale, { closed: true });
      // Pile cap at the waterline.
      b.box(-2.8, 2.8, SEA - 1, SEA + 0.9, -2.1, 2.1, under);
    });
  }
}

/** Lamp masts in the middle of a deck, an arm to each side. Returns where their light is. */
function masts(b: Builder, line: Line, gap: number, height: number, reach: number, out: P3[]) {
  for (let s = gap / 2; s < line.length; s += gap) {
    const [x, y, z] = line.spot(s);
    const h = line.heading(s);
    b.place([x, y, -z], h, () => {
      b.add(tube([[0, 0, 0], [0, height, 0]], [0.13, 0.08], 1, 5), iron);
      b.add(tube([[-reach, height + 0.1, 0], [0, height - 0.25, 0], [reach, height + 0.1, 0]], 0.06, 4, 4), iron, { same: true });
    });
    for (const side of [-1, 1]) out.push([x + Math.cos(h) * reach * side, y + height, z + Math.sin(h) * reach * side]);
  }
}

export interface Bridge {
  road?: ReturnType<Builder['build']>;
  geometry: ReturnType<Builder['build']>;
  /** World positions [x, y, z] of every lamp on it. */
  lamps: P3[];
}

/** The two decks alone: they carry their own light. */
export function buildDecks(low: boolean) {
  const b = new Builder();
  deck(b, RAMP_NORTH, low ? 9 : 5);
  deck(b, RAMP_SOUTH, low ? 9 : 5);
  return b.build();
}

/** Piers and masts of the ramps, and the coast road below. */
export function buildBridge(): Bridge {
  const b = new Builder();
  const lamps: P3[] = [];
  // The way home passes below; no pier may stand in it.
  const inTheWay = (line: Line) => (s: number) => {
    const [x, , z] = line.spot(s);
    for (let r = HOUSES_END; r < LAST + 80; r += 3) {
      const [rx, , rz] = ROAD.spot(r);
      if (Math.hypot(rx - x, rz - z) < 7) return true;
    }
    return false;
  };
  piers(b, RAMP_NORTH, 27, inTheWay(RAMP_NORTH));
  piers(b, RAMP_SOUTH, 27, inTheWay(RAMP_SOUTH));
  masts(b, RAMP_NORTH, 21, 8.2, 1.9, lamps);
  masts(b, RAMP_SOUTH, 21, 8.2, 1.9, lamps);

  // Coast road: low, straight, wide.
  const bent = new Builder();
  bent.along(COAST, () => {
    const rows = stations(0, COAST.length, 14);
    sweep(bent, rows, [
      [-10, 0, 10, 0, asphalt], [10, -1.6, 10, 0.95, pale], [10, 0.95, 9.7, 0.95, pale], [9.7, 0.95, 9.7, 0, pale],
      [-10, 0.95, -10, -1.6, pale], [-9.7, 0.95, -10, 0.95, pale], [-9.7, 0, -9.7, 0.95, pale], [-10, -1.6, 10, -1.6, under], [-0.3, 0.9, 0.3, 0.9, pale], [-0.3, 0, -0.3, 0.9, pale], [0.3, 0.9, 0.3, 0, pale],
    ]);
    // Ribs on the outside, a girder under each half.
    for (let s = 4; s < COAST.length; s += 6.5) for (const x of [-10.03, 10.03]) bent.box(x - 0.05, x + 0.05, -1.6, 0.8, s - 0.14, s + 0.14, under, { same: true });
    sweep(bent, rows, [-7, -2.4, 2.4, 7].flatMap((x): [number, number, number, number, Surface][] => [[x - 0.35, -2.1, x + 0.35, -2.1, pale], [x + 0.35, -2.1, x + 0.35, -1.6, pale], [x - 0.35, -1.6, x - 0.35, -2.1, pale]]));
  });
  for (let s = 10; s < COAST.length; s += 26) {
    const [x, y, z] = COAST.spot(s);
    b.place([x, 0, -z], COAST.heading(s), () => {
      for (const side of [-6, 6]) b.box(side - 0.8, side + 0.8, SEA - 1, y - 1.6, -0.6, 0.6, under, { same: side > 0 });
    });
  }
  masts(b, COAST, 34, 8, 2.2, lamps);
  return { geometry: b.build(), road: bent.build(), lamps };
}

/** Height of the tower above its deck. */
const TOWER = 128;
const RAKE = 2.0;

/** The main span with its two leaning-legged towers, each with a lit cross on top. */
export function buildPylons(): Bridge & { cables: Float32Array } {
  const b = new Builder();
  const lamps: P3[] = [];
  const [a, c] = TOWERS;
  const span = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const heading = Math.atan2(c[0] - a[0], -(c[1] - a[1]));
  const lit: Surface = { color: '#fff0c8', kind: Kind.glow, level: 2.6 };
  const cables: number[] = [];
  const at = (u: number, y: number, x = 0): P3 => [a[0] + Math.sin(heading) * u + Math.cos(heading) * x, y, a[1] - Math.cos(heading) * u + Math.sin(heading) * x];
  b.place([a[0], DECK, -a[1]], heading, () => {
    for (const u of [0, span]) b.place([0, 0, u], 0, () => {
      const leg = (y: number, x: number, w: number, h: number) => ({ at: [x * RAKE, y * RAKE, 0] as P3, w: w * RAKE, h: h * RAKE, n: 5 });
      b.add(loft([leg(-19, 10.4, 2.2, 2.6), leg(-1, 8.0, 1.5, 2.0), leg(12, 6.9, 1.3, 1.8), leg(28, 3.9, 1.15, 1.7), leg(41, 0.8, 1.1, 1.6)], 14, 14, UP), pale, { mirror: true });
      b.add(loft([leg(39, 0, 1.8, 1.7), leg(44, 0, 1.45, 1.6), leg(TOWER / RAKE, 0, 1.0, 1.25), leg(TOWER / RAKE + 0.4, 0, 0.3, 0.4)], 10, 14, UP), pale);
      b.box(-0.5, 0.5, TOWER, TOWER + 15, -0.5, 0.5, lit);
      b.box(-4, 4, TOWER + 8.6, TOWER + 9.7, -0.5, 0.5, lit);
      const [x, y, z] = at(u, DECK + TOWER + 9);
      lamps.push([x, y, z]);
      for (const dir of [-1, 1]) for (let i = 0; i < 14; i++) {
        cables.push(...at(u + dir * (span * 0.485) * ((i + 1.4) / 15.4), DECK + 0.6), ...at(u + dir * 1.2, DECK + 84 + i * 3.1));
      }
    });
    const w = 7;
    const rows = stations(-span * 0.62, span * 1.9, 24);
    sweep(b, rows, [[w, -2.6, w, 1, pale], [-w, 1, -w, -2.6, pale], [-w, -2.6, w, -2.6, under], [-w, 0.4, w, 0.4, asphalt]]);
    for (const u of [-0.34, -0.55, 1.4, 1.65, 1.88]) b.box(-3, 3, -DECK - 4, -2.6, span * u - 1.6, span * u + 1.6, pale);
  });
  for (let u = -span * 0.6; u < span * 1.85; u += 20) for (const x of [-6, 6]) lamps.push(at(u, DECK + 7, x));
  return { geometry: b.build(), lamps, cables: new Float32Array(cables) };
}

/** Low wall between the street and the water, and the bank below it. */
export function buildWall() {
  const b = new Builder();
  const from = PORT_END - 1;
  const rows = stations(from, LAST + 170, 2);
  const cap = cloth('#b8b2bd', 0.1);
  const face = cloth('#8b8598');
  b.along(ROAD, () => {
    const x = HALF + 0.05;
    sweep(b, rows, [[x, 0, x, 0.68, face], [x - 0.05, 0.68, x - 0.05, 0.80, cap], [x - 0.05, 0.80, x + 0.35, 0.80, cap], [x + 0.35, 0.80, x + 0.30, 0.6, cap], [x + 0.30, 0.6, x + 0.5, -1.0, face], [x + 0.5, -1.0, x + 1.5, -3.2, cloth('#4d4a5c')]]);
    b.box(x, 8.2, -3, 0.24, from - 0.5, from, face);
    // A joint every few metres, and openings for the rain.
    for (let u = from + 3; u < LAST + 60; u += 5.5) {
      b.box(x - 0.012, x, 0.0, 0.68, u - 0.05, u + 0.05, cloth('#5a566a'));
      b.box(x - 0.014, x, 0.0, 0.16, u + 2.4, u + 2.75, cloth('#14121c'));
    }
  });
  return b.build();
}

/** Cables from post to post, drops to the houses, and a few across the street. */
export function buildWires() {
  const b = new Builder();
  const cable = cloth('#17151f');
  b.along(ROAD, () => {
    const post = (k: number) => (k + 0.5) * LAMP_GAP;
    const first = Math.ceil(PORT_END / LAMP_GAP - 0.5);
    const last = Math.floor((LAST + 60) / LAMP_GAP);
    const line = (from: P3, to: P3, sag: number, r: number) => b.add(tube([0, 0.25, 0.5, 0.75, 1].map((t): P3 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t]), r, 7, 3), cable);
    for (let k = first; k < last; k++) {
      [-0.72, -0.3, 0.35, 0.78].forEach((x, i) => line([-3.4 + x, 7.66, post(k)], [-3.4 + x, 7.66, post(k + 1)], 0.45 + 0.12 * ((i + k) % 3), 0.017));
      [-0.4, 0.1, 0.5].forEach((x, i) => line([-3.4 + x, 6.86, post(k)], [-3.4 + x * 0.6, 6.7, post(k + 1)], 0.65 + 0.18 * ((i * 2 + k) % 3), 0.026));
      if (post(k) < HOUSES_END) for (let d = 0; d < 3; d++) line([-3.4, 6.7, post(k)], [-4.3, 5.2 - 0.5 * d, post(k) + 5 + d * 5.5], 0.3, 0.013);
    }
  });
  return b.build();
}
