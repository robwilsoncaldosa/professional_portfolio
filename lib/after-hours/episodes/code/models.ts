import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Material,
} from 'three';
import { ARM, SKIN, buildForearm, buildHead, buildUpperArm, reach, type Clothes } from './figure';
import { Kit, random } from './kit';
import { blend, blob, limb, polygonise, rough, type Sdf, type V3 } from './sdf';
import { ROOM } from './shaders';

const WOOD: V3 = [0.42, 0.24, 0.13];
const DARK: V3 = [0.05, 0.045, 0.042];
const LEAF: V3 = [0.24, 0.27, 0.1];
const CLAY: V3 = [0.5, 0.26, 0.15];

/** A box with round corners seen from above, like most things on a desk. */
const pebble = (at: V3, half: V3, corner: number, soft: number): Sdf => (x, y, z) => {
  const qx = Math.abs(x - at[0]) - half[0] + corner, qz = Math.abs(z - at[2]) - half[2] + corner;
  const across = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - corner + soft;
  const up = Math.abs(y - at[1]) - half[1] + soft;
  return Math.min(Math.max(across, up), 0) + Math.hypot(Math.max(across, 0), Math.max(up, 0)) - soft;
};

/** A bent leaf: two quads wide, four long. */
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
  geometry.setIndex(indices);
  return geometry;
}

function plant(kit: Kit, at: V3, size: number, leaves: number, seed: number) {
  const next = random(seed);
  const pot = size * 0.34;
  kit.turned([[0, 0], [pot * 0.72, 0], [pot, pot * 1.45], [pot * 1.08, pot * 1.5], [pot * 0.9, pot * 1.5], [0, pot * 1.3]], at, CLAY, { rim: 0.3 }, 16);
  for (let i = 0; i < leaves; i++) {
    const around = i * 2.39996 + next() * 0.6;
    const length = size * (0.55 + next() * 0.6);
    kit.add(leaf(length, length * 0.42, 0.35 + next() * 0.6), LEAF, { rim: 0.3 }, {
      at: [at[0] + Math.sin(around) * pot * 0.4, at[1] + pot * 1.3, at[2] + Math.cos(around) * pot * 0.4],
      turn: [0.12 + 1.05 * Math.sqrt(i / leaves) + next() * 0.15, around, 0],
    });
  }
}

