import { Vector2, Vector3 } from 'three';
import type { Frame } from '../../types';
import { MEET } from '../../meet';
import { now } from '../../now';
import { mix, smooth } from './math';
import { BAR } from './moves';
import { growPanel, placePanel, type Sheet } from './page';
import { blank } from './motion';
import { solve } from './stance';
import { FREEZE, arrives, boldAt, fitnessAt, gloryAt, jolt, landedAt, type Hold, type Shot } from './story';
import { UP, createView, type PageView } from './view';

export interface Moment {
  frame: Frame;
  /** Progress, held still where the picture does. */
  p: number;
  /** Page size in drawing-buffer pixels. */
  page: Vector2;
  sheet: Sheet;
  hold: Hold;
  /** Seconds, or 0 when nothing may move by itself. */
  time: number;
  /** Feet hitting the ground after the visitor let go, 0..1. */
  drop: number;
}

/** Radius of the steel, in metres: the shader draws the bar with it. */
const STEEL = 0.0165;
/** Page heights per metre at which the bar is as thick as the one it was cut from. */
const CLOSE = MEET.bar.half / 2 / STEEL;
const flat = new Vector3();
const target = new Vector3();

/** Height and place of the clock on the pole, as seen from any camera: x across, y up, in units of distance. */
function onThePole(view: PageView, shift: number) {
  const { z, x, y, lens, clock } = view;
  flat.set(z.x, 0, z.z).normalize();
  const across = 0.27 - shift;
  const up = 0.245 * Math.hypot(1, across);
  const depth = flat.dot(z) + up * z.y;
  clock.set(((across / depth) * lens.x + lens.z) * 0.5, (((flat.dot(y) + across * x.y + up * y.y) / depth) * lens.x + lens.w) * 0.5, 0.0165 * lens.x * 0.5, 2);
}

