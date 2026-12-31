import { Euler, Object3D, Quaternion, Vector3, type Color } from 'three';
import { CAP, clamp, hash, mix, ramp } from './plan';
import { casing, heart, turned } from './solids';
import { LAMPS, both, joint, linear, workshop, type Piece, type Solid, type Toy } from './toy';

/**
 * A small game: a handheld console, and its screen is a stage. The sky is made
 * of keys that shine, and a dog runs through a level without an end. There is
 * one bug in it. When the visitor scrolls on, the dog runs out of the picture,
 * the keys of the sky turn over behind it, and the next scene plays on their backs.
 */

/** Where the faces of the sky are, and how far the console rises once the next scene plays on it. On a phone it turns upright, which takes room. */
const SKYLINE = -0.21, THICK = 0.07, RISE = { wide: 0.26, tall: 1.75 };
/** One tile of the level, and the opening of the screen. y = 0 is its lower edge. */
const TILE = 0.46, WIDE = 4.4, HIGH = 2.62;
export const SCREEN_SIZE = { wide: WIDE, high: HIGH } as const;
const FACE = [Math.PI / 2, 0, 0] as const; // the top of a block turned toward the visitor
const FRONT = 0.31;
/** How large the console is, how far its window is above its lower edge, and how high the keys lift it. */
const SIZE = 0.86, CHIN = 0.44, LIFT = 0.72;

const SHELL = linear('#ec2f16'), BLACK = linear('#0b0b0e'), CREAM = linear('#f3e8d2'), YELLOW = linear('#ffc400').multiplyScalar(1.3);
const GRASS = linear('#46b93c'), DIRT = linear('#93562c'), GOLD = linear('#e2952f'), FUR = linear('#f7d391'), EAR = linear('#a95f1b'), RED = linear('#e0182b');
/** What shines on the screen has to be a little stronger than it looks. */
const glow = (hex: string, much = 1.25) => linear(hex).multiplyScalar(much);
const SKY = ['#3f9fe8', '#58b4f0', '#76c8f5', '#96daf8', '#b7e8fa', '#d3f2fb'].map((hex) => glow(hex, 0.95));

/** How many tiles of ground each step of the level has. 0 is a hole. */
const LEVEL = [1, 1, 1, 1, 2, 2, 2, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2, 2];
const BUG = 13.6;
/** Where the dog leaves the ground and lands again, how high it goes, and how many tiles high both places are. */
const JUMPS = [
  { from: 1.6, to: 4.2, rise: 0.6, low: 1, high: 2 },
  { from: 6.6, to: 8, rise: 0.27, low: 2, high: 1 },
  { from: 8.4, to: 11, rise: 0.95, low: 1, high: 1 },
  { from: 12.2, to: BUG, rise: 0.72, low: 1, high: 1.55 },
  { from: BUG, to: 15.1, rise: 0.5, low: 1.55, high: 1 },
  { from: 15.7, to: 18.2, rise: 0.65, low: 1, high: 2 },
  { from: 19.6, to: 21, rise: 0.27, low: 2, high: 1 },
];
/** Steps a second, and where on the screen the dog stays. */
const RUN = 3.4, DOG = -0.85;
/** Set so that the hole and the bug come while somebody who pressed a key is still watching. */
const START = LEVEL.length - 2.04;
/** Columns of ground there are. The ones that leave on the left come back on the right. */
const COLUMNS = 13;

const STANDING = new Quaternion().setFromEuler(new Euler(...FACE)), ACROSS_IT = new Vector3(0, 0, 1), flip = new Quaternion();

const wrap = (value: number, round: number) => ((value % round) + round) % round;

