import { Color, Euler, Object3D, Quaternion, Vector3 } from 'three';
import { CAP, clamp, hash, ramp } from './plan';
import type { Ground } from './keys';

/**
 * The three ideas. Each is a toy put together from loose caps, the same block
 * as the keys of the city, and each does something to the ground it stands on.
 * They face +x, y = 0 is where they touch the keys.
 */

export interface Piece {
  joint: Object3D;
  /** Middle of the block, before the joint moves it. */
  at: Vector3;
  size: Vector3;
  turn: Quaternion;
  colour: Color;
  gloss: number;
  radius: number;
  /** How much light shines through, for cloth. */
  thin: number;
}

export interface Toy {
  name: string;
  root: Object3D;
  pieces: Piece[];
  /** Where the headlight is and what it points at, if it has one. */
  lamp?: Object3D;
  /** What the keys around it do. `x` and `z` count from the middle of the toy, `t` in seconds. */
  ground(x: number, z: number, t: number, out: Ground): void;
  /** `wave` sends a ripple through the city from where the toy stands. */
  pose(time: number, wave: (force: number) => void): void;
}

const linear = (hex: string) => new Color(hex); // three keeps colours linear
const BRONZE = linear('#7d4a30'), DARK = linear('#1b1b1d'), RUBBER = linear('#0d0d0e'), SILVER = linear('#b4b8bd'), BLACK = linear('#08080a');
const JACKET = linear('#3a3d42'), DENIM = linear('#131316'), PAPER = linear('#efe9dc'), MARIGOLD = linear('#f4500a'), BAMBOO = linear('#c9923f');
const SKIN = linear('#9a5f3c'), WOOD = linear('#5b321a'), GOLD = linear('#d99a2b'), STEEL = linear('#dfe6ee'), RED = linear('#ff1f3d');
const LAMP = linear('#ffe2ad').multiplyScalar(9), SCREEN = linear('#dfeaff').multiplyScalar(1.6), TAIL = linear('#ff7a1a').multiplyScalar(1.6);

interface Extra {
  turn?: readonly [number, number, number];
  gloss?: number;
  radius?: number;
  thin?: number;
}

/** Collects the blocks of one toy. */
function workshop() {
  const pieces: Piece[] = [];
  const add = (joint: Object3D, colour: Color, at: readonly [number, number, number], size: readonly [number, number, number], { turn = [0, 0, 0], gloss = 0.5, radius = 0.045, thin = 0 }: Extra = {}) => {
    pieces.push({ joint, at: new Vector3(...at), size: new Vector3(...size), turn: new Quaternion().setFromEuler(new Euler(...turn, 'ZYX')), colour, gloss, radius, thin });
  };
  return { pieces, add };
}

const joint = (parent: Object3D, x = 0, y = 0, z = 0) => {
  const made = new Object3D();
  made.position.set(x, y, z);
  parent.add(made);
  return made;
};

const LAMPS = -1; // negative gloss: it shines by itself
/** The two sides of a toy. */
const both = [1, -1];

