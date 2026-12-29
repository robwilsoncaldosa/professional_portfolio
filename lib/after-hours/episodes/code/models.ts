import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  LatheGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { blend, blob, limb, polygonise, rough, type Sdf, type V3 } from './sdf';
import { ROOM } from './shaders';

interface Look {
  /** Self-lit amount. */
  glow?: number;
  /** Contour light strength. */
  rim?: number;
  /** How far the surface moves with a breath. */
  breath?: number | ((x: number, y: number, z: number) => number);
}

interface Place {
  at?: V3;
  turn?: V3;
  scale?: number | V3;
}

/** Collects parts that share one material into a single draw call. */
export class Kit {
  private readonly parts: BufferGeometry[] = [];

  add(geometry: BufferGeometry, colour: V3, look: Look = {}, place: Place = {}) {
    const { at = [0, 0, 0], turn = [0, 0, 0], scale = 1 } = place;
    const size = typeof scale === 'number' ? [scale, scale, scale] : scale;
    geometry.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(new Euler(...turn, 'YXZ')),
        new Vector3(size[0], size[1], size[2])
      )
    );
    const position = geometry.getAttribute('position');
    const colours = new Float32Array(position.count * 3);
    const surface = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      colours.set(colour, i * 3);
      const breath =
        typeof look.breath === 'function' ? look.breath(position.getX(i), position.getY(i), position.getZ(i)) : look.breath;
      surface.set([look.glow ?? 0, look.rim ?? 0.25, breath ?? 0], i * 3);
    }
    geometry.deleteAttribute('uv');
    geometry.setAttribute('color', new BufferAttribute(colours, 3));
    geometry.setAttribute('surface', new BufferAttribute(surface, 3));
    this.parts.push(geometry);
    return this;
  }

  box(size: V3, at: V3, colour: V3, look?: Look, turn?: V3) {
    return this.add(new BoxGeometry(...size), colour, look, { at, turn });
  }

  rod(a: V3, b: V3, radius: number, colour: V3, look?: Look, segments = 8) {
    const from = new Vector3(...a), to = new Vector3(...b);
    const geometry = new CylinderGeometry(radius, radius, from.distanceTo(to), segments);
    geometry.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    const middle = from.add(to).multiplyScalar(0.5);
    return this.add(geometry, colour, look, { at: [middle.x, middle.y, middle.z] });
  }

  turned(profile: [number, number][], at: V3, colour: V3, look?: Look, segments = 24) {
    return this.add(new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), segments), colour, look, { at });
  }

  sculpt(sdf: Sdf, min: V3, max: V3, step: number, colour: V3, look?: Look) {
    return this.add(polygonise(sdf, min, max, step), colour, look);
  }

  build(): BufferGeometry {
    const merged = mergeGeometries(this.parts);
    this.parts.forEach((part) => part.dispose());
    return merged;
  }
}

/** Repeatable pseudo-random numbers so the room is the same room every time. */
export function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

const WOOD: V3 = [0.42, 0.24, 0.13];
const DARK: V3 = [0.05, 0.045, 0.042];
const LEAF: V3 = [0.24, 0.27, 0.1];
const CLAY: V3 = [0.5, 0.26, 0.15];

