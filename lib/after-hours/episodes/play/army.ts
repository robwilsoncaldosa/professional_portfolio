import { InstancedBufferAttribute, InstancedMesh, Matrix4, type BufferGeometry, type ShaderMaterial } from 'three';
import type { Fx } from './fx';
import type { Battle, Unit } from './battle';
import { RAMP } from './palette';
import { Voxels } from './voxel';

const { skin, red, gold, hair, wood, thatch, cream, blade, steel, navy, pale } = RAMP;
const flutter = (from: number, reach: number) => (x: number) => (x < from ? 128 + Math.min(127, ((from - x) / reach) * 110) : 0);

/** Every body part points along +x and turns about its own origin. */
function models() {
  const leg = (upper: number, foot: number, band: number) =>
    new Voxels().box(-1, -6, -1, 2, 6, 2, upper).box(-1, -6, -1, 3, 1, 2, foot).box(-1, -4, -1, 2, 1, 2, band);

  const body = new Voxels().box(-2, 0, -3, 4, 6, 6, skin).box(-2, 0, -3, 4, 2, 6, red).box(-2, 2, -3, 4, 1, 6, gold);
  for (let k = 0; k < 4; k++) body.set(-2 + k, 2 + k, 2, red).set(1 - k, 2 + k, -3, red).set(-2, 5 - k, -2 + k, hair);
  body.set(0, 4, 2, hair).set(1, 5, 2, hair).box(2, -3, -1, 1, 4, 2, red).box(-3, -3, -1, 1, 4, 2, red).box(-4, -5, 0, 1, 4, 1, red);

  const head = new Voxels().box(-2, 0, -2, 4, 4, 4, skin).box(-2, 0, -2, 1, 4, 4, hair).box(-2, 4, -2, 4, 1, 4, hair).set(1, 1, -1, hair).set(1, 1, 1, hair);
  head.box(-2, 3, -2, 4, 1, 4, hair).box(-2, 2, -2, 4, 1, 4, red).box(-3, 2, -1, 1, 1, 2, red);
  for (let k = 0; k < 5; k++) head.set(-3 - (k >> 1), 1 - k, 0, red).set(-4 - (k >> 1), 2 - k, -1, red);

  const kampilan = new Voxels().box(0, -1, -1, 5, 2, 2, skin).box(1, -1, -1, 1, 2, 2, gold).box(5, -1, -1, 2, 1, 1, wood).box(7, -2, -1, 1, 3, 1, gold);
  for (let x = 8; x < 18; x++) kampilan.box(x, -1, -1, 1, x > 12 && x < 17 ? 2 : 1, 1, blade);

  const spear = new Voxels().box(0, -1, -1, 4, 2, 2, skin).box(1, -1, -1, 1, 2, 2, gold).box(-7, 0, 0, 23, 1, 1, wood);
  spear.box(16, 0, 0, 5, 1, 1, blade).box(17, -1, 0, 2, 3, 1, blade).box(14, -1, 0, 1, 2, 1, red);

  const shield = new Voxels().box(5, -8, -2, 1, 13, 5, thatch).box(5, -8, -1, 1, 1, 1, wood).box(0, -1, -1, 5, 2, 2, skin);
  for (const y of [-6, -1, 3]) shield.box(5, y, -2, 1, 1, 5, cream);
  shield.box(5, -4, -1, 1, 2, 3, red).set(5, 5, -2, thatch).set(5, 5, 0, thatch).set(5, 5, 2, thatch).set(5, 6, 0, thatch).set(5, -9, -2, thatch).set(5, -9, 2, thatch);

  const cuirass = new Voxels().box(-2, 0, -3, 4, 6, 6, steel).box(-2, 0, -3, 4, 1, 6, navy).box(-2, 1, -3, 4, 1, 6, hair).box(-3, -2, -3, 6, 2, 6, navy).box(-1, 6, -2, 2, 1, 4, cream);
  for (let y = 2; y < 6; y++) cuirass.set(2, y, -1, steel).set(2, y, 0, steel);

  const helmet = new Voxels().box(-2, 0, -2, 4, 3, 4, pale).box(1, 0, -2, 1, 1, 4, hair).set(1, 1, -1, hair).set(1, 1, 1, hair).box(-2, 0, -2, 1, 3, 4, hair);
  helmet.box(-3, 3, -2, 6, 1, 4, steel).box(-2, 3, -3, 4, 1, 6, steel).box(-2, 4, -2, 4, 1, 4, steel).box(-1, 5, -1, 2, 1, 2, steel).box(-2, 6, 0, 3, 1, 1, steel).box(-4, 5, 0, 2, 2, 1, navy);

  const sword = new Voxels().box(0, -1, -1, 3, 2, 2, navy).box(3, -1, -1, 2, 2, 2, pale).box(5, -3, -1, 1, 5, 1, gold).box(6, -1, -1, 11, 1, 1, blade);
  const pike = new Voxels().box(0, -1, -1, 3, 2, 2, navy).box(3, -1, -1, 1, 2, 2, pale).box(-8, 0, 0, 27, 1, 1, wood).box(19, 0, 0, 4, 1, 1, blade).box(17, -1, 0, 2, 3, 1, blade);
  const buckler = new Voxels().box(0, -1, -1, 5, 2, 2, navy);
  for (let y = -4; y <= 3; y++) for (let z = -4; z <= 3; z++) if (Math.hypot(y + 0.5, z + 0.5) < 4.2) buckler.set(5, y, z, Math.hypot(y + 0.5, z + 0.5) < 1.3 ? gold : Math.hypot(y + 0.5, z + 0.5) > 3.2 ? hair : steel);

  const bigLeg = new Voxels().box(-2, -8, -2, 3, 8, 3, skin).box(-2, -8, -2, 5, 1, 3, skin).box(-2, -5, -2, 3, 2, 3, gold);
  const bigBody = new Voxels().box(-3, 0, -4, 6, 8, 8, skin).box(-3, 0, -4, 6, 2, 8, red).box(-3, 2, -4, 6, 1, 8, gold).box(-3, 7, -5, 6, 2, 10, skin).box(-1, 6, -4, 5, 1, 8, gold).box(3, -4, -1, 1, 5, 3, red);
  for (let k = 0; k < 5; k++) bigBody.set(-3 + k, 3 + k, 3, red).set(-2 + k, 3 + k, 3, red);
  for (let y = -7; y < 8; y++) for (let z = -5; z < 5; z++) bigBody.set(-4 - Math.max(0, Math.floor((4 - y) / 4)), y, z, y === -7 ? gold : red);
  const bigHead = new Voxels().box(-2, 0, -2, 5, 5, 5, skin).box(-3, 0, -2, 1, 5, 5, hair).set(2, 2, -1, hair).set(2, 2, 1, hair);
  bigHead.box(-3, 3, -3, 7, 2, 7, red).box(-2, 5, -2, 5, 1, 5, hair).box(-3, 5, 3, 2, 3, 1, gold).box(-5, 3, -1, 2, 2, 2, red);
  for (let k = 0; k < 8; k++) bigHead.box(-5 - Math.round(k * 0.8), 2 - Math.round(k * 0.7), k & 1 ? 0 : -1, 1, 2, 2, red);
  const bigBlade = new Voxels().box(0, -1, -1, 6, 3, 3, skin).box(2, -1, -1, 2, 3, 3, gold).box(6, 0, 0, 4, 1, 1, wood).box(10, -2, 0, 1, 5, 1, gold);
  for (let x = 11; x < 29; x++) bigBlade.box(x, 0, 0, 1, x > 27 ? 1 : x > 18 ? 3 : 2, 1, blade);

  const banner = new Voxels().box(0, 0, 0, 1, 27, 1, wood).box(-6, 25, 0, 7, 1, 1, wood).set(0, 27, 0, gold);
  for (let x = -6; x < 0; x++) for (let y = 9; y < 25; y++) {
    if (y < 12 && Math.abs(x + 3.5) < (12 - y) * 0.9) continue;
    const diamond = Math.abs(x + 3.5) + Math.abs(y - 18.5) < 3;
    banner.set(x, y, 0, diamond ? gold : red);
  }

  return {
    leg: { v: leg(skin, skin, gold) }, body: { v: body, sway: flutter(-2, 5) }, head: { v: head, sway: flutter(-3, 6) },
    kampilan: { v: kampilan }, spear: { v: spear }, shield: { v: shield },
    boot: { v: leg(navy, hair, steel) }, cuirass: { v: cuirass }, helmet: { v: helmet, sway: flutter(-4, 6) },
    sword: { v: sword }, pike: { v: pike }, buckler: { v: buckler },
    bigLeg: { v: bigLeg }, bigBody: { v: bigBody, sway: (x: number, y: number) => (x < -3 ? 128 + Math.min(120, Math.max(0, 8 - y) * 7) : 0) },
    bigHead: { v: bigHead, sway: flutter(-3, 9) }, bigBlade: { v: bigBlade },
    banner: { v: banner, sway: (x: number, y: number) => (x < 0 && y < 25 ? 128 + Math.min(110, (25 - y) * 6) : 0) },
  };
}
type PartName = keyof ReturnType<typeof models>;

