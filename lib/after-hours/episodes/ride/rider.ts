import { Group, Matrix4, Mesh, Vector3, type BufferGeometry, type ShaderMaterial } from 'three';
import { Builder, Kind, inlay, loft, surface, tube, sheet, type P3, type Surface } from './mesh';
import type { Bike } from './bike';

const jacket: Surface = { color: '#28304a', kind: Kind.cloth, gloss: 0.22 };
const jacketPanel: Surface = { color: '#3c4664', kind: Kind.cloth, gloss: 0.3 };
const reflective: Surface = { color: '#aeb2bd', kind: Kind.cloth, gloss: 1 };
const denim: Surface = { color: '#262a3d', kind: Kind.cloth, gloss: 0.12 };
const boot: Surface = { color: '#1c1a20', kind: Kind.cloth, gloss: 0.8 };
const glove: Surface = { color: '#191a20', kind: Kind.cloth, gloss: 0.7 };
const shell: Surface = { color: '#323a4e', kind: Kind.paint, gloss: 0.3 };
const accent: Surface = { color: '#b9793f', kind: Kind.paint, gloss: 1 };

const HIP: P3 = [0, 0.86, -0.235];
const NECK: P3 = [0, 1.413, -0.120];
const THIGH = 0.425;
const SHIN = 0.415;
const UPPER = 0.300;
const FORE = 0.292;
const DEPTH: P3 = [0, 0, 1];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Points are relative to the hip so the whole upper body can lean from there. */
function buildTorso(): BufferGeometry {
  const b = new Builder();
  const [, hy, hu] = HIP;
  const at = (x: number, y: number, u: number): P3 => [x, (y - hy) * 0.93, u - hu];
  const trunk = loft([
    { at: at(0, 0.800, -0.250), w: 0.150, h: 0.110 },
    { at: at(0, 0.900, -0.250), w: 0.156, h: 0.118, n: 2.2 },
    { at: at(0, 1.020, -0.238), w: 0.158, h: 0.116, n: 2.3 },
    { at: at(0, 1.160, -0.212), w: 0.182, h: 0.128, n: 2.4 },
    { at: at(0, 1.290, -0.176), w: 0.204, h: 0.130, n: 2.5 },
    { at: at(0, 1.380, -0.150), w: 0.192, h: 0.108, n: 2.3 },
    { at: at(0, 1.435, -0.132), w: 0.122, h: 0.086 },
    { at: at(0, 1.465, -0.122), w: 0.082, h: 0.076 },
  ], 34, 40, DEPTH);
  b.add(trunk, jacket, { closed: true });
  // Shoulder caps bridge to the sleeves.
  b.add(loft([
    { at: at(0.130, 1.402, -0.142), w: 0.050, h: 0.074 },
    { at: at(0.178, 1.380, -0.142), w: 0.066, h: 0.073 },
    { at: at(0.216, 1.340, -0.138), w: 0.056, h: 0.062 },
    { at: at(0.236, 1.300, -0.132), w: 0.030, h: 0.040 },
  ], 10, 20, DEPTH), jacket, { mirror: true, same: true });
  // Collar stands up around the neck.
  b.add(loft([
    { at: at(0, 1.430, -0.128), w: 0.108, h: 0.092 },
    { at: at(0, 1.480, -0.118), w: 0.092, h: 0.086 },
    { at: at(0, 1.525, -0.108), w: 0.088, h: 0.084 },
  ], 6, 26, DEPTH), { ...jacket, color: '#1f2538' }, { closed: true });
  // Skirt of the jacket: loose, and the part that flutters.
  b.add(loft([
    { at: at(0, 1.010, -0.240), w: 0.163, h: 0.121, n: 2.3 },
    { at: at(0, 0.930, -0.252), w: 0.172, h: 0.134, n: 2.3 },
    { at: at(0, 0.850, -0.268), w: 0.184, h: 0.150, n: 2.4 },
    { at: at(0, 0.800, -0.282), w: 0.190, h: 0.160, n: 2.4 },
  ], 14, 44, DEPTH), {
    ...jacket,
    flap: (_x, y, u) => smooth(0.13, -0.07, y) * smooth(0.02, -0.14, u),
  }, { closed: true });
  // Yoke across the shoulder blades, and a reflective band that catches every lamp.
  const across = (t: number, reach: number) => 0.75 + (t - 0.5) * reach;
  b.add(inlay(trunk, (a, t) => [0.60 + a * 0.20 - 0.05 * Math.abs(t * 2 - 1) ** 2, across(t, 0.42)], 0.004, 8, 22), jacketPanel, { lip: 0.004 });
  b.add(inlay(trunk, (a, t) => [0.545 + a * 0.028 - 0.05 * Math.abs(t * 2 - 1) ** 2, across(t, 0.44)], 0.004, 2, 22), reflective, { lip: 0.003 });
  // Centre back seam.
  b.add(inlay(trunk, (a, t) => [0.30 + a * 0.22, across(t, 0.012)], 0.002, 8, 1), jacketPanel);
  // Zip.
  b.add(tube([at(0, 0.880, -0.122), at(0, 1.040, -0.118), at(0, 1.200, -0.078), at(0, 1.330, -0.044), at(0, 1.430, -0.045)], 0.005, 14, 5), { color: '#8a8e99', kind: Kind.metal });
  return b.build();
}