/** A bent leaf: two quads deep, three long. */
function leaf(length: number, width: number, droop: number): BufferGeometry {
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  const shape = [0.12, 0.85, 1, 0.55, 0.02];
  shape.forEach((w, i) => {
    const t = i / (shape.length - 1);
    const y = length * t * (1 - droop * t * 0.55), z = length * droop * t * t * 0.8;
    for (const side of [-1, 0, 1]) {
      positions.push(side * w * width * 0.5, y + (side ? 0.12 * w * width : 0), z);
      normals.push(side * 0.35, -droop * t, 1);
    }
    if (i) {
      const b = i * 3, a = b - 3;
      indices.push(a, a + 1, b, a + 1, b + 1, b, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array((positions.length / 3) * 2), 2));
  geometry.setIndex(indices);
  return geometry;
}

function plant(kit: Kit, at: V3, size: number, leaves: number, seed: number, trailing = false) {
  const next = random(seed);
  const pot = size * 0.34;
  kit.turned([[0, 0], [pot * 0.72, 0], [pot, pot * 1.45], [pot * 1.08, pot * 1.5], [pot * 0.9, pot * 1.5], [0, pot * 1.3]], at, CLAY, { rim: 0.3 }, 16);
  for (let i = 0; i < leaves; i++) {
    const around = i * 2.39996 + next() * 0.6;
    const tilt = trailing ? 0.9 + next() * 1.3 : 0.12 + 1.05 * Math.sqrt(i / leaves) + next() * 0.15;
    const length = size * (0.55 + next() * 0.6);
    kit.add(leaf(length, length * 0.42, 0.35 + next() * 0.6), LEAF, { rim: 0.3 }, {
      at: [at[0] + Math.sin(around) * pot * 0.4, at[1] + pot * 1.3, at[2] + Math.cos(around) * pot * 0.4],
      turn: [tilt, around, 0],
    });
  }
}

export function buildRoom(): BufferGeometry {
  const kit = new Kit();
  const { desk, lamp } = ROOM;
  const next = random(77);

  // Shell. Boards on the floor, a plain wall with one opening for the window.
  for (let i = 0; i < 44; i++) {
    const tint = 0.8 + next() * 0.4;
    kit.box([0.188, 0.02, 6.4], [-7 + i * 0.19, -0.01, 2], [0.2 * tint, 0.115 * tint, 0.065 * tint], { rim: 0 });
  }
  const wall: V3 = [0.33, 0.27, 0.23];
  const { left, right, bottom, top } = ROOM.window;
  const across = (left + right) / 2, wide = right - left;
  kit.box([8 + left, 3.2, 0.06], [(left - 8) / 2, 1.6, -0.93], wall, { rim: 0 });
  kit.box([1.8 - right, 3.2, 0.06], [(right + 1.8) / 2, 1.6, -0.93], wall, { rim: 0 });
  kit.box([wide, bottom, 0.06], [across, bottom / 2, -0.93], wall, { rim: 0 });
  kit.box([wide, 3.2 - top, 0.06], [across, (top + 3.2) / 2, -0.93], wall, { rim: 0 });
  kit.box([0.06, 3.2, 5], [1.76, 1.6, 1.4], wall, { rim: 0 });
  kit.box([10, 0.1, 0.02], [-3.2, 0.05, -0.89], [0.2, 0.15, 0.12], { rim: 0 });
  // Window frame and mullions, lit only by the city.
  const frame: V3 = [0.12, 0.1, 0.09];
  for (const x of [left, right]) kit.box([0.045, top - bottom, 0.09], [x, (top + bottom) / 2, -0.89], frame);
  kit.box([wide + 0.1, 0.045, 0.14], [across, bottom, -0.86], frame).box([wide + 0.04, 0.045, 0.09], [across, top, -0.89], frame);
  kit.box([0.026, top - bottom, 0.05], [across - 0.1, (top + bottom) / 2, -0.9], frame);

  // Desk.
  const middle = (desk.left + desk.right) / 2;
  kit.box([desk.right - desk.left, 0.036, desk.front - desk.back], [middle, desk.y - 0.018, (desk.front + desk.back) / 2], WOOD, { rim: 0.1 });
  for (const x of [desk.left + 0.06, desk.right - 0.06]) {
    kit.box([0.05, 0.7, 0.05], [x, 0.35, desk.front - 0.07], DARK).box([0.05, 0.7, 0.05], [x, 0.35, desk.back + 0.07], DARK);
  }
  kit.box([0.42, 0.52, 0.55], [desk.left + 0.32, 0.45, -0.32], [0.26, 0.15, 0.085]);
  for (let i = 0; i < 3; i++) kit.box([0.12, 0.012, 0.014], [desk.left + 0.32, 0.62 - i * 0.17, -0.035], [0.6, 0.4, 0.2]);

  // Monitors: only the shells, the faces are separate meshes.
  const { screen, side } = ROOM;
  kit.box([screen.width + 0.024, screen.height + 0.024, 0.026], [screen.x, screen.y, screen.z - 0.0145], DARK);
  kit.box([0.05, 0.22, 0.03], [screen.x, 0.84, screen.z - 0.05], DARK).box([0.26, 0.012, 0.18], [screen.x, 0.746, screen.z - 0.03], DARK);
  const turn: V3 = [0, side.turn, 0];
  const back: V3 = [side.x - Math.sin(side.turn) * 0.0145, side.y, side.z - Math.cos(side.turn) * 0.0145];
  kit.box([side.width + 0.022, side.height + 0.022, 0.026], back, DARK, {}, turn);
  kit.box([0.045, 0.2, 0.03], [side.x + 0.02, 0.82, side.z - 0.05], DARK).box([0.2, 0.012, 0.16], [side.x + 0.01, 0.746, side.z - 0.03], DARK, {}, turn);

  // Keyboard with real rows of keys, mouse, mug.
  kit.box([0.4, 0.016, 0.135], [-0.12, 0.749, -0.1], DARK);
  for (let row = 0; row < 4; row++) {
    for (let key = 0; key < 14; key++) {
      if (row === 3 && key > 4 && key < 9) continue;
      kit.box([0.022, 0.012, 0.024], [-0.295 + key * 0.027 + row * 0.004, 0.762, -0.147 + row * 0.031], [0.3, 0.22, 0.17], { rim: 0 });
    }
  }
  kit.box([0.12, 0.012, 0.024], [-0.13, 0.762, -0.054], [0.3, 0.22, 0.17], { rim: 0 });
  kit.add(new SphereGeometry(0.035, 12, 8), [0.12, 0.1, 0.09], {}, { at: [0.2, 0.752, -0.08], scale: [0.85, 0.6, 1.3] });
  kit.turned([[0, 0], [0.036, 0], [0.04, 0.09], [0.035, 0.09], [0.031, 0.02], [0, 0.02]], [-0.47, desk.y, -0.2], [0.55, 0.42, 0.32], { rim: 0.4 });
  kit.add(new TorusGeometry(0.024, 0.006, 6, 14), [0.55, 0.42, 0.32], {}, { at: [-0.51, 0.786, -0.2] });

  // Lamp: weighted foot, two arms, enamel cone.
  const [lx, ly, lz] = lamp;
  const metal: V3 = [0.16, 0.12, 0.09];
  kit.turned([[0, 0], [0.075, 0], [0.075, 0.014], [0.02, 0.026], [0, 0.026]], [lx - 0.14, desk.y, lz - 0.12], metal, { rim: 0.5 });
  kit.rod([lx - 0.14, desk.y, lz - 0.12], [lx - 0.2, ly - 0.1, lz - 0.14], 0.008, metal, { rim: 0.5 });
  kit.rod([lx - 0.2, ly - 0.1, lz - 0.14], [lx, ly + 0.1, lz], 0.008, metal, { rim: 0.5 });
  kit.turned([[0.115, -0.035], [0.05, 0.075], [0.026, 0.1], [0.026, 0.13], [0, 0.13]], [lx, ly, lz], [0.62, 0.3, 0.12], { rim: 0.6, glow: 0.16 }, 28);
  kit.add(new SphereGeometry(0.036, 12, 10), [1, 0.62, 0.26], { glow: 2.6 }, { at: [lx, ly - 0.012, lz] });

  // Shelves with books, plants, and a small jeepney on the lower one.
  const board = (x: number, y: number, width: number) => kit.box([width, 0.024, 0.22], [x, y, -0.79], WOOD, { rim: 0.2 });
  board(-1.14, 1.52, 1.14);
  board(-1.32, 1.93, 0.92);
  const spines: V3[] = [[0.5, 0.2, 0.1], [0.55, 0.42, 0.24], [0.2, 0.15, 0.12], [0.62, 0.34, 0.14], [0.34, 0.24, 0.17]];
  let x = -1.68;
  for (let i = 0; i < 9; i++) {
    const width = 0.024 + next() * 0.026, height = 0.17 + next() * 0.08;
    kit.box([width * 0.92, height, 0.15], [x + width / 2, 1.532 + height / 2, -0.8], spines[i % 5], { rim: 0.2 }, [0, 0, i === 8 ? -0.16 : 0]);
    x += width;
  }
  jeepney(kit, [-1.03, 1.532, -0.78], 0.2);
  plant(kit, [-0.7, 1.532, -0.79], 0.2, 30, 5);
  plant(kit, [-1.02, 1.942, -0.79], 0.19, 34, 9, true);
  kit.box([0.15, 0.25, 0.16], [-1.52, 2.067, -0.79], [0.14, 0.11, 0.1], { rim: 0.3 });
  kit.add(new CylinderGeometry(0.052, 0.052, 0.01, 20), [0.34, 0.24, 0.17], {}, { at: [-1.52, 2.04, -0.705], turn: [Math.PI / 2, 0, 0] });
  plant(kit, [desk.left + 0.16, desk.y, -0.6], 0.3, 34, 21);

  // A Mactan-made guitar leaning in the corner.
  guitar(kit, [-1.98, 0.02, -0.66]);

  // Tower under the desk, and a rug.
  kit.box([0.2, 0.44, 0.44], [0.86, 0.23, -0.35], [0.09, 0.08, 0.075]);
  kit.add(new CylinderGeometry(0.98, 0.98, 0.014, 48), [0.36, 0.2, 0.13], { rim: 0 }, { at: [-0.1, 0.008, 0.72] });
  kit.add(new TorusGeometry(0.86, 0.012, 6, 64), [0.62, 0.42, 0.26], { rim: 0 }, { at: [-0.1, 0.012, 0.72], turn: [Math.PI / 2, 0, 0], scale: [1, 1, 0.5] });

  chair(kit, ROOM.rob.x);
  return kit.build();
}

function chair(kit: Kit, x: number) {
  const shell: V3 = [0.17, 0.135, 0.11];
  // Curved backrest, low enough to leave his shoulders clear.
  const backrest: Sdf = (px, py, pz) => {
    const bow = 0.63 + (py - 0.76) * 0.16 - (px * px) * 0.95;
    const qx = Math.abs(px) - 0.18, qy = Math.abs(py - 0.76) - 0.135, qz = Math.abs(pz - bow) - 0.006;
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0));
    return outside + Math.min(Math.max(qx, qy, qz), 0) - 0.032;
  };
  kit.add(polygonise(backrest, [-0.26, 0.54, 0.46], [0.26, 0.98, 0.74], 0.016), shell, { rim: 0.75 }, { at: [x, 0, 0] });
  kit.sculpt(blob([x, 0.45, 0.4], [0.25, 0.05, 0.24]), [x - 0.28, 0.38, 0.12], [x + 0.28, 0.52, 0.68], 0.024, shell, { rim: 0.4 });
  kit.rod([x, 0.44, 0.6], [x, 0.66, 0.68], 0.018, shell).rod([x, 0.1, 0.42], [x, 0.42, 0.42], 0.026, shell);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const foot: V3 = [x + Math.sin(a) * 0.3, 0.06, 0.42 + Math.cos(a) * 0.3];
    kit.rod([x, 0.11, 0.42], foot, 0.016, shell, { rim: 0.5 });
    kit.add(new SphereGeometry(0.03, 10, 8), DARK, { rim: 0.4 }, { at: [foot[0], 0.03, foot[2]] });
  }
}