interface Part {
  mesh: InstancedMesh;
  meta: InstancedBufferAttribute;
  count: number;
  samples: { x: number; y: number; z: number; ramp: number }[];
}

const ease = (t: number) => 1 - (1 - t) ** 3;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Piecewise pose track: [time, value] pairs. */
function track(t: number, keys: readonly (readonly [number, number])[]) {
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, a] = keys[i - 1], [t1, b] = keys[i];
      return a + (b - a) * ease(clamp01((t - t0) / (t1 - t0)));
    }
  }
  return keys[keys.length - 1][1];
}

export const STRIKE_TIME = 0.6;
export const COMBO_TIME = 1.25;
const CHOP = [[0, 0.8], [0.2, 2.5], [0.27, 2.6], [0.34, -0.6], [0.44, -0.5], [0.6, 0.8]] as const;
const THRUST = [[0, 0], [0.2, -5], [0.27, -5.5], [0.34, 8], [0.42, 7], [0.6, 0]] as const;
const COMBO = [[0, 0.9], [0.14, 2.7], [0.24, -0.8], [0.38, -1.0], [0.5, 2.4], [0.66, 2.9], [0.8, 3.3], [0.9, -0.9], [1.05, -0.8], [1.25, 0.9]] as const;

/** Draws the battle: poses every unit from its state and fills one instanced mesh per body part. */
export class Army {
  readonly meshes: InstancedMesh[] = [];
  private readonly parts = {} as Record<PartName, Part>;
  private readonly root = new Matrix4();
  private readonly local = new Matrix4();
  private readonly out = new Matrix4();
  private falling: { fx: Fx; push: number; lift: number } | null = null;

