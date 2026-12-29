import { Group, Mesh, Quaternion, Vector3, type BufferGeometry, type Material } from 'three';
import { Kit } from './kit';
import { blend, blob, limb, rough, type Sdf, type V3 } from './sdf';

/** People: a torso and a head, with arms and legs that reach for a point. */

export const SKIN: V3 = [0.62, 0.36, 0.22];
const HAIR: V3 = [0.1, 0.075, 0.06];

const DOWN = new Vector3(0, -1, 0);
const along = new Vector3();
const side = new Vector3();
const joint = new Vector3();
const turn = new Quaternion();

/** Two bones from `from` to `to`; the elbow or knee points towards `pole` (a direction). */
export function reach(upper: Mesh, lower: Mesh, a: number, b: number, from: Vector3, to: Vector3, pole: Vector3) {
  along.copy(to).sub(from);
  const distance = Math.min(Math.max(along.length(), 0.02), (a + b) * 0.998);
  along.normalize();
  const cos = Math.min(1, Math.max(-1, (a * a + distance * distance - b * b) / (2 * a * distance)));
  side.copy(pole).addScaledVector(along, -pole.dot(along)).normalize();
  joint.copy(along).multiplyScalar(cos).addScaledVector(side, Math.sqrt(1 - cos * cos));
  upper.position.copy(from);
  upper.quaternion.copy(turn.setFromUnitVectors(DOWN, joint));
  lower.position.copy(from).addScaledVector(joint, a);
  along.multiplyScalar(distance).add(from).sub(lower.position).normalize();
  lower.quaternion.copy(turn.setFromUnitVectors(DOWN, along));
}

export interface Clothes {
  skin: V3;
  /** Null for a bare chest and arms. */
  shirt: V3 | null;
  shorts: V3;
  belly: number;
  broad: number;
  born: number;
}

export const ARM = [0.27, 0.25] as const;
const LEG = [0.4, 0.41] as const;
const SHOULDER = { x: 0.178, y: 0.46 };

export function buildUpperArm({ skin, shirt, broad, born }: Clothes): BufferGeometry {
  const kit = new Kit();
  const r = 0.045 * broad;
  kit.sculpt(blend(0.03, limb([0, 0, 0], [0, -ARM[0], 0], r, r * 0.88), blob([0, -0.12, -0.008], [r * 1.12, 0.09, r * 1.15])), [-0.09, -0.34, -0.09], [0.09, 0.08, 0.09], 0.017, skin, { rim: 1, born });
  if (shirt) kit.sculpt(rough(limb([0, 0.01, 0], [0, -0.145, 0], r * 1.45, r * 1.5), 0.003, 40), [-0.1, -0.24, -0.1], [0.1, 0.1, 0.1], 0.018, shirt, { rim: 1.1, born });
  return kit.build();
}

export function buildForearm({ skin, broad, born }: Clothes, hand = true): BufferGeometry {
  const r = 0.041 * broad;
  const parts: Sdf[] = [limb([0, 0, 0], [0, -ARM[1], 0], r, r * 0.68), blob([0, -0.07, 0.004], [r * 1.1, 0.075, r * 1.08])];
  if (hand) parts.push(blob([0, -ARM[1] - 0.035, 0], [0.034, 0.045, 0.036]));
  return new Kit().sculpt(blend(0.025, ...parts), [-0.08, -0.36, -0.08], [0.08, 0.07, 0.08], 0.0155, skin, { rim: 1, born }).build();
}

function buildThigh({ skin, shorts, broad, born }: Clothes): BufferGeometry {
  const kit = new Kit();
  const r = 0.078 * (0.5 + broad * 0.5);
  kit.sculpt(limb([0, 0, 0], [0, -LEG[0], 0], r, r * 0.7), [-0.11, -0.48, -0.11], [0.11, 0.11, 0.11], 0.021, skin, { rim: 1, born });
  kit.sculpt(rough(limb([0, 0.02, 0], [0, -0.27, 0], r * 1.18, r * 1.2), 0.004, 34), [-0.13, -0.4, -0.13], [0.13, 0.14, 0.13], 0.021, shorts, { rim: 1.1, born });
  return kit.build();
}

function buildShin({ skin, born }: Clothes): BufferGeometry {
  const kit = new Kit();
  kit.sculpt(
    blend(0.03, limb([0, 0, 0], [0, -LEG[1], 0], 0.052, 0.034), blob([0, -0.13, 0.018], [0.048, 0.11, 0.048]), limb([0, -LEG[1], 0.01], [0, -LEG[1] - 0.025, -0.14], 0.036, 0.028)),
    [-0.08, -0.49, -0.21], [0.08, 0.08, 0.09], 0.0185, skin, { rim: 1, born }
  );
  return kit.build();
}

