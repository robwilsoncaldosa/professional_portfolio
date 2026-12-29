import { Euler, Group, Matrix4, Mesh, Quaternion, Vector3, type BufferGeometry, type ShaderMaterial } from 'three';
import { Builder, Kind, inlay, loft, surface, tube, sheet, type P3, type Surface } from './mesh';
import type { Bike } from './bike';

/** An ordinary man on his way home: black jacket, balaclava, modular helmet, black jeans. */
const jacket: Surface = { color: '#20222b', kind: Kind.cloth, gloss: 0.2 };
const seam: Surface = { color: '#0f1015', kind: Kind.cloth, gloss: 0.3 };
const knit: Surface = { color: '#17181e', kind: Kind.cloth, gloss: 0.1 };
const skin: Surface = { color: '#8f5d40', kind: Kind.cloth, gloss: 0.42 };
const denim: Surface = { color: '#1d1f28', kind: Kind.cloth, gloss: 0.1 };
const shoe: Surface = { color: '#15151a', kind: Kind.cloth, gloss: 0.6 };
const sole: Surface = { color: '#3b3a42', kind: Kind.cloth, gloss: 0.4 };
const shell: Surface = { color: '#1a1b21', kind: Kind.paint, gloss: 1 };

const HIP: P3 = [0, 0.862, -0.205];
const NECK: P3 = [0, 1.362, -0.140];
const THIGH = 0.400;
const SHIN = 0.385;
const UPPER = 0.285;
const FORE = 0.246;
const DEPTH: P3 = [0, 0, 1];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Points are relative to the hip so the whole upper body can lean from there. */
function buildTorso(): BufferGeometry {
  const b = new Builder();
  const flap = (_x: number, y: number, u: number) => smooth(0.16, -0.06, y) * smooth(0.02, -0.12, u);
  const trunk = loft([
    { at: [0, -0.085, -0.030], w: 0.180, h: 0.136, n: 2.3 },
    { at: [0, -0.030, -0.018], w: 0.182, h: 0.142, n: 2.3 },
    { at: [0, 0.050, 0.016], w: 0.184, h: 0.162, n: 2.2 },
    { at: [0, 0.135, 0.028], w: 0.180, h: 0.160, n: 2.2 },
    { at: [0, 0.225, 0.018], w: 0.174, h: 0.134, n: 2.3 },
    { at: [0, 0.315, 0.012], w: 0.184, h: 0.124, n: 2.4 },
    { at: [0, 0.392, 0.016], w: 0.184, h: 0.108, n: 2.4 },
    { at: [0, 0.440, 0.028], w: 0.160, h: 0.090, n: 2.2 },
    { at: [0, 0.474, 0.044], w: 0.108, h: 0.074 },
    { at: [0, 0.496, 0.054], w: 0.074, h: 0.066 },
  ], 40, 44, DEPTH);
  b.add(trunk, { ...jacket, flap }, { closed: true });
  // Shoulders bridge to the sleeves.
  b.add(loft([
    { at: [0.110, 0.440, 0.020], w: 0.046, h: 0.072 }, { at: [0.158, 0.424, 0.016], w: 0.062, h: 0.072 },
    { at: [0.196, 0.392, 0.014], w: 0.058, h: 0.064 }, { at: [0.216, 0.352, 0.014], w: 0.032, h: 0.042 },
  ], 10, 20, DEPTH), jacket, { mirror: true, same: true });
  // Stand-up collar, zipped to the chin, and the balaclava's neck inside it.
  b.add(loft([
    { at: [0, 0.462, 0.040], w: 0.104, h: 0.078 }, { at: [0, 0.496, 0.054], w: 0.080, h: 0.074 }, { at: [0, 0.536, 0.064], w: 0.077, h: 0.075 }, { at: [0, 0.541, 0.065], w: 0.071, h: 0.069 },
  ], 8, 26, DEPTH), { ...jacket, color: '#17181f' }, { closed: true });
  b.add(loft([{ at: [0, 0.480, 0.050], w: 0.064, h: 0.062 }, { at: [0, 0.560, 0.068], w: 0.060, h: 0.062 }, { at: [0, 0.610, 0.074], w: 0.062, h: 0.064 }], 4, 20, DEPTH), knit, { closed: true });
  // Zip, a yoke seam over the back and a waistband.
  b.add(inlay(trunk, (a, t) => [0.06 + a * 0.90, 0.25 + (t - 0.5) * 0.012], 0.003, 40, 2), { color: '#8a8d99', kind: Kind.metal, gloss: 0.8 });
  b.add(inlay(trunk, (a, t) => [0.735 + a * 0.010 + 0.05 * Math.abs(t * 2 - 1) ** 2, 0.75 + (t - 0.5) * 0.44], 0.0016, 1, 22), seam);
  // Seat of the jeans.
  b.add(loft([
    { at: [0, -0.040, -0.015], w: 0.168, h: 0.128, n: 2.4 }, { at: [0, -0.075, -0.010], w: 0.170, h: 0.140, n: 2.5 }, { at: [0, -0.100, 0.000], w: 0.150, h: 0.130, n: 2.5 },
  ], 4, 30, DEPTH), denim, { closed: true });
  // Creases across the lower back and one between the shoulder blades.
  b.add(inlay(trunk, (a, t) => [0.62 + a * 0.012 - 0.05 * Math.abs(t * 2 - 1) ** 2, 0.75 + (t - 0.5) * 0.26], 0.0015, 1, 14), { ...jacket, color: '#121319' });
  return b.build();
}