export function buildRoom(): BufferGeometry {
  const kit = new Kit();
  const { desk, lamp, door, drawing, screen } = ROOM;
  const next = random(77);

  // Boards on the floor, a plain wall with a window and a doorway.
  for (let i = 0; i < 44; i++) {
    const tint = 0.8 + next() * 0.4;
    kit.box([0.188, 0.02, 6.4], [-7 + i * 0.19, -0.01, 2], [0.2 * tint, 0.115 * tint, 0.065 * tint], { rim: 0 });
  }
  const wall: V3 = [0.33, 0.27, 0.23];
  const { left, right, bottom, top } = ROOM.window;
  const across = (left + right) / 2, wide = right - left;
  const piece = (x0: number, x1: number, y0: number, y1: number) =>
    kit.box([x1 - x0, y1 - y0, 0.06], [(x0 + x1) / 2, (y0 + y1) / 2, -0.93], wall, { rim: 0 });
  piece(-8, door.left, 0, 3.2);
  piece(door.left, door.right, door.top, 3.2);
  piece(door.right, left, 0, 3.2);
  piece(left, right, 0, bottom);
  piece(left, right, top, 3.2);
  piece(right, 1.8, 0, 3.2);
  kit.box([0.06, 3.2, 5], [1.76, 1.6, 1.4], wall, { rim: 0 });
  // Window frame and mullion, lit only by the city.
  const frame: V3 = [0.12, 0.1, 0.09];
  for (const x of [left, right]) kit.box([0.045, top - bottom, 0.09], [x, (top + bottom) / 2, -0.89], frame);
  kit.box([wide + 0.1, 0.045, 0.14], [across, bottom, -0.86], frame).box([wide + 0.04, 0.045, 0.09], [across, top, -0.89], frame);
  kit.box([0.026, top - bottom, 0.05], [across + 0.05, (top + bottom) / 2, -0.9], frame);

  // The doorway: a light left on in the hall, and a pull-up bar across the top.
  const trim: V3 = [0.5, 0.36, 0.25];
  for (const x of [door.left, door.right]) kit.box([0.07, door.top, 0.1], [x, door.top / 2, -0.9], trim, { rim: 0.4 });
  kit.box([door.right - door.left + 0.07, 0.07, 0.1], [(door.left + door.right) / 2, door.top, -0.9], trim, { rim: 0.4 });
  kit.box([3.4, 2.6, 0.04], [door.left - 0.8, 1.3, -2.1], [0.9, 0.52, 0.24], { rim: 0, glow: 0.13 });
  const grip = door.top - 0.24;
  kit.rod([door.left, grip, -0.84], [door.right, grip, -0.84], 0.022, DARK, { rim: 1 }, 10);
  for (const s of [-1, 1]) kit.rod([(door.left + door.right) / 2 + s * 0.24 - 0.07, grip, -0.84], [(door.left + door.right) / 2 + s * 0.24 + 0.07, grip, -0.84], 0.036, DARK, { rim: 1 }, 10);

  // Desk.
  const middle = (desk.left + desk.right) / 2;
  kit.box([desk.right - desk.left, 0.036, desk.front - desk.back], [middle, desk.y - 0.018, (desk.front + desk.back) / 2], WOOD, { rim: 0.1 });
  for (const x of [desk.left + 0.06, desk.right - 0.06]) {
    kit.box([0.05, 0.7, 0.05], [x, 0.35, desk.front - 0.07], DARK).box([0.05, 0.7, 0.05], [x, 0.35, desk.back + 0.07], DARK);
  }
  kit.box([0.42, 0.52, 0.55], [desk.left + 0.32, 0.45, -0.32], [0.26, 0.15, 0.085]);
  for (let i = 0; i < 3; i++) kit.box([0.12, 0.012, 0.014], [desk.left + 0.32, 0.62 - i * 0.17, -0.035], [0.6, 0.4, 0.2]);

  // One monitor: only the shell, its face is a separate mesh.
  kit.box([screen.width + 0.024, screen.height + 0.024, 0.026], [screen.x, screen.y, screen.z - 0.0145], DARK);
  kit.box([0.05, 0.2, 0.03], [screen.x, 0.84, screen.z - 0.05], DARK).box([0.26, 0.012, 0.18], [screen.x, 0.746, screen.z - 0.03], DARK);

  // The Mac mini: a small aluminium box with round corners and one light.
  const metal: V3 = [0.86, 0.74, 0.6];
  kit.sculpt(pebble([0.55, desk.y + 0.031, -0.3], [0.098, 0.027, 0.098], 0.034, 0.007), [0.44, 0.725, -0.41], [0.66, 0.82, -0.19], 0.0085, metal, { rim: 0.7 });
  kit.box([0.03, 0.007, 0.002], [0.525, desk.y + 0.026, -0.2005], DARK, { rim: 0 }).box([0.03, 0.007, 0.002], [0.57, desk.y + 0.026, -0.2005], DARK, { rim: 0 });
  kit.add(new SphereGeometry(0.0055, 8, 6), [1, 0.94, 0.8], { glow: 5, rim: 0 }, { at: [0.624, desk.y + 0.026, -0.2] });
  kit.pipe([[0.5, 0.752, -0.42], [0.42, 0.746, -0.52], [0.16, 0.748, -0.47]], 0.004, DARK, { rim: 0.3 }, 5);

  // Keyboard with real rows of keys, mouse, mug, phone, controller.
  const board = ROOM.rob.x + 0.07;
  kit.box([0.4, 0.016, 0.135], [board, 0.749, -0.1], DARK);
  for (let row = 0; row < 4; row++) {
    for (let key = 0; key < 14; key++) {
      if (row === 3 && key > 4 && key < 9) continue;
      kit.box([0.022, 0.012, 0.024], [board - 0.175 + key * 0.027 + row * 0.004, 0.762, -0.147 + row * 0.031], [0.42, 0.31, 0.23], { rim: 0 });
    }
  }
  kit.box([0.12, 0.012, 0.024], [board - 0.01, 0.762, -0.054], [0.42, 0.31, 0.23], { rim: 0 });
  kit.add(new SphereGeometry(0.035, 12, 8), [0.3, 0.24, 0.2], { rim: 0.6 }, { at: [0.09, 0.752, -0.08], scale: [0.85, 0.6, 1.3] });
  kit.turned([[0, 0], [0.036, 0], [0.04, 0.09], [0.035, 0.09], [0.031, 0.02], [0, 0.02]], [0.73, desk.y, -0.14], [0.7, 0.5, 0.36], { rim: 0.5 });
  kit.add(new TorusGeometry(0.024, 0.006, 6, 14), [0.7, 0.5, 0.36], { rim: 0.4 }, { at: [0.772, 0.786, -0.14] });
  controller(kit, [0.33, desk.y + 0.026, -0.03]);
  kit.sculpt(pebble([0.535, desk.y + 0.006, -0.03], [0.037, 0.006, 0.077], 0.012, 0.003), [0.49, 0.73, -0.12], [0.58, 0.76, 0.06], 0.0065, [0.3, 0.24, 0.2], { rim: 0.8 });
  kit.box([0.064, 0.0012, 0.142], [0.535, desk.y + 0.0127, -0.03], [0.5, 0.32, 0.17], { rim: 0, glow: 0.12 });

  // Lamp: weighted foot, two arms, enamel cone.
  const [lx, ly, lz] = lamp;
  const enamel: V3 = [0.16, 0.12, 0.09];
  kit.turned([[0, 0], [0.075, 0], [0.075, 0.014], [0.02, 0.026], [0, 0.026]], [lx - 0.14, desk.y, lz - 0.12], enamel, { rim: 0.5 });
  kit.pipe([[lx - 0.14, desk.y, lz - 0.12], [lx - 0.2, ly - 0.1, lz - 0.14], [lx, ly + 0.1, lz]], 0.008, enamel, { rim: 0.5 }, 8);
  kit.turned([[0.115, -0.035], [0.05, 0.075], [0.026, 0.1], [0.026, 0.13], [0, 0.13]], [lx, ly, lz], [0.62, 0.3, 0.12], { rim: 0.6, glow: 0.16 }, 28);
  kit.add(new SphereGeometry(0.036, 12, 10), [1, 0.62, 0.26], { glow: 2.6 }, { at: [lx, ly - 0.012, lz] });

  // One shelf: books, a plant and the helmet, ready for the ride home.
  kit.box([1.24, 0.024, 0.24], [-1.13, 1.52, -0.78], WOOD, { rim: 0.2 });
  const spines: V3[] = [[0.5, 0.2, 0.1], [0.55, 0.42, 0.24], [0.2, 0.15, 0.12], [0.62, 0.34, 0.14], [0.34, 0.24, 0.17]];
  let x = -1.72;
  for (let i = 0; i < 11; i++) {
    const width = 0.024 + next() * 0.026, height = 0.17 + next() * 0.08;
    kit.box([width * 0.92, height, 0.15], [x + width / 2, 1.532 + height / 2, -0.8], spines[i % 5], { rim: 0.2 }, [0, 0, i === 10 ? -0.16 : 0]);
    x += width;
  }
  plant(kit, [-1.12, 1.532, -0.79], 0.2, 30, 5);
  helmet(kit, [-0.68, 1.532, -0.77]);

  // Frame around the drawing of the dog and the cat he would like to have.
  const { width, height } = drawing;
  const oak: V3 = [0.6, 0.38, 0.2];
  for (const s of [-1, 1]) {
    kit.box([0.022, height + 0.044, 0.024], [drawing.x + s * (width / 2 + 0.011), drawing.y, drawing.z - 0.004], oak, { rim: 0.4 });
    kit.box([width, 0.022, 0.024], [drawing.x, drawing.y + s * (height / 2 + 0.011), drawing.z - 0.004], oak, { rim: 0.4 });
  }

  kit.add(new CylinderGeometry(0.98, 0.98, 0.014, 48), [0.36, 0.2, 0.13], { rim: 0 }, { at: [-0.2, 0.008, 0.72] });
  chair(kit, ROOM.rob.x);

  // Desk fan: foot and stem. The head turns, so it is a mesh of its own.
  const [fx, , fz] = ROOM.fan;
  kit.turned([[0, 0], [0.095, 0], [0.09, 0.02], [0.03, 0.035], [0.017, 0.06], [0.015, 0.16], [0, 0.16]], [fx, desk.y, fz], [0.5, 0.4, 0.32], { rim: 0.8 });
  return kit.build();
}

