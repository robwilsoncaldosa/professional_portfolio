import { Vector2, Vector3 } from 'three';
import { MEET } from '../../meet';
import { mix, smooth } from './math';
import { bake, blank, blend, either, flow, type Key } from './motion';
import { ROD, halfway, holding, lifting, ready, sinking, stand, stride, tired, toBar, toBed } from './moves';
import type { Moment } from './panel';
import { between, gripping, solve } from './stance';
import type { Hold } from './story';
import { HANDS, UP, createView } from './view';

/**
 * What was really going on. One room at night: the lamp, the bed, the doorway
 * with the empty bar. He sits as he is today, and his own shadow would rather
 * lie down again. Metres; the wall is z = 0, the bar hangs over the origin.
 */

/** The page has gone; for one beat there is only black. Then the doorway, then the lamp. */
export const AWAKE = 0.668;
const DOORWAY = 0.673;
const LAMP = 0.688;
/** He takes his time, and each of these begins before the one before it is over. */
const GETS_UP = [0.848, 0.921] as const;
const WALKS = [0.911, 0.958] as const;
const REACHES = [0.942, 0.985] as const;

const SITTING: readonly Key[] = [
  [0.712, tired],
  [0.742, sinking],
  [0.758, sinking],
  [0.78, toBed],
  [0.798, toBed],
  [0.824, toBar],
];

/** How far he is up from the bed, by himself or because someone holds on. */
export const upAt = (p: number, hold: Hold) => either(smooth(p, ...GETS_UP), hold.rise);
const walkAt = (p: number) => smooth(p, ...WALKS);
export const holdsAt = (p: number) => p >= REACHES[1];
/** One breath in, and held. */
export const breathAt = (p: number) => smooth(p, 0.986, 0.998);
/** How hard the shadow pulls at him. */
export const pulledAt = (p: number, up: number) => smooth(p, 0.7, 0.742) * (1 - smooth(up, 0.5, 0.7));
/** His feet on the floor on the way to the bar: which step he is in, 0 before he goes. */
export const stepAt = (p: number) => Math.ceil(walkAt(p) * 2);

const slumped = (slump: number) => stand(14 + 6 * (1 - slump), slump);
const sits = bake(AWAKE, 0.86, flow(SITTING), 0.0035);
/** From the edge of the bed to his feet: weight forward, hands on the knees, then up. */
const rises = (slump: number) => bake(0, 1, flow([[0.1, ready], [0.52, halfway], [0.94, slumped(slump)]]), 0.02);
/** To the bar, and up to it. The hands go up while the last step is still under way. */
const goes = (slump: number, heels: number) =>
  bake(WALKS[0], 1, (p) => {
    const way = walkAt(p);
    const walking = between(slumped(slump * (1 - smooth(p, 0.93, 0.98))), stride(-Math.PI / 2 + way * Math.PI * 2, 0), smooth(way, 0, 0.18) * (1 - smooth(way, 0.82, 1)));
    const r = smooth(p, ...REACHES);
    const held = holding(breathAt(p), heels);
    return gripping(between(between(walking, lifting, r), between(lifting, held, r), r), smooth(r, 0.88, 1));
  }, 0.0012);

/** Someone holding on makes him stand up straighter. By himself he straightens on the way to the bar. */
const SLUMP = 0.85;
const [risesSlowly, risesStraight] = [rises(SLUMP), rises(0)];
const [goesSlowly, goesStraight, goesOnToes] = [goes(SLUMP, 0), goes(0, 0), goes(0, 1)];
const one = blank();
const other = blank();

function standsAt(out: number[], p: number, up: number, hold: Hold) {
  const straight = smooth(hold.rise, 0.4, 1);
  sits(p, out);
  if (up > 0) {
    risesSlowly(up, one);
    risesStraight(up, other);
    blend(one, one, other, straight);
    blend(out, out, one, smooth(up, 0, 0.42));
  }
  if (p <= WALKS[0]) return;
  goesSlowly(p, one);
  goesStraight(p, other);
  blend(one, one, other, straight);
  if (hold.grab > 0) {
    goesOnToes(p, other);
    blend(one, one, other, smooth(hold.grab, 0, 1));
  }
  blend(out, out, one, smooth(p, WALKS[0], GETS_UP[1] + 0.002));
}