function jeepney(kit: Kit, at: V3, length: number) {
  const s = length;
  const [x, y, z] = at;
  const steel: V3 = [0.62, 0.5, 0.38];
  kit.box([s * 0.66, s * 0.2, s * 0.32], [x + s * 0.14, y + s * 0.2, z], steel, { rim: 0.5 });
  kit.box([s * 0.7, s * 0.03, s * 0.36], [x + s * 0.14, y + s * 0.44, z], steel, { rim: 0.6 });
  for (let i = 0; i < 5; i++) kit.box([s * 0.022, s * 0.14, s * 0.32], [x - s * 0.17 + i * s * 0.155, y + s * 0.36, z], steel);
  kit.box([s * 0.3, s * 0.17, s * 0.26], [x - s * 0.33, y + s * 0.18, z], steel, { rim: 0.6 });
  for (const wx of [-0.32, 0.34]) {
    kit.add(new CylinderGeometry(s * 0.085, s * 0.085, s * 0.36, 14), DARK, { rim: 0.5 }, { at: [x + wx * s, y + s * 0.085, z], turn: [Math.PI / 2, 0, 0] });
  }
}

function guitar(kit: Kit, at: V3) {
  const body: Sdf = (x, y, z) => {
    const outline = blend(0.09, limb([0, 0.17, 0], [0, 0.175, 0], 0.17), limb([0, 0.4, 0], [0, 0.405, 0], 0.125))(x, y, 0);
    const depth = Math.abs(z) - 0.042;
    return Math.min(Math.max(outline, depth), 0) + Math.hypot(Math.max(outline, 0), Math.max(depth, 0)) - 0.006;
  };
  const place: Place = { at, turn: [-0.16, 0.32, 0.1] };
  kit.add(polygonise(body, [-0.2, -0.02, -0.07], [0.2, 0.56, 0.07], 0.016), [0.56, 0.3, 0.13], { rim: 0.5 }, place);
  kit.add(new CylinderGeometry(0.045, 0.045, 0.008, 20).rotateX(Math.PI / 2).translate(0, 0.35, 0.047), DARK, { rim: 0 }, place);
  kit.add(new BoxGeometry(0.1, 0.02, 0.012).translate(0, 0.14, 0.05), DARK, { rim: 0 }, place);
  kit.add(new BoxGeometry(0.044, 0.48, 0.024).translate(0, 0.72, 0.034), [0.24, 0.14, 0.08], { rim: 0.4 }, place);
  kit.add(new BoxGeometry(0.066, 0.13, 0.02).translate(0, 1.02, 0.026), [0.3, 0.17, 0.09], { rim: 0.4 }, place);
}

