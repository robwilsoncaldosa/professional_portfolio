import { BufferAttribute, BufferGeometry, ExtrudeGeometry, Path, Shape, TorusGeometry, type Color } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Smooth parts. Every point has a colour, and its gloss as the fourth number; below zero it shines by itself. */

const finish = (position: number[], normal: number[], colour: number[], index: number[]) => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colour), 4));
  geometry.setIndex(index);
  return geometry;
};

export type Profile = readonly (readonly [radius: number, height: number])[];

/** Turned on a lathe around y. Gentle bends come out round, sharp ones stay sharp; with `faces` it has flat sides, like a pencil. */
export function turned(parts: readonly { profile: Profile; colour: Color; gloss: number }[], around = 32, faces = false) {
  const position: number[] = [], normal: number[] = [], colours: number[] = [], index: number[] = [];
  for (const { profile, colour, gloss } of parts) {
    const slopes = profile.slice(1).map(([r, y], i) => {
      const dr = r - profile[i][0], dy = y - profile[i][1], long = Math.hypot(dr, dy) || 1;
      return [dy / long, -dr / long] as const;
    });
    slopes.forEach((own, i) => {
      const ends = [slopes[i - 1], slopes[i + 1]].map((next) => {
        if (!next || own[0] * next[0] + own[1] * next[1] < 0.72) return own;
        const x = own[0] + next[0], y = own[1] + next[1], long = Math.hypot(x, y);
        return [x / long, y / long] as const;
      });
      for (let a = 0; a < around; a++) {
        const first = position.length / 3;
        for (const step of [a, a + 1]) {
          const angle = (step / around) * Math.PI * 2, facing = faces ? ((a + 0.5) / around) * Math.PI * 2 : angle;
          [0, 1].forEach((end) => {
            const [r, y] = profile[i + end], [out, up] = ends[end];
            position.push(Math.cos(angle) * r, y, Math.sin(angle) * r);
            normal.push(Math.cos(facing) * out, up, Math.sin(facing) * out);
            colours.push(colour.r, colour.g, colour.b, gloss);
          });
        }
        index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
      }
    });
  }
  return finish(position, normal, colours, index);
}

const painted = (geometry: BufferGeometry, colour: Color, gloss: number) => {
  const plain = geometry.index ? geometry : geometry.setIndex(Array.from({ length: geometry.getAttribute('position').count }, (_, i) => i));
  const made = finish(Array.from(plain.getAttribute('position').array), Array.from(plain.getAttribute('normal').array), [], Array.from(plain.index!.array));
  made.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: made.getAttribute('position').count }, () => [colour.r, colour.g, colour.b, gloss]).flat()), 4));
  geometry.dispose();
  return made;
};

/** Half a ring, for the handle of a mug. */
export const handle = (radius: number, thick: number, colour: Color, gloss: number) => painted(new TorusGeometry(radius, thick, 10, 20, Math.PI), colour, gloss);

/** The pointer of a mouse, `grown` by a rim. Its tip is at 0, 0. */
export function arrow(colour: Color, gloss: number, grown: number, deep: number) {
  const points = [[0, 0], [0, -0.60], [0.135, -0.475], [0.225, -0.685], [0.32, -0.645], [0.232, -0.44], [0.42, -0.425]] as const;
  const middle = [0.13, -0.34];
  const shape = new Shape();
  points.forEach(([x, y], i) => {
    const dx = x - middle[0], dy = y - middle[1], long = Math.hypot(dx, dy);
    const at = [x + (dx / long) * grown, y + (dy / long) * grown] as const;
    if (i) shape.lineTo(...at);
    else shape.moveTo(...at);
  });
  return painted(new ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false }), colour, gloss);
}

const rounded = <T extends Path>(path: T, wide: number, high: number, corner: number, y: number) => {
  const x = wide / 2 - corner, up = y + high - corner, low = y + corner;
  path.moveTo(-x, y).lineTo(x, y);
  path.absarc(x, low, corner, -Math.PI / 2, 0, false).absarc(x, up, corner, 0, Math.PI / 2, false);
  path.absarc(-x, up, corner, Math.PI / 2, Math.PI, false).absarc(-x, low, corner, Math.PI, Math.PI * 1.5, false);
  return path;
};