function buildHelmet(): BufferGeometry {
  const b = new Builder();
  const point = (az: number, el: number, out: number): P3 => {
    const ce = Math.cos(el);
    let x = Math.sin(az) * ce;
    let u = Math.cos(az) * ce;
    let y = Math.sin(el);
    const chin = smooth(0.15, 0.95, u) * smooth(0.02, -0.55, y);
    x *= 0.128 + out;
    y *= 0.148 + out;
    u *= (u > 0 ? 0.150 : 0.162) + out;
    u += chin * 0.030;
    // The back of the shell runs lower and tucks in at the nape.
    if (u < 0) u += smooth(-0.05, -0.13, y) * 0.022;
    return [x * (1 + chin * 0.05), y, u];
  };
  b.add(surface((a, t) => point(t * Math.PI * 2, -1.05 + a * (Math.PI / 2 + 1.05), 0), 28, 48), shell, { closed: true });
  // Black gasket at the opening.
  b.add(surface((a, t) => point(t * Math.PI * 2, -1.12 + a * 0.10, 0.004), 3, 48), { color: '#101116', kind: Kind.cloth }, { closed: true });
  // Visor.
  b.add(surface((a, t) => {
    const s = t * 2 - 1;
    const az = s * 1.38;
    const low = -0.36 + 0.20 * s * s;
    const high = 0.52 - 0.18 * s * s;
    return point(az, low + (high - low) * a, 0.0055);
  }, 10, 30), { color: '#20222e', kind: Kind.glass, gloss: 1.25 }, { lip: 0.006 });
  // Stripe over the crown, off centre like a hand-laid decal.
  const stripe = (from: number, to: number, look: Surface) =>
    b.add(surface((a, t) => {
      const el = 0.62 + a * 2.95;
      const x = from + (to - from) * t;
      const y = Math.sin(el);
      const u = Math.cos(el);
      const rim = Math.sqrt(1 - (x / 0.128) ** 2);
      return [x, y * 0.1495 * rim, u * (u > 0 ? 0.1515 : 0.1635) * rim + (u < 0 ? smooth(-0.05, -0.13, y * 0.148) * 0.022 : 0)];
    }, 30, 3), look);
  stripe(0.020, 0.052, accent);
  stripe(0.060, 0.068, reflective);
  // Chin vent and rear spoiler.
  for (const y of [-0.074, -0.088]) b.add(tube([[-0.030, y, 0.156], [0, y - 0.002, 0.168], [0.030, y, 0.156]], [0.002, 0.0035, 0.002], 8, 5), { color: '#101116', kind: Kind.cloth });
  b.add(sheet([
    [[-0.070, 0.062, -0.140], [0, 0.070, -0.152], [0.070, 0.062, -0.140]],
    [[-0.062, 0.040, -0.166], [0, 0.046, -0.180], [0.062, 0.040, -0.166]],
    [[-0.064, 0.024, -0.154], [0, 0.028, -0.166], [0.064, 0.024, -0.154]],
  ], 6, 12), { ...shell, color: '#222838' }, { lip: 0.004 });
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
  { y: -0.045, w: 0.020, d: 0.020 }, { y: -0.030, w: 0.050, d: 0.050 }, { y: 0.04, w: 0.062, d: 0.062 }, { y: 0.16, w: 0.054, d: 0.056 },
  { y: 0.26, w: 0.050, d: 0.052 }, { y: 0.325, w: 0.046, d: 0.048 }, { y: 0.350, w: 0.018, d: 0.020 },
], jacket);
const buildForearm = () => buildLimb([
  { y: -0.045, w: 0.018, d: 0.020 }, { y: -0.020, w: 0.047, d: 0.049 }, { y: 0.06, w: 0.051, d: 0.052 }, { y: 0.17, w: 0.042, d: 0.043 },
  { y: 0.245, w: 0.036, d: 0.037 }, { y: 0.262, w: 0.040, d: 0.041 }, { y: 0.270, w: 0.030, d: 0.032 },
], jacket, (b) => {
  b.add(loft([{ at: [0, -0.205, 0], w: 0.0425, h: 0.0435 }, { at: [0, -0.222, 0], w: 0.0415, h: 0.0425 }], 2, 22, DEPTH), reflective);
});
const buildThigh = () => buildLimb([
  { y: -0.06, w: 0.060, d: 0.060 }, { y: 0.02, w: 0.092, d: 0.094 }, { y: 0.16, w: 0.082, d: 0.084 }, { y: 0.32, w: 0.066, d: 0.068 },
  { y: 0.42, w: 0.060, d: 0.063 }, { y: 0.465, w: 0.048, d: 0.050 }, { y: 0.480, w: 0.016, d: 0.018 },
], denim);
const buildShin = () => buildLimb([
  { y: -0.050, w: 0.020, d: 0.020 }, { y: -0.030, w: 0.052, d: 0.054 }, { y: 0.05, w: 0.060, d: 0.064, u: -0.004 }, { y: 0.16, w: 0.056, d: 0.062, u: -0.010 },
  { y: 0.30, w: 0.046, d: 0.050 }, { y: 0.385, w: 0.050, d: 0.053 }, { y: 0.400, w: 0.040, d: 0.044 },
], denim);

