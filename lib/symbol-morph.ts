// Morphing glyphs shared by the title sequence, the door between the two
// sides and the After Hours episodes.
//
// A glyph is a set of closed outlines: filled pieces ("outers", clockwise)
// and cut-outs ("holes", counter-clockwise, so the default nonzero fill
// punches them out). Every outline is resampled to the same number of
// points, so any two glyphs can be blended point-by-point. When one glyph
// has more pieces than the other, the missing ones grow out of (or shrink
// into) a single point at the matching piece's center, like the symbols in
// an anthology title card splitting apart and fusing back together.
//
// Coordinates live roughly in [-1, 1] with y pointing down (SVG space).

export type Point = [number, number];
export type Contour = Point[];

export interface Glyph {
  outers: Contour[];
  holes: Contour[];
}

export const POINTS = 96;

// ── Geometry helpers ───────────────────────────────────────────────

const signedArea = (contour: Point[]) => {
  let area = 0;
  contour.forEach(([x, y], i) => {
    const [nx, ny] = contour[(i + 1) % contour.length];
    area += x * ny - nx * y;
  });
  return area / 2;
};

const centroid = (contour: Point[]): Point => {
  const sum = contour.reduce<Point>((acc, [x, y]) => [acc[0] + x, acc[1] + y], [0, 0]);
  return [sum[0] / contour.length, sum[1] / contour.length];
};

/** Evenly spaced points along a closed outline, starting at its top. */
function resample(vertices: Point[], count = POINTS): Contour {
  const lengths = [0];
  for (let i = 0; i < vertices.length; i++) {
    const [x, y] = vertices[i];
    const [nx, ny] = vertices[(i + 1) % vertices.length];
    lengths.push(lengths[i] + Math.hypot(nx - x, ny - y));
  }
  const total = lengths[lengths.length - 1];
  const samples: Contour = [];
  let edge = 0;
  for (let k = 0; k < count; k++) {
    const target = (k / count) * total;
    while (lengths[edge + 1] < target) edge++;
    const [x, y] = vertices[edge];
    const [nx, ny] = vertices[(edge + 1) % vertices.length];
    const span = lengths[edge + 1] - lengths[edge] || 1;
    const t = (target - lengths[edge]) / span;
    samples.push([x + (nx - x) * t, y + (ny - y) * t]);
  }
  let start = 0;
  samples.forEach(([x, y], i) => {
    const [sx, sy] = samples[start];
    if (y < sy - 1e-6 || (Math.abs(y - sy) < 1e-6 && Math.abs(x) < Math.abs(sx))) start = i;
  });
  return [...samples.slice(start), ...samples.slice(0, start)];
}

const oriented = (contour: Point[], clockwise: boolean) =>
  signedArea(contour) > 0 === clockwise ? contour : [...contour].reverse();

/** Rounded, so that two equal circles keep their order on every machine. */
const size = (contour: Contour) => Math.round(Math.abs(signedArea(contour)) * 1e6);
const byArea = (a: Contour, b: Contour) => size(b) - size(a);

/** Builds a glyph from raw outlines (any vertex count, any winding). */
export function glyph(outers: Point[][], holes: Point[][] = []): Glyph {
  return {
    outers: outers.map((c) => resample(oriented(c, true))).sort(byArea),
    holes: holes.map((c) => resample(oriented(c, false))).sort(byArea),
  };
}

/** Corner-cutting smoothing: turns a rough polygon into soft curves. */
function chaikin(points: Point[], iterations = 3): Point[] {
  let current = points;
  for (let n = 0; n < iterations; n++) {
    const next: Point[] = [];
    current.forEach(([x, y], i) => {
      const [nx, ny] = current[(i + 1) % current.length];
      next.push([x * 0.75 + nx * 0.25, y * 0.75 + ny * 0.25], [x * 0.25 + nx * 0.75, y * 0.25 + ny * 0.75]);
    });
    current = next;
  }
  return current;
}

const circle = (cx: number, cy: number, r: number, segments = 64): Point[] =>
  Array.from({ length: segments }, (_, i) => {
    const a = -Math.PI / 2 + (i / segments) * Math.PI * 2;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });

