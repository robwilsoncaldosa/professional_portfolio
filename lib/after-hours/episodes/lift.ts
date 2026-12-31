import {
  CustomBlending,
  HalfFloatType,
  LinearFilter,
  MinEquation,
  NearestFilter,
  NoColorSpace,
  NormalBlending,
  OneFactor,
  RepeatWrapping,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type IUniform,
} from 'three';
import type { Episode, EpisodeFactory, Frame } from '../types';
import { FullscreenPass } from '../fullscreen';
import { breather } from './opening/rehearse';
import { createLiftAudio } from './lift/audio';
import { createHold } from './lift/hold';
import { INK_FRAGMENT } from './lift/ink';
import { smooth } from './lift/math';
import { sheetFor } from './lift/page';
import { createPanel, type Moment } from './lift/panel';
import { PanelPass } from './lift/panel-pass';
import { SHEET_FRAGMENT, TALLY_FRAGMENT } from './lift/sheet';
import { FREEZE, SHOTS, dayAt, tearAt } from './lift/story';
import { TEAR_FRAGMENT } from './lift/tear';
import { NOISE_FRAGMENT } from './lift/textures';
import { CONE_FRAGMENT, MARCH_FRAGMENT } from './lift/trace';
import { AWAKE, createTruth, pulledAt, upAt } from './lift/truth';

const uniform = <T>(value: T): IUniform<T> => ({ value });
/** What the buffers hold where nothing is drawn. */
const CLEAR = { cone: new Float32Array(4).fill(99), surface: new Float32Array([0, 0, 0, 40]), light: new Float32Array([0.2, 1, 1, 0]) } as const;
/** Before the first frame. */
const STILL: Frame = { time: 0, dt: 0, progress: 0, velocity: 0, enter: 1, leave: 0, next: null, spread: [1, 1], pointer: { x: 0, y: 0, down: false }, width: 96, height: 60, aspect: 1.6 };
/** Moments that between them use every pass and every branch: enter, progress, leave. */
const REHEARSAL = [[0.2, 0, 0], [0.6, 0, 0], [1, 0.36, 0], [1, FREEZE, 0], [1, 0.645, 0], [1, 0.76, 0], [1, 1, 0.3]] as const;

interface Picture {
  visible: boolean;
  full: boolean;
  uniforms: Record<string, unknown>;
}

/**
 * A comic page about half a year of trying, drawn in ink, where every panel
 * is a small ray-marched world. Then the page tears: he only dreamt it. What
 * is left is one dark room, and a man who gets up and takes hold of the bar.
 */