/** Ankle at the origin, sole 8.5 cm below, toe forward. */
function buildBoot(): BufferGeometry {
  const b = new Builder();
  b.add(loft([
    { at: [0, 0.055, -0.008], w: 0.044, h: 0.050 }, { at: [0, 0.010, -0.006], w: 0.042, h: 0.050 },
    { at: [0, -0.025, 0.000], w: 0.040, h: 0.056 },
  ], 6, 20, DEPTH), boot);
  b.add(loft([
    { at: [0, -0.052, -0.078], w: 0.022, h: 0.022, n: 2.6 }, { at: [0, -0.042, -0.060], w: 0.037, h: 0.036, n: 2.8 },
    { at: [0, -0.034, 0.000], w: 0.040, h: 0.044, n: 2.8 }, { at: [0, -0.044, 0.080], w: 0.043, h: 0.034, n: 2.6 },
    { at: [0, -0.053, 0.150], w: 0.043, h: 0.026, n: 2.6 }, { at: [0, -0.060, 0.192], w: 0.028, h: 0.017, n: 2.4 },
    { at: [0, -0.063, 0.202], w: 0.006, h: 0.006 },
  ], 20, 20), boot);
  b.add(loft([
    { at: [0, -0.079, -0.086], w: 0.020, h: 0.007, n: 4 }, { at: [0, -0.079, -0.060], w: 0.041, h: 0.008, n: 4 },
    { at: [0, -0.079, 0.070], w: 0.045, h: 0.008, n: 4 }, { at: [0, -0.079, 0.160], w: 0.044, h: 0.008, n: 4 },
    { at: [0, -0.078, 0.205], w: 0.020, h: 0.007, n: 4 },
  ], 14, 14), { color: '#4a4853', kind: Kind.cloth, gloss: 0.4 });
  return b.build();
}

/** Closed hand around a grip that runs along x; the wrist is above and behind. */
function buildGlove(): BufferGeometry {
  const b = new Builder();
  b.add(loft([
    { at: [0, 0.052, -0.070], w: 0.034, h: 0.034 }, { at: [0, 0.040, -0.040], w: 0.042, h: 0.032, n: 2.6 },
    { at: [0, 0.028, -0.006], w: 0.047, h: 0.028, n: 2.8 }, { at: [0, 0.012, 0.024], w: 0.046, h: 0.022, n: 2.8 },
    { at: [0, -0.012, 0.034], w: 0.043, h: 0.014, n: 2.6 },
  ], 12, 18), glove);
  for (let i = 0; i < 4; i++) {
    const x = -0.033 + i * 0.022;
    b.add(tube([[x, 0.026, 0.010], [x, 0.008, 0.036], [x, -0.018, 0.030], [x, -0.026, 0.006]], [0.011, 0.0118, 0.011, 0.009], 9, 8), glove);
  }
  b.add(tube([[-0.030, 0.014, -0.030], [-0.050, -0.010, -0.012], [-0.044, -0.022, 0.010]], [0.012, 0.012, 0.009], 7, 8), glove);
  return b.build();
}