function buildScooter(): Toy {
  const root = new Object3D();
  const { pieces, add } = workshop();
  const body = joint(root);
  body.scale.setScalar(0.84);
  const front = joint(body, 0.5, 0.95, 0);
  const wheels = [joint(body, -0.72, 0.3, 0), joint(body, 0.76, 0.3, 0)];

  for (const wheel of wheels) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      add(wheel, RUBBER, [Math.cos(a) * 0.245, Math.sin(a) * 0.245, 0], [0.145, 0.11, 0.17], { turn: [0, 0, a - Math.PI / 2], gloss: 0.25, radius: 0.03 });
    }
    for (let i = 0; i < 3; i++) add(wheel, BRONZE, [0, 0, 0], [0.4, 0.055, 0.1], { turn: [0, 0, (i / 3) * Math.PI], gloss: 0.9, radius: 0.02 });
    add(wheel, SILVER, [0, 0, 0], [0.12, 0.12, 0.13], { gloss: 0.9 });
  }

  // Bodywork: floor, tail, seat, the tall front shield, nose and screen.
  add(body, DARK, [0.08, 0.36, 0], [0.84, 0.13, 0.36], { gloss: 0.4 });
  add(body, BRONZE, [-0.42, 0.5, 0], [0.86, 0.26, 0.38], { turn: [0, 0, -0.12], gloss: 0.95, radius: 0.09 });
  add(body, BRONZE, [-0.72, 0.7, 0], [0.76, 0.21, 0.35], { turn: [0, 0, -0.2], gloss: 0.95, radius: 0.09 });
  for (const s of both) add(body, SILVER, [-0.52, 0.545, s * 0.2], [0.66, 0.06, 0.045], { turn: [0, 0, -0.24], gloss: 1, radius: 0.02 });
  add(body, linear('#2a1712'), [-0.28, 0.79, 0], [0.5, 0.13, 0.33], { gloss: 0.35, radius: 0.06 });
  add(body, linear('#2a1712'), [-0.7, 0.88, 0], [0.5, 0.12, 0.3], { turn: [0, 0, -0.12], gloss: 0.35, radius: 0.06 });
  add(body, DARK, [-1.04, 0.93, 0], [0.28, 0.045, 0.3], { gloss: 0.7, radius: 0.02 });
  add(body, TAIL, [-1.1, 0.78, 0], [0.05, 0.09, 0.24], { gloss: LAMPS, radius: 0.02 });
  add(body, DARK, [-0.78, 0.36, 0.24], [0.68, 0.16, 0.13], { turn: [0, 0, 0.1], gloss: 0.7, radius: 0.06 });
  add(body, SILVER, [-1.08, 0.4, 0.24], [0.1, 0.13, 0.11], { turn: [0, 0, 0.1], gloss: 1 });
  add(body, BRONZE, [0.47, 0.66, 0], [0.13, 0.72, 0.46], { turn: [0, 0, 0.3], gloss: 0.95, radius: 0.06 });
  add(body, BRONZE, [0.66, 0.8, 0], [0.32, 0.4, 0.4], { turn: [0, 0, 0.42], gloss: 0.95, radius: 0.1 });
  for (const s of both) add(body, SILVER, [0.62, 0.9, s * 0.19], [0.3, 0.045, 0.05], { turn: [0, 0, -0.62], gloss: 1, radius: 0.02 });
  add(body, LAMP, [0.835, 0.8, 0], [0.05, 0.12, 0.28], { turn: [0, 0, 0.5], gloss: LAMPS, radius: 0.02 });
  add(body, linear('#23282d'), [0.56, 1.2, 0], [0.035, 0.38, 0.34], { turn: [0, 0, 0.55], gloss: 1, radius: 0.015, thin: 0.5 });
  add(body, BRONZE, [0.74, 0.585, 0], [0.5, 0.075, 0.2], { turn: [0, 0, -0.14], gloss: 0.95, radius: 0.03 });
  for (const s of both) add(body, DARK, [0.7, 0.45, s * 0.12], [0.06, 0.36, 0.05], { turn: [0, 0, 0.32], gloss: 0.6, radius: 0.02 });

  // Handlebar, with the crossbar and the phone on it.
  add(front, DARK, [-0.12, 0.13, 0], [0.12, 0.2, 0.2], { gloss: 0.5 });
  add(front, BLACK, [-0.16, 0.24, 0], [0.06, 0.06, 0.74], { gloss: 0.5, radius: 0.028 });
  add(front, BLACK, [-0.09, 0.32, 0], [0.045, 0.045, 0.5], { gloss: 0.8, radius: 0.02 });
  for (const s of both) {
    add(front, BLACK, [-0.12, 0.28, s * 0.22], [0.04, 0.12, 0.04], { gloss: 0.6, radius: 0.015 });
    add(front, BLACK, [-0.08, 0.37, s * 0.32], [0.025, 0.24, 0.025], { turn: [s * 0.25, 0, 0], gloss: 0.6, radius: 0.01 });
    add(front, DARK, [-0.09, 0.51, s * 0.36], [0.04, 0.11, 0.17], { gloss: 1, radius: 0.02 });
  }
  add(front, BLACK, [-0.1, 0.41, 0], [0.03, 0.19, 0.11], { turn: [0, 0, 0.35], gloss: 0.7, radius: 0.015 });
  add(front, SCREEN, [-0.118, 0.412, 0], [0.012, 0.16, 0.085], { turn: [0, 0, 0.35], gloss: LAMPS, radius: 0.005 });

  // The rider: jacket, black jeans, balaclava, and a helmet that is closed at the chin.
  const rider = joint(body, -0.36, 0.9, 0);
  add(rider, DENIM, [0, 0.09, 0], [0.3, 0.2, 0.32], { gloss: 0.2, radius: 0.07 });
  add(rider, JACKET, [0.06, 0.4, 0], [0.31, 0.5, 0.42], { turn: [0, 0, -0.16], gloss: 0.3, radius: 0.11 });
  add(rider, BLACK, [0.215, 0.4, 0], [0.015, 0.42, 0.03], { turn: [0, 0, -0.16], gloss: 0.8, radius: 0.005 });
  add(rider, BLACK, [0.12, 0.69, 0], [0.18, 0.12, 0.19], { gloss: 0.15, radius: 0.05 });
  add(rider, BLACK, [0.15, 0.89, 0], [0.38, 0.36, 0.33], { gloss: 1, radius: 0.145 });
  add(rider, linear('#151518'), [0.29, 0.79, 0], [0.16, 0.13, 0.27], { gloss: 0.9, radius: 0.055 });
  add(rider, linear('#30363d'), [0.315, 0.915, 0], [0.06, 0.13, 0.28], { turn: [0, 0, 0.12], gloss: 1, radius: 0.028 });
  for (const s of both) {
    add(rider, JACKET, [0.19, 0.45, s * 0.24], [0.36, 0.14, 0.14], { turn: [0, 0, -0.72], gloss: 0.3, radius: 0.06 });
    add(rider, JACKET, [0.46, 0.31, s * 0.29], [0.34, 0.115, 0.115], { turn: [0, 0, -0.03], gloss: 0.3, radius: 0.05 });
    add(rider, BLACK, [0.67, 0.31, s * 0.32], [0.13, 0.11, 0.11], { gloss: 0.3, radius: 0.04 });
    add(rider, DENIM, [0.22, 0.09, s * 0.15], [0.5, 0.17, 0.17], { turn: [0, 0, 0.06], gloss: 0.2, radius: 0.07 });
    add(rider, DENIM, [0.45, -0.17, s * 0.15], [0.145, 0.46, 0.145], { turn: [0, 0, 0.12], gloss: 0.2, radius: 0.06 });
    add(rider, DARK, [0.52, -0.42, s * 0.15], [0.29, 0.1, 0.13], { gloss: 0.4, radius: 0.04 });
  }

  const lamp = joint(body, 0.88, 0.82, 0);
  const bike = { x: 0, z: 0, lean: 0, light: 0 };

  return {
    name: 'Scooter',
    root,
    pieces,
    lamp,
    ground(x, z, t, out) {
      // A ring of keys rises into a road, highest under the wheels: he rides his own wave.
      const from = Math.hypot(x, z);
      const ring = ramp(1.25, 0.45, Math.abs(from - 2.1));
      const behind = Math.atan2(z, x) - t * 0.72;
      const late = Math.atan2(Math.sin(behind), Math.cos(behind)) * 2.1;
      const crest = Math.exp(-(late * late) / 3.4);
      out.height = ring > 0 ? 0.35 + 0.5 * crest : 0.08;
      out.hold = Math.max(ring, ramp(4.2, 2.2, from) * 0.8);
    },
    pose(time) {
      const turn = time * 0.72;
      bike.x = Math.cos(turn) * 2.1;
      bike.z = Math.sin(turn) * 2.1;
      bike.lean = 0.24;
      bike.light = 9;
      const heading = -turn - Math.PI / 2;
      body.position.set(bike.x, 0.35 + 0.5 + CAP.height - 0.03 + Math.abs(Math.sin(turn * 8.5)) * 0.015, bike.z);
      body.rotation.set(bike.lean, heading, 0, 'YXZ');
      front.rotation.y = -0.16;
      lamp.scale.setScalar(bike.light);
      wheels.forEach((wheel) => (wheel.rotation.z = -turn * 9));
      rider.rotation.x = -0.05 + Math.sin(time * 1.7) * 0.015;
    },
  };
}