const plusVertices = (cx: number, cy: number, arm: number, half: number): Point[] => [
  [cx - half, cy - arm],
  [cx + half, cy - arm],
  [cx + half, cy - half],
  [cx + arm, cy - half],
  [cx + arm, cy + half],
  [cx + half, cy + half],
  [cx + half, cy + arm],
  [cx - half, cy + arm],
  [cx - half, cy + half],
  [cx - arm, cy + half],
  [cx - arm, cy - half],
  [cx - half, cy - half],
];

// ── The glyphs ─────────────────────────────────────────────────────

export const PLUS = glyph([plusVertices(0, 0, 0.95, 0.3)]);

/** The two dots of a clock: where After Hours begins and ends. */
export const DOTS = glyph([circle(0, -0.45, 0.24), circle(0, 0.45, 0.24)]);

/** Coding: </> */
export const CODE = glyph([
  [[-0.42, -0.66], [-0.26, -0.5], [-0.68, 0], [-0.26, 0.5], [-0.42, 0.66], [-1, 0]],
  [[0.42, -0.66], [1, 0], [0.42, 0.66], [0.26, 0.5], [0.68, 0], [0.26, -0.5]],
  [[0.12, -0.74], [0.3, -0.74], [-0.12, 0.74], [-0.3, 0.74]],
]);

/** Gaming: a controller with a d-pad and two buttons cut out. */
export const GAMEPAD = glyph(
  [
    chaikin([
      [-0.5, -0.46], [0.5, -0.46], [0.86, -0.32], [1.02, 0.34], [0.86, 0.66], [0.6, 0.62], [0.38, 0.3],
      [-0.38, 0.3], [-0.6, 0.62], [-0.86, 0.66], [-1.02, 0.34], [-0.86, -0.32],
    ]),
  ],
  [plusVertices(-0.5, -0.06, 0.22, 0.075), circle(0.42, -0.16, 0.095, 32), circle(0.62, 0.04, 0.095, 32)]
);

/** Riding: a maxi-scooter in profile, with its windscreen, step-through floor and wheels as rings. */
export const SCOOTER = glyph(
  [
    circle(-0.64, 0.5, 0.29),
    circle(0.7, 0.5, 0.29),
    chaikin(
      [
        [-1.08, -0.24], [-0.62, -0.36], [-0.2, -0.27], [-0.06, -0.12], [-0.02, 0.22], [0.25, 0.22], [0.31, -0.1],
        [0.2, -0.4], [0.02, -0.46], [0.02, -0.59], [0.24, -0.6], [0.27, -0.94], [0.37, -0.95], [0.7, -0.44],
        [1.02, -0.08], [0.94, 0.08], [0.64, 0.14], [0.42, 0.48], [0.3, 0.56], [-0.3, 0.56], [-0.42, 0.24], [-0.72, 0.13],
        [-1.0, 0.22], [-1.02, 0.0],
      ],
      1
    ),
  ],
  [circle(-0.64, 0.5, 0.13, 40), circle(0.7, 0.5, 0.13, 40)]
);

/** Fitness: chin over the bar. One outline from the bar down to the feet, with a gap inside each bent arm. */
const ARM_GAP: Point[] = [[-0.54, -0.28], [-0.2, -0.28], [-0.32, -0.08], [-0.55, 0.1]];
export const PULL_UP = glyph(
  [
    [
      [-1.05, -0.5], [1.05, -0.5], [1.05, -0.28], [0.78, -0.28], [0.82, 0.3], [0.58, 0.44], [0.28, 0.2], [0.27, 0.5],
      [0.3, 1.05], [0.08, 1.05], [0, 0.62], [-0.08, 1.05], [-0.3, 1.05], [-0.27, 0.5], [-0.28, 0.2], [-0.58, 0.44],
      [-0.82, 0.3], [-0.78, -0.28], [-1.05, -0.28],
    ],
    circle(0, -0.8, 0.25, 40),
  ],
  [ARM_GAP, ARM_GAP.map(([x, y]): Point => [-x, y])]
);

/** Intro + personal marks: coding → gaming → riding → fitness → "+" */
export const PERSONAL_SYMBOLS: Glyph[] = [CODE, GAMEPAD, SCOOTER, PULL_UP, PLUS];

// ── Blending ───────────────────────────────────────────────────────

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const collapsed = (at: Point): Contour => Array.from({ length: POINTS }, () => [at[0], at[1]] as Point);

