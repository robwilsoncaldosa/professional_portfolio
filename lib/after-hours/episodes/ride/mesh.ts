import { BufferAttribute, BufferGeometry, Color } from 'three';
import type { Line } from './route';

/**
 * Small surface-modelling kit. Everything is a grid that is interpolated
 * through hand-placed points, so panels curve the way moulded plastic does.
 * Points are [x right, y up, u forward] in metres; the builder flips u to
 * three's -z when it writes vertices.
 */
export type P3 = readonly [x: number, y: number, u: number];
type Grid = number[][][];

export const Kind = {
  paint: 0,
  cloth: 1,
  metal: 2,
  glass: 3,
  head: 4,
  drl: 5,
  tail: 6,
  signal: 7,
  dash: 8,
  glow: 9,
  phone: 10,
  bar: 11,
} as const;

export interface Surface {
  color: string;
  kind?: number;
  /** 0..1 strength of the crisp highlight. */
  gloss?: number;
  /** Extra multiplier for glowing kinds, or baked darkness for the rest. */
  level?: number;
  /** Cloth that moves in the wind, 0..1 per vertex. DYE values mark walls whose colour each copy brings along. */
  flap?: (x: number, y: number, u: number) => number;
}

/** Pass one of these as `flap` to let every placed copy bring its own colour. */
export const DYE = { a: () => -1, b: () => -2 };

function spline(points: ReadonlyArray<readonly number[]>, t: number): number[] {
  const last = points.length - 1;
  const f = Math.min(Math.max(t, 0), 1) * last;
  const i = Math.min(Math.floor(f), last - 1);
  const k = f - i;
  const b = points[i];
  const c = points[i + 1];
  return b.map((_, d) => {
    const p1 = b[d];
    const p2 = c[d];
    const p0 = i > 0 ? points[i - 1][d] : 2 * p1 - p2;
    const p3 = i + 2 <= last ? points[i + 2][d] : 2 * p2 - p1;
    const m1 = (p2 - p0) / 2;
    const m2 = (p3 - p1) / 2;
    const k2 = k * k;
    const k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * p1 + (k3 - 2 * k2 + k) * m1 + (3 * k2 - 2 * k3) * p2 + (k3 - k2) * m2;
  });
}

export function curve(points: ReadonlyArray<readonly number[]>, steps: number): number[][] {
  return Array.from({ length: steps + 1 }, (_, i) => spline(points, i / steps));
}

const sub = (a: readonly number[], b: readonly number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: readonly number[], b: readonly number[]) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: readonly number[]) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A smooth sheet through a net of points (rows x columns). */
export function sheet(net: ReadonlyArray<ReadonlyArray<P3>>, rows: number, cols: number): Grid {
  const across = net.map((row) => curve(row, cols));
  const grid: Grid = Array.from({ length: rows + 1 }, () => []);
  for (let c = 0; c <= cols; c++) {
    const down = curve(across.map((row) => row[c]), rows);
    for (let r = 0; r <= rows; r++) grid[r][c] = down[r];
  }
  return grid;
}

export interface Ring {
  at: P3;
  /** Half width and half height of the section. */
  w: number;
  h: number;
  /** 2 is an ellipse, higher values are boxier. */
  n?: number;
}

/**
 * A closed body swept along ring centres. The section stays upright relative
 * to `up`; with 'free' it is carried along the curve without twisting.
 */
export function loft(rings: readonly Ring[], steps: number, around: number, up: P3 | 'free' = [0, 1, 0]): Grid {
  const rows = curve(rings.map((r) => [...r.at, r.w, r.h, r.n ?? 2]), steps);
  let carried: readonly number[] | null = null;
  return rows.map((row, i) => {
    const ahead = rows[Math.min(i + 1, steps)];
    const behind = rows[Math.max(i - 1, 0)];
    const forward = unit(sub(ahead, behind));
    const reference: readonly number[] = up === 'free' ? (carried ?? (Math.abs(forward[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0])) : up;
    const side = unit(cross(reference, forward));
    const lift = unit(cross(forward, side));
    carried = lift;
    const w = Math.max(row[3], 0.0004);
    const h = Math.max(row[4], 0.0004);
    const e = 2 / Math.max(row[5], 1);
    return Array.from({ length: around + 1 }, (_, j) => {
      const a = (j / around) * Math.PI * 2;
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      const x = Math.sign(cx) * Math.abs(cx) ** e * w;
      const y = Math.sign(cy) * Math.abs(cy) ** e * h;
      return [0, 1, 2].map((d) => row[d] + side[d] * x + lift[d] * y);
    });
  });
}

export function tube(points: readonly P3[], radius: number | readonly number[], steps: number, around = 10, flat = 1): Grid {
  const radii = typeof radius === 'number' ? points.map(() => radius) : radius;
  return loft(points.map((at, i) => ({ at, w: radii[i], h: radii[i] * flat })), steps, around, flat === 1 ? 'free' : [0, 1, 0]);
}

/** Revolve [x, radius] pairs around an axle parallel to x. */
export function wheelLathe(profile: ReadonlyArray<readonly [number, number]>, steps: number, around: number, centre: P3): Grid {
  const smooth = curve(profile, steps);
  return smooth.map(([x, r]) =>
    Array.from({ length: around + 1 }, (_, j) => {
      const a = (j / around) * Math.PI * 2;
      return [centre[0] + x, centre[1] + Math.sin(a) * r, centre[2] + Math.cos(a) * r];
    })
  );
}

/** Evaluate a parametric surface. */
export function surface(fn: (a: number, b: number) => P3, rows: number, cols: number): Grid {
  return Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: cols + 1 }, (_, c) => [...fn(r / rows, c / cols)]));
}