  constructor(material: ShaderMaterial, capacity: number) {
    const list = models();
    (Object.keys(list) as PartName[]).forEach((name) => {
      const { v, ...rest } = list[name];
      const geometry: BufferGeometry = v.part('sway' in rest ? { sway: rest.sway } : {});
      const size = name === 'leg' || name === 'boot' ? capacity * 2 : name.startsWith('big') ? 6 : capacity;
      const meta = new InstancedBufferAttribute(new Float32Array(size * 3), 3);
      geometry.setAttribute('aMeta', meta);
      const mesh = new InstancedMesh(geometry, material, size);
      mesh.frustumCulled = false;
      this.meshes.push(mesh);
      this.parts[name] = { mesh, meta, count: 0, samples: v.samples(name.startsWith('big') ? 26 : 9) };
    });
  }

  private put(name: PartName, unit: Unit, x: number, y: number, z: number, turn: number, swing: number) {
    const part = this.parts[name];
    const cy = Math.cos(turn), sy = Math.sin(turn), cz = Math.cos(swing), sz = Math.sin(swing);
    this.local.set(cy * cz, -cy * sz, sy, x, sz, cz, 0, y, -sy * cz, sy * sz, cy, z, 0, 0, 0, 1);
    this.out.multiplyMatrices(this.root, this.local);
    const e = this.out.elements;
    if (this.falling) {
      const { fx, push, lift } = this.falling;
      for (const s of part.samples) {
        fx.cube(e[0] * s.x + e[4] * s.y + e[8] * s.z + e[12], e[1] * s.x + e[5] * s.y + e[9] * s.z + e[13], e[2] * s.x + e[6] * s.y + e[10] * s.z + e[14], s.ramp, push, lift);
      }
      return;
    }
    const i = part.count++;
    if (i >= part.mesh.instanceMatrix.count) return;
    this.out.toArray(part.mesh.instanceMatrix.array, i * 16);
    part.meta.setXYZ(i, 100 + unit.index, unit.flash > 0 ? 1 : 0, 0);
  }

