import { BufferAttribute, BufferGeometry, ShapeUtils, Sphere, Vector2 } from 'three';
import type { Face, Tone } from './faces';
import { outlines, type Point } from './outline';

/** Where the face is cut into bands, top to bottom, in face units (see faces.ts). */
export const CUTS = [180, 115, 50, -15, -80, -145, -210];
export const BANDS = CUTS.length - 1;
export const BAND = 65;
const HALF_WIDTH = 420;
/** Each sheet is this thick, and its upper edge is broken by this much so that it catches the light. */
const THICK = 2.4;
const BEVEL = 0.75;

const TONES: Record<Tone, number> = { ink: 0, coal: 1, shade: 2, paper: 3, glow: 4 };

/** Keeps the part of an outline above or below a horizontal line. */
function cut(points: Point[], y: number, above: boolean): Point[] {
  const keep = (point: Point) => (above ? point[1] >= y : point[1] <= y);
  return points.flatMap((point, i) => {
    const next = points[(i + 1) % points.length];
    const kept: Point[] = keep(point) ? [point] : [];
    if (keep(point) !== keep(next)) {
      const t = (y - point[1]) / (next[1] - point[1]);
      kept.push([point[0] + (next[0] - point[0]) * t, y]);
    }
    return kept;
  });
}

const area = (points: Point[]) => ShapeUtils.area(points.map(([x, y]) => new Vector2(x, y)));

const tidy = (points: Point[]) =>
  points.filter((point, i) => {
    const next = points[(i + 1) % points.length];
    return Math.hypot(next[0] - point[0], next[1] - point[1]) > 0.02;
  });

class Pile {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  /** Tone, whether it may turn red, whether it follows the pointer, and a number of its own for the fibres. */
  readonly sheet: number[] = [];

  add(corners: [number, number, number][], normal: [number, number, number], sheet: number[]) {
    for (const corner of corners) {
      this.position.push(...corner);
      this.normal.push(...normal);
      this.sheet.push(...sheet);
    }
  }

  /** One sheet of paper: its face, the broken edge, and the side down to whatever lies below. */
  lay(outer: Point[], holes: Point[][], z: number, sheet: number[]) {
    const rings = [outer, ...holes].map(tidy).filter((ring) => ring.length > 2);
    if (!rings.length || Math.abs(area(rings[0])) < 0.4) return;
    rings.forEach((ring, i) => {
      if (area(ring) > 0 !== (i === 0)) ring.reverse();
    });
    const all = rings.flat();
    const [contour, ...inner] = rings.map((ring) => ring.map(([x, y]) => new Vector2(x, y)));
    for (const [a, b, c] of ShapeUtils.triangulateShape(contour, inner)) {
      this.add([all[a], all[b], all[c]].map(([x, y]): [number, number, number] => [x, y, z]), [0, 0, 1], sheet);
    }
    for (const ring of rings) {
      const out = ring.map((point, i): Point => {
        const before = ring[(i + ring.length - 1) % ring.length];
        const after = ring[(i + 1) % ring.length];
        const [ax, ay] = unit(point[1] - before[1], before[0] - point[0]);
        const [bx, by] = unit(after[1] - point[1], point[0] - after[0]);
        const reach = BEVEL / Math.max(0.45, (1 + ax * bx + ay * by) / 2);
        return [point[0] + ((ax + bx) / 2) * reach, point[1] + ((ay + by) / 2) * reach];
      });
      ring.forEach((point, i) => {
        const j = (i + 1) % ring.length;
        const next = ring[j];
        const [nx, ny] = unit(next[1] - point[1], point[0] - next[0]);
        const [low, base] = [z - BEVEL, z - THICK];
        const top: [number, number, number][] = [[...point, z], [...out[i], low], [...out[j], low], [...point, z], [...out[j], low], [...next, z]];
        const side: [number, number, number][] = [[...out[i], low], [...out[i], base], [...out[j], base], [...out[i], low], [...out[j], base], [...out[j], low]];
        this.add(top, [nx * 0.72, ny * 0.72, 0.69], sheet);
        this.add(side, [nx, ny, 0], sheet);
      });
    }
  }
}

function unit(x: number, y: number): Point {
  const length = Math.hypot(x, y) || 1;
  return [x / length, y / length];
}

const disc = (x: number, y: number, radius: number): Point[] =>
  Array.from({ length: 40 }, (_, i) => {
    const angle = (i / 40) * Math.PI * 2;
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
  });

/** The strip of one face that goes on one side of one reel. */
export function buildStrip(face: Face, band: number): BufferGeometry {
  const [top, bottom] = [CUTS[band], CUTS[band + 1]];
  const pile = new Pile();
  const strip = (points: Point[]) => cut(cut(points, top, false), bottom, true);
  const board: Point[] = [[-HALF_WIDTH, bottom], [HALF_WIDTH, bottom], [HALF_WIDTH, top], [-HALF_WIDTH, top]];
  pile.lay(board, [], 0, [TONES[face.board], 0, 0, 0]);
  face.sheets.forEach((sheet, i) => {
    for (const { outer, holes } of outlines(sheet)) {
      // A hair apart, so that sheets on the same level never fight over a pixel.
      pile.lay(strip(outer), holes.map(strip), sheet.z + i * 0.012, [TONES[sheet.tone], sheet.red ? 1 : 0, 0, i + 1]);
    }
  });
  // Rob's own eyes stay as they are in the photograph.
  if (face.name !== 'rob') {
    for (const x of [-50, 50]) {
      pile.lay(strip(disc(x, 0, 8)), [], 15.6, [TONES.ink, 0, 1, 90]);
      pile.lay(strip(disc(x - 2.8, 3, 2.1)), [], 17, [TONES.glow, 0, 1, 91]);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(pile.position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(pile.normal), 3));
  geometry.setAttribute('sheet', new BufferAttribute(new Float32Array(pile.sheet), 4));
  geometry.boundingSphere = new Sphere(undefined, 1e4);
  return geometry;
}
