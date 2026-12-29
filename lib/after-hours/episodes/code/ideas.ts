import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  Matrix4,
  Mesh,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Material,
} from 'three';
import { Figure, SKIN, buildHead, type Clothes, type Pose } from './figure';
import { Kit } from './kit';
import type { V3 } from './sdf';

/**
 * What the code draws. Each idea stands around its own origin, in metres, and
 * faces +z. Parts appear line by line: `born` is the line of the snippet that
 * creates them (see SNIPPETS in source.ts, first line is 0).
 */
export interface Idea {
  name: string;
  root: Group;
  ground: 'sea' | 'road' | null;
  /** Visible height and width in metres, for framing. */
  size: [width: number, height: number];
  /** Height of the origin above the lowest point that must stay in the frame. */
  base: number;
  yaw: number;
  /** The camera behind the picture on the monitor. */
  small: { eye: V3; look: V3; fov: number };
  /** The light it throws into the room. */
  glow: { colour: V3; strength: number };
  /** `since` is the time since it was run, `made` the last finished line of code, `out` how far it is out of the monitor. True on the beat of a blow. */
  pose(since: number, made: number, out: number): boolean;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The same water as SWELL in shaders.ts, `a` across and `b` along, in metres of the idea. */
export const swell = (a: number, b: number, t: number) =>
  0.085 * Math.sin(b * 2.3 - t * 1.7) + 0.05 * Math.sin(a * 1.9 + b * 1.3 - t * 1.2) + 0.022 * Math.sin(a * 4.6 - b * 3.4 + t * 2.1);

const DARK: V3 = [0.05, 0.045, 0.042];
const PAPER: V3 = [0.95, 0.76, 0.5];

function boat(material: Material): Idea {
  const kit = new Kit();
  const wood: V3 = [0.62, 0.33, 0.14];
  const hull: V3[][] = [];
  for (let i = 0; i <= 22; i++) {
    const u = (i / 22) * 2 - 1, away = Math.abs(u);
    const x = u * 1.15, lift = 0.24 * Math.pow(away, 3.2), wide = 0.17 * Math.pow(1 - Math.pow(away, 2.4), 0.75) + 0.004;
    hull.push([[-1, 0.16], [-0.94, 0.06], [-0.6, -0.05], [0, -0.1], [0.6, -0.05], [0.94, 0.06], [1, 0.16]].map(([z, y]) => [x, y + lift, z * wide] as V3));
  }
  kit.loft(hull, wood, { rim: 0.9, born: 3 });
  for (const s of [-1, 1]) {
    kit.pipe(hull.map((row) => row[s < 0 ? 0 : 6]), 0.016, PAPER, { rim: 0.8, born: 3 }, 5);
  }
  for (const x of [-0.62, -0.2, 0.62]) kit.box([0.07, 0.018, 0.27], [x, 0.15, 0], [0.4, 0.22, 0.1], { born: 3 });
  // Outriggers: bamboo floats held by bent arms.
  const bamboo: V3 = [0.8, 0.56, 0.27];
  for (const s of [-1, 1]) {
    kit.pipe([[-0.92, 0.1, s * 0.74], [-0.72, 0.0, s * 0.76], [0.72, 0.0, s * 0.76], [0.98, 0.14, s * 0.74]], 0.032, bamboo, { rim: 1, born: 6 }, 7);
  }
  for (const x of [-0.5, 0.46]) {
    kit.pipe([[x, 0.0, -0.76], [x, 0.17, -0.62], [x, 0.24, -0.2], [x, 0.24, 0.2], [x, 0.17, 0.62], [x, 0.0, 0.76]], 0.019, bamboo, { rim: 1, born: 6 }, 6);
  }
  // Mast, boom and a big triangular sail in bands.
  kit.rod([0.16, 0.05, 0], [0.1, 1.72, 0], 0.021, bamboo, { rim: 1, born: 5 });
  kit.rod([0.3, 0.36, 0.0], [-0.98, 0.5, 0.12], 0.016, bamboo, { rim: 1, born: 5 });
  const bands: V3[] = [PAPER, [0.85, 0.36, 0.1], PAPER, [0.1, 0.52, 0.58], PAPER, [0.85, 0.36, 0.1], PAPER];
  bands.forEach((colour, band) => {
    const rows: V3[][] = [];
    for (let j = 0; j <= 3; j++) {
      const up = (band + j / 3) / bands.length;
      const front = mix(0.14, 0.08, up), back = mix(-0.96, 0.02, Math.pow(up, 1.12)), y = mix(0.44, 1.66, up);
      rows.push(Array.from({ length: 9 }, (_, i) => {
        const u = i / 8;
        return [mix(front, back, u), y + (1 - up) * u * 0.08, 0.05 + 0.2 * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.08)) * (1 - up * 0.8)] as V3;
      }));
    }
    kit.loft(rows, colour, { rim: 0.5, born: 5 });
  });
  kit.loft([[[1.02, 0.4, 0], [0.2, 0.5, 0.08]], [[0.62, 0.95, 0.03], [0.17, 1.0, 0.09]], [[0.16, 1.5, 0.01], [0.13, 1.5, 0.02]]], [0.9, 0.62, 0.32], { rim: 0.5, born: 5 });
  const root = new Group();
  const body = new Mesh(kit.build(), material);
  root.add(body);
  return {
    name: 'Boat',
    root,
    ground: 'sea',
    size: [2.5, 1.9],
    base: 0.3,
    yaw: -0.42,
    small: { eye: [0.5, 1.15, 4.6], look: [0, 0.72, 0], fov: 30 },
    glow: { colour: [0.16, 0.62, 0.72], strength: 0.5 },
    pose(since) {
      const h = swell(0, 0, since);
      body.position.y = h * 0.9;
      body.rotation.set((swell(0.5, 0, since) - swell(-0.5, 0, since)) * 0.7, 0, 0.05 + (h - swell(0, 0.6, since)) * 1.1);
      return false;
    },
  };
}

