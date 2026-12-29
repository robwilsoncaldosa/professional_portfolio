import {
  CustomBlending,
  HalfFloatType,
  LinearFilter,
  MinEquation,
  NearestFilter,
  NormalBlending,
  OneFactor,
  RepeatWrapping,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type IUniform,
} from 'three';
import type { Episode, EpisodeFactory } from '../types';
import { FullscreenPass } from '../fullscreen';
import { createLiftAudio } from './lift/audio';
import { createHold } from './lift/hold';
import { INK_FRAGMENT } from './lift/ink';
import { clamp01, smooth } from './lift/math';
import { sheetFor } from './lift/page';
import { createPanel, type Panel } from './lift/panel';
import { PanelPass } from './lift/panel-pass';
import { SHEET_FRAGMENT, TALLY_FRAGMENT } from './lift/sheet';
import { DAYS, SHOTS, dayAt, turnAt } from './lift/story';
import { NOISE_FRAGMENT } from './lift/textures';
import { CONE_FRAGMENT, MARCH_FRAGMENT } from './lift/trace';

const uniform = <T>(value: T): IUniform<T> => ({ value });

/** A comic page about half a year of trying, drawn in ink: every panel is a small ray-marched world. */
export const createLiftEpisode: EpisodeFactory = ({ renderer, quality, reducedMotion }) => {
  const low = quality === 'low';
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const panels = SHOTS.map(createPanel);
  const effort = createHold();

  const noise = new WebGLRenderTarget(512, 512, { wrapS: RepeatWrapping, wrapT: RepeatWrapping, depthBuffer: false });
  const cone = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });
  const gbuffer = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, count: 2 });

  // One set of uniforms; each panel lends its own values just before it is drawn.
  const shared: Record<string, IUniform> = Object.fromEntries(Object.entries(panels[0].uniforms).map(([name, value]) => [name, uniform<unknown>(value)]));
  const lend = (panel: Panel) => {
    for (const [name, value] of Object.entries(panel.uniforms)) shared[name].value = value;
  };

  const page = new Vector2(1, 1);
  const coneSize = new Vector2(1, 1);
  const pixel = uniform(0);
  const count = uniform(0);
  const turn = uniform(0);
  const wall = new Vector4();
  const columns = uniform(6);
  const pageLens = new Vector4(1, 1, 0, 0);
  const ink = { tNoise: uniform(noise.texture), uRes: uniform(page) };
  const conePass = new PanelPass(CONE_FRAGMENT, { ...shared, uSize: uniform(coneSize) }, { blending: CustomBlending, blendEquation: MinEquation, blendSrc: OneFactor, blendDst: OneFactor });
  const marchPass = new PanelPass(MARCH_FRAGMENT, { ...shared, tCone: uniform(cone.texture), uPixel: pixel });
  const inkPass = new PanelPass(INK_FRAGMENT, { ...shared, ...ink, tA: uniform(gbuffer.textures[0]), tB: uniform(gbuffer.textures[1]) }, { blending: NormalBlending, transparent: true });
  const sheetPass = new FullscreenPass(SHEET_FRAGMENT, { ...ink, uLens: uniform(pageLens), uTurn: turn });
  const tallyPass = new FullscreenPass(TALLY_FRAGMENT, { ...ink, uLens: uniform(pageLens), uTurn: turn, uWall: uniform(wall), uColumns: columns, uCount: count });
  Object.assign(tallyPass.material, { blending: NormalBlending, transparent: true });

  let progress = 0;
  let day = 1;
  const him = {
    strain: 0,
    get grab() {
      return effort.hold.grab;
    },
    get pull() {
      return effort.hold.pull;
    },
    get drop() {
      return effort.drop;
    },
    get cleared() {
      return effort.cleared(progress);
    },
  };

  const draw = (out: WebGLRenderTarget | null) => {
    const seen = panels.filter((panel) => panel.visible);
    const { autoClear } = renderer;
    renderer.autoClear = false;

    renderer.setRenderTarget(cone);
    gl.clearBufferfv(gl.COLOR, 0, [99, 99, 99, 99]);
    for (const panel of seen) {
      lend(panel);
      conePass.render(renderer, 2 / cone.height);
    }

    renderer.setRenderTarget(gbuffer);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 40]);
    gl.clearBufferfv(gl.COLOR, 1, [0.2, 1, 1, 0]);
    for (const panel of seen) {
      lend(panel);
      pixel.value = 2 / (panel.uniforms.uLens.x * gbuffer.height);
      marchPass.render(renderer, 3 / gbuffer.height);
    }

    renderer.setRenderTarget(out);
    if (!seen.some((panel) => panel.full)) sheetPass.render(renderer, out);
    for (const panel of seen) {
      lend(panel);
      inkPass.render(renderer);
    }
    if (count.value > 0) tallyPass.render(renderer, out);
    renderer.autoClear = autoClear;
  };

  const episode: Episode = {
    async load() {
      const bake = new FullscreenPass(NOISE_FRAGMENT);
      bake.render(renderer, noise);
      bake.dispose();
      const compiled = [[conePass, cone], [marchPass, gbuffer], [inkPass, noise]] as const;
      const waiting = compiled.map(([pass, target]) => {
        renderer.setRenderTarget(target);
        return pass.compile(renderer);
      });
      renderer.setRenderTarget(null);
      await Promise.all(waiting);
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
      const { aspect } = frame;
      if (reducedMotion) effort.still(frame);
      else effort.update(frame);
      const sheet = sheetFor(aspect);
      const moment = { frame, page, sheet, hold: effort.hold, time: reducedMotion ? 0 : frame.time, drop: effort.drop };
      for (const panel of panels) panel.update(moment);
      him.strain = Math.max(...panels.map(({ shot, visible, pose }) => (visible && shot.slot === 'tall' ? pose.strain : 0)));

      day = effort.cleared(progress) ? DAYS : dayAt(progress);
      turn.value = turnAt(progress);
      pageLens.set(1, aspect, 0, 0);
      // The marks start once the words have left, and catch up with the calendar.
      count.value = Math.min(day, DAYS * smooth(progress, 0.425, 0.62));
      if (aspect < 1) {
        columns.value = 9;
        wall.set(0.03 - aspect / 2, 0.405, (aspect - 0.055) / 9, 0.066);
      } else {
        columns.value = 6;
        wall.set(-0.455 * aspect, 0.34, (0.31 * aspect) / 6, 0.113);
      }
    },
    render: draw,
    audio: (context, out) => createLiftAudio(context, out, him),
    readout: () => ({
      page: clamp01(turn.value / 0.7).toFixed(1),
      day: `Day ${Math.floor(day)}`,
      reps: `Pull-ups ${effort.reps(progress)}`,
    }),
    dispose() {
      for (const item of [noise, cone, gbuffer, conePass, marchPass, inkPass, sheetPass, tallyPass]) item.dispose();
    },
  };
  return episode;
};
