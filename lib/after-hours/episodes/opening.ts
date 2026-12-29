import {
  BufferAttribute,
  BufferGeometry,
  DepthTexture,
  ExtrudeGeometry,
  Group,
  HalfFloatType,
  Matrix4,
  Mesh,
  NearestFilter,
  NoColorSpace,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Shape,
  UnsignedIntType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type IUniform,
} from 'three';
import type { Episode, EpisodeFactory, Frame } from '../types';
import { FullscreenPass } from '../fullscreen';
import { createOpeningSound } from './opening/audio';
import { FACES } from './opening/faces';
import { BAND, BANDS, CUTS, buildStrip } from './opening/paper';
import { LOOP, Reels, lampAt, negativeAt, type Tell } from './opening/reels';
import {
  COVER_FRAGMENT, COVER_VERTEX, DOTS, finish as finishShader, PLAIN_DEPTH_FRAGMENT, PLAIN_DEPTH_VERTEX,
  STRIP_DEPTH_FRAGMENT, STRIP_DEPTH_VERTEX, STRIP_FRAGMENT, STRIP_VERTEX, WALL_FRAGMENT,
  paperMaterial,
} from './opening/shaders';
import { rehearse } from './opening/rehearse';

// A poster that will not hold still: one face in six bands, five people. The
// bands are the reels of a machine that keeps the beat. All of it is paper
// under one lamp, and the lamp belongs to the visitor.

const FOV = 26;
const DISTANCE = 1 / Math.tan((FOV * Math.PI) / 360);
const COVER_Z = 0.26;
const SHADOWS = 1;
/** Which band leaves when, top to bottom. */
const EXIT = [1, 4, 0, 2, 5, 3];

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Waits, then goes. */
const go = (a: number, b: number, x: number) => clamp((x - a) / (b - a)) ** 3;

