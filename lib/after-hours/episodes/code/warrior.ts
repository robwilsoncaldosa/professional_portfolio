import { Object3D } from 'three';
import { CAP, clamp, hash, ramp } from './plan';
import type { Ground } from './keys';
import { heart, turned } from './solids';
import { LAMPS, both, joint, linear, workshop, type Solid, type Toy } from './toy';

/** The hero of his own game, up on the reef, still inside the frame of the editor he is made in. */

const BLACK = linear('#08080a'), SKIN = linear('#9a5f3c'), WOOD = linear('#5b321a'), GOLD = linear('#d99a2b'), STEEL = linear('#dfe6ee'), RED = linear('#ff1f3d');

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

export function buildWarrior(): Toy {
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

  // The editor: a frame around the one that is picked, arrows to move him by, and the lives he has.
  const editor = joint(root), low = joint(editor, 0.12, -0.04, 0), high = joint(editor, 0.12, 2.1, 0), move = joint(editor, 0.02, 0.06, 0.8), lives = joint(high, -0.1, 0.36, 0);
  const LINE = linear('#ff4d00').multiplyScalar(1.1);
  const [W, D] = [0.98, 0.6];
  for (const x of both) for (const y of both) for (const z of both) {
    const frame = y > 0 ? high : low, order = 0.7 + (y > 0 ? 0.2 : 0) + (x > 0 ? 0.05 : 0);
    add(frame, LINE, [x * W, 0, z * D], [0.1, 0.1, 0.1], { gloss: LAMPS, radius: 0.012, order });
    add(frame, LINE, [x * (W - 0.2), 0, z * D], [0.32, 0.03, 0.03], { gloss: LAMPS, radius: 0.006, order });
    add(frame, LINE, [x * W, -y * 0.2, z * D], [0.03, 0.32, 0.03], { gloss: LAMPS, radius: 0.006, order });
    add(frame, LINE, [x * W, 0, z * (D - 0.16)], [0.03, 0.03, 0.24], { gloss: LAMPS, radius: 0.006, order });
  }
  const solids: Solid[] = ([['#f0182c', 0, -Math.PI / 2], ['#12b84a', 0, 0], ['#1767f5', Math.PI / 2, 0]] as const).map(([hex, x, z], i) => {
    const axis = joint(move), colour = linear(hex).multiplyScalar(1.3);
    axis.rotation.set(x, 0, z);
    return { joint: axis, geometry: turned([{ profile: [[0.02, 0], [0.02, 0.64]], colour, gloss: LAMPS }, { profile: [[0, 0.64], [0.095, 0.64], [0, 0.9]], colour, gloss: LAMPS }], 24), paper: false, order: 0.9 + i * 0.05 };
  });
  for (let i = -1; i <= 1; i++) solids.push({ joint: joint(lives, i * 0.44, 0, 0), geometry: heart(linear('#ff1330').multiplyScalar(1.25), LAMPS), paper: false, order: 0.92 + i * 0.04 });

  const sword = { turn: 0 };
  let was = false, swung = 0, last = 0;

  return {
    name: 'Game',
    root,
    pieces,
    solids,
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
      // The frame grows with him when he raises the sword.
      high.position.y = 2.1 + ramp(0.2, 1.8, swung) * 0.55;
      lives.rotation.y = Math.sin(time * 0.8) * 0.25;
      const breath = Math.sin(time * 1.9) * 0.02;
      body.position.y = editor.position.y = 0.4 + 1.75 + CAP.height - 0.05;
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