/**
 * Cut a shape out of an existing panel and lift it by `out` metres. `shape`
 * maps the unit square to the panel's own 0..1 row and column coordinates.
 */
export function inlay(grid: Grid, shape: (a: number, b: number) => readonly [row: number, col: number], out: number, rows: number, cols: number): Grid {
  const at = (r: number, c: number) => {
    const fr = Math.min(Math.max(r, 0), 1) * (grid.length - 1);
    const fc = Math.min(Math.max(c, 0), 1) * (grid[0].length - 1);
    const i = Math.min(Math.floor(fr), grid.length - 2);
    const j = Math.min(Math.floor(fc), grid[0].length - 2);
    return [0, 1, 2].map((d) => {
      const top = grid[i][j][d] + (grid[i][j + 1][d] - grid[i][j][d]) * (fc - j);
      const low = grid[i + 1][j][d] + (grid[i + 1][j + 1][d] - grid[i + 1][j][d]) * (fc - j);
      return top + (low - top) * (fr - i);
    });
  };
  const every = grid.flat();
  const centre = [0, 1, 2].map((d) => every.reduce((sum, q) => sum + q[d], 0) / every.length);
  // One-sided panels curve around the middle of the machine, not their own.
  if (Math.min(...every.map((q) => q[0])) > 0) centre[0] = 0;
  return surface((a, b) => {
    const [r, c] = shape(a, b);
    const p = at(r, c);
    const n = unit(cross(sub(at(r, c + 0.04), at(r, c - 0.04)), sub(at(r + 0.04, c), at(r - 0.04, c))));
    const from = sub(p, centre);
    const flip = n[0] * from[0] + n[1] * from[1] * 0.2 + n[2] * from[2] < 0 ? -1 : 1;
    return [p[0] + n[0] * out * flip, p[1] + n[1] * out * flip, p[2] + n[2] * out * flip];
  }, rows, cols);
}

const mapGrid = (grid: Grid, fn: (p: number[]) => number[]): Grid => grid.map((row) => row.map(fn));

export class Builder {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly tint: number[] = [];
  private readonly mat: number[] = [];
  private readonly flap: number[] = [];
  private readonly road: number[] = [];
  private readonly index: number[] = [];
  private part = 0;
  private frame: ((p: readonly number[]) => number[]) | null = null;
  private line: Line | null = null;

  /** Everything `draw` adds follows a line: x is metres right of it, u metres along it. */
  along(line: Line, draw: () => void): this {
    const outer = this.line;
    this.line = line;
    draw();
    this.line = outer;
    return this;
  }

  /** Everything `draw` adds is placed at a point and turned about the vertical; yaw 0 faces forward, positive turns right. */
  place(at: P3, yaw: number, draw: () => void, scale = 1): this {
    const outer = this.frame;
    const c = Math.cos(yaw) * scale;
    const s = Math.sin(yaw) * scale;
    this.frame = ([x, y, u]) => {
      const p = [at[0] + x * c + u * s, at[1] + y * scale, at[2] - x * s + u * c];
      return outer ? outer(p) : p;
    };
    draw();
    this.frame = outer;
    return this;
  }

  /** Four corners in reading order: top left, top right, bottom left, bottom right. */
  quad(a: P3, b: P3, c: P3, d: P3, look: Surface, options: { same?: boolean; mirror?: boolean } = {}): this {
    return this.add([[[...a], [...b]], [[...c], [...d]]], look, options);
  }

  /** Sharp-edged box between two corners. */
  box(x0: number, x1: number, y0: number, y1: number, u0: number, u1: number, look: Surface, options: { same?: boolean; mirror?: boolean } = {}): this {
    const rest = { ...options, same: true };
    this.quad([x0, y1, u1], [x1, y1, u1], [x0, y0, u1], [x1, y0, u1], look, options);
    this.quad([x1, y1, u0], [x0, y1, u0], [x1, y0, u0], [x0, y0, u0], look, rest);
    this.quad([x0, y1, u0], [x0, y1, u1], [x0, y0, u0], [x0, y0, u1], look, rest);
    this.quad([x1, y1, u1], [x1, y1, u0], [x1, y0, u1], [x1, y0, u0], look, rest);
    this.quad([x0, y1, u0], [x1, y1, u0], [x0, y1, u1], [x1, y1, u1], look, rest);
    return this.quad([x0, y0, u1], [x1, y0, u1], [x0, y0, u0], [x1, y0, u0], look, rest);
  }

