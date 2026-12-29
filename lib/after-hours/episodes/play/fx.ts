import { BufferAttribute, DoubleSide, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Mesh, ShaderMaterial, type IUniform } from 'three';
import { RAMP } from './palette';
import { ARC_FRAGMENT, ARC_VERTEX } from './shaders';
import { groundAt } from './terrain';
import { Voxels } from './voxel';

const DEBRIS = 0, PUFF = 1, SPARK = 2;
const STRIDE = 13;
// Offsets into one cube's record.
const X = 0, Y = 1, Z = 2, VX = 3, VY = 4, VZ = 5, SIZE = 6, KIND = 7, AGE = 8, LIFE = 9, TURN = 10, SPIN = 11, SHADE = 12;
const ARCS = 16;

/** Pooled loose cubes, sword trails and camera kick. Purely cosmetic: the battle never reads it. */
export class Fx {
  readonly cubes: InstancedMesh;
  readonly arcs: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** Camera kick in low-res pixels. */
  shakeX = 0;
  shakeY = 0;
  /** A short burst of torch-coloured light: x, y, z, strength. */
  readonly flare = { x: 0, y: 0, z: 0, power: 0 };
  private readonly data: Float32Array;
  private readonly meta: InstancedBufferAttribute;
  private readonly place: InstancedBufferAttribute;
  private readonly swing: InstancedBufferAttribute;
  private readonly arcRate = new Float32Array(ARCS);
  private next = 0;
  private nextArc = 0;
  private seed = 1;

  constructor(material: ShaderMaterial, private readonly capacity: number, uniforms: Record<string, IUniform>, private readonly calm: boolean) {
    const geometry = new Voxels().set(0, 0, 0, RAMP.sand).part({ at: [-0.5, -0.5, -0.5] });
    this.meta = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    geometry.setAttribute('aMeta', this.meta);
    this.cubes = new InstancedMesh(geometry, material, capacity);
    this.cubes.frustumCulled = false;
    this.data = new Float32Array(capacity * STRIDE);
    for (let i = 0; i < capacity; i++) this.data[i * STRIDE + AGE] = 1e6;

    const arc = new InstancedBufferGeometry();
    const positions: number[] = [], index: number[] = [];
    for (let i = 0; i <= 14; i++) {
      positions.push(i / 14, 0, 0, i / 14, 1, 0);
      if (i < 14) index.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    }
    arc.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    arc.setIndex(index);
    this.place = new InstancedBufferAttribute(new Float32Array(ARCS * 4), 4);
    this.swing = new InstancedBufferAttribute(new Float32Array(ARCS * 4).fill(1), 4);
    arc.setAttribute('aPlace', this.place);
    arc.setAttribute('aSwing', this.swing);
    arc.instanceCount = ARCS;
    this.arcs = new Mesh(arc, new ShaderMaterial({ glslVersion: GLSL3, vertexShader: ARC_VERTEX, fragmentShader: ARC_FRAGMENT, uniforms, side: DoubleSide }));
    this.arcs.frustumCulled = false;
  }

  private random() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  private spawn(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, ramp: number, life: number) {
    const i = this.next;
    this.next = (i + 1) % this.capacity;
    this.data.set([x, y, z, vx, vy, vz, size, kind, 0, life, this.random() * 6, (this.random() - 0.5) * 16, ramp + 1], i * STRIDE);
  }

  /** One piece of a broken warrior. */
  cube(x: number, y: number, z: number, ramp: number, push: number, lift: number) {
    const r = () => this.random() - 0.5;
    this.spawn(DEBRIS, x, y, z, push * (0.45 + this.random()) + r() * 26, lift * (0.35 + this.random()) + 8, r() * 44, 1.5 + this.random() * 1.1, ramp, 1.5 + this.random() * 1.6);
  }

  puff(x: number, z: number, count: number, spread: number, drift = 0) {
    const ground = groundAt(x, z);
    const wet = ground < 0;
    for (let i = 0; i < count; i++) {
      const a = this.random() * Math.PI * 2, s = spread * (0.4 + this.random());
      this.spawn(PUFF, x + Math.cos(a) * 2, Math.max(0, ground) + 0.8, z + Math.sin(a) * 2, Math.cos(a) * s + drift, (wet ? 20 : 8) * this.random() + 3, Math.sin(a) * s, 1.6 + this.random() * (wet ? 0.8 : 2), wet ? RAMP.foam : RAMP.sand, 0.4 + this.random() * 0.45);
    }
  }

  sparks(x: number, y: number, z: number, direction: number, count: number) {
    for (let i = 0; i < count; i++) {
      this.spawn(SPARK, x, y, z, direction * (10 + this.random() * 50), (this.random() - 0.2) * 55, (this.random() - 0.5) * 50, 0.9 + this.random() * 0.6, i % 3 ? RAMP.glow : RAMP.white, 0.14 + this.random() * 0.2);
    }
  }

  /** Gold cubes that rise instead of falling: the champion's exit. */
  rise(x: number, y: number, z: number) {
    for (let i = 0; i < 40; i++) {
      this.spawn(SPARK, x + (this.random() - 0.5) * 9, y + this.random() * 22, z + (this.random() - 0.5) * 9, (this.random() - 0.7) * 12, 14 + this.random() * 34, (this.random() - 0.5) * 10, 1 + this.random(), i % 2 ? RAMP.glow : RAMP.gold, 0.6 + this.random() * 0.9);
    }
  }