/** A point on the helmet by azimuth (0 is the face) and elevation. */
const onHelmet = (az: number, el: number, out: number): P3 => {
  const ce = Math.cos(el);
  let x = Math.sin(az) * ce;
  let u = Math.cos(az) * ce;
  let y = Math.sin(el);
  const chin = smooth(0.15, 0.95, u) * smooth(0.02, -0.55, y);
  x *= 0.128 + out;
  y *= 0.148 + out;
  u *= (u > 0 ? 0.150 : 0.162) + out;
  u += chin * 0.034;
  // The back of the shell runs lower and tucks in at the nape.
  if (u < 0) u += smooth(-0.05, -0.13, y) * 0.022;
  return [x * (1 + chin * 0.05), y, u];
};
/** Lower edge of the shell: brow over the face, down behind the hinges. */
const brow = (az: number) => mix2(0.40, -1.05, smooth(1.02, 1.52, Math.abs(az)));
const mix2 = (a: number, b: number, k: number) => a + (b - a) * k;
/** The chin bar and the visor turn about this axis. */
const HINGE: P3 = [0, 0.012, -0.006];

/** The part that stays: open at the face, as a half helmet. */
function buildShell(): BufferGeometry {
  const b = new Builder();
  b.add(surface((a, t) => {
    const az = (t * 2 - 1) * Math.PI;
    return onHelmet(az, mix2(brow(az), Math.PI / 2, a), 0);
  }, 24, 64), shell, { closed: true });
  // Lining at the edge of the opening.
  b.add(surface((a, t) => {
    const az = (t * 2 - 1) * Math.PI;
    return onHelmet(az, brow(az) - 0.02 + a * 0.05, 0.003 - a * 0.022);
  }, 2, 64), knit, { closed: true });
  // Crown vent and a spoiler at the back.
  b.add(sheet([[[-0.026, 0.128, 0.066], [0, 0.133, 0.068], [0.026, 0.128, 0.066]], [[-0.034, 0.142, 0.014], [0, 0.150, 0.016], [0.034, 0.142, 0.014]], [[-0.028, 0.142, -0.036], [0, 0.147, -0.038], [0.028, 0.142, -0.036]]], 6, 8), { ...shell, color: '#101116' }, { lip: 0.005 });
  b.add(sheet([
    [[-0.070, 0.062, -0.140], [0, 0.070, -0.152], [0.070, 0.062, -0.140]],
    [[-0.062, 0.040, -0.166], [0, 0.046, -0.180], [0.062, 0.040, -0.166]],
    [[-0.064, 0.024, -0.154], [0, 0.028, -0.166], [0.064, 0.024, -0.154]],
  ], 6, 12), { ...shell, color: '#101116' }, { lip: 0.004 });
  return b.build();
}

