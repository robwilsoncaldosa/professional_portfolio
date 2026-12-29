import { BufferAttribute, BufferGeometry } from 'three';

/** Face order: +x, -x, +y, -y, +z, -z. `u` x `v` points out of the face. */
const FACES: readonly { n: Triple; u: Triple; v: Triple }[] = [
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0] },
];
/** The fixed camera only ever sees tops, -x and +z sides of things that do not turn. */
const SEEN = [1, 2, 4];
const ALL = [0, 1, 2, 3, 4, 5];
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;

export type Triple = readonly [number, number, number];

/** Collects quads. `info` packs ramp, face * 4 + occlusion, object id and sway. */
export class MeshData {
  private readonly positions: number[] = [];
  private readonly info: number[] = [];
  private readonly index: number[] = [];

  quad(corners: readonly Triple[], ramp: number, face: number, ao: readonly number[], id: number, sway: readonly number[]) {
    const base = this.positions.length / 3;
    for (let i = 0; i < 4; i++) {
      this.positions.push(...corners[i]);
      this.info.push(ramp, face * 4 + ao[i], id, sway[i]);
    }
    // Split along the darker diagonal so occlusion interpolates evenly.
    if (ao[0] + ao[2] > ao[1] + ao[3]) this.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else this.index.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
  }

  build() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('aInfo', new BufferAttribute(new Uint8Array(this.info), 4));
    geometry.setIndex(this.index);
    return geometry;
  }
}

export interface EmitOptions {
  /** World size of one voxel. */
  size?: number;
  at?: Triple;
  id?: number;
  /** 0-127 bends in the breeze, 128-255 flutters like cloth. Called per voxel corner. */
  sway?: (x: number, y: number, z: number) => number;
  allFaces?: boolean;
}

const key = (x: number, y: number, z: number) => x + 512 + (y + 512) * 1024 + (z + 512) * 1048576;

/** A sparse voxel model on an integer grid. */
export class Voxels {
  private readonly cells = new Map<number, number>();

  set(x: number, y: number, z: number, ramp: number) {
    this.cells.set(key(Math.round(x), Math.round(y), Math.round(z)), ramp);
    return this;
  }

  clear(x: number, y: number, z: number) {
    this.cells.delete(key(x, y, z));
    return this;
  }

  has(x: number, y: number, z: number) {
    return this.cells.has(key(x, y, z));
  }

  /** Fills w x h x d voxels from the corner x, y, z. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, ramp: number) {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) for (let k = 0; k < d; k++) this.set(x + i, y + j, z + k, ramp);
    return this;
  }

  each(visit: (x: number, y: number, z: number, ramp: number) => void) {
    for (const [k, ramp] of this.cells) visit((k % 1024) - 512, (Math.floor(k / 1024) % 1024) - 512, Math.floor(k / 1048576) - 512, ramp);
  }

  /** Quarter turns about the vertical axis. */
  turned(quarters: number) {
    const out = new Voxels();
    const c = [1, 0, -1, 0][quarters & 3];
    const s = [0, 1, 0, -1][quarters & 3];
    this.each((x, y, z, ramp) => out.set(x * c + z * s, y, z * c - x * s, ramp));
    return out;
  }

  emit(out: MeshData, { size = 1, at = [0, 0, 0], id = 0, sway, allFaces = false }: EmitOptions = {}) {
    this.each((x, y, z, ramp) => {
      for (const face of allFaces ? ALL : SEEN) {
        const { n, u, v } = FACES[face];
        const nx = x + n[0], ny = y + n[1], nz = z + n[2];
        if (this.has(nx, ny, nz)) continue;
        const ao: number[] = [];
        const bend: number[] = [];
        const corners = CORNERS.map(([cu, cv]): Triple => {
          const du = cu * 2 - 1, dv = cv * 2 - 1;
          const a = this.has(nx + u[0] * du, ny + u[1] * du, nz + u[2] * du);
          const b = this.has(nx + v[0] * dv, ny + v[1] * dv, nz + v[2] * dv);
          const c = this.has(nx + u[0] * du + v[0] * dv, ny + u[1] * du + v[1] * dv, nz + u[2] * du + v[2] * dv);
          ao.push(a && b ? 0 : 3 - Number(a) - Number(b) - Number(c));
          const px = x + Math.max(n[0], 0) + u[0] * cu + v[0] * cv;
          const py = y + Math.max(n[1], 0) + u[1] * cu + v[1] * cv;
          const pz = z + Math.max(n[2], 0) + u[2] * cu + v[2] * cv;
          bend.push(sway ? Math.min(255, Math.max(0, Math.round(sway(px, py, pz)))) : 0);
          return [at[0] + px * size, at[1] + py * size, at[2] + pz * size];
        });
        out.quad(corners, ramp, face, ao, id, bend);
      }
    });
    return out;
  }

  /** Geometry with every face, for parts that rotate. */
  part(options: EmitOptions = {}) {
    return this.emit(new MeshData(), { allFaces: true, ...options }).build();
  }

  /** Evenly picked voxel centres with their ramps, for falling apart. */
  samples(count: number, { size = 1, at = [0, 0, 0] }: EmitOptions = {}) {
    const all: { x: number; y: number; z: number; ramp: number }[] = [];
    this.each((x, y, z, ramp) => all.push({ x: at[0] + (x + 0.5) * size, y: at[1] + (y + 0.5) * size, z: at[2] + (z + 0.5) * size, ramp }));
    const step = Math.max(1, all.length / count);
    const out: typeof all = [];
    for (let i = 0; i < all.length; i += step) out.push(all[Math.floor(i)]);
    return out;
  }
}
