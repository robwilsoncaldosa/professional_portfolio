import { Vector3 } from 'three';

/**
 * The lifter is bilaterally symmetric, so only the x >= 0 half is posed and
 * the shader folds space across the spine. Metres, y up, facing +z.
 */
export const PLATE_RADIUS = 0.31;
const TORSO = 0.52;
const SHOULDER_X = 0.242;
const GRIP_X = 0.36;
const ARM = 0.655;
const UPPER_ARM = 0.315;
const THIGH = 0.445;
const SHANK = 0.425;
const BAR_Z = 0.062;
/** Hand travel from the floor to lockout. */
const TRAVEL = 0.515;

export interface Pose {
  hip: Vector3;
  torsoUp: Vector3;
  torsoFront: Vector3;
  shoulder: Vector3;
  armDown: Vector3;
  armFront: Vector3;
  elbow: Vector3;
  hipJoint: Vector3;
  thighDown: Vector3;
  thighFront: Vector3;
  knee: Vector3;
  shankDown: Vector3;
  shankFront: Vector3;
  ankle: Vector3;
  head: Vector3;
  headUp: Vector3;
  headFront: Vector3;
  /** Bar centre: x = grip half width, y = height at the hands, z. */
  grip: Vector3;
}

export const createPose = (): Pose => ({
  hip: new Vector3(),
  torsoUp: new Vector3(),
  torsoFront: new Vector3(),
  shoulder: new Vector3(),
  armDown: new Vector3(),
  armFront: new Vector3(),
  elbow: new Vector3(),
  hipJoint: new Vector3(),
  thighDown: new Vector3(),
  thighFront: new Vector3(),
  knee: new Vector3(),
  shankDown: new Vector3(),
  shankFront: new Vector3(),
  ankle: new Vector3(),
  head: new Vector3(),
  headUp: new Vector3(),
  headFront: new Vector3(),
  grip: new Vector3(),
});

/** Catmull-Rom through evenly weighted keys; x values must ascend. */
function keyed(keys: readonly (readonly [number, number])[], x: number) {
  const last = keys.length - 1;
  if (x <= keys[0][0]) return keys[0][1];
  if (x >= keys[last][0]) return keys[last][1];
  let i = 0;
  while (x > keys[i + 1][0]) i++;
  const [x0, y0] = keys[i];
  const [x1, y1] = keys[i + 1];
  const slope = (a: number, b: number) => (keys[b][1] - keys[a][1]) / (keys[b][0] - keys[a][0]);
  const m0 = i === 0 ? slope(0, 1) : slope(i - 1, i + 1);
  const m1 = i + 1 === last ? slope(last - 1, last) : slope(i, i + 2);
  const w = x1 - x0;
  const t = (x - x0) / w;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * w * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * w * m1;
}

/** Back angle from horizontal: constant while the knees open, then the hips drive through. */
const BACK_ANGLE = [[0, 33], [0.35, 41], [0.7, 64], [1, 94]] as const;
/** Shoulder in front of (+) or behind (-) the bar. */
const SHOULDER_LEAD = [[0, 0.045], [0.35, 0.035], [0.7, -0.015], [1, -0.125]] as const;
const HEAD_PITCH = [[0, -17], [0.5, -15], [1, -15]] as const;

const pole = new Vector3();
const side = new Vector3();
const chain = new Vector3();

/**
 * Everything follows from the bar: the arms are ropes, so the shoulder is
 * one arm length above the hands; the back angle gives the hip; the knee is
 * two-bone IK. That is what keeps hips and shoulders rising together.
 * @param rise 0 at the floor, 1 at lockout
 * @param slack how far the hands have already risen while the bar only bends
 */
export function solvePose(pose: Pose, rise: number, slack: number, breath: number) {
  const angle = (keyed(BACK_ANGLE, rise) * Math.PI) / 180;
  const lead = keyed(SHOULDER_LEAD, rise);
  const reach = Math.sqrt(ARM * ARM - (GRIP_X - SHOULDER_X) ** 2 - lead * lead);

  pose.grip.set(GRIP_X, PLATE_RADIUS + rise * TRAVEL + slack, BAR_Z + 0.082 * rise * rise * (3 - 2 * rise));
  pose.shoulder.set(SHOULDER_X, pose.grip.y + reach + breath, pose.grip.z + lead);
  pose.torsoUp.set(0, Math.sin(angle), Math.cos(angle));
  pose.torsoFront.set(0, -Math.cos(angle), Math.sin(angle));
  pose.hip.set(0, pose.shoulder.y, pose.shoulder.z).addScaledVector(pose.torsoUp, -TORSO);

  pose.armDown.subVectors(pose.grip, pose.shoulder).normalize();
  pose.armFront.set(0, 0, 1).addScaledVector(pose.armDown, -pose.armDown.z).normalize();
  pose.elbow.copy(pose.shoulder).addScaledVector(pose.armDown, UPPER_ARM);

  pose.ankle.set(0.135, 0.09, -0.07);
  pose.hipJoint.copy(pose.hip);
  pose.hipJoint.x = 0.1;
  chain.subVectors(pose.hipJoint, pose.ankle);
  const span = Math.min(chain.length(), (THIGH + SHANK) * 0.9995);
  chain.normalize();
  pole.set(0.26, 0, 1).addScaledVector(chain, -(chain.x * 0.26 + chain.z)).normalize();
  const along = (span * span + SHANK * SHANK - THIGH * THIGH) / (2 * span);
  const out = Math.sqrt(Math.max(0, SHANK * SHANK - along * along));
  pose.knee.copy(pose.ankle).addScaledVector(chain, along).addScaledVector(pole, out);

  pose.thighDown.subVectors(pose.knee, pose.hipJoint).normalize();
  pose.shankDown.subVectors(pose.ankle, pose.knee).normalize();
  side.crossVectors(pole, chain).normalize();
  pose.thighFront.crossVectors(side, pose.thighDown).normalize();
  if (pose.thighFront.dot(pole) < 0) pose.thighFront.negate();
  pose.shankFront.crossVectors(side, pose.shankDown).normalize();
  if (pose.shankFront.dot(pole) < 0) pose.shankFront.negate();

  // The neck continues the spine but the head lags behind it, eyes forward.
  const pitch = (keyed(HEAD_PITCH, rise) * Math.PI) / 180;
  pose.headUp.set(0, Math.cos(pitch), -Math.sin(pitch));
  pose.headFront.set(0, Math.sin(pitch), Math.cos(pitch));
  pose.head
    .copy(pose.hip)
    .addScaledVector(pose.torsoUp, 0.65)
    .addScaledVector(pose.torsoFront, 0.012)
    .addScaledVector(pose.headUp, 0.108)
    .addScaledVector(pose.headFront, 0.02);
}