/** Where he sits and where he ends up, and the lamp on the floor in front of the bed. */
const SEAT = { x: -0.85, z: 0.74 } as const;
const BAR = { x: 0, z: 0.14 } as const;
const LAMP_AT = { x: -0.7, y: 0.15, z: 1.95 } as const;
const HALL = new Vector3(0.12, 1.75, -1.5);
const BED = { x: SEAT.x - 0.24 - 0.95, z: 0.63 } as const;

const point = new Vector3();
const spot = new Vector2();
const tip = new Vector2();

export function createTruth() {
  const view = createView();
  const { pose, quad, build, bar, at, x, y, z, lens, light, panel, town, face, clock, hands, room, bed, door, shade, glow, eyes, project } = view;
  bar.set(ROD, 0.42, 2, 1);
  bed.set(BED.x, BED.z, 1, 0);
  const [head, shoulder, hip, knee, elbow, near, far] = shade;
  const camera = new Vector3();
  const stance = blank();

  /** From the room into his own space, as a point or (`w` 0) as a direction. */
  const inside = (v: Vector3, w = 1) => {
    const px = v.x - room.x * w;
    const pz = v.z - room.y * w;
    return v.set(px * room.w - pz * room.z, v.y, px * room.z + pz * room.w);
  };
  const outside = (v: Vector3) => point.set(v.x * room.w + v.z * room.z + room.x, v.y, -v.x * room.z + v.z * room.w + room.y);
  /** The shadow a joint throws on the wall. */
  const thrown = (v: Vector3, out: Vector2) => {
    outside(v);
    const far_ = LAMP_AT.z / Math.max(0.2, LAMP_AT.z - point.z);
    return out.set(LAMP_AT.x + (point.x - LAMP_AT.x) * far_, LAMP_AT.y + (point.y - LAMP_AT.y) * far_);
  };
  /** The place on the wall right behind a joint, as we see it. */
  const behind = (v: Vector3, out: Vector2) => {
    outside(v);
    const far_ = camera.z / (camera.z - point.z);
    return out.set(camera.x + (point.x - camera.x) * far_, camera.y + (point.y - camera.y) * far_);
  };

  return {
    pose,
    uniforms: view.uniforms,
    visible: false,
    full: true,

    update({ frame, p, page, hold, time }: Moment) {
      const { aspect, leave } = frame;
      const tall = aspect < 1;
      this.visible = p >= AWAKE;
      if (!this.visible) return;
      const px = aspect / 2 + 0.01;
      quad[0].set(-px, 0.51);
      quad[1].set(px, 0.51);
      quad[2].set(px, -0.51);
      quad[3].set(-px, -0.51);

      // Him, on his way from the bed to the bar.
      const up = upAt(p, hold);
      const way = walkAt(p);
      const heading = (mix(mix(72, 124, smooth(up, 0.35, 1)), 180, smooth(way, 0.45, 1)) * Math.PI) / 180;
      room.set(mix(SEAT.x, BAR.x, way), mix(SEAT.z, BAR.z, way), Math.sin(heading), Math.cos(heading));
      standsAt(stance, p, up, hold);
      solve(pose, stance, 0);
      const pull = pulledAt(p, up);
      const tug = pull * Math.max(0, Math.sin(time * 1.9)) ** 3;
      const breathing = Math.sin(time * 1.3) * 0.003 * (1 - breathAt(p));
      for (let i = 0; i < 3; i++) {
        const joint = i < 2 ? pose.shoulder[i] : pose.head;
        joint.y += breathing - tug * 0.004;
        joint.z -= tug * 0.012;
      }
      build.set(0, smooth(pose.fist, 0.3, 0.95), 0.042 * Math.max(0, (pose.upper[0].y + pose.upper[1].y) / 2), pose.curl);
      face.set(smooth(pose.strain, 0.25, 0.9) * 0.6, 0);

      // The camera looks straight at the wall; the lens is shifted instead, so the doorway stays upright.
      const closer = smooth(p, 0.9, 0.988);
      const scale = tall ? mix(aspect / 2.62, aspect / 1.75, closer) : mix(0.284, 0.352, closer);
      const middle = tall ? mix(-0.86, -0.06, closer) : 0;
      const across = tall ? 0 : aspect * mix(0.2, 0.13, closer);
      const depth = 5.8;
      camera.set(middle - 0.45 * (1 - closer) + frame.pointer.x * 0.22, 1.32 + frame.pointer.y * 0.1, depth + 0.4);
      const eye = mix(0.98, 1.16, closer);
      lens.set(2 * scale * depth, aspect, 2 * across - 2 * scale * (middle - camera.x), (tall ? mix(-0.02, 0.06, closer) : mix(0.09, 0.12, closer)) - 2 * scale * (eye - camera.y));
      at.copy(camera);
      inside(at);
      inside(x.set(1, 0, 0), 0);
      y.copy(UP);
      inside(z.set(0, 0, -1), 0);
      inside(light.set(0.6 + frame.pointer.x * 0.3, 0.5 + frame.pointer.y * 0.2, 0.62), 0).normalize();
      inside(door.copy(HALL));

      view.ink(depth, page, pose.strain * 0.5, time, 0.1);
      panel.set(1, 0, 0, time);
      town.set(0, -1, tall ? 0.2 : -0.12 * aspect, tall ? -0.295 : -0.262);
      hands.set(HANDS.hour, HANDS.minute + Math.floor(time / 60) * 0.105, Math.floor(time) * 0.10472);
      clock.set(tall ? 0 : 0.98, tall ? 2.34 : 1.72, 0.13, 0);

      // His shadow: at first it does what shadows do. Then it leans back to the bed, with both hands on him.
      thrown(pose.head, head);
      thrown(pose.hip, hip);
      thrown(pose.knee[1], knee);
      thrown(point.addVectors(pose.shoulder[0], pose.shoulder[1]).multiplyScalar(0.5), shoulder);
      thrown(pose.elbow[1], elbow);
      thrown(pose.hand[1], near);
      far.copy(near);
      const own = smooth(p, 0.7, 0.742);
      if (own > 0) {
        const lost = smooth(up, 0.5, 0.86);
        const lean = ((36 + 7 * tug + 16 * smooth(up, 0, 0.5) + 58 * lost) * Math.PI) / 180;
        const fall = 0.75 * lost;
        const hx = mix(hip.x, -1.72, own);
        const hy = mix(hip.y, 0.66 - fall, own);
        const reachBack = (length: number, out: Vector2) => out.lerp(spot.set(hx - Math.sin(lean) * length, hy + Math.cos(lean) * length), own);
        reachBack(0.68, shoulder);
        reachBack(0.92, head);
        hip.set(hx, hy);
        knee.lerp(spot.set(hx + 0.42, hy + 0.2), own);
        // It holds on to his collar and his sleeve until he is up.
        behind(pose.shoulder[1], tip).lerp(spot.set(shoulder.x + 0.42, shoulder.y + 0.42), lost);
        near.lerp(tip, own);
        behind(pose.elbow[1], tip).lerp(spot.set(shoulder.x + 0.52, shoulder.y + 0.16), lost);
        far.lerp(tip, own);
        elbow.lerp(spot.set((shoulder.x + near.x) / 2, (shoulder.y + near.y) / 2 + 0.05 * (1 - tug)), own);
      }

      // Lights. At the end: the lamp, the doorway, and what is left of his two fists.
      const doorway = smooth(p, DOORWAY, DOORWAY + 0.002) * (1 - smooth(leave, 0.24, 0.27));
      glow.set(smooth(p, LAMP, LAMP + 0.002) * (1 - smooth(leave, 0.1, 0.13)), doorway, smooth(leave, 0.24, 0.27));
      if (leave > 0) {
        const go = smooth(leave, 0.34, 0.78);
        const [a, b] = pose.hand;
        const first = project(a.x, a.y, a.z);
        eyes.x = mix(first.x, -MEET.eyes.gap * 0.5, go);
        eyes.y = mix(first.y, 0, go);
        const second = project(b.x, b.y, b.z);
        eyes.z = mix(second.x, MEET.eyes.gap * 0.5, go);
        eyes.w = mix(second.y, 0, go);
        glow.z *= mix(0.03 * scale, MEET.eyes.radius * 0.5, smooth(leave, 0.27, 0.6));
      }
    },
  };
}