/** The part that moves: chin bar, visor and the discs they hang on. Its origin is the hinge. */
function buildFlip(): BufferGeometry {
  const b = new Builder();
  const from = ([x, y, u]: P3): P3 => [x - HINGE[0], y - HINGE[1], u - HINGE[2]];
  const reach = 1.50;
  b.add(surface((a, t) => {
    const s = t * 2 - 1;
    const az = s * reach;
    const low = mix2(-1.02, -0.42, smooth(0.80, 1, Math.abs(s)));
    const high = -0.40 + 0.42 * s * s;
    return from(onHelmet(az, mix2(low, high, a), 0.0045));
  }, 14, 44), shell, { lip: 0.012 });
  b.add(surface((a, t) => {
    const s = t * 2 - 1;
    const low = -0.40 + 0.40 * s * s;
    const high = 0.50 - 0.20 * s * s;
    return from(onHelmet(s * 1.40, mix2(low, high, a), 0.0085));
  }, 10, 32), { color: '#20222e', kind: Kind.glass, gloss: 1.25 }, { lip: 0.004 });
  for (const s of [-1, 1]) {
    const disc = (r: number, x: number, look: Surface) =>
      b.add(surface((a, t) => [s * (x + 0.004 * (1 - a * a)), Math.sin(t * 6.2832) * r * a, Math.cos(t * 6.2832) * r * a], 3, 22), look);
    disc(0.034, 0.1355, { ...shell, color: '#24262e' });
    disc(0.019, 0.1395, { color: '#9a9dab', kind: Kind.metal, gloss: 0.9 });
  }
  // Vent and the red tab that opens it.
  for (const y of [-0.076, -0.090]) b.add(tube([from([-0.032, y, 0.163]), from([0, y - 0.002, 0.177]), from([0.032, y, 0.163])], [0.002, 0.004, 0.002], 8, 5), { color: '#050508', kind: Kind.cloth });
  b.add(tube([from([-0.012, -0.121, 0.138]), from([0.012, -0.121, 0.138])], 0.0055, 2, 8), { color: '#c0241c', kind: Kind.cloth, gloss: 0.6 });
  return b.build();
}

/** Balaclava with a slit; the eyes are drawn as plainly as on a poster. */
function buildFace(): BufferGeometry {
  const b = new Builder();
  const on = (az: number, el: number, out: number): P3 => {
    const ce = Math.cos(el);
    const nose = Math.exp(-((az / 0.20) ** 2)) * smooth(-0.55, -0.15, el) * smooth(0.22, -0.05, el);
    const r = 1 + nose * 0.13;
    return [Math.sin(az) * ce * (0.092 + out), Math.sin(el) * (0.126 + out), Math.cos(az) * ce * (0.108 + out) * r];
  };
  b.add(surface((a, t) => on((t * 2 - 1) * Math.PI, -1.35 + a * 2.9, 0), 24, 40), knit, { closed: true });
  // Skin between the edges of the knit.
  const slit = (s: number) => 0.185 - 0.05 * s * s;
  b.add(surface((a, t) => {
    const s = t * 2 - 1;
    return on(s * 0.98, 0.075 + (a * 2 - 1) * slit(s), 0.0012);
  }, 8, 26), skin);
  for (const side of [-1, 1]) {
    const eye = (rx: number, ry: number, out: number, look: Surface, dy = 0, cut2 = 0) =>
      b.add(surface((a, t) => {
        const x = Math.cos(t * 6.2832) * a;
        const y = Math.min(Math.sin(t * 6.2832) * a, 1 - cut2);
        return on(side * 0.40 + x * rx, 0.055 + dy + y * ry - side * x * 0.02, out);
      }, 3, 18), look);
    eye(0.165, 0.050, 0.0022, { color: '#d9d3cf', kind: Kind.cloth, level: 0.95 });
    eye(0.060, 0.052, 0.0030, { color: '#160d0b', kind: Kind.cloth });
    eye(0.016, 0.014, 0.0038, { color: '#ffffff', kind: Kind.cloth, level: 1.6 }, 0.016);
    // Upper lid and brow.
    b.add(surface((a, t) => {
      const s = t * 2 - 1;
      return on(side * 0.40 + s * 0.19, 0.055 + 0.050 * Math.sqrt(Math.max(0, 1 - s * s * 0.9)) + (a - 0.3) * 0.034, 0.0042);
    }, 2, 12), { color: '#130c0b', kind: Kind.cloth });
    b.add(surface((a, t) => {
      const s = t * 2 - 1;
      return on(side * 0.42 + s * 0.25, 0.168 + 0.030 * s * side + (a - 0.5) * 0.062 * (1 - 0.5 * s * s), 0.0045);
    }, 2, 12), { color: '#120d10', kind: Kind.cloth });
  }
  return b.build();
}

