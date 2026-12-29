import { Group, Matrix4, Mesh, Vector3, type BufferGeometry, type ShaderMaterial } from 'three';
import { Builder, Kind, inlay, loft, surface, tube, sheet, type P3, type Surface } from './mesh';
import type { Bike } from './bike';

/** An ordinary man of 1.63 m and 70 kg on his way home: T-shirt, jeans, trainers, full-face helmet. */
const shirt: Surface = { color: '#2b3040', kind: Kind.cloth, gloss: 0.18 };
const skin: Surface = { color: '#8f5d40', kind: Kind.cloth, gloss: 0.42 };
const denim: Surface = { color: '#2d3b58', kind: Kind.cloth, gloss: 0.12 };
const shoe: Surface = { color: '#23232a', kind: Kind.cloth, gloss: 0.5 };
const sole: Surface = { color: '#5d5b62', kind: Kind.cloth, gloss: 0.4 };
const shell: Surface = { color: '#2c2f3a', kind: Kind.paint, gloss: 0.5 };
const accent: Surface = { color: '#8a5a3c', kind: Kind.paint, gloss: 1 };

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
  b.add(trunk, { ...shirt, flap }, { closed: true });
  // Shoulders bridge to the sleeves.
  b.add(loft([
    { at: [0.110, 0.440, 0.020], w: 0.046, h: 0.072 }, { at: [0.158, 0.424, 0.016], w: 0.062, h: 0.072 },
    { at: [0.196, 0.392, 0.014], w: 0.058, h: 0.064 }, { at: [0.216, 0.352, 0.014], w: 0.032, h: 0.042 },
  ], 10, 20, DEPTH), shirt, { mirror: true, same: true });
  // Ribbed collar and the neck above it.
  b.add(tube(Array.from({ length: 13 }, (_, i): P3 => {
    const a = (i / 12) * Math.PI * 2;
    return [Math.sin(a) * 0.074, 0.492 + Math.cos(a) * -0.012, 0.054 + Math.cos(a) * 0.066];
  }), 0.0075, 28, 7), { ...shirt, color: '#222736' });
  b.add(loft([{ at: [0, 0.470, 0.050], w: 0.062, h: 0.060 }, { at: [0, 0.540, 0.066], w: 0.056, h: 0.058 }, { at: [0, 0.590, 0.074], w: 0.056, h: 0.058 }], 4, 20, DEPTH), skin, { closed: true });
  // Seat of the jeans.
  b.add(loft([
    { at: [0, -0.040, -0.015], w: 0.168, h: 0.128, n: 2.4 }, { at: [0, -0.075, -0.010], w: 0.170, h: 0.140, n: 2.5 }, { at: [0, -0.100, 0.000], w: 0.150, h: 0.130, n: 2.5 },
  ], 4, 30, DEPTH), denim, { closed: true });
  // Creases across the lower back and one between the shoulder blades.
  b.add(inlay(trunk, (a, t) => [0.62 + a * 0.012 - 0.05 * Math.abs(t * 2 - 1) ** 2, 0.75 + (t - 0.5) * 0.26], 0.0015, 1, 14), { ...shirt, color: '#232838' });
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
  stripe(0.024, 0.040, accent);
  // Chin vent and rear spoiler.
  for (const y of [-0.074, -0.088]) b.add(tube([[-0.030, y, 0.156], [0, y - 0.002, 0.168], [0.030, y, 0.156]], [0.002, 0.0035, 0.002], 8, 5), { color: '#101116', kind: Kind.cloth });
  b.add(sheet([
    [[-0.070, 0.062, -0.140], [0, 0.070, -0.152], [0.070, 0.062, -0.140]],
    [[-0.062, 0.040, -0.166], [0, 0.046, -0.180], [0.062, 0.040, -0.166]],
    [[-0.064, 0.024, -0.154], [0, 0.028, -0.166], [0.064, 0.024, -0.154]],
  ], 6, 12), { ...shell, color: '#20222b' }, { lip: 0.004 });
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
  { y: -0.020, w: 0.030, d: 0.030 }, { y: 0.02, w: 0.046, d: 0.050 }, { y: 0.12, w: 0.046, d: 0.050 }, { y: 0.20, w: 0.041, d: 0.044 },
  { y: 0.262, w: 0.039, d: 0.041 }, { y: 0.300, w: 0.036, d: 0.038 }, { y: 0.322, w: 0.014, d: 0.016 },
], skin, (b) => {
  // Loose short sleeve; its hem is what the wind plays with.
  b.add(loft([
    { at: [0, 0.050, 0], w: 0.018, h: 0.018 }, { at: [0, 0.034, 0], w: 0.052, h: 0.052 }, { at: [0, -0.030, 0], w: 0.064, h: 0.066 },
    { at: [0, -0.120, -0.004], w: 0.066, h: 0.070 }, { at: [0, -0.190, -0.008], w: 0.069, h: 0.075 },
  ], 14, 24, DEPTH), { ...shirt, flap: (_x, y) => 0.8 * smooth(-0.06, -0.19, y) }, { closed: true });
});
const buildForearm = () => buildLimb([
  { y: -0.030, w: 0.016, d: 0.018 }, { y: -0.010, w: 0.038, d: 0.040 }, { y: 0.05, w: 0.044, d: 0.045 }, { y: 0.13, w: 0.038, d: 0.037 },
  { y: 0.20, w: 0.030, d: 0.027 }, { y: 0.245, w: 0.028, d: 0.024 }, { y: 0.262, w: 0.022, d: 0.020 },
], skin, (b) => {
  // A plain watch strap.
  b.add(loft([{ at: [0, -0.206, 0], w: 0.0315, h: 0.0285 }, { at: [0, -0.224, 0], w: 0.0305, h: 0.0270 }], 2, 20, DEPTH), { color: '#17171c', kind: Kind.cloth, gloss: 0.8 });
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
  const helmet = add(buildHelmet(), head);
  helmet.position.set(0, 0.128, -0.026);
  helmet.scale.setScalar(0.97);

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

  return {
    pose({ lean, tuck, look, footDown }: RiderPose) {
      // Shoulders and head stay closer to upright than the machine.
      body.rotation.set(-tuck, 0, lean * 0.30);
      head.rotation.set(tuck * 0.8, -look, lean * 0.36, 'YXZ');
      bike.root.updateMatrixWorld(true);
      inverse.copy(bike.chassis.matrixWorld).invert();
      for (const s of sides) {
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