function buildTorso({ skin, shirt, shorts, belly, broad, born }: Clothes): BufferGeometry {
  const kit = new Kit();
  const upper: Sdf[] = [
    blob([0, 0.17, -belly * 0.035], [0.135 + belly * 0.02, 0.17, 0.095 + belly * 0.045]),
    blob([0, 0.36, -0.004], [0.155 * broad, 0.155, 0.108]),
    limb([-0.14 * broad, 0.45, 0], [0.14 * broad, 0.45, 0], 0.056),
    limb([0, 0.53, 0.01], [-0.1 * broad, 0.475, 0], 0.045, 0.05),
    limb([0, 0.53, 0.01], [0.1 * broad, 0.475, 0], 0.045, 0.05),
  ];
  if (!shirt) for (const s of [-1, 1]) upper.push(blob([s * 0.075, 0.385, -0.075], [0.075, 0.055, 0.045]));
  const cloth = blend(0.045, ...upper);
  kit.sculpt(shirt ? rough(cloth, 0.0035, 36) : cloth, [-0.3, -0.02, -0.21], [0.3, 0.6, 0.18], 0.0185, shirt ?? skin, { rim: 1.1, born });
  kit.sculpt(blob([0, -0.005, 0], [0.158, 0.115, 0.118]), [-0.19, -0.14, -0.15], [0.19, 0.13, 0.15], 0.021, shorts, { rim: 1, born });
  return kit.build();
}

/** Short hair, clean sides, ears. Turns around the base of the neck at the origin and looks along -z. */
export function buildHead(born = 0): BufferGeometry {
  const kit = new Kit();
  const face = blend(
    0.03,
    blob([0, 0.128, -0.002], [0.076, 0.094, 0.09]),
    blob([0, 0.078, -0.046], [0.056, 0.052, 0.054]),
    limb([0, 0.115, -0.09], [0, 0.096, -0.104], 0.012, 0.016),
    limb([0, -0.09, 0.035], [0, 0.05, 0.008], 0.062, 0.057),
    blob([-0.08, 0.112, 0.012], [0.011, 0.027, 0.019], 0.15),
    blob([0.08, 0.112, 0.012], [0.011, 0.027, 0.019], -0.15)
  );
  kit.sculpt(face, [-0.105, -0.12, -0.14], [0.105, 0.24, 0.11], 0.0105, SKIN, { rim: 1.1, born });
  const cap = blend(0.02, blob([0, 0.155, 0.008], [0.083, 0.078, 0.095]), blob([0, 0.2, -0.05], [0.058, 0.03, 0.045]), blob([0, 0.1, 0.05], [0.064, 0.06, 0.047]));
  const hair: Sdf = (x, y, z) => {
    // The hairline runs from the brow, over the ears, down to the nape.
    const line = 0.152 - (z + 0.07) * 0.78 - y;
    return Math.max(cap(x, y, z), line);
  };
  kit.sculpt(rough(hair, 0.0038, 95), [-0.11, 0.03, -0.13], [0.11, 0.26, 0.13], 0.0095, HAIR, { rim: 1.3, born });
  return kit.build();
}

export interface Pose {
  hip: Vector3;
  /** Forward lean and twist of the upper body, radians. */
  lean: number;
  twist: number;
  hands: [Vector3, Vector3];
  feet: [Vector3, Vector3];
  elbows: [Vector3, Vector3];
  knees: [Vector3, Vector3];
}

/** Left is -x and index 0. Faces -z, feet on y = 0. */
export class Figure {
  readonly root = new Group();
  readonly head: Mesh;
  private readonly torso: Mesh;
  private readonly arms: [Mesh, Mesh][];
  private readonly legs: [Mesh, Mesh][];
  private readonly shoulder: number;
  private readonly at = new Vector3();

  constructor(clothes: Clothes, material: Material, head: BufferGeometry) {
    const mesh = (geometry: BufferGeometry) => new Mesh(geometry, material);
    this.shoulder = SHOULDER.x * clothes.broad;
    this.torso = mesh(buildTorso(clothes));
    this.head = mesh(head);
    this.head.position.set(0, 0.56, 0.005);
    this.torso.add(this.head);
    const [upper, fore, thigh, shin] = [buildUpperArm(clothes), buildForearm(clothes), buildThigh(clothes), buildShin(clothes)];
    this.arms = [0, 1].map(() => [mesh(upper), mesh(fore)] as [Mesh, Mesh]);
    this.legs = [0, 1].map(() => [mesh(thigh), mesh(shin)] as [Mesh, Mesh]);
    this.root.add(this.torso, ...this.arms.flat(), ...this.legs.flat());
  }

  pose({ hip, lean, twist, hands, feet, elbows, knees }: Pose) {
    this.torso.position.copy(hip);
    this.torso.rotation.set(-lean, twist, 0, 'YXZ');
    this.torso.updateMatrix();
    for (const i of [0, 1]) {
      const s = i ? 1 : -1;
      this.at.set(s * this.shoulder, SHOULDER.y, 0).applyMatrix4(this.torso.matrix);
      reach(...this.arms[i], ARM[0], ARM[1], this.at, hands[i], elbows[i]);
      this.at.set(s * 0.088, -0.03, 0).applyMatrix4(this.torso.matrix);
      reach(...this.legs[i], LEG[0], LEG[1], this.at, feet[i], knees[i]);
    }
  }
}
