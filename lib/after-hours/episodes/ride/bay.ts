import { COAST, HALF, HOUSES_END, LAMP_GAP, LAST, Line, MARKET, MAST_GAP, PORT_END, RAMP_NORTH, RAMP_SOUTH, ROAD, SEA, TUNNEL } from './route';
import { Builder, Kind, tube, type P3, type Surface } from './mesh';
import { cloth, iron } from './town';

/** The road over the water: ramps on tall piers, a lower road below them. */
const pale: Surface = { color: '#a9a294', kind: Kind.cloth, gloss: 0.1 };
const under: Surface = { color: '#6c6872', kind: Kind.cloth, gloss: 0 };
const seawall: Surface = { color: '#a19b90', kind: Kind.cloth, gloss: 0.1 };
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

/** Girders side by side under a slab, with a solid parapet. The shader draws the gaps between them. */
function deck(b: Builder, line: Line, step: number) {
  b.along(line, () => {
    const rows = stations(0, line.length, step);
    const w = DECK_HALF;
    const right: [number, number, number, number, Surface][] = [
      [4.3, -2.1, 4.3, -0.6, pale], [4.3, -0.6, w, -0.45, under], [w, -0.45, w, 0.9, pale], [w, 0.9, w - 0.35, 0.9, pale], [w - 0.35, 0.9, w - 0.35, 0, pale],
    ];
    sweep(b, rows, [
      [-4.3, -2.1, 4.3, -2.1, under], [-w, 0, w, 0, asphalt],
      ...right, ...right.map(([x0, y0, x1, y1, look]): [number, number, number, number, Surface] => [-x1, y1, -x0, y0, look]),
    ]);
  });
}

/**
 * Piers in pairs: two square shafts with their edges taken off, a beam across
 * their heads, and one thick footing that stands clear of the water on piles.
 */
function piers(b: Builder, line: Line, gap: number, skip: (s: number) => boolean) {
  const shaded = { same: true };
  for (let s = gap * 0.4; s < line.length; s += gap) {
    if (skip(s)) continue;
    const [x, y, z] = line.spot(s);
    const top = y - 2.1;
    // Where a ramp comes down to the ground it needs no legs.
    if (top < 2) continue;
    b.place([x, 0, -z], line.heading(s), () => {
      const foot = SEA + 2.2;
      for (const side of [-3.1, 3.1]) {
        const [w, c] = [1.12, 0.24];
        const ring: [number, number][] = [[w, -w + c], [w, w - c], [w - c, w], [-w + c, w], [-w, w - c], [-w, -w + c], [-w + c, -w], [w - c, -w]];
        ring.forEach(([ax, au], i) => {
          const [bx, bu] = ring[(i + 1) % 8];
          b.quad([side + ax, top - 1.7, au], [side + bx, top - 1.7, bu], [side + ax, foot, au], [side + bx, foot, bu], pale, { same: i > 0 });
        });
      }
      // Crosshead: deep over the shafts, thin at the tips.
      const beam: P3[] = [[-5.0, top - 0.75, 0], [-4.2, top - 1.9, 0], [4.2, top - 1.9, 0], [5.0, top - 0.75, 0]];
      for (const u of [-1.35, 1.35]) b.quad([-5.0, top, u], [5.0, top, u], [-4.2, top - 1.9, u], [4.2, top - 1.9, u], pale, { same: u > 0 });
      beam.slice(1).forEach((p, i) => b.quad([beam[i][0], beam[i][1], -1.35], [p[0], p[1], -1.35], [beam[i][0], beam[i][1], 1.35], [p[0], p[1], 1.35], under, shaded));
      for (const e of [-5.0, 5.0]) b.quad([e, top, -1.35], [e, top, 1.35], [e, top - 0.75, -1.35], [e, top - 0.75, 1.35], pale, shaded);
      b.box(-5.6, 5.6, foot - 1.35, foot, -2.7, 2.7, pale);
      for (const px of [-4.6, -1.6, 1.6, 4.6]) for (const pu of [-1.8, 1.8]) b.box(px - 0.5, px + 0.5, SEA - 1, foot - 1.35, pu - 0.5, pu + 0.5, cloth('#2b2833'), { same: px > -4 });
    });
  }
}

/** Lamp masts in the middle of a deck, an arm to each side. Returns where their light is. */
function masts(b: Builder, line: Line, gap: number, height: number, reach: number, out: P3[]) {
  for (let s = gap / 2; s < line.length; s += gap) {
    if (line === COAST && s > TUNNEL.from - 2 && s < TUNNEL.to + 3) continue;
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
  /** What hangs under the road. The mirrored view must leave it out, or it would lie on the wet surface like a lid. */
  below?: ReturnType<Builder['build']>;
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
    const coast = COAST.nearest(x, z);
    const [cx, , cz] = COAST.spot(coast);
    if (Math.hypot(cx - x, cz - z) < 14) return true;
    // A longer span leaves the channel opposite the landing open to boats.
    if (line === RAMP_NORTH && Math.abs(coast - MARKET) < 22) return true;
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

  // Coast road: low, straight, wide, a sea wall of cast lengths on each side.
  const bent = new Builder();
  const below = new Builder();
  const rows = stations(0, COAST.length, 4);
  bent.along(COAST, () => {
    // The tunnel has walls of its own.
    for (const part of [stations(0, TUNNEL.from, 4), stations(TUNNEL.to, COAST.length, 4)]) sweep(bent, part, [
      [10.05, -1.6, 10.05, 0.86, seawall], [10.05, 0.86, 9.98, 0.95, seawall], [9.98, 0.95, 9.62, 0.95, seawall], [9.62, 0.95, 9.56, 0.86, seawall], [9.56, 0.86, 9.7, 0, seawall],
      [-10, 0.95, -10, -1.6, seawall], [-9.6, 0.95, -10, 0.95, seawall], [-9.7, 0, -9.6, 0.95, seawall], [-0.3, 0.9, 0.3, 0.9, seawall], [-0.3, 0, -0.3, 0.9, seawall], [0.3, 0.9, 0.3, 0, seawall],
    ]);
  });
  below.along(COAST, () => {
    sweep(below, rows, [[-10, -1.6, 10, -1.6, under]]);
    // Ribs on the outside, a girder under each half.
    for (let s = 4; s < COAST.length; s += 6.5) for (const x of [-10.03, 10.08]) below.box(x - 0.05, x + 0.05, -1.6, 0.7, s - 0.14, s + 0.14, under, { same: true });
    sweep(below, rows, [-7, -2.4, 2.4, 7].flatMap((x): [number, number, number, number, Surface][] => [[x - 0.35, -2.1, x + 0.35, -2.1, pale], [x + 0.35, -2.1, x + 0.35, -1.6, pale], [x - 0.35, -1.6, x - 0.35, -2.1, pale]]));
  });
  for (let s = 10; s < COAST.length; s += 26) {
    const [x, y, z] = COAST.spot(s);
    below.place([x, 0, -z], COAST.heading(s), () => {
      for (const side of [-6, 6]) below.box(side - 0.8, side + 0.8, SEA - 1, y - 1.6, -0.6, 0.6, under, { same: side > 0 });
    });
  }
  masts(b, COAST, MAST_GAP, 8, 2.2, lamps);
  return { geometry: b.build(), road: bent.build(), below: below.build(), lamps };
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