const guard = {
  hand: new Vector3(0.36, 1.62, 0.16), dir: new Vector3(0.12, 0.93, 0.36),
  through: new Vector3(0.12, 1.5, -0.56), sweep: new Vector3(0.1, 0.45, -1),
  end: new Vector3(-0.4, 0.8, -0.42), rest: new Vector3(-0.86, -0.28, -0.44),
};

function warrior(material: Material): Idea {
  const cloth: V3 = [0.8, 0.36, 0.1];
  const clothes: Clothes = { skin: [0.66, 0.37, 0.21], shirt: null, shorts: cloth, belly: 0, broad: 1.16, born: 2 };
  const figure = new Figure(clothes, material, buildHead(2));
  const { root } = figure;

  // Headband with loose ends, and the long front of the loincloth.
  const band = new Kit();
  band.add(new TorusGeometry(0.086, 0.013, 6, 28), cloth, { rim: 1, born: 2, glow: 0.1 }, { at: [0, 0.166, -0.002], turn: [Math.PI / 2 - 0.12, 0, 0], scale: [1, 1.14, 1.3] });
  band.pipe([[0.03, 0.17, 0.095], [0.07, 0.12, 0.15], [0.08, 0.03, 0.17]], 0.012, cloth, { rim: 1, born: 2 }).pipe([[0.02, 0.17, 0.095], [0.02, 0.1, 0.16], [0.03, 0.0, 0.16]], 0.011, cloth, { rim: 1, born: 2 });
  const headband = new Mesh(band.build(), material);
  figure.head.add(headband);
  const flap = new Mesh(new Kit().plate([[-0.075, 0], [0.075, 0], [0.095, -0.4], [0, -0.45], [-0.095, -0.4]], 0.02, 0, cloth, { rim: 0.8, born: 2 }).build(), material);

  // Kampilan: long, single edged, widest at the tip, with a forked wooden hilt.
  const steel: V3 = [1, 0.86, 0.62];
  const sword = new Mesh(
    new Kit()
      .plate([[-0.019, 0.02], [0.021, 0.02], [0.046, 0.8], [0.03, 0.83], [0.022, 0.815], [-0.038, 0.74]], 0.014, 0, steel, { rim: 0.6, glow: 0.42, born: 4 })
      .plate([[-0.075, 0.0], [0.075, 0.0], [0.03, 0.028], [-0.03, 0.028]], 0.045, 0, [0.4, 0.22, 0.1], { rim: 1, born: 4 })
      .plate([[-0.016, 0.01], [0.016, 0.01], [0.018, -0.1], [0.06, -0.19], [0.012, -0.145], [-0.05, -0.16], [-0.018, -0.1]], 0.036, 0, [0.5, 0.28, 0.12], { rim: 1, born: 4 })
      .build(),
    material
  );
  // Kalasag: a tall wooden shield with pronged ends and lashed bands.
  const half: [number, number][] = [[0, 0.5], [0.05, 0.5], [0.07, 0.62], [0.12, 0.62], [0.17, 0.44], [0.145, 0.0], [0.17, -0.44], [0.1, -0.6], [0.05, -0.5], [0, -0.5]];
  const outline = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number])];
  const board = new Kit().plate(outline, 0.03, 0, [0.5, 0.27, 0.12], { rim: 1, born: 5 });
  for (const y of [-0.34, -0.17, 0.17, 0.34]) board.box([0.3, 0.022, 0.012], [0, y, -0.022], PAPER, { rim: 0, glow: 0.06, born: 5 });
  board.add(new SphereGeometry(0.058, 14, 8), PAPER, { rim: 0.8, born: 5 }, { at: [0, 0, -0.018], scale: [1, 1, 0.6] });
  const shield = new Mesh(board.build(), material);

  // The blow leaves a sheet of light behind.
  const steps = 22;
  const trail = new BufferGeometry();
  const points = new BufferAttribute(new Float32Array((steps + 1) * 6), 3).setUsage(DynamicDrawUsage);
  const fill = (value: V3) => new BufferAttribute(new Float32Array(Array.from({ length: (steps + 1) * 2 }, () => value).flat()), 3);
  trail.setAttribute('position', points);
  trail.setAttribute('normal', fill([0, 0, -1]));
  trail.setAttribute('color', fill([1, 0.72, 0.38]));
  trail.setAttribute('surface', fill([1.5, 0, 8]));
  trail.setIndex(Array.from({ length: steps }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3]).flat());
  const slash = new Mesh(trail, material);
  slash.frustumCulled = false;
  root.add(sword, shield, slash, flap);

  const pose: Pose = {
    hip: new Vector3(), lean: 0, twist: 0,
    hands: [new Vector3(), new Vector3()], feet: [new Vector3(), new Vector3()],
    elbows: [new Vector3(-0.8, -0.5, 0.2), new Vector3(1, -0.3, 0.3)], knees: [new Vector3(-0.25, 0, -1), new Vector3(0.45, 0, -1)],
  };
  const hand = new Vector3(), dir = new Vector3(), tip = new Vector3(), flat = new Vector3(), face = new Vector3();
  const basis = new Matrix4();
  /** Hand and blade at one moment of the blow, 0 raised to 1 through. */
  const blow = (s: number) => {
    const a = (1 - s) * (1 - s), b = 2 * s * (1 - s), c = s * s;
    hand.set(0, 0, 0).addScaledVector(guard.hand, a).addScaledVector(guard.through, b).addScaledVector(guard.end, c);
    dir.set(0, 0, 0).addScaledVector(guard.dir, a).addScaledVector(guard.sweep, b).addScaledVector(guard.rest, c).normalize();
  };
  const CYCLE = 3.7, STRIKE = 1.5;
  let struck = false;

  return {
    name: 'Warrior',
    root,
    ground: null,
    size: [1.6, 1.9],
    base: 0.04,
    yaw: Math.PI - 0.5,
    small: { eye: [0.35, 1.25, 5.4], look: [0, 1.12, 0], fov: 27 },
    glow: { colour: [1, 0.55, 0.22], strength: 0.2 },
    pose(since, made) {
      const c = since % CYCLE;
      const armed = made >= 4 ? 1 : 0, ready = made >= 6 ? 1 : 0, swings = made >= 8;
      const s = swings ? Math.pow(smooth(STRIKE, STRIKE + 0.3, c), 1.25) * (1 - smooth(2.4, 3.4, c)) : 0;
      const windup = swings ? smooth(STRIKE - 0.7, STRIKE - 0.05, c) * (1 - smooth(STRIKE, STRIKE + 0.15, c)) : 0;
      const breath = Math.sin(since * 2) * 0.008;
      pose.hip.set(-0.02 * s, mix(0.86, 0.72, ready) - s * 0.05 - windup * 0.02 + breath, -0.14 * s + windup * 0.05);
      pose.lean = 0.1 * ready + s * 0.3 - windup * 0.1;
      pose.twist = -0.35 * ready + s * 0.75 - windup * 0.25;
      pose.feet[0].set(-0.12 - 0.1 * ready, 0.03, -0.3 * ready);
      pose.feet[1].set(0.12 + 0.13 * ready, 0.03, 0.34 * ready);
      blow(s);
      hand.y += breath * 2 + windup * 0.08;
      if (!armed) hand.set(0.27, 0.82, -0.05);
      pose.hands[1].copy(hand);
      const held = made >= 5;
      if (held) pose.hands[0].set(-0.5 - s * 0.06, 1.14 + breath + s * 0.12, -0.24 + s * 0.2);
      else pose.hands[0].set(-0.27, 0.82, -0.05);
      figure.pose(pose);
      figure.head.rotation.y = -pose.twist * 0.8;
      flap.position.copy(pose.hip).add(tip.set(0, -0.01, -0.125));
      flap.rotation.set(0.12 + s * 0.35, pose.twist * 0.4, Math.sin(since * 1.7) * 0.04);

      face.set(-0.75, -0.1, -0.65).normalize();
      flat.crossVectors(dir, face).normalize();
      face.crossVectors(flat, dir).normalize();
      // The edge leads: +x of the blade points where the blow goes.
      sword.quaternion.setFromRotationMatrix(basis.makeBasis(face, dir, flat));
      sword.position.copy(hand);
      shield.position.copy(pose.hands[0]).add(tip.set(-0.02, -0.02, -0.06));
      shield.rotation.set(-0.08, 0.3 + s * 0.6, 0.06);
      shield.scale.setScalar(0.88);

      const head = s, tail = c < 2.4 ? smooth(STRIKE + 0.14, STRIKE + 0.9, c) : 1;
      slash.visible = swings && c > STRIKE && tail < 0.995;
      if (slash.visible) {
        for (let i = 0; i <= steps; i++) {
          blow(mix(Math.min(tail, head), head, i / steps));
          const reach = 0.86, inner = mix(0.74, 0.24, i / steps);
          points.setXYZ(i * 2, hand.x + dir.x * inner, hand.y + dir.y * inner, hand.z + dir.z * inner);
          points.setXYZ(i * 2 + 1, hand.x + dir.x * reach, hand.y + dir.y * reach, hand.z + dir.z * reach);
        }
        points.needsUpdate = true;
      }
      const now = swings && c > STRIKE + 0.12 && c < STRIKE + 0.6;
      const hit = now && !struck;
      struck = now;
      return hit;
    },
  };
}