/** Limb segments hang from the origin down -y; -z in the model is the outside of the bend. */
function buildLimb(parts: readonly { y: number; w: number; d: number; u?: number }[], look: Surface, extra?: (b: Builder) => void): BufferGeometry {
  const b = new Builder();
  b.add(loft(parts.map((p) => ({ at: [0, -p.y, p.u ?? 0] as P3, w: p.w, h: p.d, n: 2.2 })), parts.length * 4, 22, DEPTH), look, { closed: true });
  extra?.(b);
  return b.build();
}

const buildUpperArm = () => buildLimb([
  { y: -0.056, w: 0.018, d: 0.018 }, { y: -0.036, w: 0.054, d: 0.056 }, { y: 0.03, w: 0.066, d: 0.070 }, { y: 0.12, w: 0.063, d: 0.068 }, { y: 0.20, w: 0.057, d: 0.061 },
  { y: 0.262, w: 0.055, d: 0.058 }, { y: 0.306, w: 0.050, d: 0.053 }, { y: 0.334, w: 0.018, d: 0.020 },
], jacket);
const buildForearm = () => buildLimb([
  { y: -0.042, w: 0.018, d: 0.020 }, { y: -0.018, w: 0.052, d: 0.055 }, { y: 0.05, w: 0.057, d: 0.058 }, { y: 0.13, w: 0.051, d: 0.050 },
  { y: 0.196, w: 0.045, d: 0.042 }, { y: 0.214, w: 0.041, d: 0.038 }, { y: 0.217, w: 0.030, d: 0.028 },
], jacket, (b) => {
  // Cuff strap, then the wrist.
  b.add(loft([{ at: [0, -0.190, 0], w: 0.0475, h: 0.0445 }, { at: [0, -0.208, 0], w: 0.0445, h: 0.0415 }], 2, 20, DEPTH), seam);
  b.add(loft([{ at: [0, -0.205, 0], w: 0.029, h: 0.025 }, { at: [0, -0.262, 0], w: 0.026, h: 0.022 }], 2, 14, DEPTH), skin);
});
const buildThigh = () => buildLimb([
  { y: -0.06, w: 0.062, d: 0.062 }, { y: 0.02, w: 0.096, d: 0.098 }, { y: 0.15, w: 0.089, d: 0.090 }, { y: 0.29, w: 0.073, d: 0.075 },
  { y: 0.385, w: 0.066, d: 0.069 }, { y: 0.435, w: 0.053, d: 0.055 }, { y: 0.452, w: 0.017, d: 0.019 },
], denim);
const buildShin = () => buildLimb([
  { y: -0.050, w: 0.020, d: 0.020 }, { y: -0.030, w: 0.055, d: 0.058 }, { y: 0.05, w: 0.063, d: 0.067, u: -0.004 }, { y: 0.15, w: 0.060, d: 0.066, u: -0.010 },
  { y: 0.27, w: 0.052, d: 0.056 }, { y: 0.350, w: 0.055, d: 0.060 }, { y: 0.372, w: 0.048, d: 0.052 },
], denim);

/** Ankle at the origin, sole 8.5 cm below, toe forward. */
function buildShoe(): BufferGeometry {
  const b = new Builder();
  b.add(loft([
    { at: [0, 0.055, -0.008], w: 0.044, h: 0.050 }, { at: [0, 0.010, -0.006], w: 0.042, h: 0.050 },
    { at: [0, -0.025, 0.000], w: 0.040, h: 0.056 },
  ], 6, 20, DEPTH), shoe);
  b.add(loft([
    { at: [0, -0.052, -0.078], w: 0.022, h: 0.022, n: 2.6 }, { at: [0, -0.042, -0.060], w: 0.037, h: 0.036, n: 2.8 },
    { at: [0, -0.034, 0.000], w: 0.040, h: 0.044, n: 2.8 }, { at: [0, -0.044, 0.080], w: 0.043, h: 0.034, n: 2.6 },
    { at: [0, -0.053, 0.150], w: 0.043, h: 0.026, n: 2.6 }, { at: [0, -0.060, 0.192], w: 0.028, h: 0.017, n: 2.4 },
    { at: [0, -0.063, 0.202], w: 0.006, h: 0.006 },
  ], 20, 20), shoe);
  b.add(loft([
    { at: [0, -0.079, -0.086], w: 0.022, h: 0.011, n: 4 }, { at: [0, -0.077, -0.060], w: 0.042, h: 0.013, n: 4 },
    { at: [0, -0.079, 0.070], w: 0.046, h: 0.012, n: 4 }, { at: [0, -0.077, 0.160], w: 0.045, h: 0.012, n: 4 },
    { at: [0, -0.075, 0.205], w: 0.020, h: 0.010, n: 4 },
  ], 14, 14), sole);
  return b.build();
}