/** How high the ground or the jump is at this step, and how far the jump has got, 0..1. */
const path = (step: number) => {
  for (const { from, to, rise, low, high } of JUMPS) {
    const at = step < 1 ? step + LEVEL.length : step;
    if (at < from || at >= to) continue;
    const k = (at - from) / (to - from);
    const floor = (low + (high - low) * k) * TILE;
    const air = 4 * k * (1 - k);
    return { y: floor + rise * air, k };
  }
  return { y: LEVEL[Math.round(step) % LEVEL.length] * TILE, k: -1 };
};
const COINS = [5, 5.9, 9, 9.7, 10.4].map((step) => ({ step, y: path(step).y + 0.36 }));

export function buildGame(): Toy {
  const root = new Object3D();
  const { pieces, add } = workshop();
  const stand = joint(root);
  stand.scale.setScalar(SIZE);
  const solids: Solid[] = [];
  const solid = (at: Object3D, geometry: Solid['geometry'], order: number) => solids.push({ joint: at, geometry, paper: false, order });

  // The console: one red case with a window in it, a black rim, and what the thumbs need.
  solid(stand, casing({ wide: 6.95, high: 3.46, deep: FRONT * 2, corner: 0.95 }, { wide: WIDE, high: HIGH, corner: 0.1, up: CHIN }, SHELL, 0.75), 0);
  add(stand, BLACK, [0, HIGH / 2, -0.27], [WIDE + 0.1, 0.05, HIGH + 0.1], { turn: FACE, gloss: 0.3, radius: 0.01, order: 0.05 });
  add(stand, BLACK, [0, HIGH - 0.012, 0], [WIDE, 0.03, 0.56], { gloss: 0.1, radius: 0.004, order: 0.1 });
  for (const s of both) {
    add(stand, BLACK, [0, HIGH / 2 + s * (HIGH / 2 + 0.06), FRONT - 0.02], [WIDE + 0.4, 0.1, 0.18], { turn: FACE, gloss: 0.35, radius: 0.03, order: 0.12 });
    add(stand, BLACK, [s * (WIDE / 2 + 0.09), HIGH / 2, FRONT - 0.02], [0.2, 0.1, HIGH + 0.2], { turn: FACE, gloss: 0.35, radius: 0.03, order: 0.15 });
    add(stand, BLACK, [s * (WIDE / 2 - 0.012), HIGH / 2, 0], [0.03, HIGH, 0.56], { gloss: 0.1, radius: 0.004, order: 0.1 });
    add(stand, BLACK, [s * 2.62, 3.02, -0.02], [0.95, 0.17, 0.4], { gloss: 0.7, radius: 0.07, order: 0.5 });
  }
  const pad = joint(stand, -2.86, 1.72, FRONT);
  add(pad, BLACK, [0, 0, 0.05], [0.66, 0.16, 0.22], { turn: FACE, gloss: 0.7, radius: 0.045, order: 0.8 });
  add(pad, BLACK, [0, 0, 0.05], [0.22, 0.16, 0.66], { turn: FACE, gloss: 0.7, radius: 0.045, order: 0.82 });
  for (const s of both) add(stand, BLACK, [-2.86 + s * 0.17, 0.72, FRONT + 0.005], [0.24, 0.06, 0.09], { turn: [Math.PI / 2, 0, 0.5], gloss: 0.7, radius: 0.028, order: 0.86 });
  for (let i = 0; i < 4; i++) add(stand, BLACK, [2.68 + i * 0.13, 0.62, FRONT], [0.055, 0.03, 0.36], { turn: [Math.PI / 2, 0.42, 0], gloss: 0.2, radius: 0.014, order: 0.7 + i * 0.03 });
  add(stand, glow('#3dff7a', 2), [2.86, 2.62, FRONT], [0.075, 0.04, 0.075], { turn: FACE, gloss: LAMPS, radius: 0.02, order: 1 });
  const button = (x: number, y: number, colour: Color, order: number) => {
    const at = joint(stand, x, y, FRONT);
    solid(at, turned([{ profile: [[0.215, -0.02], [0.215, 0.09], [0.205, 0.12], [0.18, 0.14], [0, 0.155]], colour, gloss: 0.9 }], 32).rotateX(Math.PI / 2), order);
    return at;
  };
  const jump = button(3.03, 1.93, YELLOW, 0.88);
  button(2.68, 1.52, CREAM, 0.92);

  // The screen: every pixel of the sky is a key, and in front of it hang the sun and the clouds.
  const ACROSS = 10, DOWN = SKY.length, pixelX = WIDE / ACROSS, pixelY = HIGH / DOWN;
  const sky = SKY.flatMap((colour, r) => Array.from({ length: ACROSS }, (_, c) => {
    const seed = hash(r * 7.3 + c * 3.1), x = (c + 0.5 - ACROSS / 2) * pixelX;
    add(stand, colour.clone().multiplyScalar(0.94 + seed * 0.1), [x, HIGH - (r + 0.5) * pixelY, SKYLINE], [pixelX - 0.012, THICK, pixelY - 0.012], { turn: FACE, gloss: LAMPS, radius: 0.03, order: 0.2 + seed * 0.4 });
    const tile = { u: (c + 0.5) / ACROSS, v: (r + 0.5) / DOWN, on: false };
    const piece = Object.assign(pieces[pieces.length - 1], { tile });
    return { piece, tile, late: x + (seed - 0.5) * 0.5 + Math.abs(r - 2.5) * 0.12 };
  }));
  const sun = joint(stand, 1.52, 2.12, -0.15);
  add(sun, glow('#ffd84a', 1.6), [0, 0, 0], [0.4, 0.05, 0.4], { turn: FACE, gloss: LAMPS, radius: 0.03, order: 0.66 });
  const clouds = [1.96, 1.55].map((y, i) => {
    const cloud = joint(stand, 0, y, -0.13), white = glow('#ffffff', 1.5);
    ([[0, 0, 0.86], [i ? 0.12 : -0.08, 0.14, 0.44]] as const).forEach(([x, up, wide]) => add(cloud, white, [x, up, 0], [wide, 0.05, 0.16], { turn: FACE, gloss: LAMPS, radius: 0.03, order: 0.68 + i * 0.04 }));
    return cloud;
  });
  const hills = [0.95, 1.3, 0.8, 1.12, 1.42, 0.9, 1.2].map((high, i) => {
    const hill = joint(stand, 0, 0, -0.14);
    add(hill, glow(i % 2 ? '#6cc58c' : '#7ed39a', 0.9), [0, high / 2, 0], [0.9, 0.05, high], { turn: FACE, gloss: LAMPS, radius: 0.03, order: 0.6 + i * 0.03 });
    return hill;
  });

  // The ground: earth, and grass on top. Which column stands where changes while it runs.
  const columns = Array.from({ length: COLUMNS }, (_, i) => {
    const order = 0.45 + (i / COLUMNS) * 0.3, shade = 0.92 + hash(i * 3.7) * 0.16;
    const earth = [0, 1].map((r) => {
      const block = joint(stand);
      add(block, DIRT.clone().multiplyScalar(shade), [0, (r + 0.5) * TILE - 0.05, 0.03], [TILE - 0.012, TILE - 0.012, 0.36], { gloss: 0.25, radius: 0.045, order });
      return block;
    });
    const grass = joint(stand);
    add(grass, GRASS.clone().multiplyScalar(shade), [0, -0.055, 0.035], [TILE - 0.006, 0.13, 0.42], { gloss: 0.35, radius: 0.045, order: order + 0.1 });
    return { earth, grass };
  });
  const coins = COINS.map((_, i) => {
    const coin = joint(stand);
    solid(coin, turned([{ profile: [[0, -0.03], [0.09, -0.03], [0.1, -0.045], [0.135, -0.045], [0.145, -0.03], [0.145, 0.03], [0.135, 0.045], [0.1, 0.045], [0.09, 0.03], [0, 0.03]], colour: linear('#ffc02a').multiplyScalar(1.2), gloss: 1 }], 28).rotateX(Math.PI / 2), 0.84 + i * 0.02);
    return coin;
  });
  const lives = [0, 1, 2].map((i) => {
    const life = joint(stand, -1.93 + i * 0.29, HIGH - 0.24, 0.16);
    solid(life, heart(glow('#ff1330'), LAMPS), 0.9 + i * 0.04);
    return life;
  });

  // The bug.
  const bug = joint(stand), first = pieces.length;
  add(bug, RED, [0, 0.13, 0], [0.32, 0.19, 0.27], { gloss: 0.9, radius: 0.08 });
  add(bug, BLACK, [0, 0.14, 0], [0.03, 0.2, 0.275], { gloss: 0.8, radius: 0.012 });
  add(bug, BLACK, [-0.18, 0.11, 0], [0.13, 0.14, 0.2], { gloss: 0.8, radius: 0.05 });
  for (const s of both) {
    add(bug, linear('#ffffff'), [-0.235, 0.14, s * 0.055], [0.03, 0.06, 0.055], { gloss: 0.6, radius: 0.012 });
    add(bug, BLACK, [-0.2, 0.23, s * 0.05], [0.02, 0.13, 0.02], { turn: [0, 0, 0.5], gloss: 0.5, radius: 0.008 });
    for (const x of [-0.08, 0.04, 0.14]) add(bug, BLACK, [x, 0.03, s * 0.12], [0.04, 0.09, 0.04], { gloss: 0.5, radius: 0.014 });
  }

  // The dog, a golden one.
  const dog = joint(stand, DOG, 0, 0.04), body = joint(dog);
  body.scale.setScalar(1.16);
  add(body, GOLD, [0, 0.33, 0], [0.5, 0.23, 0.23], { gloss: 0.3, radius: 0.08 });
  add(body, GOLD, [-0.19, 0.34, 0], [0.2, 0.25, 0.25], { gloss: 0.3, radius: 0.08 });
  add(body, FUR, [0.19, 0.34, 0], [0.2, 0.28, 0.25], { gloss: 0.3, radius: 0.08 });
  const head = joint(body, 0.29, 0.49, 0);
  add(head, RED, [-0.03, -0.05, 0], [0.19, 0.065, 0.245], { turn: [0, 0, -0.6], gloss: 0.4, radius: 0.02 });
  add(head, GOLD, [0.02, 0.1, 0], [0.24, 0.23, 0.24], { gloss: 0.3, radius: 0.075 });
  add(head, FUR, [0.165, 0.05, 0], [0.17, 0.12, 0.15], { gloss: 0.3, radius: 0.045 });
  add(head, BLACK, [0.252, 0.085, 0], [0.045, 0.055, 0.075], { gloss: 1, radius: 0.018 });
  add(head, linear('#ff6d86'), [0.17, -0.025, 0], [0.1, 0.025, 0.075], { turn: [0, 0, -0.35], gloss: 0.6, radius: 0.01 });
  for (const s of both) add(head, BLACK, [0.105, 0.125, s * 0.108], [0.045, 0.058, 0.035], { gloss: 1, radius: 0.016 });
  const ears = both.map((s) => {
    const ear = joint(head, -0.03, 0.19, s * 0.125);
    add(ear, EAR, [0, -0.095, 0], [0.12, 0.21, 0.05], { gloss: 0.3, radius: 0.024 });
    return ear;
  });
  const tail = joint(body, -0.27, 0.42, 0);
  add(tail, GOLD, [-0.09, 0.05, 0], [0.22, 0.09, 0.09], { turn: [0, 0, -0.5], gloss: 0.3, radius: 0.035 });
  add(tail, FUR, [-0.21, 0.14, 0], [0.2, 0.13, 0.11], { turn: [0, 0, -0.8], gloss: 0.3, radius: 0.05 });
  const legs = [0.19, -0.2].flatMap((x) => both.map((s) => {
    const leg = joint(body, x, 0.25, s * 0.075);
    add(leg, GOLD, [0, -0.1, 0], [0.105, 0.24, 0.1], { gloss: 0.3, radius: 0.04 });
    add(leg, FUR, [0.02, -0.215, 0], [0.135, 0.065, 0.11], { gloss: 0.3, radius: 0.028 });
    return leg;
  }));
  pieces.slice(first).forEach((piece: Piece, i) => (piece.order = 0.8 + i * 0.004));

  // Light for the stage, from over the shoulder of whoever plays.
  const lamp = joint(stand, 0.75, 4.5, 3.4);
  lamp.quaternion.setFromUnitVectors(new Vector3(1, -0.16, 0).normalize(), new Vector3(-0.16, -0.72, -0.68).normalize());
  lamp.scale.setScalar(13);

  const middle = LIFT + CAP.height - 0.02 + (CHIN + HIGH / 2) * SIZE;
  let last = 0;
  const toy: Toy = {
    name: 'Game',
    root,
    pieces,
    solids,
    tall: 0.7,
    level: LIFT + CAP.height,
    lamp,
    over: 0,
    door: (tall) => ({ y: middle + (tall ? RISE.tall : RISE.wide), z: (SKYLINE + THICK / 2) * SIZE, wide: (tall ? HIGH : WIDE) * SIZE, high: (tall ? WIDE : HIGH) * SIZE }),
    ground(x, z, _t, out) {
      // The keys lift it up to where the camera looks, and the row behind holds it.
      const under = ramp(4.3, 3.2, Math.abs(x)) * ramp(2.2, 1.0, Math.abs(z));
      const rest = ramp(3.2, 2.6, Math.abs(x)) * ramp(0.7, 0.4, Math.abs(z + 1.1));
      out.height = 0.1 + under * (LIFT - 0.1) + rest * 0.35;
      out.hold = ramp(7.5, 4.5, Math.hypot(x, z > 0 ? z * 0.5 : z)); // the ones in front of it bow
    },
    pose(time, wave, tall) {
      const over = toy.over ?? 0;
      // It rises toward whoever looks at it and holds still; the middle of its screen stays the middle.
      const up = ramp(0.3, 1, over), upright = tall ? (up * Math.PI) / 2 : 0;
      stand.rotation.set(-0.05 * (1 - up), Math.sin(time * 0.5) * 0.05 * (1 - up), upright);
      stand.position.set((Math.sin(upright) * HIGH * SIZE) / 2, middle + up * (tall ? RISE.tall : RISE.wide) - (Math.cos(upright) * HIGH * SIZE) / 2, 0);

      /** What lies behind this line has made room, and the dog runs just ahead of it. */
      const front = mix(-3.3, 4.1, clamp(over / 0.8)), sprint = Math.max(0, front + 0.6 - DOG);
      const left = (x: number, long = 0.5) => Math.max(0.001, 1 - ramp(0, long, front - x));
      const seal = ramp(0.84, 1, over);
      for (const { piece, tile, late } of sky) {
        // Over by half a turn. The picture changes on the edge, where nobody can see it.
        const t = ramp(0.1, 1.3, front - late);
        tile.on = t > 0.5;
        piece.turn.copy(STANDING).multiply(flip.setFromAxisAngle(ACROSS_IT, (tile.on ? t - 1 : t) * Math.PI));
        // In the end the gaps close, and the keys are one screen.
        piece.size.set(pixelX + mix(-0.012, 0.05, seal), THICK, pixelY + mix(-0.012, 0.05, seal));
        piece.radius = 0.03 * (1 - seal);
      }
      sun.scale.setScalar(left(1.52));
      lives.forEach((life) => life.scale.setScalar(0.66 * left(life.position.x)));

      const step = wrap(START + time * RUN, LEVEL.length);
      const { y, k } = path(wrap(step + sprint / TILE, LEVEL.length));
      const across = (at: number) => DOG + at * TILE;
      /** How many steps ahead of the dog something is. */
      const ahead = (at: number) => wrap(at - step + 5, LEVEL.length) - 5;

      const near = Math.floor(step) - 4;
      for (let i = 0; i < COLUMNS; i++) {
        const at = near + i, { earth, grass } = columns[wrap(at, COLUMNS)];
        const high = LEVEL[wrap(at, LEVEL.length)], x = across(at - step);
        earth.forEach((block, r) => {
          block.position.set(x, -0.3 * (1 - left(x)), 0);
          block.scale.setScalar(r < high ? left(x) : 0.001);
        });
        grass.position.set(x, high * TILE * left(x), 0);
        grass.scale.setScalar(high ? left(x) : 0.001);
      }
      hills.forEach((hill, i) => {
        hill.position.x = wrap(i * 0.88 - time * 0.3, hills.length * 0.88) - 3.05;
        hill.scale.setScalar(left(hill.position.x));
      });
      clouds.forEach((cloud, i) => {
        cloud.position.x = wrap(i * 2.3 + 1.6 - time * 0.12, 5.6) - 2.8;
        cloud.scale.setScalar(left(cloud.position.x));
      });

      coins.forEach((coin, i) => {
        const to = ahead(COINS[i].step), taken = Math.max(0, 0.5 + sprint / TILE - to) / RUN;
        coin.position.set(across(to), COINS[i].y + taken * 2.2, 0.06);
        coin.rotation.y = time * 3 + i * 0.5 + taken * 24;
        coin.scale.setScalar(across(to) > WIDE / 2 + 0.4 ? 0.001 : Math.max(0.001, 1 - taken * 3.2));
      });

      const to = ahead(BUG), gone = Math.max(0, sprint / TILE - to) / RUN, hit = over === 0 && step >= BUG && last < BUG && step - last < 1;
      bug.position.set(across(to) + 0.05, TILE + gone * 1.6 + Math.abs(Math.sin(time * 11)) * 0.015, 0.05);
      bug.rotation.z = gone * 14 + Math.sin(time * 11) * 0.05;
      bug.scale.setScalar(across(to) > WIDE / 2 + 0.4 ? 0.001 : Math.max(0.001, 1 - gone * 2.8));
      if (hit) wave(1.4);
      last = step;

      // It gallops, and stretches in the air.
      const stride = step * Math.PI * 1.15, air = k < 0 ? 0 : Math.sin(k * Math.PI);
      dog.position.x = DOG + sprint;
      dog.scale.setScalar(dog.position.x > WIDE / 2 + 0.5 ? 0.001 : 1);
      dog.position.y = y + (k < 0 ? Math.abs(Math.sin(stride)) * 0.05 : 0);
      body.rotation.z = k < 0 ? Math.sin(stride * 2) * 0.05 : (0.5 - k) * 0.5;
      legs.forEach((leg, i) => {
        const front = i < 2, swing = Math.sin(stride * 2 + (front ? 0 : 2.4) + (i % 2) * 0.5) * 0.75;
        leg.rotation.z = swing * (1 - air) + (front ? 0.95 : -0.95) * air;
      });
      head.rotation.z = -body.rotation.z * 0.6 + 0.08;
      ears.forEach((ear, i) => (ear.rotation.set((i ? 1 : -1) * (0.12 + air * 0.5), 0, -0.25 - air * 0.5 + Math.sin(stride * 2 + 1) * 0.25)));
      tail.rotation.set(0, Math.sin(time * 14) * 0.45, Math.sin(stride * 2) * 0.15 - air * 0.3);

      // The thumbs: always to the right, and one press for every jump.
      pad.rotation.y = 0.13;
      jump.position.z = FRONT - (k >= 0 && k < 0.45 ? 0.075 : 0);
    },
  };
  return toy;
}
