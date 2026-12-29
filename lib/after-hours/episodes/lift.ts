import {
  HalfFloatType,
  LinearFilter,
  NearestFilter,
  RepeatWrapping,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type IUniform,
} from 'three';
import type { Episode, EpisodeFactory, Frame } from '../types';
import { FullscreenPass } from '../fullscreen';
import { createLiftAudio } from './lift/audio';
import { INK_FRAGMENT } from './lift/ink';
import { CONE_FRAGMENT, MARCH_FRAGMENT } from './lift/march';
import { createPose, solvePose } from './lift/rig';
import { beatAt, mix, smooth, type Beat } from './lift/story';
import { NOISE_FRAGMENT } from './lift/textures';

const UP = new Vector3(0, 1, 0);
/** Focal length for a 33 degree lens: long enough to keep the body monumental, not distorted. */
const LENS = 1 / Math.tan((33 * Math.PI) / 360);
const uniform = <T>(value: T): IUniform<T> => ({ value });

export const createLiftEpisode: EpisodeFactory = ({ renderer, quality, reducedMotion }) => {
  const low = quality === 'low';
  const pose = createPose();
  const camera = { at: new Vector3(), x: new Vector3(), y: new Vector3(), z: new Vector3(), lens: new Vector4() };
  const bar = new Vector4();
  const light = new Vector3();
  const pen = new Vector4();
  const story = new Vector4();
  const safe = new Vector4();
  const range = new Vector2(1, 1);
  const sun = new Vector4();
  const focus = new Vector2();
  const strokeEnds = new Vector4();
  const stroke = new Vector3();
  const shock = new Vector4();
  const dust = new Vector4();
  const spatter = new Vector4();
  const blots = [new Vector4(0, 0, -1, 1), new Vector4(0, 0, -1, 2), new Vector4(0, 0, -1, 3)];
  const target = new Vector3();
  const probe = new Vector3();

  const noise = new WebGLRenderTarget(512, 512, {
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    depthBuffer: false,
  });
  const cone = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: false,
  });
  const gbuffer = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
    count: 2,
  });

  const figure = {
    uHip: uniform(pose.hip),
    uTorsoUp: uniform(pose.torsoUp),
    uTorsoFront: uniform(pose.torsoFront),
    uShoulder: uniform(pose.shoulder),
    uArmDown: uniform(pose.armDown),
    uArmFront: uniform(pose.armFront),
    uElbow: uniform(pose.elbow),
    uHipJoint: uniform(pose.hipJoint),
    uThighDown: uniform(pose.thighDown),
    uThighFront: uniform(pose.thighFront),
    uKnee: uniform(pose.knee),
    uShankDown: uniform(pose.shankDown),
    uShankFront: uniform(pose.shankFront),
    uAnkle: uniform(pose.ankle),
    uHead: uniform(pose.head),
    uHeadUp: uniform(pose.headUp),
    uHeadFront: uniform(pose.headFront),
    uGrip: uniform(pose.grip),
    uBar: uniform(bar),
    uCam: uniform(camera.at),
    uCamX: uniform(camera.x),
    uCamY: uniform(camera.y),
    uCamZ: uniform(camera.z),
    uLens: uniform(camera.lens),
    uLight: uniform(light),
  };
  const coneSize = new Vector2();
  const page = new Vector2(1, 1);
  const conePass = new FullscreenPass(CONE_FRAGMENT, { ...figure, uSize: uniform(coneSize) });
  const marchPass = new FullscreenPass(MARCH_FRAGMENT, { ...figure, tCone: uniform(cone.texture), uPixel: uniform(0) });
  const inkPass = new FullscreenPass(INK_FRAGMENT, {
    ...figure,
    tA: uniform(gbuffer.textures[0]),
    tB: uniform(gbuffer.textures[1]),
    tNoise: uniform(noise.texture),
    uRes: uniform(page),
    uPen: uniform(pen),
    uStory: uniform(story),
    uSafe: uniform(safe),
    uRange: uniform(range),
    uSun: uniform(sun),
    uFocus: uniform(focus),
    uStrokeEnds: uniform(strokeEnds),
    uStroke: uniform(stroke),
    uShock: uniform(shock),
    uBlots: uniform(blots),
    uDust: uniform(dust),
    uSpatter: uniform(spatter),
  });

  let beat: Beat = beatAt(0);
  let effort = 0;
  let nextBlot = 0;
  let progress = 0;

  /** World point to page units (height = 1, origin in the middle). */
  const project = (x: number, y: number, z: number, out: Vector2) => {
    probe.set(x, y, z).sub(camera.at);
    const depth = probe.dot(camera.z);
    const { lens } = camera;
    return out.set(
      ((probe.dot(camera.x) / depth) * lens.x + lens.z) * 0.5,
      ((probe.dot(camera.y) / depth) * lens.x + lens.w) * 0.5
    );
  };
  const spot = new Vector2();

  const frameCamera = (frame: Frame, rise: number) => {
    const tall = frame.aspect < 1;
    const { x, y } = frame.pointer;
    const settle = smooth(frame.progress, 0.6, 0.7);
    const azimuth = ((tall ? mix(40, 33, rise) : mix(38, 30, rise)) + x * 3) * (Math.PI / 180);
    const distance = tall ? mix(4.7, 6.05, rise) : mix(3.5, 4.15, rise) - settle * 0.08;
    camera.at.set(Math.sin(azimuth) * distance, mix(0.52, 0.36, rise) + y * 0.06, Math.cos(azimuth) * distance);
    target.set(0, tall ? mix(0.6, 0.9, rise) : mix(0.66, 0.93, rise), 0.02);
    camera.z.subVectors(target, camera.at).normalize();
    camera.x.crossVectors(camera.z, UP).normalize();
    camera.y.crossVectors(camera.x, camera.z);
    // The page jumps when iron lands.
    const thud = (t: number, size: number) => (t > 0 && t < 1 ? size * Math.exp(-t * 9) * Math.cos(t * 46) : 0);
    const jolt = reducedMotion ? 0 : thud(beat.shock, 0.03) + thud(beat.landed, 0.012);
    camera.lens.set(LENS, frame.aspect, tall ? 0 : frame.aspect * 0.3, (tall ? mix(-0.36, -0.42, rise) : 0) + jolt);
  };

  const episode: Episode = {
    async load() {
      const bake = new FullscreenPass(NOISE_FRAGMENT);
      bake.render(renderer, noise);
      bake.dispose();
      // Compile now rather than on the first visible frame.
      conePass.render(renderer, cone);
      marchPass.render(renderer, gbuffer);
      inkPass.render(renderer, cone);
      renderer.setRenderTarget(null);
    },
    resize(width, height) {
      const scale = low ? 0.66 : 0.5;
      page.set(width, height);
      gbuffer.setSize(Math.round(width * scale), Math.round(height * scale));
      cone.setSize(Math.ceil((width * scale) / 8), Math.ceil((height * scale) / 8));
      coneSize.set(cone.width, cone.height);
    },
    update(frame) {
      progress = frame.progress;
      beat = beatAt(progress);
      const tall = frame.aspect < 1;
      const wanted = frame.pointer.down ? 1 : 0;
      effort = reducedMotion ? 0 : effort + (wanted - effort) * (1 - Math.exp(-frame.dt * (wanted ? 2.6 : 9)));
      const gate = smooth(progress, 0.18, 0.24) * (1 - smooth(progress, 0.8, 0.84));
      const haste = Math.min(1, Math.abs(frame.velocity));
      const strain = Math.min(1, beat.strain * (0.36 + 0.14 * haste) + effort * gate);

      const bend = beat.bend + effort * gate * 0.05;
      bar.set(bend, beat.slide, progress > 0.1 ? 1 : 0, progress > 0.05 ? 1 : 0);
      const breath = reducedMotion ? 0 : Math.sin(frame.time * 1.1) * 0.0016;
      solvePose(pose, beat.rise, 0.62 * bend, breath);
      frameCamera(frame, beat.rise);

      // Key light from the reader's left; the pointer carries it around the figure.
      light
        .copy(camera.x)
        .multiplyScalar(-0.62 + frame.pointer.x * 0.75)
        .addScaledVector(UP, 0.72 + frame.pointer.y * 0.35)
        .addScaledVector(camera.z, -0.42)
        .normalize();

      const tick = reducedMotion ? 0 : (Math.floor(frame.time * 9) % 64) * 0.137;
      const metresPerPixel = ((tall ? 4.8 : 3.8) * 2) / (page.y * camera.lens.x);
      const cssPixel = page.y / (tall ? 844 : 900);
      pen.set(Math.max(5.6 * cssPixel, 6.4) * metresPerPixel, 2.3 * cssPixel, strain, tick);
      story.set(beat.focus, beat.turn, beat.draw, beat.flood);
      range.set(tall ? 0.55 : 1, tall ? 2 : 1);
      if (tall) safe.set(0, -1, -0.12, -1.35);
      else safe.set(1, 0, (0.35 - 0.5) * frame.aspect, -1.25 * frame.aspect);

      const { grip, head, shoulder } = pose;
      project(0, shoulder.y, shoulder.z, focus);
      project(head.x, head.y, head.z, spot);
      const radius = tall ? 0.182 : 0.335;
      sun.set(
        mix(focus.x + (tall ? 0.03 : 0.1), spot.x, beat.rise),
        // On phones the disc stops short of the text above it.
        mix(tall ? -0.12 : 0.02, tall ? 0.112 - radius : spot.y - radius * 0.12, beat.rise),
        radius,
        beat.sun
      );
      project(-1.25, grip.y, grip.z, spot);
      strokeEnds.x = spot.x;
      strokeEnds.y = spot.y;
      project(1.25, grip.y, grip.z, spot);
      strokeEnds.z = spot.x;
      strokeEnds.w = spot.y;
      stroke.set(beat.stroke, mix(tall ? 0.02 : 0.034, 0.012, beat.worn), beat.worn);

      project(-0.83, 0.03, grip.z, spot);
      spatter.x = spot.x;
      spatter.w = spot.y;
      spatter.y = project(0.83, 0.03, grip.z, spot).x;
      spatter.z = Math.min(1, beat.landed * 6) * (1 - smooth(progress, 0.42, 0.6));

      project(0, 0, 0, spot);
      shock.set(spot.x, spot.y, beat.shock, beat.shock > 0 && beat.shock < 1 ? 1 : 0);
      project(grip.x, grip.y, grip.z, spot);
      const chalk = 0.35 - 0.25 * smooth(progress, 0.62, 0.68) + 0.65 * effort;
      dust.set(spot.x, spot.y, reducedMotion ? 0 : frame.time * 0.045, gate * chalk);

      for (const blot of blots) if (blot.z >= 0) blot.z = blot.z > 3 ? -1 : blot.z + frame.dt;
    },
    render(out) {
      if (progress > 0.045) {
        marchPass.uniforms.uPixel.value = 2 / (camera.lens.x * gbuffer.height);
        conePass.render(renderer, cone);
        marchPass.render(renderer, gbuffer);
      }
      inkPass.render(renderer, out);
    },
    release(frame) {
      if (reducedMotion) return;
      const blot = blots[nextBlot];
      blot.set(frame.pointer.x * 0.5 * frame.aspect, frame.pointer.y * 0.5, 0, 1 + ((nextBlot * 7.3 + frame.time) % 40));
      nextBlot = (nextBlot + 1) % blots.length;
    },
    audio: createLiftAudio,
    readout: () => ({
      page: beat.page.toFixed(1),
      rep: beat.rep,
      load: `${Math.round(100 * beat.load * (1 + effort * 0.2))}%`,
    }),
    dispose() {
      for (const item of [noise, cone, gbuffer, conePass, marchPass, inkPass]) item.dispose();
    },
  };
  return episode;
};