  update(battle: Battle) {
    for (const name in this.parts) this.parts[name as PartName].count = 0;
    for (const unit of battle.units) if (unit.active) this.pose(unit);
    for (const name in this.parts) {
      const part = this.parts[name as PartName];
      part.mesh.count = Math.min(part.count, part.mesh.instanceMatrix.count);
      part.mesh.visible = part.mesh.count > 0;
      part.mesh.instanceMatrix.needsUpdate = true;
      part.meta.needsUpdate = true;
    }
  }

  /** Breaks a unit into cubes from exactly the pose it died in. */
  shatter(unit: Unit, fx: Fx, push: number, lift: number) {
    this.falling = { fx, push, lift };
    this.pose(unit);
    this.falling = null;
  }

  private pose(u: Unit) {
    const big = u.kind === 'champion';
    const moving = u.stride;
    const step = Math.sin(u.phase);
    const running = u.state === 'flee' || u.charge > 0 ? 1 : 0;
    const breathe = Math.sin(u.clock * 2.4 + u.seed * 20);
    let lean = -0.1 * moving - running * 0.14;
    let arm = 0.75 + breathe * 0.05 + step * 0.16 * moving;
    let reach = 0;
    let turn = 0;
    let shieldX = 0, shieldY = 0, shieldTurn = -0.85;
    let nod = 0;
    let hop = Math.abs(Math.cos(u.phase)) * (0.9 + running * 0.7) * moving;
    let stance = 0;
    let armTurn = 0;

    if (u.state === 'strike') {
      const long = u.kind === 'spear' || u.kind === 'pike';
      if (long) { arm = 0.12; reach = track(u.t, THRUST); } else arm = track(u.t, CHOP);
      lean += track(u.t, [[0, 0], [0.24, 0.2], [0.34, -0.32], [0.6, 0]]);
      stance = track(u.t, [[0, 0], [0.34, 0.5], [0.6, 0]]);
    } else if (u.state === 'combo') {
      arm = track(u.t, COMBO);
      lean += track(u.t, [[0, 0], [0.14, 0.25], [0.24, -0.35], [0.5, 0.1], [0.66, 0.3], [0.8, 0.3], [0.9, -0.5], [1.05, -0.4], [1.25, 0]]);
      turn = track(u.t, [[0, 0], [0.24, 0.5], [0.38, 0.5], [0.66, 0.5 + Math.PI * 2], [1.25, Math.PI * 2]]);
      hop += track(u.t, [[0, 0], [0.62, 0], [0.76, 9], [0.88, 0], [1.25, 0]]);
      stance = 0.55;
    } else if (u.state === 'block') {
      shieldX = 1.5; shieldY = 3; shieldTurn = -0.35; lean += 0.2; arm = 1.7; stance = 0.35;
    } else if (u.state === 'stagger') {
      const k = 1 - clamp01(u.t / 0.34);
      lean += 0.55 * k; arm = 0.75 + 1.4 * k; nod = 0.5 * k; stance = 0.4 * k; shieldTurn -= k * 0.6;
    } else if (u.state === 'cheer') {
      const beat = Math.abs(Math.sin(u.clock * 5 + u.seed * 6));
      arm = 1.5 + 0.35 * Math.sin(u.clock * 10 + u.seed * 9); hop += beat * 3; nod = 0.2; armTurn = 0.2;
    } else if (u.state === 'launch') {
      arm = 2.2; stance = 0.7; nod = 0.4;
    }

    const pop = u.age < 0.28 ? 0.25 + 0.85 * ease(u.age / 0.28) : 1 + Math.max(0, 0.1 - (u.age - 0.28) * 0.5);
    const s = pop * (0.8 + u.seed * 0.06) * (big ? 1.08 : 1);
    const face = u.face + turn + (u.seed - 0.5) * 0.3;
    const c = Math.cos(face), n = Math.sin(face);
    const hip = big ? 8 : 6;
    // Root: stand on the sand, face the enemy, lean and tumble about the hips.
    const roll = lean + u.tumble;
    const cr = Math.cos(roll), sr = Math.sin(roll);
    this.root.set(c * cr * s, -c * sr * s, n * s, u.x, sr * s, cr * s, 0, u.y + hop + hip * s, -n * cr * s, n * sr * s, c * s, u.z, 0, 0, 0, 1);

    const swing = 0.72 * step * moving * (1 + running * 0.3);
    if (big) {
      this.put('bigLeg', u, 0, 0, 2.2, 0, swing + stance - lean * 0.6);
      this.put('bigLeg', u, 0, 0, -1.8, 0, -swing - stance - lean * 0.6);
      this.put('bigBody', u, 0, 0, 0, 0, 0);
      this.put('bigHead', u, 0, 9, -0.5, 0, nod);
      this.put('bigBlade', u, 1, 7, 5, armTurn, arm);
      return;
    }
    const mine = u.side === 0;
    this.put(mine ? 'leg' : 'boot', u, 0, 0, 1.6, 0, swing + stance - lean * 0.7);
    this.put(mine ? 'leg' : 'boot', u, 0, 0, -1.6, 0, -swing - stance - lean * 0.7);
    this.put(mine ? 'body' : 'cuirass', u, 0, 0, 0, 0, 0);
    this.put(mine ? 'head' : 'helmet', u, 0.3, 6, 0, 0, nod - lean * 0.5);
    // Half of each side fights left-handed so the shields show on the near side too.
    const near = u.seed > 0.42 ? 1 : -1;
    const toCamera = near * (mine ? 1 : -1);
    this.put(u.kind === 'spear' ? 'spear' : u.kind === 'pike' ? 'pike' : mine ? 'kampilan' : 'sword', u, 0.5 + reach, 4.5, -toCamera * 3.6, armTurn, arm);
    if (u.kind !== 'pike') this.put(mine ? 'shield' : 'buckler', u, shieldX, 4 + shieldY, toCamera * 3.4, shieldTurn * toCamera, -0.05 * step * moving);
    if (u.banner) this.put('banner', u, -2.5, 1, 0, 0, 0.06 + step * 0.05 * moving - lean * 0.6 + (u.state === 'cheer' ? 0.16 * Math.sin(u.clock * 5) : 0));
  }

  dispose() {
    for (const mesh of this.meshes) { mesh.geometry.dispose(); mesh.dispose(); }
  }
}