/** Closed hand around a grip that runs along x; the wrist is above and behind. */
function buildHand(): BufferGeometry {
  const b = new Builder();
  b.add(loft([
    { at: [0, 0.052, -0.070], w: 0.034, h: 0.034 }, { at: [0, 0.040, -0.040], w: 0.042, h: 0.032, n: 2.6 },
    { at: [0, 0.028, -0.006], w: 0.047, h: 0.028, n: 2.8 }, { at: [0, 0.012, 0.024], w: 0.046, h: 0.022, n: 2.8 },
    { at: [0, -0.012, 0.034], w: 0.043, h: 0.014, n: 2.6 },
  ], 12, 18), skin);
  for (let i = 0; i < 4; i++) {
    const x = -0.033 + i * 0.022;
    b.add(tube([[x, 0.026, 0.010], [x, 0.008, 0.036], [x, -0.018, 0.030], [x, -0.026, 0.006]], [0.011, 0.0118, 0.011, 0.009], 9, 8), skin);
  }
  b.add(tube([[-0.030, 0.014, -0.030], [-0.050, -0.010, -0.012], [-0.044, -0.022, 0.010]], [0.012, 0.012, 0.009], 7, 8), skin);
  return b.build();
}

const v = (p: P3, target = new Vector3()) => target.set(p[0], p[1], -p[2]);

const reachLine = new Vector3();
const reachOut = new Vector3();
/** Two-bone reach: where the elbow or knee goes when it bends toward `pole`. */
function bend(a: Vector3, target: Vector3, l1: number, l2: number, pole: Vector3, joint: Vector3) {
  const line = reachLine.copy(target).sub(a);
  const d = Math.min(line.length(), (l1 + l2) * 0.9995);
  line.normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const out = reachOut.copy(pole).addScaledVector(line, -pole.dot(line)).normalize();
  return joint.copy(a).addScaledVector(line, along).addScaledVector(out, height);
}

const basis = new Matrix4();
const axisX = new Vector3();
const axisY = new Vector3();
const axisZ = new Vector3();
function hang(mesh: Mesh, from: Vector3, to: Vector3, pole: Vector3) {
  axisY.copy(from).sub(to).normalize();
  axisZ.copy(pole).addScaledVector(axisY, -pole.dot(axisY)).normalize().negate();
  axisX.copy(axisY).cross(axisZ);
  basis.makeBasis(axisX, axisY, axisZ);
  mesh.position.copy(from);
  mesh.quaternion.setFromRotationMatrix(basis);
}

export interface RiderPose {
  /** Bike roll in radians, right positive. */
  lean: number;
  /** Forward hunch, radians. */
  tuck: number;
  /** Head turn into the corner. */
  look: number;
  /** 1 while the left foot is still on the ground. */
  footDown: number;
  /** 1 with the chin bar closed, 0 with it up on the forehead. */
  visor: number;
  /** 1 while his left hand holds the chin bar instead of the grip. */
  reach: number;
}

