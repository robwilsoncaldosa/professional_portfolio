import { Vector2, Vector3, Vector4 } from 'three';
import { mix, span } from './math';
import { createQuad } from './panel-pass';
import { createPose } from './stance';

export const UP = new Vector3(0, 1, 0);
/** Twenty to eleven, for as long as he dreams. */
export const HANDS = { hour: ((10 + 40 / 60) / 12) * Math.PI * 2, minute: (40 / 60) * Math.PI * 2 } as const;

/** One picture: a body, a camera, a light and a pen, ready to be lent to the shaders. */
export function createView() {
  const pose = createPose();
  const parts = {
    quad: createQuad(),
    build: new Vector4(),
    /** Height, half its width, 1 on posts or 2 in a doorway, 1 when the bed is there */
    bar: new Vector4(),
    at: new Vector3(),
    x: new Vector3(),
    y: new Vector3(),
    z: new Vector3(),
    lens: new Vector4(),
    light: new Vector3(),
    pen: new Vector4(),
    panel: new Vector4(),
    sun: new Vector4(0, 0, 0, 0),
    town: new Vector4(0, -1, 0, 0),
    face: new Vector2(),
    /** The page floods over the dark, the bar is still steel, the street is drawn, red sky */
    dawn: new Vector4(1, 0, 1, 0),
    puff: new Vector4(0, 0, 0, 0),
    clock: new Vector4(),
    hands: new Vector3(HANDS.hour, HANDS.minute, 0),
    /** Where his own space lies in the room: x, z, sine and cosine of his heading */
    room: new Vector4(0, 0, 0, 1),
    /** Middle of the bed in the room, and its turn */
    bed: new Vector4(0, 0, 1, 0),
    /** The lamp behind the doorway, in his space */
    door: new Vector3(),
    shade: Array.from({ length: 7 }, () => new Vector2()),
    /** Lamp, doorway, and the two dots that stay */
    glow: new Vector3(1, 1, 0),
    eyes: new Vector4(),
  };
  const { at, x, y, z, lens } = parts;
  const probe = new Vector3();
  const spot = new Vector2();

  return {
    pose,
    ...parts,
    uniforms: {
      uHip: pose.hip, uTorsoUp: pose.torsoUp, uTorsoFront: pose.torsoFront, uTorsoSide: pose.torsoSide,
      uShoulder: pose.shoulder, uUpper: pose.upper, uUpperFront: pose.upperFront, uElbow: pose.elbow, uFore: pose.fore, uForeFront: pose.foreFront,
      uHand: pose.hand, uHandDir: pose.handDir, uHandBack: pose.handBack,
      uHipJoint: pose.hipJoint, uThigh: pose.thigh, uThighFront: pose.thighFront, uKnee: pose.knee, uShank: pose.shank, uShankFront: pose.shankFront,
      uAnkle: pose.ankle, uToe: pose.toe, uSole: pose.sole,
      uBoundAt: pose.boundAt, uBoundHalf: pose.boundHalf, uHead: pose.head, uHeadUp: pose.headUp, uHeadFront: pose.headFront,
      uBuild: parts.build, uBar: parts.bar, uRoom: parts.room, uBed: parts.bed, uDoor: parts.door,
      uCam: at, uCamX: x, uCamY: y, uCamZ: z, uLens: lens, uLight: parts.light, uQuad: parts.quad,
      uPen: parts.pen, uPanel: parts.panel, uSun: parts.sun, uTown: parts.town, uFace: parts.face, uDawn: parts.dawn, uPuff: parts.puff,
      uClock: parts.clock, uHands: parts.hands, uShade: parts.shade, uGlow: parts.glow, uEyes: parts.eyes,
    },

    /** Where a point in his space lands on the page. Reuse of the result is on the caller. */
    project(px: number, py: number, pz: number) {
      probe.set(px, py, pz).sub(at);
      const depth = probe.dot(z);
      return spot.set(((probe.dot(x) / depth) * lens.x + lens.z) * 0.5, ((probe.dot(y) / depth) * lens.x + lens.w) * 0.5);
    },

    /** A smaller man gets a finer pen. `bold` 1 presses harder. */
    ink(distance: number, page: Vector2, strain: number, time: number, bold: number) {
      const metresPerPixel = (2 * distance) / (page.y * lens.x);
      const cssPixel = page.y / (page.x < page.y ? 844 : 900);
      const outline = Math.min(2.2, Math.max(0.85, 0.0078 / (metresPerPixel * cssPixel)));
      const jitter = time === 0 ? 0 : (Math.floor(time * 9) % 64) * 0.137;
      parts.pen.set(Math.max(mix(3.6, 5.2, span(outline, 1.2, 2.1)) * cssPixel, 4.6) * metresPerPixel, outline * cssPixel * (1 + 0.45 * bold * span(outline, 1.1, 1.6)), strain, jitter);
    },
  };
}

export type PageView = ReturnType<typeof createView>;
