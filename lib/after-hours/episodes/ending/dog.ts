import { Euler, Group, IcosahedronGeometry, Matrix4, Mesh, SphereGeometry, Vector3, type BufferGeometry } from 'three';
import { BODY, HEAD, JAW } from './dog-shape';
import { Facets, TONE, unfold } from './facets';

/** Everything that moves on him, as plain numbers. Angles in radians, lengths in his own units. */
export interface Pose {
  /** Up from the floor, and round on the spot. */
  hop: number;
  turn: number;
  /** Below 0 he is pressed together, above 0 stretched. */
  stretch: number;
  /** 0..1 */
  breath: number;
  lean: number;
  /** The head against the body: left and right, down and up, tilted. */
  yaw: number;
  pitch: number;
  roll: number;
  jaw: number;
  tongue: number;
  /** Ears against the wind of his own movement. */
  ears: number;
  twitch: number;
  /** The tail on the floor: sideways, and its tip off the ground. */
  wag: number;
  lift: number;
  /** One front paw off the floor, 0..1. */
  paw: number;
}

export const REST: Pose = { hop: 0, turn: 0, stretch: 0, breath: 0, lean: 0, yaw: 0, pitch: 0, roll: 0, jaw: 0, tongue: 0, ears: 0, twitch: 0, wag: 0, lift: 0, paw: 0 };

export const EYE = { x: 0.163, y: 0.168, z: 0.292, radius: 0.096 };
const HEAD_SIZE = 1.26;
const HIPS = new Vector3(0, 0.35, -0.38);
const NECK = new Vector3(0, 1.16, 0.06);
const TOP = new Vector3(0, 1.50, 0.14);
const ELBOW = new Vector3(0.19, 0.74, 0.12);

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** A cupped ear out of eight facets. `from` is where it bends when it is the folded one. */
function ear(length: number) {
  const corners = [
    v(-0.125, -0.06, 0.07), v(0.155, -0.12, 0.01), v(0.178, 0.17, -0.02), v(-0.128, 0.19, 0.035), v(0.045, length, -0.03),
    v(0.02, -0.08, -0.14), v(0.03, 0.2, -0.13), v(0.02, -0.02, -0.035), v(0.03, 0.2, -0.055),
  ];
  const [a, b, c, d, t, r, s, f, g] = corners.keys();
  const facets = [a, f, g, a, g, d, f, b, c, f, c, g, d, g, t, g, c, t, a, d, s, a, s, r, r, s, c, r, c, b, d, t, s, s, t, c];
  return new Facets(corners, facets, [...Array(6).fill(TONE.brown), ...Array(6).fill(TONE.tan)]);
}

const TAIL = 11;
const TONGUE = 8;
const SIDES = 6;

/** Rings of six corners, closed at the end. Where they are is decided anew every frame. */
function tube(rings: number, tone: (ring: number) => number) {
  const corners = Array.from({ length: rings * SIDES + 1 }, () => new Vector3());
  const facets: number[] = [];
  const tones: number[] = [];
  for (let ring = 0; ring < rings; ring++) {
    for (let side = 0; side < SIDES; side++) {
      const a = ring * SIDES + side;
      const b = ring * SIDES + ((side + 1) % SIDES);
      if (ring === rings - 1) facets.push(a, b, rings * SIDES);
      else facets.push(a, b, b + SIDES, a, b + SIDES, a + SIDES);
      tones.push(...Array(ring === rings - 1 ? 1 : 2).fill(tone(ring)));
    }
  }
  return new Facets(corners, facets, tones);
}

/** Gives a ready-made geometry the attributes the paper shader wants. */
function paint(geometry: BufferGeometry, tone: number) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  const at = flat.getAttribute('position');
  const corners = Array.from({ length: at.count }, (_, i) => v(at.getX(i), at.getY(i), at.getZ(i)));
  flat.dispose();
  return new Facets(corners, [...corners.keys()], Array(at.count / 3).fill(tone));
}

export class Dog {
  readonly root = new Group();
  readonly head = new Group();
  readonly eyes: Mesh[];
  private readonly body = unfold(BODY);
  private readonly tail = tube(TAIL, (ring) => (ring > TAIL - 5 ? TONE.cream : TONE.tan));
  private readonly tongue = tube(TONGUE, () => TONE.red);
  private readonly parts: Facets[] = [];
  private readonly eyeball = new SphereGeometry(EYE.radius, 40, 28);
  private readonly jaw = new Group();
  private readonly raised = new Group();
  private readonly folded: Facets;
  private readonly foldedGroup = new Group();

