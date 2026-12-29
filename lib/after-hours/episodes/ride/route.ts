import type { Vector3 } from 'three';

/** The lie of the land in metres: +x is right on the plan, +z is down. */
const SCALE = 0.42;
export const mapPoint = (x: number, y: number): [number, number] => [(x - 650) * SCALE, (y - 255) * SCALE];

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** A smooth path with an even step, so `s` is metres along it. Beyond both ends it runs on straight. */
export class Line {
  readonly length: number;
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly z: Float32Array;
  private readonly h: Float32Array;

  /** Points are [map x, map y, height]. `round` is how many metres of corner are smoothed away. */
  constructor(points: readonly (readonly [number, number, number?])[], round: number, private readonly step = 1) {
    const p = points.map(([mx, my, y = 0]) => [...mapPoint(mx, my), y]);
    const raw: number[][] = [];
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
      const n = Math.max(4, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 4));
      for (let j = 0; j < n; j++) {
        const t = j / n;
        raw.push([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
      }
    }
    raw.push(p[p.length - 1]);
    let even = resample(raw, step);
    const reach = Math.round(round / step);
    for (let pass = 0; pass < 2 && reach > 0; pass++) {
      even = even.map((_, i) => {
        // The window shrinks near the ends, which keeps them where they were drawn.
        const r = Math.min(reach, i, even.length - 1 - i);
        const sum = [0, 0, 0];
        for (let j = -r; j <= r; j++) for (let k = 0; k < 3; k++) sum[k] += even[i + j][k];
        return sum.map((v) => v / (2 * r + 1));
      });
    }
    even = resample(even, step);
    const n = even.length;
    this.length = (n - 1) * step;
    this.x = Float32Array.from(even, (e) => e[0]);
    this.z = Float32Array.from(even, (e) => e[1]);
    this.y = Float32Array.from(even, (e) => e[2]);
    this.h = new Float32Array(n);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const a = even[Math.max(0, i - 1)];
      const b = even[Math.min(n - 1, i + 1)];
      let h = Math.atan2(b[0] - a[0], -(b[1] - a[1]));
      if (i > 0) while (h - last > Math.PI) h -= Math.PI * 2;
      if (i > 0) while (h - last < -Math.PI) h += Math.PI * 2;
      this.h[i] = last = h;
    }
  }

  private read(values: Float32Array, s: number) {
    const f = clamp(s / this.step, 0, values.length - 1);
    const i = Math.min(Math.floor(f), values.length - 2);
    return values[i] + (values[i + 1] - values[i]) * (f - i);
  }

  /** 0 is north, a quarter turn is east. */
  heading(s: number) {
    return this.read(this.h, s);
  }

  /** Turn per metre, positive to the right. */
  bend(s: number) {
    return (this.heading(s + 3) - this.heading(s - 3)) / 6;
  }

  /** The point `lat` metres right of the line and `up` metres over it. */
  spot(s: number, lat = 0, up = 0): [x: number, y: number, z: number] {
    const h = this.heading(s);
    const past = s - clamp(s, 0, this.length);
    return [
      this.read(this.x, s) + Math.sin(h) * past + Math.cos(h) * lat,
      this.read(this.y, s) + up,
      this.read(this.z, s) - Math.cos(h) * past + Math.sin(h) * lat,
    ];
  }

  /** Same as `spot` for every frame: writes into `target` and returns the heading. */
  at(s: number, lat: number, up: number, target: Vector3) {
    const h = this.heading(s);
    const past = s - clamp(s, 0, this.length);
    target.x = this.read(this.x, s) + Math.sin(h) * past + Math.cos(h) * lat;
    target.y = this.read(this.y, s) + up;
    target.z = this.read(this.z, s) - Math.cos(h) * past + Math.sin(h) * lat;
    return h;
  }

  /** Metres along the line at the point nearest to a place on the map. */
  near(mx: number, my: number) {
    const [x, z] = mapPoint(mx, my);
    let best = 0;
    let least = Infinity;
    for (let i = 0; i < this.x.length; i++) {
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (d < least) [least, best] = [d, i];
    }
    return best * this.step;
  }
}