const SHIRT: V3 = [0.25, 0.2, 0.17];
const SKIN: V3 = [0.62, 0.36, 0.22];
const HAIR: V3 = [0.11, 0.08, 0.062];

/** Shoulders, back and arms. Local x = 0 is his spine. */
export function buildBody(): BufferGeometry {
  const kit = new Kit();
  const parts: Sdf[] = [
    blob([0, 0.56, 0.42], [0.175, 0.13, 0.14]),
    blob([0, 0.71, 0.4], [0.158, 0.18, 0.118]),
    blob([0, 0.89, 0.345], [0.182, 0.165, 0.116]),
    limb([-0.155, 0.995, 0.32], [0.155, 0.995, 0.32], 0.062),
    limb([0, 1.07, 0.3], [-0.12, 1.015, 0.315], 0.052, 0.05),
    limb([0, 1.07, 0.3], [0.12, 1.015, 0.315], 0.052, 0.05),
  ];
  for (const s of [-1, 1]) {
    parts.push(limb([s * 0.192, 0.985, 0.32], [s * 0.272, 0.79, 0.16], 0.064, 0.05));
    parts.push(limb([s * 0.272, 0.79, 0.16], [s * 0.2, 0.782, 0.05], 0.05, 0.043));
  }
  const breath = (_x: number, y: number) => Math.max(0, 1 - Math.abs(y - 0.92) / 0.24);
  kit.sculpt(rough(blend(0.055, ...parts), 0.0035, 38), [-0.36, 0.42, 0.0], [0.36, 1.15, 0.58], 0.0155, SHIRT, { rim: 1.1, breath });
  for (const s of [-1, 1]) {
    kit.sculpt(limb([s * 0.21, 0.785, 0.07], [s * 0.13, 0.782, -0.035], 0.036, 0.027), [s * 0.17 - 0.09, 0.73, -0.08], [s * 0.17 + 0.09, 0.84, 0.12], 0.012, SKIN, { rim: 0.7 });
  }
  for (const s of [-1, 1]) {
    const thigh = limb([s * 0.09, 0.54, 0.4], [s * 0.13, 0.52, -0.02], 0.085, 0.068);
    const shin = limb([s * 0.13, 0.5, -0.02], [s * 0.13, 0.08, 0.06], 0.062, 0.045);
    const foot = limb([s * 0.13, 0.05, 0.08], [s * 0.14, 0.035, -0.08], 0.045, 0.035);
    kit.sculpt(blend(0.04, thigh, shin, foot), [s * 0.12 - 0.12, -0.02, -0.14], [s * 0.12 + 0.12, 0.66, 0.52], 0.022, [0.1, 0.085, 0.08], { rim: 0.5 });
  }
  return kit.build();
}