  /**
   * Add a grid. `lip` folds the border inwards by that many metres so an
   * open panel shows a moulded edge instead of a paper-thin one. `same`
   * joins the previous part, so no ink line is drawn between the two.
   */
  add(grid: Grid, surfaceLook: Surface, options: { mirror?: boolean; lip?: number; closed?: boolean; same?: boolean } = {}): this {
    if (!options.same) this.part += 1;
    const id = ((this.part * 0.37) % 1) * 0.92 + 0.06;
    this.write(grid, surfaceLook, id, options.lip ?? 0, options.closed ?? false);
    if (options.mirror) {
      this.write(mapGrid(grid, ([x, y, u]) => [-x, y, u]), surfaceLook, id, options.lip ?? 0, options.closed ?? false);
    }
    return this;
  }

  private vertex(p: readonly number[], n: readonly number[], look: Surface, rgb: Color, id: number, local: readonly number[]) {
    this.position.push(p[0], p[1], -p[2]);
    this.normal.push(n[0], n[1], -n[2]);
    this.tint.push(rgb.r, rgb.g, rgb.b);
    this.mat.push(id, look.gloss ?? 0.3, look.level ?? 1, look.kind ?? Kind.paint);
    this.flap.push(look.flap ? look.flap(local[0], local[1], local[2]) : 0);
    if (this.line) this.road.push(local[0], local[2]);
  }

  private write(source: Grid, look: Surface, id: number, lip: number, closed: boolean) {
    const local = this.frame ? mapGrid(source, this.frame) : source;
    const { line } = this;
    const grid = line
      ? mapGrid(local, ([x, y, u]) => {
          const [wx, wy, wz] = line.spot(u, x, y);
          return [wx, wy, -wz];
        })
      : local;
    const rgb = new Color(look.color);
    const rows = grid.length;
    const cols = grid[0].length;
    const start = this.position.length / 3;
    const normals: number[][][] = [];
    for (let r = 0; r < rows; r++) {
      normals[r] = [];
      for (let c = 0; c < cols; c++) {
        const seam = closed && (c === 0 || c === cols - 1);
        const left = seam ? grid[r][cols - 2] : grid[r][Math.max(c - 1, 0)];
        const right = seam ? grid[r][1] : grid[r][Math.min(c + 1, cols - 1)];
        // At a pole the row collapses to a point; borrow the next row's direction.
        let du = sub(right, left);
        if (Math.hypot(du[0], du[1], du[2]) < 0.0012) {
          const inner = grid[r === 0 ? 1 : r - 1];
          du = sub(seam ? inner[1] : inner[Math.min(c + 1, cols - 1)], seam ? inner[cols - 2] : inner[Math.max(c - 1, 0)]);
        }
        const dv = sub(grid[Math.min(r + 1, rows - 1)][c], grid[Math.max(r - 1, 0)][c]);
        const n = unit(cross(du, dv));
        normals[r][c] = n;
        this.vertex(grid[r][c], n, look, rgb, id, local[r][c]);
      }
    }
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = start + r * cols + c;
        this.index.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols);
      }
    }
    if (lip <= 0) return;
    const middle = grid[Math.floor(rows / 2)][Math.floor(cols / 2)];
    const facing = normals[Math.floor(rows / 2)][Math.floor(cols / 2)];
    const outward = Math.sign(facing[0] * middle[0] + facing[1] * (middle[1] - 0.55) + facing[2] * middle[2]) || 1;
    const border: [number, number][] = [];
    for (let c = 0; c < cols; c++) border.push([0, c]);
    for (let r = 1; r < rows; r++) border.push([r, cols - 1]);
    for (let c = cols - 2; c >= 0; c--) border.push([rows - 1, c]);
    for (let r = rows - 2; r >= 0; r--) border.push([r, 0]);
    const base = this.position.length / 3;
    border.forEach(([r, c], i) => {
      const p = grid[r][c];
      const n = normals[r][c].map((v) => v * outward);
      const [pr, pc] = border[Math.max(i - 1, 0)];
      const [qr, qc] = border[Math.min(i + 1, border.length - 1)];
      const along = unit(sub(grid[qr][qc], grid[pr][pc]));
      const out = unit(cross(along, n));
      const mix = unit([out[0] + n[0] * 0.4, out[1] + n[1] * 0.4, out[2] + n[2] * 0.4]);
      this.vertex(p, mix, look, rgb, id, local[r][c]);
      this.vertex([p[0] - n[0] * lip, p[1] - n[1] * lip, p[2] - n[2] * lip], out, look, rgb, id, local[r][c]);
      if (i > 0) {
        const a = base + (i - 1) * 2;
        this.index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    });
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    geometry.setAttribute('aTint', new BufferAttribute(new Float32Array(this.tint), 3));
    geometry.setAttribute('aMat', new BufferAttribute(new Float32Array(this.mat), 4));
    geometry.setAttribute('aFlap', new BufferAttribute(new Float32Array(this.flap), 1));
    if (this.road.length) geometry.setAttribute('aRoad', new BufferAttribute(new Float32Array(this.road), 2));
    geometry.setIndex(this.index);
    return geometry;
  }
}
