import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry } from 'three';
import { RAMP } from './palette';
import { MeshData, type Triple } from './voxel';

/** World units are character voxels. Lanes run along +x, from the palms to the sea. */
export const LANES = [-42, -14, 14, 42] as const;
const CELL = 3;
const MIN_X = -201, MAX_X = 114, MIN_Z = -141, MAX_Z = 171;
const COLUMNS = (MAX_X - MIN_X) / CELL;
const ROWS = (MAX_Z - MIN_Z) / CELL;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const hash = (x: number, y = 0, z = 0) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
export function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y);
  const u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  const a = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * u;
  const b = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * u;
  return a + (b - a) * v;
}

/** Distance inland from the waterline (negative at sea). The GLSL twin must stay identical. */
export function inland(x: number, z: number) {
  const front = 44 + 9 * Math.sin(z * 0.035 + 1) + 4 * Math.sin(z * 0.09) - x;
  const back = z + 100 + 7 * Math.sin(x * 0.05);
  const h = clamp(0.5 + (0.5 * (back - front)) / 24, 0, 1);
  return back + (front - back) * h - 24 * h * (1 - h);
}
export const INLAND_GLSL = /* glsl */ `
float inland(vec2 p) {
  float front = 44.0 + 9.0 * sin(p.y * 0.035 + 1.0) + 4.0 * sin(p.y * 0.09) - p.x;
  float back = p.y + 100.0 + 7.0 * sin(p.x * 0.05);
  float h = clamp(0.5 + 0.5 * (back - front) / 24.0, 0.0, 1.0);
  return mix(back, front, h) - 24.0 * h * (1.0 - h);
}
`;

function height(x: number, z: number) {
  const d = inland(x, z);
  if (d < 0) return Math.max(-9, d * 0.2);
  let h = Math.min(6, d * 0.11);
  const wild = 1 - smooth(50, 62, Math.abs(z));
  h += (1 - wild) * (noise(x * 0.06, z * 0.06) - 0.35) * 5 * smooth(4, 24, d);
  // A jungle bank behind the lanes and a dune in the near left corner.
  h += 5 * smooth(-58, -74, z) * smooth(12, -30, x) * smooth(2, 18, d);
  h += 7 * smooth(72, 100, z) * smooth(20, -50, x);
  return h;
}

const heights = new Int8Array(COLUMNS * ROWS);
let filled = false;
function fill() {
  if (filled) return;
  filled = true;
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLUMNS; i++) {
    heights[j * COLUMNS + i] = Math.round(height(MIN_X + (i + 0.5) * CELL, MIN_Z + (j + 0.5) * CELL));
  }
}
const cell = (i: number, j: number) => (i < 0 || j < 0 || i >= COLUMNS || j >= ROWS ? -9 : heights[j * COLUMNS + i]);

/** Top of the sand under a point. */
export function groundAt(x: number, z: number) {
  fill();
  return cell(Math.floor((x - MIN_X) / CELL), Math.floor((z - MIN_Z) / CELL));
}

export function buildTerrain() {
  fill();
  const out = new MeshData();
  const still = [0, 0, 0, 0];
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLUMNS; i++) {
    const h = cell(i, j);
    if (h < -5) continue;
    const x = MIN_X + i * CELL, z = MIN_Z + j * CELL, X = x + CELL, Z = z + CELL;
    const wild = Math.abs(z) > 58 && h > 4;
    const ramp = wild && noise(x * 0.09 + 7, z * 0.09) + (h - 6) * 0.09 > 0.52 ? RAMP.grass : RAMP.sand;
    const higher = (di: number, dj: number) => Number(cell(i + di, j + dj) > h);
    const shade = (di: number, dj: number) => 3 - Math.min(3, higher(di, 0) + higher(0, dj) + higher(di, dj));
    const top: Triple[] = [[x, h, z], [x, h, Z], [X, h, Z], [X, h, z]];
    out.quad(top, ramp, 2, [shade(-1, -1), shade(-1, 1), shade(1, 1), shade(1, -1)], 0, still);
    const left = cell(i - 1, j), front = cell(i, j + 1);
    if (left < h) out.quad([[x, left, z], [x, left, Z], [x, h, Z], [x, h, z]], ramp, 1, [1, 1, 3, 3], 0, still);
    if (front < h) out.quad([[x, front, Z], [X, front, Z], [X, h, Z], [x, h, Z]], ramp, 4, [1, 1, 3, 3], 0, still);
  }
  return out.build();
}

export interface ViewBasis {
  /** Unit vectors on the ground: screen right, and away from the camera. */
  right: readonly [number, number];
  away: readonly [number, number];
}

/** The sea is a field of square columns that rise and fall; this lays out one instance per column. */
export function buildSea(view: ViewBasis, horizon: number, halfWidth: number, near: number, size: number) {
  const geometry = new InstancedBufferGeometry();
  // Top, -x side and +z side of a unit column. y is 1 at the surface.
  const p = [0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1];
  const faces = [2, 2, 2, 2, 1, 1, 1, 1, 4, 4, 4, 4];
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  geometry.setAttribute('aFace', new BufferAttribute(new Float32Array(faces), 1));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11]);
  const cells: number[] = [];
  const reach = halfWidth + Math.abs(horizon) + Math.abs(near);
  for (let x = -reach; x < reach; x += size) for (let z = -reach; z < reach; z += size) {
    const cx = x + size / 2, cz = z + size / 2;
    const side = cx * view.right[0] + cz * view.right[1];
    const depth = cx * view.away[0] + cz * view.away[1];
    if (Math.abs(side) > halfWidth || depth < near || depth > horizon + size || inland(cx, cz) > 3) continue;
    cells.push(x, z);
  }
  geometry.setAttribute('aCell', new InstancedBufferAttribute(new Float32Array(cells), 2));
  geometry.instanceCount = cells.length / 2;
  return geometry;
}