/** Head with hair and headphones, turning around the base of the neck at the origin. */
export function buildHead(): BufferGeometry {
  const kit = new Kit();
  const face = blend(
    0.035,
    blob([0, 0.128, -0.002], [0.074, 0.094, 0.09]),
    blob([0, 0.075, -0.05], [0.05, 0.05, 0.052]),
    limb([0, 0.03, -0.068], [0, 0.036, -0.066], 0.026),
    limb([0, 0.115, -0.09], [0, 0.092, -0.106], 0.011, 0.014),
    limb([0, -0.09, 0.035], [0, 0.05, 0.008], 0.058, 0.052)
  );
  kit.sculpt(face, [-0.1, -0.12, -0.14], [0.1, 0.24, 0.11], 0.0095, SKIN, { rim: 1.1 });

  const next = random(41);
  const tufts: Sdf[] = [];
  for (let i = 0; i < 34; i++) {
    const a = i * 2.39996, spread = Math.sqrt((i + 0.5) / 34);
    const x = Math.sin(a) * spread * 0.07, z = Math.cos(a) * spread * 0.082 + 0.004;
    const y = 0.172 + 0.044 * Math.sqrt(1 - spread * spread * 0.85);
    const reach = 0.026 + next() * 0.03;
    tufts.push(limb([x, y, z], [x * 1.3 + (next() - 0.5) * 0.03, y + reach * (1 - spread * 0.55), z - reach * 0.75 + (next() - 0.4) * 0.03], 0.021, 0.004));
  }
  const cap = blend(0.02, blob([0, 0.152, 0.012], [0.083, 0.082, 0.095]), blob([0, 0.095, 0.05], [0.062, 0.062, 0.048]));
  const crown = blend(0.012, ...tufts);
  const hair: Sdf = (x, y, z) => {
    // Cropped sides: the hairline runs from the brow down to the nape.
    const line = 0.135 - (z + 0.06) * 0.62 - y;
    const h = Math.max(0.018 - Math.abs(cap(x, y, z) - crown(x, y, z)), 0) / 0.018;
    return Math.max(Math.min(cap(x, y, z), crown(x, y, z)) - h * h * 0.0045, line);
  };
  kit.sculpt(rough(hair, 0.0022, 110), [-0.12, 0.02, -0.14], [0.12, 0.29, 0.13], 0.0085, HAIR, { rim: 1.25 });

  // Headphones.
  const shell: V3 = [0.12, 0.1, 0.09];
  kit.add(new TorusGeometry(0.108, 0.0115, 10, 40, Math.PI), shell, { rim: 1.5 }, { at: [0, 0.122, 0.006], scale: [0.94, 1.06, 1.5] });
  for (const s of [-1, 1]) {
    const cup: Place = { at: [s * 0.094, 0.112, 0.004], turn: [0, 0, Math.PI / 2] };
    kit.add(new CylinderGeometry(0.044, 0.044, 0.026, 24), shell, { rim: 1.5 }, cup);
    kit.add(new CylinderGeometry(0.036, 0.046, 0.016, 24), [0.3, 0.2, 0.13], { rim: 1.2 }, { at: [s * 0.076, 0.112, 0.004], turn: [0, 0, (s * Math.PI) / 2] });
    kit.add(new TorusGeometry(0.026, 0.0028, 6, 24), [1, 0.55, 0.2], { glow: 0.5, rim: 0 }, { at: [s * 0.1085, 0.112, 0.004], turn: [0, Math.PI / 2, 0] });
  }
  return kit.build();
}