/** A moulded case with a window in it. y = 0 is the lower edge of the window, which is `up` above the lower edge of the case. */
export function casing(outside: { wide: number; high: number; deep: number; corner: number }, inside: { wide: number; high: number; corner: number; up: number }, colour: Color, gloss: number) {
  const BEVEL = 0.13;
  const shape = rounded(new Shape(), outside.wide, outside.high, outside.corner, -inside.up);
  shape.holes.push(rounded(new Path(), inside.wide, inside.high, inside.corner, 0));
  const cut = new ExtrudeGeometry(shape, { depth: outside.deep - BEVEL * 2, bevelThickness: BEVEL, bevelSize: BEVEL, bevelOffset: -BEVEL, bevelSegments: 6, curveSegments: 14 });
  cut.deleteAttribute('uv');
  cut.deleteAttribute('normal');
  const smooth = mergeVertices(cut, 1e-4);
  smooth.computeVertexNormals();
  cut.dispose();
  return painted(smooth.translate(0, 0, BEVEL - outside.deep / 2), colour, gloss);
}

/** A heart out of large square pixels, as games draw it. */
export function heart(colour: Color, gloss: number) {
  const ROWS = [1, 0, 0, 1, 2, 3], PIXEL = 0.052;
  // Down the left edge, and back up the right one.
  const left: [number, number][] = [[3, 1], [3, 0]];
  ROWS.forEach((from, i) => left.push([from, i], [from, i + 1]));
  const shape = new Shape();
  [...left, ...left.map(([x, y]) => [7 - x, y] as const).reverse()].forEach(([x, y], i) => (i ? shape.lineTo((x - 3.5) * PIXEL, (3 - y) * PIXEL) : shape.moveTo((x - 3.5) * PIXEL, (3 - y) * PIXEL)));
  return painted(new ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.035), colour, gloss);
}

/** An open book's page: how high the paper lies, from the fold (0) to the outer edge (1). */
export const paperAt = (u: number) => 0.045 + (1 - Math.exp(-u * 15)) * (0.31 - 0.13 * u);

/** All pages of one half as one block of paper. `page` holds where on the sheet a point is, and whether it is the top. */
export function pages(side: number, wide: number, deep: number) {
  const position: number[] = [], normal: number[] = [], page: number[] = [], index: number[] = [];
  const STEPS = 28, FLOOR = 0.03;
  const quad = () => {
    const at = position.length / 3;
    index.push(at - 4, at - 3, at - 2, at - 2, at - 3, at - 1);
  };
  const point = (x: number, y: number, z: number, n: readonly [number, number, number], p: readonly [number, number, number]) => {
    position.push(x, y, z);
    normal.push(...n);
    page.push(...p);
  };
  for (let i = 0; i < STEPS; i++) {
    // Finer where the paper bends.
    const ends = [i, i + 1].map((k) => (k / STEPS) ** 1.7);
    for (const u of ends) {
      const e = 0.004, slope = (paperAt(u + e) - paperAt(Math.max(0, u - e))) / ((u + e - Math.max(0, u - e)) * wide), long = Math.hypot(slope, 1);
      for (const z of [-0.5, 0.5]) point(side * u * wide, paperAt(u), z * deep, [(-side * slope) / long, 1 / long, 0], [0.5 + side * u * 0.5, z + 0.5, 1]);
    }
    quad();
    for (const u of ends) {
      point(side * u * wide, FLOOR, deep / 2, [0, 0, 1], [u, 0, 0]);
      point(side * u * wide, paperAt(u), deep / 2, [0, 0, 1], [u, 1, 0]);
    }
    quad();
  }
  for (const z of [-0.5, 0.5]) {
    point(side * wide, FLOOR, z * deep, [side, 0, 0], [z, 0, 0]);
    point(side * wide, paperAt(1), z * deep, [side, 0, 0], [z, 1, 0]);
  }
  quad();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('page', new BufferAttribute(new Float32Array(page), 3));
  geometry.setIndex(index);
  return geometry;
}