export const createOpeningEpisode: EpisodeFactory = ({ renderer, quality, reducedMotion }): Episode => {
  const high = quality === 'high';
  const scene = new Scene();
  const poster = new Group();
  scene.add(poster);
  const camera = new PerspectiveCamera(FOV, 1, 0.5, 12);
  camera.position.z = DISTANCE;
  const lamp = new OrthographicCamera(-1, 1, 1, -1, 0.1, 9);
  lamp.layers.set(SHADOWS);

  const target = new WebGLRenderTarget(1, 1, { samples: high ? 4 : 2, type: HalfFloatType, colorSpace: NoColorSpace });
  const shadowSize = high ? 2048 : 1024;
  const shadow = new WebGLRenderTarget(shadowSize, shadowSize, { minFilter: NearestFilter, magFilter: NearestFilter, colorSpace: NoColorSpace });
  shadow.depthTexture = new DepthTexture(shadowSize, shadowSize, UnsignedIntType);

  const shared: Record<string, IUniform> = {
    tShadow: { value: shadow.depthTexture },
    uShadow: { value: new Matrix4() },
    uLamp: { value: new Vector3(0, 0, 1) },
    uPool: { value: new Vector3() },
    uTexel: { value: 1 / shadowSize },
    uSize: { value: new Vector2(1, 1) },
    uLook: { value: new Vector2() },
    uPupils: { value: 1 },
  };
  const paper = (vertexShader: string, fragmentShader: string, uniforms: Record<string, IUniform> = {}) =>
    paperMaterial(vertexShader, fragmentShader, { ...shared, ...uniforms }, high ? 14 : 8);

  const plainShade = paper(PLAIN_DEPTH_VERTEX, PLAIN_DEPTH_FRAGMENT);
  const coverMaterial = paper(COVER_VERTEX, COVER_FRAGMENT);
  const backing = new PlaneGeometry(1100, BAND + 0.6);

  const bands = Array.from({ length: BANDS }, (_, band) => {
    const uniforms = {
      uTurn: { value: 0 },
      uMiddle: { value: (CUTS[band] + CUTS[band + 1]) / 2 },
      uShove: { value: 0 },
      uPush: { value: 0 },
      uRed: { value: 0 },
      uHit: { value: 0 },
    };
    const material = paper(STRIP_VERTEX, STRIP_FRAGMENT, uniforms);
    const shade = paper(STRIP_DEPTH_VERTEX, STRIP_DEPTH_FRAGMENT, uniforms);
    const strips = FACES.map((face, side) => {
      const geometry = buildStrip(face, band);
      geometry.setAttribute('side', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(side), 1));
      const [seen, thrown] = [new Mesh(geometry, material), new Mesh(geometry, shade)];
      thrown.layers.set(SHADOWS);
      poster.add(seen, thrown);
      return { geometry, show: (on: boolean) => { seen.visible = thrown.visible = on; } };
    });
    const back = [new Mesh(backing, coverMaterial), new Mesh(backing, plainShade)];
    back[1].layers.set(SHADOWS);
    back.forEach((mesh) => mesh.position.set(0, uniforms.uMiddle.value, -92));
    poster.add(...back);
    return { uniforms, material, shade, strips, back, lean: 0, dent: 0, glow: 0 };
  });

  const cover = [new Mesh(new BufferGeometry(), coverMaterial), new Mesh(new BufferGeometry(), plainShade)];
  cover[1].layers.set(SHADOWS);
  const wallMaterial = paper(COVER_VERTEX, WALL_FRAGMENT);
  const wall = new Mesh(new PlaneGeometry(14, 8), wallMaterial);
  wall.position.z = -0.75;
  scene.add(...cover, wall);

  const finish = new FullscreenPass(finishShader(high ? 23 : 13), {
    tScene: { value: target.texture },
    uBlur: { value: Array.from({ length: BANDS }, () => new Vector4()) },
    uDots: { value: new Vector4() },
    uDotsOn: { value: 0 },
    uAspect: { value: 1 },
    uNegative: { value: new Vector2() },
    uKick: { value: 0 },
    uTime: { value: 0 },
  });

  let tell: Tell | null = null;
  let clock: (() => number | null) | null = null;
  const reels = new Reels((...event) => tell?.(...event));
  let aspect = 1;
  let beat = 0;
  /** Without music the page's clock counts the beats, from this moment on. */
  let since = 0;
  let followed = false;
  const lampAim = new Vector2(-0.85, 0.75);
  const lampWay = lampAim.clone();
  const lampSpot = new Vector2();
  const blur = finish.uniforms.uBlur.value as Vector4[];

  /** Where the eyes are, and how far apart, in half screen heights. The whole head has to fit, hair included. */
  const eyes = { x: 0, y: 0, d: 1 };
  const place = (progress: number, drift: number) => {
    const phone = aspect < 1;
    const close = smooth(0.5, 1, progress);
    const early = clamp(progress * 2) * 0.03 + drift * 0.012 * (1 - close);
    eyes.x = mix(phone ? 0 : (aspect + 0.36) / 2, 0, close);
    eyes.y = mix(phone ? 0.31 + shortPhone() * 0.1 : 0.01, 0, close);
    eyes.d = mix((phone ? aspect * 0.7 : aspect < 1.5 ? 0.45 : 0.485) + early, phone ? aspect * 0.98 : 0.7, close);
  };

  /** 1 on small phones, where the words stand higher. */
  const shortPhone = () => smooth(0.48, 0.55, aspect) * (1 - smooth(0.62, 0.68, aspect));

  /** The window: right of the cut on desktop, above it on phones. The title stands on what is left. */
  const shapeCover = () => {
    const near = (DISTANCE - COVER_Z) / DISTANCE;
    const far = aspect + 1.5;
    const rim = -0.25 + shortPhone() * 0.24;
    const corners: [number, number][] = aspect < 1
      ? [[-far, -3], [far, -3], [far, (rim - 0.12) * near], [-far, (rim + 0.12) * near]]
      : [[-far - 1, -2.5], [0.5 * near, -2.5], [0.39 * near, -0.08 * near], [-0.72 * near, 2.5], [-far - 1, 2.5]];
    const geometry = new ExtrudeGeometry(new Shape(corners.map(([x, y]) => new Vector2(x, y))), { depth: 0.02, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 });
    cover[0].geometry.dispose();
    for (const mesh of cover) mesh.geometry = geometry;
  };

  const update = (frame: Frame) => {
    const { progress, leave, pointer, dt } = frame;
    const music = clock?.() ?? null;
    if (music === null) beat = (frame.time - since) * 2;
    else {
      // The loop starts over every sixteen seconds; the count goes on.
      const ahead = ((((music * 2 - beat) % LOOP) + LOOP + 2) % LOOP) - 2;
      const started = !followed;
      beat += started ? ahead : Math.max(0, ahead);
      since = frame.time - beat / 2;
      if (started) reels.gather(beat);
    }
    followed = music !== null;
    reels.update(beat, dt, !reducedMotion && leave === 0);

    // Slowly in and out over the length of the music, so that the picture never stands quite still.
    place(progress, reducedMotion ? 0 : 1 - Math.cos((beat / LOOP) * Math.PI * 2));
    const { x, y, d } = eyes;
    const unit = d / 100;
    poster.position.set(x, y, 0);
    poster.scale.setScalar(unit);

    // The lamp glides to the next mark of the show and leans toward the pointer.
    const mark = lampAt(reducedMotion ? 0 : beat);
    lampSpot.set(mark[1] + pointer.x * 0.9, mark[2] + pointer.y * 0.7);
    if (reducedMotion) lampAim.copy(lampSpot);
    else {
      lampWay.lerp(lampSpot, 1 - Math.exp(-dt * 5));
      lampAim.lerp(lampWay, 1 - Math.exp(-dt * 7));
    }
    // Never straight from the front: the picture lives on its shadows.
    const aside = Math.max(1, 0.8 / Math.max(0.05, lampAim.length()));
    const toLamp = (shared.uLamp.value as Vector3).set(lampAim.x * aside, lampAim.y * aside, 1.15).normalize();
    (shared.uPool.value as Vector3).set(mix(x, pointer.x * aspect, 0.4), mix(y + 0.1, pointer.y, 0.4), 0);
    lamp.position.copy(toLamp).multiplyScalar(4.5);
    lamp.lookAt(0, 0, 0);
    lamp.updateMatrixWorld();
    (shared.uShadow.value as Matrix4).multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse);

    // Of all bands that could, the one that moved last wears the red.
    let newest = -1;
    for (let i = 0; i < BANDS; i++) {
      if (RED[i][reels.face(i)] && (newest < 0 || reels.reels[i].start > reels.reels[newest].start)) newest = i;
    }
    const calm = 1 - smooth(0, 0.02, leave);
    (shared.uLook.value as Vector2).set(pointer.x * aspect - x, pointer.y - y).clampLength(0, 1).multiplyScalar(4.2 * calm);

    let kick = 0;
    for (let i = 0; i < BANDS; i++) {
      const band = bands[i];
      const reel = reels.reels[i];
      const middle = y + band.uniforms.uMiddle.value * unit;
      const inside = (pointer.y - middle) / (BAND * unit * 0.5);
      const near = Math.abs(inside) < 1 && pointer.x * aspect > x - 2.2 * d ? calm : 0;
      const follow = reducedMotion ? 1 : 1 - Math.exp(-dt * 9);
      band.lean += (near * inside * 0.075 - band.lean) * follow;
      band.dent += (near - band.dent) * follow;
      band.glow += ((i === newest ? 1 : 0) - band.glow) * follow;
      kick = Math.max(kick, reel.hit);
      // Off they go, left and right in turn. The eyes' own band goes first: its pupils stay.
      const wait = EXIT[i] * 0.045;
      const away = go(0.03 + wait, 0.34 + wait, leave);
      const { uTurn, uShove, uPush, uRed, uHit } = band.uniforms;
      uTurn.value = reel.turn + band.lean;
      uShove.value = (i % 2 ? 1 : -1) * away * ((aspect + 4.6) / unit);
      uPush.value = -band.dent * 5 - reel.hit * 2.2;
      uRed.value = band.glow;
      uHit.value = reel.hit;
      for (let k = 0; k < band.back.length; k++) {
        band.back[k].position.x = uShove.value;
        band.back[k].visible = away < 1;
      }
      for (let side = 0; side < band.strips.length; side++) {
        const turned = Math.abs(((((side - uTurn.value) % 5) + 7.5) % 5) - 2.5);
        band.strips[side].show(turned < 1.35 && away < 1);
      }
      // As long as an open shutter would make it, one and a half frames.
      const half = (BAND * unit) / 2;
      blur[i].set((middle - half) / 2 + 0.5, (middle + half) / 2 + 0.5, Math.abs(reel.speed) * unit * 1.6, 0);
    }

    const slide = smooth(0.5, 0.78, progress) ** 1.6;
    for (const mesh of cover) {
      mesh.position.set(aspect < 1 ? 0 : -slide * (aspect + 1.1), aspect < 1 ? -slide * 1.4 : 0, COVER_Z);
      mesh.visible = slide < 1;
    }

    // The pupils stay when the rest goes, and turn a quarter like the hands of a clock.
    const tick = smooth(0.42, 0.86, leave);
    const angle = (tick * Math.PI) / 2;
    const reach = mix(d / 2, DOTS.gap, smooth(0.3, 0.86, leave));
    (finish.uniforms.uDots.value as Vector4).set(Math.cos(angle) * reach + x, Math.sin(angle) * reach + y * (1 - tick), mix(unit * 8, DOTS.radius, smooth(0.12, 0.9, leave)), 0);
    finish.uniforms.uDotsOn.value = leave > 0.02 ? 1 : 0;
    shared.uPupils.value = leave > 0.02 ? 0 : 1;
    const negative = finish.uniforms.uNegative.value as Vector2;
    if (reducedMotion) negative.set(0, 0);
    else negativeAt(beat, negative);
    // On the way out the paper turns back the right way round, by its own edge.
    negative.y = Math.max(negative.y, smooth(0.0, 0.3, leave));
    finish.uniforms.uKick.value = kick;
    finish.uniforms.uTime.value = frame.time;
  };

  const draw = (out: WebGLRenderTarget | null) => {
    const { autoClear } = renderer;
    renderer.autoClear = true;
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(shadow);
    renderer.render(scene, lamp);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    finish.render(renderer, out);
    renderer.autoClear = autoClear;
  };

  return {
    async load() {
      const strips = bands.flatMap(({ material, shade }) => [material, shade]);
      await rehearse(renderer, [wallMaterial, ...strips, coverMaterial, plainShade, finish.material], draw);
    },

    resize(width, height) {
      aspect = width / height;
      target.setSize(width, height);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      const reach = aspect * 1.12 + 0.35;
      Object.assign(lamp, { left: -reach, right: reach, top: 1.6, bottom: -1.6 });
      lamp.updateProjectionMatrix();
      (shared.uSize.value as Vector2).set(width, height);
      finish.uniforms.uAspect.value = aspect;
      shapeCover();
    },

    update,

    render: draw,

    press() {
      reels.spin(beat, reducedMotion);
    },

    audio(context, out) {
      const sound = createOpeningSound(context, out);
      tell = sound.tell;
      clock = sound.clock;
      return {
        update: sound.update,
        dispose() {
          tell = clock = null;
          sound.dispose();
        },
      };
    },

    readout: () => ({ face: FACES[reels.face(2)].name }),

    dispose() {
      bands.forEach(({ material, shade, strips }) => {
        material.dispose();
        shade.dispose();
        strips.forEach(({ geometry }) => geometry.dispose());
      });
      for (const material of [plainShade, coverMaterial, wallMaterial]) material.dispose();
      cover[0].geometry.dispose();
      backing.dispose();
      wall.geometry.dispose();
      shadow.depthTexture?.dispose();
      shadow.dispose();
      target.dispose();
      finish.dispose();
    },
  };
};

/** Whether a band of a face has a piece that may turn red. */
const RED = CUTS.slice(0, BANDS).map((top, band) =>
  FACES.map(({ sheets }) =>
    sheets.some(({ red, path }) => {
      if (!red) return false;
      const heights = path.split(' ').filter((_, i) => i % 2).map(parseFloat);
      const middle = heights.reduce((sum, y) => sum + y, 0) / heights.length;
      return middle <= top && middle > CUTS[band + 1];
    })
  )
);