function scooter(material: Material): Idea {
  const kit = new Kit();
  const bronze: V3 = [0.56, 0.3, 0.17], silver: V3 = [0.85, 0.72, 0.56], black: V3 = [0.075, 0.062, 0.055];
  const c = 0.6; // the origin sits between the wheels
  const p = (points: [number, number][]) => points.map(([x, y]) => [x - c, y] as [number, number]);
  const paint = { rim: 1, born: 2 };
  // Side profiles measured from Rob's photo: tail, seat, floor, leg shield, nose.
  kit.plate(p([[-0.25, 0.8], [-0.13, 0.84], [0.16, 0.79], [0.34, 0.7], [0.6, 0.62], [0.66, 0.5], [0.64, 0.33], [0.4, 0.34], [0.16, 0.44], [-0.1, 0.6], [-0.23, 0.68]]), 0.36, 0.05, bronze, paint, undefined, (x) => mix(0.55, 1, smooth(-0.85, -0.35, x)));
  kit.plate(p([[-0.2, 0.655], [0.14, 0.47], [0.4, 0.37], [0.62, 0.38], [0.6, 0.43], [0.3, 0.52], [0.0, 0.62]]), 0.385, 0.02, silver, paint, undefined, (x) => mix(0.6, 1, smooth(-0.8, -0.35, x)));
  kit.plate(p([[-0.15, 0.87], [0.0, 0.88], [0.15, 0.83], [0.29, 0.74], [0.45, 0.775], [0.57, 0.77], [0.67, 0.69], [0.64, 0.61], [0.36, 0.69], [0.16, 0.77], [-0.13, 0.82]]), 0.29, 0.045, [0.2, 0.12, 0.09], { rim: 1.1, born: 2 });
  kit.plate(p([[0.3, 0.33], [0.64, 0.34], [1.02, 0.29], [1.06, 0.2], [0.98, 0.16], [0.3, 0.17]]), 0.36, 0.03, [0.24, 0.17, 0.13], paint);
  const nose = (x: number) => mix(1, 0.42, smooth(0.36, 0.8, x));
  kit.plate(p([[0.92, 0.3], [0.88, 0.6], [0.89, 0.84], [0.96, 0.95], [1.06, 0.95], [1.24, 0.86], [1.36, 0.73], [1.385, 0.64], [1.27, 0.56], [1.17, 0.36], [1.05, 0.25]]), 0.46, 0.05, bronze, paint, undefined, nose);
  kit.plate(p([[1.0, 0.93], [1.02, 1.12], [1.05, 1.13], [1.17, 0.98], [1.26, 0.87]]), 0.3, 0.01, [0.16, 0.13, 0.11], { rim: 1.4, born: 2 }, undefined, (_x, y) => mix(1, 0.7, smooth(0.9, 1.1, y)));
  // A bright line down the leg shield, and the dark inside of it.
  kit.plate(p([[0.965, 0.915], [1.0, 0.92], [1.2, 0.74], [1.33, 0.665], [1.3, 0.635], [1.17, 0.7]]), 0.47, 0.01, silver, paint, undefined, nose);
  kit.plate(p([[1.0, 0.5], [1.17, 0.52], [1.12, 0.36], [1.02, 0.3]]), 0.47, 0.01, black, paint, undefined, nose);
  kit.box([0.02, 0.5, 0.36], [0.885 - c, 0.6, 0], [0.16, 0.1, 0.08], { rim: 0.6, born: 2 });
  // Handlebar cowl, grips, mirrors.
  kit.plate(p([[0.83, 0.96], [0.85, 1.04], [0.95, 1.03], [0.99, 0.94], [0.92, 0.88]]), 0.2, 0.04, bronze, paint);
  for (const s of [-1, 1]) {
    kit.rod([0.88 - c, 0.99, s * 0.08], [0.8 - c, 1.01, s * 0.33], 0.02, black, { rim: 1.2, born: 2 });
    kit.rod([0.87 - c, 1.0, s * 0.22], [0.89 - c, 1.17, s * 0.31], 0.009, black, { rim: 1.2, born: 2 });
    kit.add(new SphereGeometry(0.062, 12, 8), black, { rim: 1.4, born: 2 }, { at: [0.885 - c, 1.2, s * 0.33], scale: [0.35, 0.85, 1.1] });
    // Lamps: grey glass first, light once the line for it exists.
    kit.add(new SphereGeometry(0.05, 12, 10), [0.3, 0.26, 0.22], { rim: 0.6, born: 2 }, { at: [1.32 - c, 0.7, s * 0.07], scale: [1, 0.72, 1.05], turn: [0, -s * 0.35, 0] });
    kit.add(new SphereGeometry(0.053, 12, 10), [1, 0.86, 0.62], { rim: 0, glow: 7, born: 6 }, { at: [1.325 - c, 0.7, s * 0.07], scale: [1, 0.72, 1.05], turn: [0, -s * 0.35, 0] });
    kit.rod([1.2 - c, 0.84, s * 0.16], [1.35 - c, 0.74, s * 0.1], 0.011, [1, 0.8, 0.5], { glow: 1.4, rim: 0, born: 6 });
    kit.pipe([[-0.27 - c, 0.87, s * 0.05], [-0.12 - c, 0.885, s * 0.15], [0.14 - c, 0.82, s * 0.165]], 0.013, black, { rim: 1.2, born: 2 });
    kit.rod([1.16 - c, 0.42, s * 0.085], [1.265 - c, 0.21, s * 0.085], 0.02, black, { rim: 1, born: 2 });
  }
  kit.box([0.03, 0.05, 0.16], [-0.245 - c, 0.76, 0], [1, 0.4, 0.14], { glow: 1, rim: 0, born: 6 });
  // Front fender, exhaust, engine block.
  const arc = Array.from({ length: 9 }, (_, i) => 0.25 + (i / 8) * 1.95);
  kit.loft(arc.map((a) => [-1, -0.7, 0, 0.7, 1].map((z) => [1.265 - c + Math.cos(a) * (0.262 - Math.abs(z) * 0.02), 0.212 + Math.sin(a) * (0.262 - Math.abs(z) * 0.03), z * 0.07] as V3)), bronze, paint);
  kit.rod([-0.2 - c, 0.31, 0.19], [0.17 - c, 0.22, 0.17], 0.062, black, { rim: 1.1, born: 2 }, 12).rod([-0.245 - c, 0.32, 0.192], [-0.2 - c, 0.31, 0.19], 0.058, silver, { rim: 0.8, born: 2 }, 12);
  kit.box([0.42, 0.13, 0.2], [0.2 - c, 0.25, -0.03], black, { rim: 0.6, born: 2 });

  const wheel = (r: number) => {
    const w = new Kit();
    w.add(new TorusGeometry(r - 0.045, 0.047, 10, 30), DARK, { rim: 1.3, born: 2 });
    w.add(new TorusGeometry(r - 0.088, 0.011, 6, 26), [0.5, 0.36, 0.2], { rim: 0.8, born: 2 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      w.rod([0, 0, 0], [Math.cos(a) * (r - 0.09), Math.sin(a) * (r - 0.09), 0], 0.014, [0.62, 0.44, 0.24], { rim: 0.6, born: 2 }, 6);
    }
    w.add(new CylinderGeometry(0.034, 0.034, 0.09, 12), [0.5, 0.36, 0.2], { rim: 0.6, born: 2 }, { turn: [Math.PI / 2, 0, 0] });
    return new Mesh(w.build(), material);
  };
  const wheels = [wheel(0.202), wheel(0.212)];
  wheels[0].position.set(-c, 0.202, 0);
  wheels[1].position.set(1.265 - c, 0.212, 0);
  const root = new Group(), bike = new Group();
  bike.add(new Mesh(kit.build(), material), ...wheels);
  root.add(bike);
  return {
    name: 'Scooter',
    root,
    ground: 'road',
    size: [2.0, 1.5],
    base: 0.04,
    yaw: -0.5,
    small: { eye: [0.1, 0.95, 4], look: [0, 0.58, 0], fov: 26 },
    glow: { colour: [1, 0.7, 0.4], strength: 0.25 },
    pose(since, made) {
      const speed = made >= 5 ? 1 : 0;
      for (const wheel_ of wheels) wheel_.rotation.z = -since * 7 * speed;
      const weave = Math.sin(since * 1.3) * speed;
      bike.rotation.set(weave * 0.09, weave * 0.05, Math.sin(since * 9) * 0.004 * speed);
      bike.position.y = Math.abs(Math.sin(since * 6.1)) * 0.008 * speed;
      return false;
    },
  };
}

function pullUp(material: Material): Idea {
  // Rob's own build: solid, a bit of belly, trying anyway.
  const clothes: Clothes = { skin: SKIN, shirt: [0.55, 0.43, 0.33], shorts: [0.15, 0.24, 0.27], belly: 1, broad: 1.04, born: 2 };
  const figure = new Figure(clothes, material, buildHead(2));
  const steel: V3 = [0.9, 0.72, 0.48];
  const bar = new Mesh(new Kit().rod([-1, 0, 0], [1, 0, 0], 0.017, steel, { rim: 0.8, glow: 0.12, born: 4 }, 10).build(), material);
  const root = new Group();
  const TOP = 1.98;
  bar.position.y = TOP;
  root.add(figure.root, bar);
  figure.root.rotation.y = Math.PI;
  const pose: Pose = {
    hip: new Vector3(), lean: 0, twist: 0,
    hands: [new Vector3(), new Vector3()], feet: [new Vector3(), new Vector3()],
    elbows: [new Vector3(-0.9, -0.5, -0.1), new Vector3(0.9, -0.5, -0.1)], knees: [new Vector3(-0.1, 0, -1), new Vector3(0.1, 0, -1)],
  };
  const CYCLE = 5.4;
  return {
    name: 'Pull-up',
    root,
    ground: null,
    size: [1.2, 1.75],
    base: -0.28,
    yaw: 0.42,
    small: { eye: [0.5, 1.2, 5], look: [0, 1.08, 0], fov: 27 },
    glow: { colour: [1, 0.62, 0.3], strength: 0.15 },
    pose(since, made, out) {
      const c = (since + 1.1) % CYCLE;
      const hangs = made >= 4, tries = made >= 8;
      // Slow on the way up, slower near the bar, and it shakes. Then down with care.
      const climb = smooth(0.35, 1.4, c) * 0.62 + smooth(1.3, 2.7, c) * 0.38;
      const up = tries ? climb * (1 - smooth(3.0, 4.5, c)) : 0;
      const effort = tries ? smooth(0.5, 2.2, c) * (1 - smooth(2.9, 3.5, c)) : 0;
      const shake = Math.sin(since * 41) * 0.0035 * effort;
      const hang = TOP - 0.93, top = TOP - 0.585;
      pose.hip.set(shake, hangs ? mix(hang, top, up) : 0.84, hangs ? 0.05 + 0.03 * Math.sin(since * 0.9) * (1 - up) : 0);
      pose.lean = hangs ? -0.06 - up * 0.16 : 0;
      for (const i of [0, 1]) {
        const s = i ? 1 : -1;
        if (hangs) {
          pose.hands[i].set(s * 0.27, TOP - 0.03, 0.0);
          pose.feet[i].set(s * 0.09, pose.hip.y - 0.7 + up * 0.06, 0.3 + s * 0.05 * up + 0.05 * Math.sin(since * 0.9 + i));
        } else {
          pose.hands[i].set(s * 0.27, 0.84, -0.02);
          pose.feet[i].set(s * 0.1, 0.03, 0);
        }
      }
      figure.pose(pose);
      figure.head.rotation.x = 0.1 + effort * 0.16;
      bar.scale.x = 1 + out * 5;
      return false;
    },
  };
}

export const createIdeas = (material: Material): Idea[] => [boat(material), warrior(material), scooter(material), pullUp(material)];

/** Points spread evenly over everything an idea is made of, in its own space. */
export function scatter(root: Group, count: number, next: () => number): Float32Array {
  root.updateMatrixWorld(true);
  const inverse = new Matrix4().copy(root.matrixWorld).invert();
  const matrix = new Matrix4();
  const corners = [new Vector3(), new Vector3(), new Vector3()];
  const triangles: number[] = [];
  const areas: number[] = [];
  let total = 0;
  const edge = new Vector3(), other = new Vector3();
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const { index, attributes } = object.geometry as BufferGeometry;
    if (!index || !object.visible) return;
    matrix.multiplyMatrices(inverse, object.matrixWorld);
    // Every third triangle is plenty to aim letters at.
    for (let i = 0; i < index.count - 2; i += 9) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(attributes.position, index.getX(i + k)).applyMatrix4(matrix));
      total += edge.copy(corners[1]).sub(corners[0]).cross(other.copy(corners[2]).sub(corners[0])).length();
      areas.push(total);
      corners.forEach((corner) => triangles.push(corner.x, corner.y, corner.z));
    }
  });
  const out = new Float32Array(count * 3);
  for (let n = 0; n < count; n++) {
    const wanted = next() * total;
    let low = 0, high = areas.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (areas[middle] < wanted) low = middle + 1;
      else high = middle;
    }
    let u = next(), v = next();
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    for (let k = 0; k < 3; k++) {
      const a = triangles[low * 9 + k];
      out[n * 3 + k] = a + (triangles[low * 9 + 3 + k] - a) * u + (triangles[low * 9 + 6 + k] - a) * v;
    }
  }
  return out;
}