/** One hand over the keys, wrist at the origin, fingers towards -z. */
export function buildHand(side: number): BufferGeometry {
  const kit = new Kit();
  const parts: Sdf[] = [blob([0, 0.006, -0.038], [0.036, 0.015, 0.042])];
  for (let i = 0; i < 4; i++) {
    const x = -0.027 + i * 0.018;
    parts.push(limb([x, 0.012, -0.066], [x * 1.12, 0.01, -0.1], 0.0095, 0.0085), limb([x * 1.12, 0.01, -0.1], [x * 1.12, -0.009, -0.114], 0.0085, 0.007));
  }
  parts.push(limb([-side * 0.03, 0.002, -0.03], [-side * 0.048, -0.004, -0.075], 0.011, 0.008));
  kit.sculpt(blend(0.012, ...parts), [-0.07, -0.03, -0.135], [0.07, 0.04, 0.02], 0.0065, SKIN, { rim: 0.7 });
  return kit.build();
}

/** Asleep along the desk, chin flat on the wood, one paw over the edge. */
export function buildDog(): BufferGeometry {
  const kit = new Kit();
  const coat: V3 = [0.6, 0.33, 0.14];
  const body = blend(
    0.05,
    blob([-0.24, 0.115, -0.02], [0.17, 0.118, 0.125]),
    blob([-0.02, 0.115, -0.02], [0.18, 0.115, 0.115], 0.04),
    limb([0.08, 0.13, 0.0], [0.21, 0.115, 0.05], 0.094, 0.075),
    blob([-0.27, 0.08, 0.085], [0.115, 0.082, 0.062]),
    limb([-0.2, 0.03, 0.14], [-0.07, 0.026, 0.165], 0.03, 0.024),
    limb([0.08, 0.05, 0.09], [0.26, 0.026, 0.19], 0.04, 0.026),
    limb([0.26, 0.026, 0.19], [0.36, 0.022, 0.215], 0.027, 0.03),
    limb([-0.38, 0.06, 0.02], [-0.43, 0.035, 0.13], 0.036, 0.034),
    limb([-0.43, 0.035, 0.13], [-0.32, 0.03, 0.21], 0.036, 0.018)
  );
  const breath = (x: number, y: number) => Math.max(0, 1 - Math.abs(x + 0.1) / 0.3) * Math.min(1, Math.max(0, (y - 0.04) * 9));
  kit.sculpt(rough(body, 0.005, 46), [-0.5, -0.01, -0.2], [0.42, 0.27, 0.27], 0.0145, coat, { rim: 0.7, breath });
  const head = blend(
    0.028,
    blob([0.285, 0.102, 0.075], [0.078, 0.066, 0.068]),
    limb([0.34, 0.078, 0.095], [0.425, 0.05, 0.12], 0.043, 0.03)
  );
  kit.sculpt(rough(head, 0.002, 60), [0.18, 0.0, -0.02], [0.48, 0.19, 0.18], 0.0105, [0.98, 0.62, 0.32], { rim: 0.8 });
  // Folded ears hang past the jaw.
  kit.sculpt(blob([0.262, 0.082, 0.144], [0.042, 0.074, 0.018], 0.3), [0.2, -0.005, 0.11], [0.33, 0.17, 0.175], 0.0095, [0.2, 0.095, 0.04], { rim: 0.8 });
  kit.add(new SphereGeometry(0.0145, 10, 8), DARK, { rim: 1 }, { at: [0.452, 0.062, 0.128] });
  // A closed eye is one short line.
  kit.box([0.026, 0.0045, 0.006], [0.338, 0.112, 0.139], DARK, { rim: 0 }, [0, -0.3, -0.35]);
  return kit.build();
}