function controller(kit: Kit, at: V3) {
  const turn: V3 = [0.16, 0.42, 0];
  const body = blend(
    0.02,
    limb([-0.045, 0.004, -0.012], [0.045, 0.004, -0.012], 0.0235),
    limb([-0.052, 0.002, -0.006], [-0.072, -0.008, 0.05], 0.022, 0.016),
    limb([0.052, 0.002, -0.006], [0.072, -0.008, 0.05], 0.022, 0.016)
  );
  kit.add(polygonise(body, [-0.1, -0.035, -0.05], [0.1, 0.04, 0.08], 0.0075), [0.72, 0.56, 0.42], { rim: 1 }, { at, turn });
  const place = (x: number, y: number, z: number) => new Vector3(x, y, z).applyAxisAngle(new Vector3(0, 1, 0), turn[1]).add(new Vector3(...at));
  for (const [px, pz] of [[-0.05, -0.012], [-0.022, 0.012], [0.022, 0.012]] as const) {
    const p = place(px, 0.031, pz);
    kit.add(new CylinderGeometry(0.01, 0.008, 0.012, 12), DARK, { rim: 1 }, { at: [p.x, p.y, p.z] });
  }
  for (const [px, pz] of [[0.05, -0.024], [0.05, 0.0], [0.038, -0.012], [0.062, -0.012]] as const) {
    const p = place(px, 0.028, pz);
    kit.add(new SphereGeometry(0.0048, 8, 6), [1, 0.7, 0.34], { glow: 0.7, rim: 0 }, { at: [p.x, p.y, p.z] });
  }
}