function resample(points: number[][], step: number): number[][] {
  const out = [points[0]];
  let need = step;
  for (let i = 1; i < points.length; i++) {
    let a = points[i - 1];
    const b = points[i];
    let l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (l >= need) {
      const k = need / l;
      const q = a.map((v, d) => v + (b[d] - v) * k);
      out.push(q);
      a = q;
      l -= need;
      need = step;
    }
    need -= l;
  }
  return out;
}

/** The way home. */
export const ROAD = new Line([
  [250, 133], [300, 135], [360, 138], [410, 143], [440, 150], [470, 161], [500, 178], [540, 206], [585, 234], [625, 251], [655, 257],
  [690, 254], [730, 241], [765, 221], [787, 195], [798, 168], [810, 143], [830, 124], [858, 114], [900, 112], [950, 115], [1000, 121],
  [1050, 130], [1100, 140], [1150, 149], [1200, 156], [1250, 166], [1300, 184], [1338, 210], [1364, 243], [1392, 281], [1440, 322],
  [1500, 364], [1560, 407], [1690, 506], [1820, 618], [1950, 760],
], 5);

/** Two ramps over the bay: apart in the west, side by side in the middle, apart again, then one road out to the pylons. */
export const RAMP_NORTH = new Line([
  [-260, 420, 4], [0, 403, 7], [230, 385, 10], [440, 365, 13.5], [560, 350, 15], [630, 335, 15.5], [700, 310, 16], [770, 282, 16.4], [870, 243, 17],
  [980, 209, 17.6], [1070, 193, 18], [1180, 194, 18.5], [1250, 204, 18.8], [1340, 235, 19.4], [1428, 284, 20.4], [1560, 372, 22.5], [1700, 478, 26], [1850, 604, 30], [1950, 700, 33],
], 6, 2);
export const RAMP_SOUTH = new Line([
  [-260, 478, 4], [0, 467, 6.5], [60, 468, 7], [140, 481, 8], [220, 487, 9], [300, 484, 10], [360, 474, 11], [425, 455, 12], [500, 421, 13.2], [560, 394, 14],
  [630, 366, 15], [700, 337, 15.8], [770, 306, 16.4], [870, 266, 17], [980, 237, 17.6], [1060, 222, 18], [1120, 218, 18.2], [1190, 220, 18.5], [1260, 233, 18.8],
  [1340, 262, 19.4], [1428, 308, 20.4], [1560, 394, 22.5], [1700, 498, 26],
], 6, 2);
export const COAST = new Line([[-700, 484, 3.4], [0, 440, 3.4], [700, 396, 3.4], [1000, 377, 5.0], [1300, 358, 8.4], [1428, 360, 9.2], [1540, 420, 9.2], [1680, 540, 8.4], [1800, 690, 6.4], [1860, 900, 3.8], [1860, 1500, 3.4]], 12, 2);

/** The main span: its two towers. */
export const TOWERS = [mapPoint(2000, 760), mapPoint(2420, 1418)] as const;
export const DECK = 34;

/** Half width of the street, and the height of the water under it. */
export const HALF = 3;
export const SEA = -1.7;
/** Street lamps stand on the side of the houses, taller ones light the port. */
export const LAMP_GAP = 22;
export const LAMP = { lat: -2.0, y: 5.3 };
export const PORT_GAP = 32;
export const PORT_LAMP = { lat: -5.6, y: 7.6 };
/** The port's concrete, in metres right of the road and along it. */
export const APRON = { left: -52, right: 8.2, from: -48 };

/** Landmarks, in metres along the way home. */
export const PARKED = ROAD.near(330, 137);
export const PORT_END = ROAD.near(441, 150);
export const POINT = ROAD.near(655, 257);
export const COVE = ROAD.near(830, 124);
export const HOUSES_END = ROAD.near(1168, 151);
export const UNDER = ROAD.near(1366, 246);
export const LAST = ROAD.near(1484, 353);