/** Curled around itself next to the keyboard, ears up. */
export function buildCat(): BufferGeometry {
  const kit = new Kit();
  const coat: V3 = [0.5, 0.43, 0.38];
  const body = blend(
    0.045,
    blob([0.045, 0.072, -0.02], [0.125, 0.075, 0.09]),
    blob([0.12, 0.066, 0.025], [0.07, 0.068, 0.075]),
    blob([-0.045, 0.066, -0.005], [0.075, 0.06, 0.07]),
    limb([0.17, 0.03, 0.05], [0.09, 0.024, 0.105], 0.026, 0.024),
    limb([0.09, 0.024, 0.105], [-0.05, 0.022, 0.108], 0.024, 0.016)
  );
  const breath = (x: number, y: number) => Math.max(0, 1 - Math.abs(x - 0.07) / 0.14) * Math.min(1, Math.max(0, (y - 0.03) * 12));
  kit.sculpt(rough(body, 0.0025, 70), [-0.15, -0.01, -0.13], [0.22, 0.17, 0.15], 0.0105, coat, { rim: 0.95, breath });
  const head = blend(
    0.012,
    blob([-0.085, 0.072, 0.045], [0.05, 0.043, 0.046]),
    limb([-0.095, 0.058, 0.082], [-0.092, 0.058, 0.086], 0.018),
    limb([-0.117, 0.1, 0.035], [-0.134, 0.156, 0.03], 0.023, 0.003),
    limb([-0.058, 0.102, 0.03], [-0.046, 0.158, 0.024], 0.023, 0.003)
  );
  kit.sculpt(head, [-0.165, 0.01, -0.02], [-0.015, 0.175, 0.12], 0.0065, [0.56, 0.48, 0.42], { rim: 1.1 });
  for (const s of [-1, 1]) kit.box([0.016, 0.003, 0.004], [-0.092 + s * 0.02, 0.076, 0.0905], DARK, { rim: 0 }, [0, 0, s * 0.2]);
  return kit.build();
}