  constructor(private readonly add: (parent: Group, geometry: BufferGeometry, eye: boolean) => Mesh) {
    this.add(this.root, this.body.geometry, false);
    this.add(this.root, this.tail.geometry, false);
    this.root.add(this.head);
    this.head.scale.setScalar(HEAD_SIZE);
    this.head.rotation.order = 'YXZ';

    const skull = unfold(HEAD);
    const chin = unfold(JAW);
    const nose = paint(new IcosahedronGeometry(1, 1).scale(0.082, 0.058, 0.055).translate(0, 0.118, 0.70), TONE.ink);
    const mouth = paint(new SphereGeometry(1, 7, 5).scale(0.10, 0.045, 0.19).translate(0, -0.05, 0.42), TONE.ink);
    const upright = ear(0.44);
    this.folded = ear(0.52);
    this.parts.push(skull, chin, nose, mouth, this.tongue, upright, this.folded);

    this.add(this.head, skull.geometry, false);
    this.add(this.head, nose.geometry, false);
    this.add(this.head, mouth.geometry, false);
    this.jaw.position.set(0, -0.02, 0.17);
    this.add(this.jaw, chin.geometry, false).position.set(0, 0.02, -0.17);
    this.add(this.jaw, this.tongue.geometry, false);
    this.raised.position.set(-0.205, 0.375, 0.02);
    this.raised.scale.x = -1;
    this.add(this.raised, upright.geometry, false);
    this.foldedGroup.position.set(0.205, 0.375, 0.02);
    this.add(this.foldedGroup, this.folded.geometry, false);
    this.head.add(this.jaw, this.raised, this.foldedGroup);
    this.eyes = [-1, 1].map((side) => {
      const eye = this.add(this.head, this.eyeball, true);
      eye.position.set(side * EYE.x, EYE.y, EYE.z);
      eye.rotation.y = side * 0.2;
      eye.scale.x = side; // so that both have their outer corner at +x
      return eye;
    });
  }

  private readonly neckTurn = new Matrix4();
  private readonly leanTurn = new Matrix4();
  private readonly pawTurn = new Matrix4();
  private readonly aside = new Vector3();
  private readonly angles = new Euler(0, 0, 0, 'YXZ');
  private pose: Pose = REST;

  /** The soft part: chest, neck and paw follow the pose, everything keeps its feet on the floor. */
  private readonly shape = (corner: Vector3) => {
    const { aside, pose } = this;
    const { x, y, z } = corner;
    if (pose.paw > 0 && x > 0 && z > -0.02 && x < 0.33 && y < 0.95) {
      const weight = smooth(0.92, 0.6, y) * smooth(0.0, 0.1, x);
      corner.lerp(aside.copy(corner).sub(ELBOW).applyMatrix4(this.pawTurn).add(ELBOW), weight);
    }
    const chest = Math.exp(-((x * x) / 0.12 + (y - 0.92) ** 2 / 0.16 + (z - 0.02) ** 2 / 0.2));
    corner.x *= 1 + 0.045 * pose.breath * chest;
    corner.z += 0.032 * pose.breath * chest;
    const neck = smooth(1.12, 1.62, y);
    if (neck > 0) corner.lerp(aside.copy(corner).sub(NECK).applyMatrix4(this.neckTurn).add(NECK), neck);
    const upper = smooth(0.3, 1.1, y);
    if (upper > 0) corner.lerp(aside.copy(corner).sub(HIPS).applyMatrix4(this.leanTurn).add(HIPS), upper);
    corner.y *= 1 + pose.stretch;
    const wide = 1 - pose.stretch * 0.55;
    corner.x *= wide;
    corner.z *= wide;
  };

  apply(pose: Pose) {
    this.pose = pose;
    this.root.position.y = pose.hop;
    this.root.rotation.y = pose.turn;
    this.neckTurn.makeRotationFromEuler(this.angles.set(pose.pitch * 0.45, pose.yaw * 0.45, pose.roll * 0.35));
    this.leanTurn.makeRotationX(pose.lean);
    this.pawTurn.makeRotationX(-1.15 * pose.paw);
    this.body.bend(this.shape);

    this.shape(this.head.position.copy(TOP));
    this.head.rotation.set(pose.pitch + pose.lean * 0.4, pose.yaw, pose.roll);
    this.jaw.rotation.x = pose.jaw * 0.55;

    this.lick(pose.tongue);

    this.raised.rotation.set(-0.12 + pose.ears * 0.5, 0.25, -0.20 - pose.twitch * 0.35 - Math.abs(pose.ears) * 0.25);
    this.foldedGroup.rotation.set(-0.05 + pose.ears * 0.25, 0.35, -0.34);
    this.fold = 2.35 - pose.ears * 0.9 - pose.twitch * 0.3;
    this.folded.bend(this.flop);

    this.curl(pose);
  }