function helmet(kit: Kit, at: V3) {
  // Full face, turned a little towards the room. The visor is the cut between shell and chin bar.
  const shell = blend(0.03, blob([0, 0.145, 0], [0.128, 0.138, 0.148]), limb([-0.05, 0.05, -0.085], [0.05, 0.05, -0.085], 0.05));
  const opening = blob([0, 0.143, -0.15], [0.112, 0.05, 0.1]);
  const hollow: Sdf = (x, y, z) => Math.max(shell(x, y, z), -opening(x, y, z), 0.004 - y);
  const place = { at, turn: [0, Math.PI + 0.55, 0] as V3 };
  kit.add(polygonise(hollow, [-0.15, -0.012, -0.17], [0.15, 0.3, 0.17], 0.0125), [0.66, 0.4, 0.24], { rim: 1.1 }, place);
  kit.add(polygonise(blob([0, 0.143, -0.05], [0.115, 0.06, 0.086]), [-0.13, 0.06, -0.15], [0.13, 0.22, 0.05], 0.014), [0.05, 0.12, 0.14], { rim: 1.4 }, place);
}

function chair(kit: Kit, x: number) {
  const shell: V3 = [0.17, 0.135, 0.11];
  // Curved backrest, low enough to leave his shoulders clear.
  const backrest: Sdf = (px, py, pz) => {
    const bow = 0.65 + (py - 0.76) * 0.16 - px * px * 0.95;
    const qx = Math.abs(px) - 0.18, qy = Math.abs(py - 0.74) - 0.125, qz = Math.abs(pz - bow) - 0.006;
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0));
    return outside + Math.min(Math.max(qx, qy, qz), 0) - 0.032;
  };
  kit.add(polygonise(backrest, [-0.26, 0.54, 0.48], [0.26, 0.96, 0.76], 0.016), shell, { rim: 0.75 }, { at: [x, 0, 0] });
  kit.sculpt(blob([x, 0.45, 0.4], [0.25, 0.05, 0.24]), [x - 0.28, 0.38, 0.12], [x + 0.28, 0.52, 0.68], 0.024, shell, { rim: 0.4 });
  kit.rod([x, 0.44, 0.6], [x, 0.66, 0.7], 0.018, shell).rod([x, 0.1, 0.42], [x, 0.42, 0.42], 0.026, shell);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const foot: V3 = [x + Math.sin(a) * 0.3, 0.06, 0.42 + Math.cos(a) * 0.3];
    kit.rod([x, 0.11, 0.42], foot, 0.016, shell, { rim: 0.5 });
    kit.add(new SphereGeometry(0.03, 10, 8), DARK, { rim: 0.4 }, { at: [foot[0], 0.03, foot[2]] });
  }
}