const v = (p: P3, target = new Vector3()) => target.set(p[0], p[1], -p[2]);

/** Two-bone reach: where the elbow or knee goes when it bends toward `pole`. */
function bend(a: Vector3, target: Vector3, l1: number, l2: number, pole: Vector3, joint: Vector3) {
  const line = target.clone().sub(a);
  const d = Math.min(line.length(), (l1 + l2) * 0.9995);
  line.normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const out = pole.clone().addScaledVector(line, -pole.dot(line)).normalize();
  return joint.copy(a).addScaledVector(line, along).addScaledVector(out, height);
}

const basis = new Matrix4();
function hang(mesh: Mesh, from: Vector3, to: Vector3, pole: Vector3) {
  const y = from.clone().sub(to).normalize();
  const z = pole.clone().addScaledVector(y, -pole.dot(y)).normalize().negate();
  const x = y.clone().cross(z);
  basis.makeBasis(x, y, z);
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
}

export function createRider(bike: Bike, material: ShaderMaterial) {
  const geometries: BufferGeometry[] = [];
  const add = (geometry: BufferGeometry, parent: Group) => {
    geometries.push(geometry);
    const m = new Mesh(geometry, material);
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
  const helmet = add(buildHelmet(), head);
  helmet.position.set(0, 0.156, -0.030);

  const limbs = new Group();
  bike.chassis.add(limbs);
  const upperArm = buildUpperArm();
  const forearm = buildForearm();
  const thigh = buildThigh();
  const shin = buildShin();
  const bootGeometry = buildBoot();
  const gloveGeometry = buildGlove();
  const sides = [-1, 1].map((side) => ({
    side,
    upper: add(upperArm, limbs),
    fore: add(forearm, limbs),
    hand: add(gloveGeometry, bike.front),
    thigh: add(thigh, limbs),
    shin: add(shin, limbs),
    boot: add(bootGeometry, limbs),
  }));
  sides.forEach(({ side, hand }) => {
    v([side * 0.276, 0.993, 0.236], hand.position);
    hand.rotation.set(0, side * 0.18, 0);
    hand.scale.x = -side;
  });

  const shoulder = new Vector3();
  const wrist = new Vector3();
  const elbow = new Vector3();
  const hip = new Vector3();
  const ankle = new Vector3();
  const knee = new Vector3();
  const pole = new Vector3();
  const inverse = new Matrix4();

  return {
    pose({ lean, tuck, look, footDown }: RiderPose) {
      // Shoulders and head stay closer to upright than the machine.
      body.rotation.set(-tuck, 0, lean * 0.30);
      head.rotation.set(tuck * 0.8, -look, lean * 0.36, 'YXZ');
      bike.root.updateMatrixWorld(true);
      inverse.copy(bike.chassis.matrixWorld).invert();
      for (const s of sides) {
        shoulder.set(s.side * 0.205, 1.316 - HIP[1], 0.138 + HIP[2]).applyMatrix4(body.matrixWorld).applyMatrix4(inverse);
        wrist.set(0, 0.050, 0.072).applyMatrix4(s.hand.matrixWorld).applyMatrix4(inverse);
        pole.set(s.side * 0.75, -0.75, 0.35).normalize();
        bend(shoulder, wrist, UPPER, FORE, pole, elbow);
        hang(s.upper, shoulder, elbow, pole);
        hang(s.fore, elbow, wrist, pole);

        const down = s.side < 0 ? footDown : 0;
        hip.set(s.side * 0.088, 0.846, 0.215);
        ankle.set(s.side * (0.158 + 0.15 * down), 0.432 - 0.342 * down, -0.085 + 0.14 * down);
        pole.set(s.side * (0.22 + 0.25 * down), 0.35, -1).normalize();
        bend(hip, ankle, THIGH, SHIN, pole, knee);
        hang(s.thigh, hip, knee, pole);
        hang(s.shin, knee, ankle, pole);
        s.boot.position.copy(ankle);
        s.boot.rotation.set(0, -s.side * (0.10 + 0.14 * down), 0);
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
    },
  };
}