  private fold = 0;
  private readonly flop = (corner: Vector3) => {
    const above = corner.y - 0.195;
    if (above > 0.05) corner.set(corner.x + 0.03, 0.195 + above * Math.cos(this.fold), above * Math.sin(this.fold) + 0.02);
  };

  /** Height, depth, slant and half width of each ring of the tongue. */
  private readonly lap = new Float32Array(TONGUE * 4);

  /** Lies on the lower jaw and hangs over its edge. */
  private lick(out: number) {
    const { lap } = this;
    const step = 0.024 + 0.040 * out;
    let y = -0.012;
    let z = 0.08;
    let bend = 0;
    for (let ring = 0; ring < TONGUE; ring++) {
      const t = ring / (TONGUE - 1);
      lap[ring * 4] = y;
      lap[ring * 4 + 1] = z;
      lap[ring * 4 + 2] = bend;
      lap[ring * 4 + 3] = 0.060 * (1 - 0.25 * t) * (ring === TONGUE - 1 ? 0.7 : 1);
      bend = 1.45 * out * smooth(0.34, 0.8, t);
      y -= Math.sin(bend) * step;
      z += Math.cos(bend) * step;
    }
    this.tongue.bend(this.licked);
  }

  private readonly licked = (corner: Vector3, i: number) => {
    const { lap } = this;
    const end = i === TONGUE * SIDES;
    const ring = Math.min(TONGUE - 1, Math.floor(i / SIDES)) * 4;
    const angle = ((i % SIDES) / SIDES) * Math.PI * 2;
    const thick = end ? 0 : Math.sin(angle) * 0.014;
    const on = end ? 0.014 : 0;
    const sin = Math.sin(lap[ring + 2]);
    const cos = Math.cos(lap[ring + 2]);
    corner.set(end ? 0 : Math.cos(angle) * lap[ring + 3], lap[ring] + thick * cos - on * sin, lap[ring + 1] + thick * sin + on * cos);
  };

  private readonly along = new Vector3();
  private readonly across = new Vector3();
  private readonly above = new Vector3();
  private readonly spine = new Vector3();
  private readonly rings = Array.from({ length: TAIL * SIDES + 1 }, () => new Vector3());
  private readonly curled = (corner: Vector3, i: number) => void corner.copy(this.rings[i]);

  /** Out from under him, along the floor to his right, and up into a curl. */
  private curl({ wag, lift }: Pose) {
    const { along, across, above, spine, rings } = this;
    spine.set(-0.06, 0.15, -0.66);
    let heading = -2.35;
    let rise = 0;
    for (let ring = 0; ring < TAIL; ring++) {
      const t = ring / (TAIL - 1);
      const radius = (0.098 - 0.052 * t) * (ring === TAIL - 1 ? 0.7 : 1);
      along.set(Math.sin(heading) * Math.cos(rise), Math.sin(rise), Math.cos(heading) * Math.cos(rise));
      across.set(Math.cos(heading), 0, -Math.sin(heading));
      above.crossVectors(along, across);
      for (let side = 0; side < SIDES; side++) {
        const angle = (side / SIDES) * Math.PI * 2;
        rings[ring * SIDES + side].copy(spine).addScaledVector(across, Math.cos(angle) * radius).addScaledVector(above, Math.sin(angle) * radius);
      }
      if (ring === TAIL - 1) rings[TAIL * SIDES].copy(spine).addScaledVector(along, 0.07);
      spine.addScaledVector(along, 0.128);
      spine.y = Math.max(spine.y, radius * 0.95);
      heading += 0.19 + wag * 0.13;
      rise += ring < 2 ? -0.12 : ring < 6 ? 0.06 + lift * 0.12 : 0.44 + lift * 0.1;
      if (ring === 2) rise = lift * 0.18;
    }
    this.tail.bend(this.curled);
  }

  /** Where the middle of an eye is in the world. */
  eye(side: 0 | 1, into: Vector3) {
    return this.eyes[side].getWorldPosition(into);
  }

  dispose() {
    for (const { geometry } of [this.body, this.tail, ...this.parts]) geometry.dispose();
    this.eyeball.dispose();
  }
}