/** Fan head around its hub, facing +z: a wire cage, and three blades that spin inside it. */
export function buildFan(material: Material): { head: Group; blades: Mesh } {
  const wire: V3 = [0.66, 0.52, 0.4];
  const cage = new Kit();
  for (const [r, z] of [[0.165, 0], [0.125, 0.036], [0.07, 0.05]] as const) {
    cage.add(new TorusGeometry(r, r > 0.16 ? 0.008 : 0.0035, 6, 40), wire, { rim: 1 }, { at: [0, 0, z] });
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const at = (r: number, z: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, z];
    cage.pipe([at(0.165, 0), at(0.125, 0.036), at(0.07, 0.05), at(0.03, 0.052)], 0.0026, wire, { rim: 0.8 }, 5);
  }
  cage.add(new CylinderGeometry(0.032, 0.032, 0.012, 18), [0.8, 0.5, 0.26], { rim: 0.6, glow: 0.05 }, { at: [0, 0, 0.052], turn: [Math.PI / 2, 0, 0] });
  cage.add(new SphereGeometry(0.056, 14, 10), wire, { rim: 0.8 }, { at: [0, 0, -0.075], scale: [1, 1, 1.35] });
  const turning = new Kit();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    turning.add(new SphereGeometry(1, 12, 8).scale(0.056, 0.036, 0.006).rotateX(0.5).translate(0.082, 0, 0), [0.3, 0.62, 0.66], { rim: 0.7, glow: 0.04 }, { at: [0, 0, 0.004], turn: [0, 0, a] });
  }
  const head = new Group();
  const blades = new Mesh(turning.build(), material);
  head.add(new Mesh(cage.build(), material), blades);
  return { head, blades };
}

const CLOTHES: Clothes = { skin: SKIN, shirt: [0.5, 0.4, 0.31], shorts: [0.13, 0.11, 0.1], belly: 1, broad: 1.08, born: 0 };
const HIP = new Vector3(0, 0.52, 0.42);

/** One hand, wrist at the origin, fingers towards -z. */
function buildHand(side: number): BufferGeometry {
  const parts: Sdf[] = [blob([0, 0.006, -0.038], [0.037, 0.016, 0.042])];
  for (let i = 0; i < 4; i++) {
    const x = -0.027 + i * 0.018;
    parts.push(limb([x, 0.012, -0.066], [x * 1.12, 0.01, -0.1], 0.0095, 0.0085), limb([x * 1.12, 0.01, -0.1], [x * 1.12, -0.009, -0.114], 0.0085, 0.007));
  }
  parts.push(limb([-side * 0.03, 0.002, -0.03], [-side * 0.048, -0.004, -0.075], 0.011, 0.008));
  return new Kit().sculpt(blend(0.012, ...parts), [-0.07, -0.03, -0.135], [0.07, 0.04, 0.02], 0.0075, SKIN, { rim: 0.7 }).build();
}

/** Rob at his desk. Local x = 0 is his spine and he looks along -z. */
export class Rob {
  readonly root = new Group();
  readonly head: Mesh;
  private readonly torso: Group;
  private readonly arms: [Mesh, Mesh][];
  private readonly hands: Mesh[];
  private readonly shoulder = new Vector3();
  private readonly rested = new Vector3();
  private readonly pole = new Vector3();
  private readonly wrist = [new Vector3(), new Vector3()];