/** The water: the height of a key at `x`, `z` when it plays the sea. */
const sea = (x: number, z: number, t: number) => {
  const long = x * 0.9 + t * 1.5;
  const short = z * 1.2 - t;
  return 0.4 * Math.sin(long)
    + 0.2 * Math.sin(short);
};

/** The same water, and how steep it is there. */
const swell = (x: number, z: number, t: number, height: number, out: Ground) => {
  out.height += sea(x, z, t) * height;
  out.slopeX = 0.36 * Math.cos(x * 0.9 + t * 1.5) * height;
  out.slopeZ = 0.24 * Math.cos(z * 1.2 - t) * height;
};

function buildBoat(): Toy {
  const root = new Object3D();
  const { pieces, add } = workshop();
  const boat = joint(root);
  boat.scale.setScalar(0.92);

  // A bangka: a slender hull that rises at both ends, two outriggers, one big sail.
  const HULL = 15;
  for (let i = 0; i < HULL; i++) {
    const u = (i / (HULL - 1)) * 2 - 1;
    const x = u * 2.1, sheer = 0.34 * Math.abs(u) ** 2.4, wide = 0.56 * (1 - 0.82 * Math.abs(u) ** 2.2);
    const pitch = Math.sign(u) * 0.62 * Math.abs(u) ** 1.7;
    add(boat, PAPER, [x, 0.16 + sheer, 0], [0.5, 0.34, wide], { turn: [0, 0, pitch], gloss: 0.7, radius: 0.07 });
    add(boat, MARIGOLD, [x - Math.sin(pitch) * 0.2, 0.36 + sheer, 0], [0.47, 0.075, wide + 0.06], { turn: [0, 0, pitch], gloss: 0.6, radius: 0.03 });
  }
  for (const s of both) {
    for (let i = 0; i < 7; i++) {
      const u = i / 3 - 1;
      add(boat, BAMBOO, [u * 1.75, 0.02 + 0.16 * Math.max(0, Math.abs(u) - 0.55) ** 1.4 * 2, s * 1.16], [0.6, 0.105, 0.105], { turn: [0, 0, 0.22 * u ** 3], gloss: 0.6, radius: 0.045 });
    }
    for (const x of [-0.95, 0.05, 1.0]) {
      add(boat, BAMBOO, [x, 0.41, s * 0.42], [0.07, 0.065, 0.62], { turn: [s * 0.02, 0, 0], gloss: 0.6, radius: 0.028 });
      add(boat, BAMBOO, [x, 0.25, s * 0.94], [0.07, 0.065, 0.56], { turn: [s * 0.62, 0, 0], gloss: 0.6, radius: 0.028 });
    }
  }
  const rig = joint(boat, 0.42, 0.4, 0);
  add(rig, WOOD, [0, 1.5, 0], [0.085, 3.0, 0.085], { gloss: 0.5, radius: 0.038 });
  // The sail is a mosaic of thin caps between the mast and a long boom.
  const ROWS = 8;
  for (let row = 0; row < ROWS; row++) {
    const up = row / ROWS, length = 1.95 * (1 - up) + 0.12;
    const count = Math.max(1, Math.round(length / 0.36));
    for (let i = 0; i < count; i++) {
      const w = length / count, x = -0.08 - (i + 0.5) * w, belly = Math.sin(((i + 0.5) / count) * Math.PI) * 0.26 * (1 - up * 0.6);
      const swing = Math.cos(((i + 0.5) / count) * Math.PI) * 0.42 * (1 - up * 0.6);
      add(rig, row === 2 || row === 5 ? PAPER : MARIGOLD, [x, 0.42 + row * 0.305, belly], [w - 0.022, 0.285, 0.04], { turn: [0, swing, 0], gloss: 0.15, radius: 0.016, thin: 0.2 });
    }
  }
  add(rig, WOOD, [-0.98, 0.21, 0.1], [2.06, 0.06, 0.06], { gloss: 0.5, radius: 0.025 });
  // Whoever steers sits at the back under a wide hat.
  add(boat, SKIN, [-1.32, 0.6, 0], [0.22, 0.32, 0.27], { gloss: 0.25, radius: 0.08 });
  add(boat, SKIN, [-1.3, 0.86, 0], [0.17, 0.18, 0.16], { gloss: 0.25, radius: 0.07 });
  add(boat, BAMBOO, [-1.3, 0.95, 0], [0.42, 0.07, 0.42], { gloss: 0.3, radius: 0.03 });
  add(boat, BAMBOO, [-1.3, 1.01, 0], [0.2, 0.08, 0.2], { gloss: 0.3, radius: 0.03 });
  add(boat, WOOD, [-1.62, 0.42, 0.24], [0.95, 0.05, 0.05], { turn: [0, 0.3, 0.55], gloss: 0.4, radius: 0.02 });

  return {
    name: 'Boat',
    root,
    pieces,
    ground(x, z, t, out) {
      const from = Math.hypot(x * 0.8, z);
      out.height = 0.66;
      swell(x, z, t, ramp(9, 2, from), out);
      out.hold = ramp(9.5, 5.5, from);
      // The hull presses its own bed into the water.
      if (Math.abs(x) < 2.2 && Math.abs(z) < 0.55) out.height -= 0.22;
    },
    pose(time) {
      const level = 0.66 + CAP.height - 0.16;
      boat.position.y = level + sea(0, 0, time) * 0.75;
      boat.rotation.set((sea(0, 1, time) - sea(0, -1, time)) * -0.3 + 0.07, 0, (sea(1.6, 0, time) - sea(-1.6, 0, time)) * 0.22, 'YZX');
      rig.rotation.y = -0.24 + Math.sin(time * 0.8) * 0.05;
    },
  };
}