  arc(x: number, y: number, z: number, radius: number, facing: number, tilt: number, start: number, seconds: number) {
    const i = this.nextArc;
    this.nextArc = (i + 1) % ARCS;
    this.place.setXYZW(i, x, y, z, radius);
    this.swing.setXYZW(i, facing, tilt, start, 0);
    this.arcRate[i] = 1 / seconds;
  }

  kick(x: number, y: number) {
    if (this.calm) return;
    if (Math.abs(x) + Math.abs(y) > Math.abs(this.shakeX) + Math.abs(this.shakeY)) { this.shakeX = x; this.shakeY = y; }
  }

  light(x: number, y: number, z: number, power: number) {
    Object.assign(this.flare, { x, y, z, power });
  }

  private kickClock = 0;
  /** `slow` is 0..1: hit-stop holds the cubes with the fighters. */
  update(dt: number, slow: number) {
    const step = dt * slow;
    this.kickClock += dt;
    if (this.kickClock > 1 / 30) {
      this.kickClock = 0;
      this.shakeX = Math.abs(this.shakeX) < 0.5 ? 0 : -this.shakeX * 0.62;
      this.shakeY = Math.abs(this.shakeY) < 0.5 ? 0 : -this.shakeY * 0.62;
    }
    this.flare.power *= Math.exp(-dt * 7);

    const d = this.data;
    const m = this.cubes.instanceMatrix.array;
    let live = 0;
    for (let i = 0; i < this.capacity; i++) {
      const o = i * STRIDE;
      if (d[o + AGE] >= d[o + LIFE] + 0.7) continue;
      d[o + AGE] += step;
      const kind = d[o + KIND];
      const late = d[o + AGE] - d[o + LIFE];
      let size = d[o + SIZE];
      if (kind === DEBRIS) {
        d[o + VY] -= 135 * step;
        const floor = groundAt(d[o + X], d[o + Z]);
        const sea = floor < 0;
        const rest = Math.max(floor, -1.2) + size * 0.5;
        d[o + X] += d[o + VX] * step; d[o + Y] += d[o + VY] * step; d[o + Z] += d[o + VZ] * step;
        d[o + TURN] += d[o + SPIN] * step;
        if (d[o + Y] < rest && late < 0) {
          d[o + Y] = rest;
          if (sea) { this.puff(d[o + X], d[o + Z], 1, 6); d[o + LIFE] = d[o + AGE]; }
          else if (d[o + VY] < -16) { d[o + VY] *= -0.42; d[o + VX] *= 0.62; d[o + VZ] *= 0.62; d[o + SPIN] *= 0.6; }
          else { d[o + VY] = 0; d[o + VX] *= 0.7; d[o + VZ] *= 0.7; d[o + SPIN] = 0; d[o + TURN] = Math.round(d[o + TURN] / (Math.PI / 2)) * (Math.PI / 2); }
        }
        if (late > 0) { d[o + Y] = rest - late * 4.5; d[o + VY] = 0; }
      } else {
        const drag = Math.exp(-step * (kind === PUFF ? 5 : 3));
        d[o + VX] *= drag; d[o + VZ] *= drag;
        d[o + VY] -= (kind === PUFF ? 14 : 30) * step;
        d[o + X] += d[o + VX] * step; d[o + Y] += d[o + VY] * step; d[o + Z] += d[o + VZ] * step;
        d[o + TURN] += d[o + SPIN] * step * 0.4;
        size *= Math.max(0, 1 - (d[o + AGE] / d[o + LIFE]) ** 2);
        if (size <= 0.2) { d[o + AGE] = 1e6; continue; }
      }
      const c = Math.cos(d[o + TURN]) * size, s = Math.sin(d[o + TURN]) * size;
      const e = live * 16;
      m[e] = c; m[e + 1] = kind === DEBRIS && d[o + SPIN] !== 0 ? s * 0.7 : 0; m[e + 2] = -s; m[e + 3] = 0;
      m[e + 4] = 0; m[e + 5] = size; m[e + 6] = 0; m[e + 7] = 0;
      m[e + 8] = s; m[e + 9] = 0; m[e + 10] = c; m[e + 11] = 0;
      m[e + 12] = d[o + X]; m[e + 13] = d[o + Y]; m[e + 14] = d[o + Z]; m[e + 15] = 1;
      this.meta.setXYZ(live, 0, 0, d[o + SHADE]);
      live++;
    }
    this.cubes.count = live;
    this.cubes.visible = live > 0;
    this.cubes.instanceMatrix.needsUpdate = true;
    this.meta.needsUpdate = true;

    let swinging = false;
    for (let i = 0; i < ARCS; i++) {
      const age = this.swing.getW(i);
      if (age >= 1) continue;
      this.swing.setW(i, Math.min(1, age + step * this.arcRate[i]));
      swinging = true;
    }
    this.swing.needsUpdate = this.place.needsUpdate = true;
    this.arcs.visible = swinging;
  }

  dispose() {
    this.cubes.geometry.dispose();
    this.cubes.dispose();
    this.arcs.geometry.dispose();
    this.arcs.material.dispose();
  }
}