export function createRider(bike: Bike, material: ShaderMaterial) {
  const geometries: BufferGeometry[] = [];
  const add = (geometry: BufferGeometry, parent: Group) => {
    geometries.push(geometry);
    const m = new Mesh(geometry, material);
    m.userData.rider = true;
    m.frustumCulled = false;
    parent.add(m);
    return m;
  };
  const body = new Group();
  body.position.copy(v(HIP));
  bike.chassis.add(body);
  add(buildTorso(), body);
  const head = new Group();
  head.position.set(0, NECK[1] - HIP[1], -(NECK[2] - HIP[2]));
  body.add(head);
  const helmet = new Group();
  helmet.position.set(0, 0.128, -0.026);
  helmet.scale.setScalar(0.97);
  head.add(helmet);
  add(buildShell(), helmet);
  add(buildFace(), helmet).position.set(0, -0.006, 0.008);
  const flip = new Group();
  flip.position.copy(v(HINGE));
  helmet.add(flip);
  add(buildFlip(), flip);

  const limbs = new Group();
  bike.chassis.add(limbs);
  const upperArm = buildUpperArm();
  const forearm = buildForearm();
  const thigh = buildThigh();
  const shin = buildShin();
  const shoeGeometry = buildShoe();
  const handGeometry = buildHand();
  const sides = [-1, 1].map((side) => ({
    side,
    upper: add(upperArm, limbs),
    fore: add(forearm, limbs),
    hand: add(handGeometry, bike.front),
    thigh: add(thigh, limbs),
    shin: add(shin, limbs),
    shoe: add(shoeGeometry, limbs),
  }));
  sides.forEach(({ side, hand }) => {
    v([side * 0.268, 1.056, 0.196], hand.position);
    hand.rotation.set(0, -side * 0.50, 0);
    hand.scale.set(-side * 0.92, 0.92, 0.92);
  });

  const shoulder = new Vector3();
  const wrist = new Vector3();
  const elbow = new Vector3();
  const hip = new Vector3();
  const ankle = new Vector3();
  const knee = new Vector3();
  const pole = new Vector3();
  const inverse = new Matrix4();
  const grip = new Vector3();
  const chin = new Vector3();
  const holding = new Quaternion();
  const lifting = new Quaternion().setFromEuler(new Euler(1.25, 0.35, 0.5));

  return {
    /** Trunk and head: out of the way once the camera looks through his eyes. */
    body,
    pose({ lean, tuck, look, footDown, visor, reach }: RiderPose) {
      // Shoulders and head stay closer to upright than the machine.
      body.rotation.set(-tuck, 0, lean * 0.30);
      head.rotation.set(tuck * 0.8, -look, lean * 0.36, 'YXZ');
      flip.rotation.x = (1 - visor) * 1.72;
      bike.root.updateMatrixWorld(true);
      inverse.copy(bike.chassis.matrixWorld).invert();
      for (const s of sides) {
        grip.set(s.side * 0.268, 1.056, -0.196);
        s.hand.position.copy(grip);
        s.hand.rotation.set(0, -s.side * 0.50, 0);
        if (s.side < 0 && reach > 0) {
          // Thumb under the chin bar: the hand goes wherever the bar goes.
          chin.set(-0.040, -0.128, -0.176).applyMatrix4(flip.matrixWorld);
          bike.front.worldToLocal(chin);
          s.hand.position.lerp(chin, reach);
          s.hand.position.y += Math.sin(reach * Math.PI) * 0.03;
          holding.copy(s.hand.quaternion);
          s.hand.quaternion.slerpQuaternions(holding, lifting, reach);
        }
        s.hand.updateMatrixWorld(true);
        shoulder.set(s.side * 0.186, 0.400, -0.014).applyMatrix4(body.matrixWorld).applyMatrix4(inverse);
        wrist.set(0, 0.050, 0.072).applyMatrix4(s.hand.matrixWorld).applyMatrix4(inverse);
        pole.set(s.side * 0.62, -0.85, 0.30).normalize();
        bend(shoulder, wrist, UPPER, FORE, pole, elbow);
        hang(s.upper, shoulder, elbow, pole);
        hang(s.fore, elbow, wrist, pole);

        const down = s.side < 0 ? footDown : 0;
        hip.set(s.side * 0.086, 0.850, 0.196);
        ankle.set(s.side * (0.112 + 0.165 * down), 0.434 - 0.326 * down, -0.066 + 0.10 * down);
        pole.set(s.side * (0.16 + 0.30 * down), 0.35, -1).normalize();
        bend(hip, ankle, THIGH, SHIN, pole, knee);
        hang(s.thigh, hip, knee, pole);
        hang(s.shin, knee, ankle, pole);
        s.shoe.position.copy(ankle);
        s.shoe.rotation.set(0, -s.side * (0.07 + 0.16 * down), 0);
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
    },
  };
}

export type Rider = ReturnType<typeof createRider>;