export const createLiftEpisode: EpisodeFactory = ({ renderer, quality, reducedMotion }) => {
  const low = quality === 'low';
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const panels = SHOTS.map(createPanel);
  const truth = createTruth();
  const effort = createHold();

  const noise = new WebGLRenderTarget(512, 512, { wrapS: RepeatWrapping, wrapT: RepeatWrapping, depthBuffer: false });
  const cone = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });
  const gbuffer = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, count: 2 });
  /** The last picture of the dream, kept so that it can be torn. */
  const last = new WebGLRenderTarget(1, 1, { minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: NoColorSpace, depthBuffer: false });
  let kept = false;

  // One set of uniforms; each picture lends its own values just before it is drawn.
  const shared: Record<string, IUniform> = Object.fromEntries(Object.entries(truth.uniforms).map(([name, value]) => [name, uniform<unknown>(value)]));
  const names = Object.keys(shared);
  const slots = Object.values(shared);
  const onlyTruth = [truth];
  const values = new Map<Picture, unknown[]>([...panels, truth].map((picture: Picture) => [picture, names.map((name) => picture.uniforms[name])]));
  const lend = (picture: Picture) => {
    const own = values.get(picture);
    if (own) for (let i = 0; i < slots.length; i++) slots[i].value = own[i];
  };

  const page = new Vector2(1, 1);
  const coneSize = new Vector2(1, 1);
  const pixel = uniform(0);
  const count = uniform(0);
  const wall = new Vector4();
  const columns = uniform(6);
  const tear = uniform(0);
  const pageLens = new Vector4(1, 1, 0, 0);
  const ink = { tNoise: uniform(noise.texture), uRes: uniform(page) };
  const conePass = new PanelPass(CONE_FRAGMENT, { ...shared, uSize: uniform(coneSize) }, { blending: CustomBlending, blendEquation: MinEquation, blendSrc: OneFactor, blendDst: OneFactor });
  const marchPass = new PanelPass(MARCH_FRAGMENT, { ...shared, tCone: uniform(cone.texture), uPixel: pixel });
  const inkPass = new PanelPass(INK_FRAGMENT, { ...shared, ...ink, tA: uniform(gbuffer.textures[0]), tB: uniform(gbuffer.textures[1]) }, { blending: NormalBlending, transparent: true });
  const sheetPass = new FullscreenPass(SHEET_FRAGMENT, { ...ink, uLens: uniform(pageLens) });
  const tallyPass = new FullscreenPass(TALLY_FRAGMENT, { ...ink, uLens: uniform(pageLens), uWall: uniform(wall), uColumns: columns, uCount: count });
  Object.assign(tallyPass.material, { blending: NormalBlending, transparent: true });
  const tearPass = new FullscreenPass(TEAR_FRAGMENT, { ...ink, uLens: uniform(pageLens), tPage: uniform(last.texture), uTear: tear });

  let progress = 0;
  const moment: Moment = { frame: STILL, p: 0, page, sheet: sheetFor(1), hold: effort.hold, time: 0, drop: 0 };
  const him = {
    strain: 0,
    pulled: 0,
    up: 0,
    get grab() {
      return effort.hold.grab;
    },
    get pull() {
      return effort.hold.pull;
    },
    get drop() {
      return effort.drop;
    },
  };

  const draw = (pictures: readonly Picture[], out: WebGLRenderTarget | null) => {
    let covered = false;
    renderer.setRenderTarget(cone);
    gl.clearBufferfv(gl.COLOR, 0, CLEAR.cone);
    for (const picture of pictures) {
      if (!picture.visible) continue;
      lend(picture);
      covered ||= picture.full;
      conePass.render(renderer, 2 / cone.height);
    }

    renderer.setRenderTarget(gbuffer);
    gl.clearBufferfv(gl.COLOR, 0, CLEAR.surface);
    gl.clearBufferfv(gl.COLOR, 1, CLEAR.light);
    for (const picture of pictures) {
      if (!picture.visible) continue;
      lend(picture);
      pixel.value = 2 / (shared.uLens.value.x * gbuffer.height);
      marchPass.render(renderer, 3 / gbuffer.height);
    }

    renderer.setRenderTarget(out);
    if (!covered) sheetPass.render(renderer, out);
    for (const picture of pictures) {
      if (!picture.visible) continue;
      lend(picture);
      inkPass.render(renderer);
    }
  };
  const dream = (out: WebGLRenderTarget | null) => {
    draw(panels, out);
    if (count.value > 0) tallyPass.render(renderer, out);
  };

  const episode: Episode = {
    async load() {
      const bake = new FullscreenPass(NOISE_FRAGMENT);
      bake.render(renderer, noise);
      bake.dispose();
      const compiled = [[conePass, cone], [marchPass, gbuffer], [inkPass, noise], [sheetPass, noise], [tallyPass, noise], [tearPass, noise]] as const;
      const waiting = compiled.map(([pass, target]) => {
        renderer.setRenderTarget(target);
        return pass.compile(renderer);
      });
      renderer.setRenderTarget(null);
      await Promise.all(waiting);

      // Play the scene once, very small and out of sight. The driver only finishes a shader when
      // something is drawn with it, and that must not happen while the visitor is looking.
      const stage = new WebGLRenderTarget(STILL.width, STILL.height, { colorSpace: NoColorSpace });
      episode.resize(stage.width, stage.height);
      for (const [enter, at, leave] of REHEARSAL) {
        episode.update({ ...STILL, enter, progress: at, leave });
        episode.render(stage);
        renderer.setRenderTarget(null);
        await breather();
      }
      stage.dispose();
    },
    resize(width, height) {
      const scale = low ? 0.66 : 0.5;
      page.set(width, height);
      gbuffer.setSize(Math.round(width * scale), Math.round(height * scale));
      cone.setSize(Math.ceil((width * scale) / 8), Math.ceil((height * scale) / 8));
      coneSize.set(cone.width, cone.height);
      last.setSize(width, height);
      for (const target of [cone, gbuffer, last]) renderer.initRenderTarget(target);
      kept = false;
      const aspect = width / height;
      moment.sheet = sheetFor(aspect);
      pageLens.set(1, aspect, 0, 0);
      if (aspect < 1) {
        columns.value = 9;
        wall.set(0.03 - aspect / 2, 0.405, (aspect - 0.055) / 9, 0.057);
      } else {
        columns.value = 6;
        wall.set(-0.455 * aspect, 0.36, (0.31 * aspect) / 6, 0.103);
      }
    },
    update(frame) {
      progress = frame.progress;
      if (reducedMotion) effort.still(frame);
      else effort.update(frame);
      const { hold } = effort;
      tear.value = tearAt(progress);
      const p = Math.min(progress, FREEZE);
      const awake = progress >= AWAKE;
      moment.frame = frame;
      moment.time = reducedMotion ? 0 : frame.time;
      moment.drop = effort.drop;
      moment.p = p;
      him.strain = 0;
      if (!awake) {
        for (const panel of panels) {
          panel.update(moment);
          if (panel.visible && panel.shot.slot === 'tall') him.strain = Math.max(him.strain, panel.pose.strain);
        }
      }
      moment.p = progress;
      truth.update(moment);
      him.up = awake ? upAt(progress, hold) : 0;
      him.pulled = awake ? pulledAt(progress, him.up) : 0;
      if (awake) him.strain = truth.pose.strain;

      // The marks start once the words have left, and catch up with the calendar.
      const day = dayAt(p);
      count.value = Math.min(day, day * smooth(p, 0.415, 0.47));
    },
    render(out) {
      const { autoClear } = renderer;
      renderer.autoClear = false;
      if (progress >= AWAKE) draw(onlyTruth, out);
      else if (tear.value > 0) {
        if (!kept) dream(last);
        kept = true;
        tearPass.render(renderer, out);
      } else {
        kept = false;
        dream(out);
      }
      renderer.autoClear = autoClear;
    },
    audio: (context, out) => createLiftAudio(context, out, him),
    readout: () => ({
      page: progress < AWAKE ? '0' : '1',
      day: `Day ${progress < AWAKE ? Math.floor(dayAt(Math.min(progress, FREEZE))) : 1}`,
      reps: `Pull-ups ${effort.reps(progress)}`,
    }),
    dispose() {
      for (const item of [noise, cone, gbuffer, last, conePass, marchPass, inkPass, sheetPass, tallyPass, tearPass]) item.dispose();
    },
  };
  return episode;
};