  /** `body` breathes, `still` does not. */
  constructor(body: Material, still: Material) {
    const { shirt, shorts } = CLOTHES;
    const breath = (_x: number, y: number) => Math.max(0, 1 - Math.abs(y - 0.4) / 0.24);
    // Upper body around the hips: rounded back, a bit of belly.
    const back = blend(
      0.055,
      blob([0, 0.05, 0], [0.178, 0.13, 0.148]),
      blob([0, 0.19, -0.04], [0.168, 0.17, 0.152]),
      blob([0, 0.37, -0.075], [0.184, 0.165, 0.124]),
      limb([-0.155, 0.475, -0.1], [0.155, 0.475, -0.1], 0.063),
      limb([0, 0.55, -0.12], [-0.12, 0.495, -0.105], 0.052, 0.05),
      limb([0, 0.55, -0.12], [0.12, 0.495, -0.105], 0.052, 0.05)
    );
    this.torso = new Group();
    this.torso.position.copy(HIP);
    this.torso.add(new Mesh(new Kit().sculpt(rough(back, 0.004, 34), [-0.32, -0.12, -0.28], [0.32, 0.63, 0.18], 0.0165, shirt!, { rim: 1.1, breath }).build(), body));
    this.head = new Mesh(buildHead(), still);
    this.head.position.set(0, 0.612, -0.148);
    this.torso.add(this.head);

    const legs = new Kit();
    for (const s of [-1, 1]) {
      legs.sculpt(blend(0.04, limb([s * 0.09, 0.54, 0.4], [s * 0.13, 0.52, -0.02], 0.09, 0.07), limb([s * 0.13, 0.5, -0.02], [s * 0.13, 0.4, 0.0], 0.066, 0.064)), [s * 0.12 - 0.13, 0.32, -0.12], [s * 0.12 + 0.13, 0.66, 0.52], 0.022, shorts, { rim: 0.5 });
      legs.sculpt(blend(0.04, limb([s * 0.13, 0.42, 0.0], [s * 0.13, 0.08, 0.06], 0.054, 0.042), limb([s * 0.13, 0.05, 0.08], [s * 0.14, 0.035, -0.08], 0.044, 0.035)), [s * 0.13 - 0.08, -0.02, -0.14], [s * 0.13 + 0.08, 0.5, 0.14], 0.02, SKIN, { rim: 0.6 });
    }
    const upper = buildUpperArm(CLOTHES), fore = buildForearm(CLOTHES, false);
    this.arms = [0, 1].map(() => [new Mesh(upper, still), new Mesh(fore, still)] as [Mesh, Mesh]);
    this.hands = [-1, 1].map((side) => new Mesh(buildHand(side), still));
    this.root.position.x = ROOM.rob.x;
    this.root.add(this.torso, new Mesh(legs.build(), still), ...this.arms.flat(), ...this.hands);
  }

  /**
   * `rest` goes from typing (0) to leaning back with both hands behind his
   * head (1). `look` turns the head: right and up, in radians.
   */
  pose(time: number, dips: readonly [number, number], rest: number, lean: number, look: readonly [number, number]) {
    this.torso.rotation.x = lean + rest * 0.3;
    this.torso.updateMatrix();
    this.head.rotation.set(-0.1 + look[1] - rest * 0.06, -look[0], 0.02, 'YXZ');
    for (const i of [0, 1]) {
      const s = i ? 1 : -1;
      const wrist = this.wrist[i];
      wrist.set(s * 0.13 + 0.05 + Math.sin(time * 0.7 + i * 2) * 0.01, 0.792 - dips[i] * 0.011, -0.03);
      this.rested.set(s * 0.07, 0.76, 0.005).applyMatrix4(this.torso.matrix);
      // Out to the side on the way up, so the arms never pass through his face.
      wrist.lerp(this.rested, rest);
      wrist.x += s * Math.sin(rest * Math.PI) * 0.22;
      this.shoulder.set(s * 0.196, 0.468, -0.1).applyMatrix4(this.torso.matrix);
      this.pole.set(s * (0.55 + rest * 0.8), -1 + rest * 1.75, 0.25 - rest * 0.5);
      reach(...this.arms[i], ARM[0], ARM[1], this.shoulder, wrist, this.pole);
      const hand = this.hands[i];
      hand.position.copy(wrist);
      hand.rotation.set(-0.06 - dips[i] * 0.16 + rest * 1.1, -s * 0.12 + s * rest * 1.2, 0, 'YXZ');
    }
  }
}