/** Rotates `to` so its points line up with `from` (least total travel), which stops morphs from twisting. */
function align(from: Contour, to: Contour): Contour {
  let best = 0;
  let bestCost = Infinity;
  for (let shift = 0; shift < POINTS; shift += 2) {
    let cost = 0;
    for (let i = 0; i < POINTS; i += 3) {
      const [ax, ay] = from[i];
      const [bx, by] = to[(i + shift) % POINTS];
      cost += (ax - bx) ** 2 + (ay - by) ** 2;
      if (cost >= bestCost) break;
    }
    if (cost < bestCost) {
      bestCost = cost;
      best = shift;
    }
  }
  return best === 0 ? to : [...to.slice(best), ...to.slice(0, best)];
}

type Pair = { from: Contour; to: Contour }[];
const pairCache = new WeakMap<Glyph, WeakMap<Glyph, Pair>>();

const pairSlots = (from: Contour[], to: Contour[]): Pair =>
  Array.from({ length: Math.max(from.length, to.length) }, (_, i) => {
    const a = from[i] ?? collapsed(centroid(to[i]));
    const b = to[i] ?? collapsed(centroid(from[i]));
    return { from: a, to: align(a, b) };
  });

function pairsFor(a: Glyph, b: Glyph): Pair {
  let inner = pairCache.get(a);
  if (!inner) pairCache.set(a, (inner = new WeakMap()));
  let pair = inner.get(b);
  if (!pair) {
    pair = [...pairSlots(a.outers, b.outers), ...pairSlots(a.holes, b.holes)];
    inner.set(b, pair);
  }
  return pair;
}

/** Contours of `a` blended toward `b`; `amount` 0 → a, 1 → b. */
export function blendGlyphs(a: Glyph, b: Glyph, amount: number): Contour[] {
  if (amount <= 0) return [...a.outers, ...a.holes];
  return pairsFor(a, b).map(({ from, to }) =>
    from.map(([x, y], i): Point => [x + (to[i][0] - x) * amount, y + (to[i][1] - y) * amount])
  );
}

export const glyphContours = (g: Glyph): Contour[] => [...g.outers, ...g.holes];

export const toPath = (contours: Contour[], step = 1) =>
  contours
    .map((contour) => {
      const points = step > 1 ? contour.filter((_, i) => i % step === 0) : contour;
      return `M${points.map(([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`).join('L')}Z`;
    })
    .join('');

// ── Reveal metrics ─────────────────────────────────────────────────

const winding = (point: Point, contour: Contour) => {
  let wn = 0;
  const [px, py] = point;
  contour.forEach(([x, y], i) => {
    const [nx, ny] = contour[(i + 1) % contour.length];
    const cross = (nx - x) * (py - y) - (px - x) * (ny - y);
    if (y <= py && ny > py && cross > 0) wn++;
    else if (y > py && ny <= py && cross < 0) wn--;
  });
  return wn;
};

const segmentDistance = ([px, py]: Point, [ax, ay]: Point, [bx, by]: Point) => {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

const metricsCache = new WeakMap<Glyph, { anchor: Point; clearance: number }>();

/**
 * The point deepest inside the glyph and how far it is from the nearest
 * edge. The theme reveal grows the glyph around this point, until that
 * clearance is larger than the viewport, so every glyph ends up covering
 * the screen, even ones with gaps or holes.
 */
export function revealMetrics(g: Glyph) {
  const cached = metricsCache.get(g);
  if (cached) return cached;
  const contours = glyphContours(g);
  let best = { anchor: [0, 0] as Point, clearance: 0 };
  for (let gx = -1.1; gx <= 1.1; gx += 0.05) {
    for (let gy = -1.1; gy <= 1.1; gy += 0.05) {
      const point: Point = [gx, gy];
      if (contours.reduce((sum, c) => sum + winding(point, c), 0) === 0) continue;
      let clearance = Infinity;
      contours.forEach((c) =>
        c.forEach((a, i) => {
          clearance = Math.min(clearance, segmentDistance(point, a, c[(i + 1) % c.length]));
        })
      );
      if (clearance > best.clearance) best = { anchor: point, clearance };
    }
  }
  metricsCache.set(g, best);
  return best;
}