function buildWarrior(): Toy {
  const root = new Object3D();
  const { pieces, add } = workshop();
  const body = joint(root, 0, 0, 0);
  const chest = joint(body, 0, 1.02, 0);
  const armR = joint(chest, 0.02, 0.5, 0.31), foreR = joint(armR, 0, -0.34, 0);
  const armL = joint(chest, 0.04, 0.5, -0.31), foreL = joint(armL, 0, -0.34, 0);
  const cloth = joint(body, -0.02, 1.0, 0);

  // Legs in a wide stance, gold at the calves.
  const legs = [[0.36, 0.2, 0.34, -0.2], [-0.4, -0.2, -0.36, -0.42]] as const;
  legs.forEach(([x, z, thigh, shin]) => {
    add(body, SKIN, [x * 0.5, 0.78, z * 0.72], [0.22, 0.52, 0.23], { turn: [0, 0, thigh * 0.95], gloss: 0.4, radius: 0.09 });
    add(body, SKIN, [x * 0.98, 0.33, z], [0.18, 0.5, 0.19], { turn: [0, 0, shin * 0.55], gloss: 0.4, radius: 0.075 });
    add(body, GOLD, [x * 0.96, 0.46, z], [0.205, 0.05, 0.215], { turn: [0, 0, shin * 0.55], gloss: 1, radius: 0.02 });
    add(body, GOLD, [x * 1.05, 0.15, z], [0.17, 0.045, 0.18], { gloss: 1, radius: 0.02 });
    add(body, SKIN, [x * 1.06 + 0.07, 0.055, z], [0.32, 0.11, 0.17], { gloss: 0.4, radius: 0.045 });
  });
  add(cloth, RED, [0.02, 0, 0], [0.38, 0.2, 0.4], { gloss: 0.15, radius: 0.07 });
  add(cloth, GOLD, [0.02, 0.09, 0], [0.4, 0.055, 0.42], { gloss: 1, radius: 0.02 });
  add(cloth, RED, [0.19, -0.24, 0], [0.045, 0.42, 0.21], { turn: [0, 0, 0.12], gloss: 0.15, radius: 0.02, thin: 0.5 });
  add(cloth, RED, [-0.2, -0.22, 0.02], [0.045, 0.38, 0.23], { turn: [0, 0, -0.3], gloss: 0.15, radius: 0.02, thin: 0.5 });

  add(chest, SKIN, [0, 0.16, 0], [0.3, 0.3, 0.36], { gloss: 0.4, radius: 0.1 });
  add(chest, SKIN, [0.01, 0.42, 0], [0.36, 0.34, 0.52], { gloss: 0.4, radius: 0.12 });
  add(chest, GOLD, [0.15, 0.53, 0], [0.1, 0.07, 0.26], { turn: [0, 0, 0.5], gloss: 1, radius: 0.025 });
  add(chest, SKIN, [0.02, 0.63, 0], [0.16, 0.14, 0.17], { gloss: 0.4, radius: 0.06 });
  const head = joint(chest, 0.04, 0.72, 0);
  add(head, SKIN, [0.01, 0.13, 0], [0.26, 0.28, 0.24], { gloss: 0.4, radius: 0.095 });
  add(head, BLACK, [-0.06, 0.16, 0], [0.25, 0.3, 0.265], { gloss: 0.6, radius: 0.1 });
  add(head, BLACK, [-0.17, -0.06, 0], [0.1, 0.34, 0.2], { turn: [0, 0, -0.2], gloss: 0.6, radius: 0.045 });
  add(head, RED, [0, 0.225, 0], [0.3, 0.085, 0.285], { turn: [0, 0, -0.1], gloss: 0.15, radius: 0.03 });
  add(head, RED, [-0.2, 0.17, 0.06], [0.24, 0.05, 0.06], { turn: [0, 0.3, 0.5], gloss: 0.15, radius: 0.02 });
  add(head, RED, [-0.22, 0.12, -0.05], [0.26, 0.05, 0.06], { turn: [0, -0.2, 0.9], gloss: 0.15, radius: 0.02 });

  for (const [upper, fore] of [[armR, foreR], [armL, foreL]]) {
    add(upper, SKIN, [0, -0.02, 0], [0.2, 0.2, 0.2], { gloss: 0.4, radius: 0.085 });
    add(upper, SKIN, [0, -0.18, 0], [0.155, 0.34, 0.155], { gloss: 0.4, radius: 0.065 });
    add(upper, GOLD, [0, -0.19, 0], [0.175, 0.05, 0.175], { gloss: 1, radius: 0.02 });
    add(fore, SKIN, [0, -0.16, 0], [0.135, 0.34, 0.135], { gloss: 0.4, radius: 0.055 });
    add(fore, SKIN, [0, -0.35, 0], [0.13, 0.12, 0.12], { gloss: 0.4, radius: 0.045 });
  }
  // The kampilan grows wider toward its tip; the shield is as tall as his chest and forked at both ends.
  const blade = joint(foreR, 0, -0.35, 0);
  add(blade, WOOD, [-0.1, 0, 0], [0.34, 0.07, 0.065], { gloss: 0.4, radius: 0.025 });
  add(blade, GOLD, [0.1, 0, 0], [0.055, 0.17, 0.12], { gloss: 1, radius: 0.02 });
  [0.085, 0.1, 0.12, 0.145].forEach((tall, i) => add(blade, STEEL, [0.29 + i * 0.325, i * 0.006, 0], [0.335, tall, 0.03], { gloss: 1, radius: 0.01 }));
  add(blade, STEEL, [1.44, 0.055, 0], [0.14, 0.07, 0.028], { turn: [0, 0, 0.5], gloss: 1, radius: 0.01 });
  const shield = joint(foreL, 0.12, -0.3, 0);
  add(shield, WOOD, [0, 0, 0], [0.065, 1.02, 0.4], { gloss: 0.5, radius: 0.028 });
  add(shield, GOLD, [0.03, 0, 0], [0.065, 0.16, 0.16], { gloss: 1, radius: 0.03 });
  for (const y of [-0.33, 0.33]) add(shield, GOLD, [0.012, y, 0], [0.07, 0.045, 0.415], { gloss: 1, radius: 0.015 });
  for (const s of both) {
    add(shield, WOOD, [0, 0.6, s * 0.13], [0.06, 0.24, 0.1], { gloss: 0.5, radius: 0.025 });
    add(shield, WOOD, [0, -0.6, s * 0.11], [0.06, 0.22, 0.09], { gloss: 0.5, radius: 0.025 });
  }

  const sword = { turn: 0 };
  let was = false, swung = 0, last = 0;

  return {
    name: 'Warrior',
    root,
    pieces,
    ground(x, z, t, out) {
      // A reef pushes up out of the keys, steep on the side he looks at, and the sea runs around it.
      const from = Math.hypot(x * (x > 0 ? 1.25 : 0.8), z);
      const rock = hash(Math.round(x * 2) * 3.3 + Math.round(z) * 9.1);
      const step = from < 0.95 ? 1.75 : ramp(3.6, 0.9, from) * (0.75 + rock * 0.75);
      out.height = 0.4 + step;
      swell(x, z, t, ramp(1.6, 4, from) * 0.8, out);
      out.hold = ramp(8.5, 4.5, from);
    },
    pose(time, wave) {
      const beat = time % 3.6;
      const hit = beat > 2.4;
      sword.turn = hit ? -0.5 : 1.9;
      if (hit && !was) wave(1.6);
      was = hit;
      const dt = clamp(time - last, 0, 0.05);
      last = time;
      swung += (sword.turn - swung) * (dt > 0 ? 1 - Math.exp(-dt * (hit ? 24 : 5)) : 1);
      const breath = Math.sin(time * 1.9) * 0.02;
      body.position.y = 0.4 + 1.75 + CAP.height - 0.05;
      chest.rotation.set(0, -0.35 + (1.9 - swung) * 0.28, -0.1 - (1.9 - swung) * 0.12 + breath);
      armR.rotation.z = swung + 0.35;
      foreR.rotation.z = 0.55 + swung * 0.18;
      armL.rotation.set(-0.35, 0, 1.0 + breath);
      foreL.rotation.set(0.2, 0, 0.62);
      shield.rotation.z = -1.55;
      blade.rotation.z = -0.1 - swung * 0.12;
      head.rotation.set(0, 0.3, 0.08);
      cloth.rotation.x = Math.sin(time * 2.3) * 0.06;
    },
  };
}
export const buildToys = (): readonly Toy[] => [buildScooter(), buildBoat(), buildWarrior()];