/** One shot of the dream with its own body, camera and light. */
export function createPanel(shot: Shot) {
  const view = createView();
  const { pose, quad, build, bar, at, x, y, z, lens, light, panel, sun, town, face, dawn, puff, clock, hands, bed, project } = view;
  const stance = blank();
  bar.set(shot.bar, 0.86, shot.bar > 0 ? 1 : 0, 1);

  return {
    shot,
    pose,
    uniforms: view.uniforms,
    visible: false,
    /** Fills the page, so nothing behind it needs drawing. */
    full: false,

    update({ frame, p, page, sheet, hold, time, drop }: Moment) {
      const { aspect, enter } = frame;
      const from = smooth(p, ...shot.leave);
      const to = smooth(p, ...shot.enter);
      const grown = shot.grown(p);
      this.visible = to > 0.002 && from < 0.998;
      this.full = grown >= 1;
      if (!this.visible) return;
      hands.set(...now().hands);

      placePanel(quad, sheet, shot.slot, 0, 1);
      const slotX = (quad[0].x + quad[1].x + quad[2].x + quad[3].x) / 4;
      const slotY = (quad[0].y + quad[1].y + quad[2].y + quad[3].y) / 4;
      const slotW = (quad[1].x - quad[0].x + quad[2].x - quad[3].x) / 2;
      const slotH = (quad[0].y - quad[3].y + quad[1].y - quad[2].y) / 2;
      const slotRight = (quad[1].x + quad[2].x) / 2;
      if (shot.clock !== 'pole') {
        const across = shot.clock[0];
        const up = shot.clock[1];
        const left = mix(quad[3].x, quad[0].x, up);
        clock.set(mix(left, mix(quad[2].x, quad[1].x, up), across), mix(mix(quad[3].y, quad[2].y, across), mix(quad[0].y, quad[1].y, across), up), Math.min(0.021, slotH * 0.09), 1);
      }
      if (shot.fromRight) placePanel(quad, sheet, shot.slot, Math.max(from, 1 - to), 1);
      else placePanel(quad, sheet, shot.slot, from, to);
      growPanel(quad, aspect, grown);

      // Body.
      const coming = enter < 1 && p <= 0;
      const alive = p < FREEZE ? 1 : 0;
      const fitness = fitnessAt(p);
      const kick = hold.strain * Math.sin(time * 4.6) * smooth(hold.strain, 0.5, 1);
      if (coming) arrives(enter, stance);
      else shot.pose(stance, p, hold, kick);
      solve(pose, stance, fitness);
      const { hip, strain } = pose;
      const shake = strain * strain * 0.0042;
      const nudge = (Math.sin(time * 61) * shake + Math.sin(time * 1.5) * 0.0022) * alive;
      hip.y += nudge;
      pose.head.y += nudge;
      for (let i = 0; i < 2; i++) {
        pose.shoulder[i].y += nudge;
        pose.hipJoint[i].y += nudge;
      }
      const raised = Math.max(0, (pose.upper[0].y + pose.upper[1].y) / 2);
      build.set(fitness, smooth(pose.fist, 0.3, 0.95), 0.042 * raised, pose.curl);
      face.set(smooth(strain, 0.25, 0.9), smooth(p, 0.485, 0.56) * (1 - strain));

      // Camera: the wanted metres have to fit into the panel, or into the free part of the page.
      const want = shot.view(p);
      const tall = aspect < 1;
      const w = mix(slotW, tall ? aspect * 0.94 : aspect * 0.56, grown);
      const h = mix(slotH, tall ? 0.53 : 0.83, grown);
      const wide = mix(want.wide, tall ? 1.6 : 1.9, grown);
      let scale = Math.min(h / want.tall, w / wide);
      let { distance, height, azimuth } = want;
      let back = 1;
      target.set(0, want.middle, want.depth);
      if (coming) {
        // The bar fills the frame. On a narrow page it has to move away before two hands fit beside each other.
        back = smooth(enter, 0.36, 1);
        const gripping = Math.min(CLOSE, aspect / 0.72);
        const near = mix(CLOSE * (1 + 0.1 * (1 - Math.exp(-enter * 30))), gripping, smooth(enter, 0.06, 0.28));
        scale = near * (scale / near) ** back;
        distance = mix(3, distance, back);
        height = mix(BAR, height, back);
        azimuth *= back;
        target.set(target.x * back, mix(BAR, target.y, back), target.z * back);
      }
      azimuth = ((azimuth + frame.pointer.x * 4 * back) * Math.PI) / 180;
      at.set(Math.sin(azimuth), 0, Math.cos(azimuth)).multiplyScalar(distance).add(target);
      at.y = height + frame.pointer.y * 0.08 * back;
      z.subVectors(target, at).normalize();
      x.crossVectors(z, UP).normalize();
      y.crossVectors(x, z);
      lens.set(
        2 * distance * scale,
        aspect,
        2 * mix(slotX, tall ? 0 : aspect * 0.165, grown) * back,
        2 * mix(slotY, tall ? -0.158 : 0, grown) * back + (coming ? 0.03 * jolt(enter) : 0)
      );

      // Key light from the reader's left; the pointer carries it around him.
      light
        .copy(x)
        .multiplyScalar(-0.62 + frame.pointer.x * 0.6)
        .addScaledVector(UP, 0.78 + frame.pointer.y * 0.3)
        .addScaledVector(z, -0.5)
        .normalize();

      view.ink(distance, page, strain * alive, time * alive, boldAt(p));
      panel.set(shot.night ? 1 : 0, this.full ? 0 : 0.0036 * (1 - 0.8 * smooth(grown, 0.4, 1)), shot.rain ? 1 : 0, time);
      dawn.set(coming ? smooth(enter, 0.44, 0.84) : 1, coming ? 1 - smooth(enter, 0.4, 0.66) : 0, coming ? smooth(enter, 0.58, 0.96) : 1, shot.slot === 'tall' && !shot.night ? gloryAt(p) : 0);
      const { town: place } = shot;
      // On a narrow page the street moves over, so that the clock stays in it.
      const shift = (place?.shift ?? 0) + (tall && shot.clock === 'pole' ? 0.05 * grown : 0);
      town.set(shift, place ? (place.far ? 0 : 1) : -1, Math.sin(time * 0.05) * 0.2 * alive, tall || shot.slot !== 'tall' ? -aspect : -0.122 * aspect);
      if (shot.clock === 'pole') onThePole(view, shift);

      // The end of the bed is always there, cut off by the right edge.
      const shows = shot.bed[0];
      const behind = shot.bed[1];
      const turn = shot.bed[2];
      const right = mix(slotRight, aspect / 2, grown);
      const sideways = ((2 * right - lens.z) / lens.x) * (distance + behind) - shows + 0.95;
      flat.set(z.x, 0, z.z).normalize();
      const facing = Math.atan2(-x.z, x.x) + Math.PI - (turn * Math.PI) / 180;
      bed.set(target.x + x.x * sideways + flat.x * behind, target.z + x.z * sideways + flat.z * behind, Math.cos(facing), Math.sin(facing));

      if (shot.sun) {
        const disc = shot.sun(p);
        const spot = project(disc.x * Math.cos(azimuth), disc.y, -disc.x * Math.sin(azimuth));
        sun.set(spot.x, spot.y, (disc.radius * lens.x) / (2 * distance), 1);
      } else sun.w = 0;

      const age = drop > 0 ? drop : landedAt(p);
      if (age > 0 && age < 1 && grown > 0.5) {
        const spot = project(0, 0.02, 0);
        puff.set(spot.x, spot.y, Math.sqrt(age), 1 - age * age);
      } else puff.w = 0;
    },
  };
}
