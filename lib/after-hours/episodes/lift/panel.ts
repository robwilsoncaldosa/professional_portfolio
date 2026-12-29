import { Vector2, Vector3, Vector4 } from 'three';
import type { Frame } from '../../types';
import { mix, smooth, span } from './math';
import { createQuad } from './panel-pass';
import { growPanel, placePanel, type Sheet } from './page';
import { createPose, solve } from './stance';
import { CLEARED, fitnessAt, landedAt, type Hold, type Shot } from './story';

const UP = new Vector3(0, 1, 0);

export interface Moment {
  frame: Frame;
  /** Page size in drawing-buffer pixels. */
  page: Vector2;
  sheet: Sheet;
  hold: Hold;
  /** Seconds, or 0 when nothing may move by itself. */
  time: number;
  /** Feet hitting the ground after the visitor let go, 0..1. */
  drop: number;
}

/** One shot with its own body, camera and light, ready to be handed to the shaders. */
export function createPanel(shot: Shot) {
  const pose = createPose();
  const quad = createQuad();
  const at = new Vector3();
  const x = new Vector3();
  const y = new Vector3();
  const z = new Vector3();
  const lens = new Vector4();
  const light = new Vector3();
  const pen = new Vector4();
  const panel = new Vector4();
  const sun = new Vector4();
  const town = new Vector4();
  const face = new Vector2();
  const draw = new Vector3(1, 0, 1);
  const stroke = new Vector4();
  const puff = new Vector4();
  const build = new Vector4();
  const bar = new Vector4(shot.bar, 0.86, shot.bar > 0 ? 1 : 0, shot.step);
  const target = new Vector3();
  const probe = new Vector3();
  const spot = new Vector2();

  const project = (px: number, py: number, pz: number) => {
    probe.set(px, py, pz).sub(at);
    const depth = probe.dot(z);
    return spot.set(((probe.dot(x) / depth) * lens.x + lens.z) * 0.5, ((probe.dot(y) / depth) * lens.x + lens.w) * 0.5);
  };

  return {
    shot,
    pose,
    visible: false,
    /** Fills the page, so nothing behind it needs drawing. */
    full: false,
    uniforms: {
      uHip: pose.hip, uTorsoUp: pose.torsoUp, uTorsoFront: pose.torsoFront, uTorsoSide: pose.torsoSide,
      uShoulder: pose.shoulder, uUpper: pose.upper, uUpperFront: pose.upperFront, uElbow: pose.elbow, uFore: pose.fore, uForeFront: pose.foreFront,
      uHand: pose.hand, uHandDir: pose.handDir, uHandBack: pose.handBack,
      uHipJoint: pose.hipJoint, uThigh: pose.thigh, uThighFront: pose.thighFront, uKnee: pose.knee, uShank: pose.shank, uShankFront: pose.shankFront,
      uAnkle: pose.ankle, uToe: pose.toe, uSole: pose.sole,
      uHead: pose.head, uHeadUp: pose.headUp, uHeadFront: pose.headFront,
      uBuild: build, uBar: bar, uCam: at, uCamX: x, uCamY: y, uCamZ: z, uLens: lens, uLight: light, uQuad: quad,
      uPen: pen, uPanel: panel, uSun: sun, uTown: town, uFace: face, uDraw: draw, uStroke: stroke, uPuff: puff,
    },

    update({ frame, page, sheet, hold, time, drop }: Moment) {
      const p = frame.progress;
      const { aspect } = frame;
      const from = smooth(p, ...shot.leave);
      const to = smooth(p, ...shot.enter);
      const grown = shot.grown(p);
      this.visible = to > 0.002 && from < 0.998;
      this.full = grown >= 1;
      if (!this.visible) return;

      placePanel(quad, sheet, shot.slot, 0, 1);
      const slotX = (quad[0].x + quad[1].x + quad[2].x + quad[3].x) / 4;
      const slotY = (quad[0].y + quad[1].y + quad[2].y + quad[3].y) / 4;
      const slotW = (quad[1].x - quad[0].x + quad[2].x - quad[3].x) / 2;
      const slotH = (quad[0].y - quad[3].y + quad[1].y - quad[2].y) / 2;
      placePanel(quad, sheet, shot.slot, from, to);
      growPanel(quad, aspect, grown, !shot.night && aspect >= 1);

      // Body.
      const fitness = fitnessAt(p);
      const kick = hold.strain * Math.sin(time * 4.6) * smooth(hold.strain, 0.5, 1);
      solve(pose, shot.stance(p, hold, kick), fitness);
      const { hip, strain } = pose;
      const shake = strain * strain * 0.0042;
      const nudge = Math.sin(time * 61) * shake + Math.sin(time * 1.5) * 0.0022;
      for (const point of [hip, ...pose.shoulder, pose.head, ...pose.hipJoint]) point.y += nudge;
      const raised = Math.max(0, (pose.upper[0].y + pose.upper[1].y) / 2);
      build.set(fitness, pose.fist > 0.5 ? 1 : 0, 0.042 * raised, pose.curl);
      face.set(smooth(strain, 0.25, 0.9), fitness * smooth(p, CLEARED + 0.005, CLEARED + 0.03) * (1 - strain));

      // Camera: the wanted metres have to fit into the panel, or into the free part of the page.
      const view = shot.view(p);
      const tall = aspect < 1;
      const w = mix(slotW, tall ? aspect * 0.94 : aspect * 0.56, grown);
      const h = mix(slotH, tall ? 0.53 : 0.83, grown);
      const azimuth = ((view.azimuth + frame.pointer.x * 4) * Math.PI) / 180;
      target.set(...view.target);
      at.set(Math.sin(azimuth), 0, Math.cos(azimuth)).multiplyScalar(view.distance).add(target);
      at.y = view.height + frame.pointer.y * 0.08;
      z.subVectors(target, at).normalize();
      x.crossVectors(z, UP).normalize();
      y.crossVectors(x, z);
      const wide = mix(view.wide, tall ? 1.6 : 1.9, grown);
      lens.set(
        2 * view.distance * Math.min(h / view.tall, w / wide),
        aspect,
        2 * mix(slotX, tall ? 0 : aspect * 0.165, grown),
        2 * mix(slotY, tall ? -0.158 : 0, grown)
      );

      // Key light from the reader's left; the pointer carries it around him.
      light
        .copy(x)
        .multiplyScalar(-0.62 + frame.pointer.x * 0.6)
        .addScaledVector(UP, 0.78 + frame.pointer.y * 0.3)
        .addScaledVector(z, -0.5)
        .normalize();

      const metresPerPixel = (2 * view.distance) / (page.y * lens.x);
      const cssPixel = page.y / (tall ? 844 : 900);
      const jitter = time === 0 ? 0 : (Math.floor(time * 9) % 64) * 0.137;
      // A smaller man gets a finer pen.
      const outline = Math.min(2.2, Math.max(1.15, 0.0078 / (metresPerPixel * cssPixel)));
      pen.set(Math.max(mix(3.6, 5.2, span(outline, 1.2, 2.1)) * cssPixel, 4.6) * metresPerPixel, outline * cssPixel, strain, jitter);
      panel.set(shot.night ? 1 : 0, this.full ? 0 : 0.0036 * (1 - 0.8 * smooth(grown, 0.4, 1)), shot.rain ? 1 : 0, time);
      const { town: place } = shot;
      town.set(place ? place.shift : 0, place ? (place.far ? 0 : 1) : -1, Math.sin(time * 0.05) * 0.2, tall || shot.slot !== 'tall' ? -aspect : -0.122 * aspect);

      if (shot.sun) {
        const [sx, sy, radius] = shot.sun(p, hold);
        project(sx * Math.cos(azimuth), sy, -sx * Math.sin(azimuth));
        sun.set(spot.x, spot.y, (radius * lens.x) / (2 * view.distance), 1);
      } else sun.w = 0;

      if (p < 0.2) {
        // The page starts with the bar; he is drawn in underneath it.
        const { enter } = frame;
        draw.set(0.35 * smooth(enter, 0.75, 1) + 0.65 * span(p, 0, 0.05), smooth(enter, 0.3, 0.9), smooth(p, 0.012, 0.05));
        project(-0.86, shot.bar, 0);
        stroke.set(spot.x, spot.y, 0, 0);
        project(0.86, shot.bar, 0);
        stroke.set(stroke.x, stroke.y, spot.x, spot.y);
      } else draw.set(1, 0, 1);

      const landed = landedAt(p);
      const age = drop > 0 ? drop : landed;
      if (age > 0 && age < 1 && grown > 0.5) {
        project(0, 0.02, 0);
        puff.set(spot.x, spot.y, Math.sqrt(age), 1 - age * age);
      } else puff.w = 0;
    },
  };
}

export type Panel = ReturnType<typeof createPanel>;
