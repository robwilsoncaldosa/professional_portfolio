import {
  BufferAttribute, BufferGeometry, Color, DepthTexture, DoubleSide, GLSL3, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, NearestFilter,
  OrthographicCamera, Points, Scene, ShaderMaterial, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget, type IUniform, type InstancedBufferGeometry,
} from 'three';
import { FullscreenPass } from '../fullscreen';
import type { EpisodeFactory, Frame } from '../types';
import { Army } from './play/army';
import { Battle } from './play/battle';
import { Fx } from './play/fx';
import { createPaletteTexture, createRampTexture, RAMP } from './play/palette';
import { buildAnchoredShip, buildHero, buildHeroArm, buildScenery, buildSpire, longboat, SPIRE_HEIGHT } from './play/props';
import {
  RESOLVE_FRAGMENT, SEA_FRAGMENT, SEA_VERTEX, SHADOW_FRAGMENT, SPARK_FRAGMENT, SPARK_VERTEX, TERRAIN_FRAGMENT, TORCH_COUNT, UPSCALE_FRAGMENT, VOXEL_FRAGMENT, VOXEL_VERTEX,
} from './play/shaders';
import { createScore } from './play/score';
import { buildSea, buildTerrain, groundAt, hash, LANES } from './play/terrain';
import { Voxels } from './play/voxel';

const NEAR = 1, FAR = 900, BACK = 420;
const STEP = 1 / 60;
/** The spire is drawn small so it reads as far away. */
const FAR_SCALE = 0.68;

/** One framing of the world: `anchor` sits at (nx, ny) on screen, `span` world units fill the height. */
interface Shot { anchor: 'hero' | 'beach'; nx: number; ny: number; span: number; pitch: number }
interface Framing {
  yaw: number;
  /** Ground distance from the middle of the beach to the edge of the sea. */
  horizon: number;
  hero: { side: number; depth: number };
  ship: { side: number; depth: number };
  open: Shot; push: Shot; battle: Shot; drift: Shot; end: Shot;
  /** Moon centre relative to the figure and its radius: opening, battle, end. */
  moon: readonly (readonly [number, number, number])[];
  /** Low-res pixels on the short side, one per console generation. */
  rows: readonly number[];
}

const WIDE: Framing = {
  yaw: 0.35, horizon: 92, hero: { side: 49, depth: 80 }, ship: { side: -14, depth: 88 },
  open: { anchor: 'hero', nx: 0.34, ny: -0.24, span: 31, pitch: 0.05 },
  push: { anchor: 'hero', nx: 0.36, ny: -0.16, span: 38, pitch: 0.07 },
  battle: { anchor: 'beach', nx: -0.02, ny: -0.43, span: 132, pitch: 0.52 },
  drift: { anchor: 'beach', nx: 0.0, ny: -0.42, span: 127, pitch: 0.53 },
  end: { anchor: 'hero', nx: 0.3, ny: -0.9, span: 190, pitch: 0.4 },
  moon: [[1, 2, 12.6], [2, 2, 18], [0, 46, 46]],
  rows: [60, 100, 165, 295],
};
const TALL: Framing = {
  yaw: 0.68, horizon: 96, hero: { side: 26, depth: 74 }, ship: { side: -24, depth: 88 },
  open: { anchor: 'hero', nx: 0.1, ny: -0.46, span: 58, pitch: 0.05 },
  push: { anchor: 'hero', nx: 0.12, ny: -0.4, span: 66, pitch: 0.07 },
  battle: { anchor: 'beach', nx: -0.04, ny: -0.5, span: 250, pitch: 0.66 },
  drift: { anchor: 'beach', nx: 0.0, ny: -0.5, span: 242, pitch: 0.67 },
  end: { anchor: 'hero', nx: 0.1, ny: -0.86, span: 330, pitch: 0.4 },
  moon: [[0, 3, 11.8], [1, 3, 18], [0, 48, 54]],
  rows: [44, 74, 124, 215],
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

export const createPlayEpisode: EpisodeFactory = ({ renderer, quality, reducedMotion }) => {
  const low = quality === 'low';
  const capacity = low ? 28 : 60;

  // ---- Materials. Every world shader shares one set of uniforms.
  const moonDirection = new Vector3(0.66, 0.68, -0.31).normalize();
  const torches = Array.from({ length: TORCH_COUNT }, () => new Vector4());
  const shadowTarget = new WebGLRenderTarget(low ? 512 : 1024, low ? 512 : 1024, { minFilter: NearestFilter, magFilter: NearestFilter });
  shadowTarget.depthTexture = new DepthTexture(shadowTarget.width, shadowTarget.height, UnsignedIntType);
  const uniforms: Record<string, IUniform> = {
    uTime: { value: 0 },
    tShadow: { value: shadowTarget.depthTexture },
    uShadowMatrix: { value: new Matrix4() },
    uMoonDir: { value: moonDirection },
    uTorch: { value: torches },
    uFlare: { value: new Vector4() },
    uMark: { value: new Vector4(0, 0, 0, 0) },
    uCell: { value: low ? 5 : 4 },
    uHorizon: { value: 80 },
    uAway: { value: new Vector2() },
    uRight: { value: new Vector2() },
    uMoonSide: { value: 0 },
    uDot: { value: 1 },
    uDawn: { value: 1 },
  };
  const shader = (vertexShader: string, fragmentShader: string) => new ShaderMaterial({ glslVersion: GLSL3, vertexShader, fragmentShader, uniforms, side: DoubleSide });
  const voxelMaterial = shader(VOXEL_VERTEX, VOXEL_FRAGMENT);
  const terrainMaterial = shader(VOXEL_VERTEX, TERRAIN_FRAGMENT);
  const seaMaterial = shader(SEA_VERTEX, SEA_FRAGMENT);
  const sparkMaterial = shader(SPARK_VERTEX, SPARK_FRAGMENT);
  const shadowMaterial = shader(VOXEL_VERTEX, SHADOW_FRAGMENT);

  // ---- World. `solid` casts shadows, `soft` does not.
  const solid = new Scene();
  const soft = new Scene();
  const terrain = new Mesh(buildTerrain(), terrainMaterial);
  const scenery = new Mesh(new BufferGeometry(), voxelMaterial);
  const sea = new Mesh<BufferGeometry | InstancedBufferGeometry, ShaderMaterial>(new BufferGeometry(), seaMaterial);
  const spire = new Mesh(buildSpire(), voxelMaterial);
  const hero = new Mesh(buildHero(), voxelMaterial);
  const heroArm = new Mesh(buildHeroArm(), voxelMaterial);
  const ship = new Mesh(buildAnchoredShip(), voxelMaterial);
  const sparks = new Points(new BufferGeometry(), sparkMaterial);

  const instanced = (geometry: BufferGeometry, count: number, ramp = 0, id = 0, idStep = 0) => {
    const meta = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) meta.set([id + i * idStep, 0, ramp ? ramp + 1 : 0], i * 3);
    geometry.setAttribute('aMeta', new InstancedBufferAttribute(meta, 3));
    return new InstancedMesh(geometry, voxelMaterial, count);
  };
  const cube = () => new Voxels().set(0, 0, 0, RAMP.sand).part({ at: [-0.5, -0.5, -0.5] });
  const boats = instanced(longboat().part(), 3, 0, 50, 1);
  const RIBBON = 18;
  const ribbons = instanced(cube(), RIBBON * 2, RAMP.red, 42);
  const FLAME = 4;
  const flames = instanced(cube(), 7 * FLAME, RAMP.glow);
  const bracket = instanced(cube(), 8, RAMP.marker);
  // The cursor belongs to the interface, so nothing in the world covers it.
  const cursorMaterial = shader(VOXEL_VERTEX, VOXEL_FRAGMENT);
  cursorMaterial.depthTest = cursorMaterial.depthWrite = false;
  bracket.material = cursorMaterial;
  bracket.renderOrder = 1;

  const fx = new Fx(voxelMaterial, low ? 260 : 760, uniforms, reducedMotion);
  const army = new Army(voxelMaterial, capacity);
  const battle = new Battle(fx, (unit, push, lift) => army.shatter(unit, fx, push, lift), capacity);
  for (const mesh of [terrain, scenery, sea, spire, hero, heroArm, ship, sparks, boats, ribbons, flames, bracket]) mesh.frustumCulled = false;
  const ashore = new Group().add(terrain, scenery, boats, fx.cubes, ...army.meshes);
  solid.add(ashore, spire, hero, heroArm, ribbons);
  soft.add(sea, ship, sparks, flames, bracket, fx.arcs);

  // ---- Cameras and passes.
  const camera = new OrthographicCamera(-1, 1, 1, -1, NEAR, FAR);
  camera.matrixAutoUpdate = false;
  const lamp = new OrthographicCamera(-150, 150, 115, -115, 1, 520);
  lamp.position.set(-14, 0, 4).addScaledVector(moonDirection, 260);
  lamp.lookAt(-14, 0, 4);
  lamp.updateMatrixWorld();
  (uniforms.uShadowMatrix.value as Matrix4).set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(lamp.projectionMatrix).multiply(lamp.matrixWorldInverse);

  const nearest = { minFilter: NearestFilter, magFilter: NearestFilter } as const;
  const data = new WebGLRenderTarget(4, 4, nearest);
  data.depthTexture = new DepthTexture(4, 4, UnsignedIntType);
  const image = new WebGLRenderTarget(4, 4, { ...nearest, depthBuffer: false });
  const ramps = createRampTexture();
  const palette = createPaletteTexture();
  const resolve = new FullscreenPass(RESOLVE_FRAGMENT, {
    tData: { value: data.texture }, tDepth: { value: data.depthTexture }, tRamp: { value: ramps }, tPalette: { value: palette },
    uSize: { value: new Vector2() }, uUnit: { value: 1 }, uMoon: { value: new Vector3() }, uHorizonY: { value: 0 }, uTime: uniforms.uTime,
    uGeneration: { value: 3 }, uFade: { value: 0 }, uDepthRange: { value: FAR - NEAR },
  });
  const upscale = new FullscreenPass(UPSCALE_FRAGMENT, {
    tImage: { value: image.texture }, uScreen: { value: new Vector2() }, uOffset: { value: new Vector2() }, uScale: { value: 1 },
  });

  // ---- State.
  let framing: Framing = WIDE;
  let lights: readonly (readonly [number, number, number])[] = [];
  let screenW = 1, screenH = 1;
  let lowW = 1, lowH = 1;
  const heroFoot = new Vector3();
  const right = new Vector3(), up = new Vector3(), forward = new Vector3(), away = new Vector3();
  const centre = new Vector3(), eye = new Vector3(), scratch = new Vector3();
  const matrix = new Matrix4();
  let carry = 0;
  let flourish = 0;
  const mark = { lane: 1, x: 0, since: 9, press: 9, strength: 0 };
  const order = { waiting: false, age: 0 };
  /** The beach is drawn at all / the beach takes orders. */
  let shown = false;
  let shadowFresh = false;
  let playable = false;

  const groundPoint = (side: number, depth: number) => new Vector3(framingRight().x * side + framingAway().x * depth, 0, framingRight().z * side + framingAway().z * depth);
  const framingRight = () => scratch.set(Math.cos(framing.yaw), 0, Math.sin(framing.yaw)).clone();
  const framingAway = () => scratch.set(Math.sin(framing.yaw), 0, -Math.cos(framing.yaw)).clone();

  function stage(next: Framing) {
    framing = next;
    const r = framingRight(), a = framingAway();
    (uniforms.uRight.value as Vector2).set(r.x, r.z);
    (uniforms.uAway.value as Vector2).set(a.x, a.z);
    uniforms.uHorizon.value = framing.horizon;
    const base = groundPoint(framing.hero.side, framing.hero.depth);
    spire.position.copy(base);
    heroFoot.copy(base).setY(SPIRE_HEIGHT * FAR_SCALE);
    hero.position.copy(heroFoot);
    for (const mesh of [spire, hero, heroArm, ribbons]) mesh.scale.setScalar(FAR_SCALE);
    ribbons.position.copy(heroFoot);
    heroArm.position.copy(heroFoot).add(scratch.set(2.9, 10.4, -0.2).multiplyScalar(FAR_SCALE));
    ship.position.copy(groundPoint(framing.ship.side, framing.ship.depth)).setY(-2);
    ship.scale.setScalar(0.85);
    sea.geometry.dispose();
    const tall = framing === TALL;
    sea.geometry = buildSea({ right: [r.x, r.z], away: [a.x, a.z] }, framing.horizon, tall ? 90 : 150, tall ? -190 : -120, uniforms.uCell.value as number);
    scenery.geometry.dispose();
    const land = buildScenery(tall);
    scenery.geometry = land.geometry;
    lights = land.torches;

    const seeds: number[] = [], homes: number[] = [];
    lights.forEach(([x, y, z], i) => { for (let k = 0; k < (low ? 5 : 9); k++) { homes.push(x, y + 2, z); seeds.push(0, hash(i, k)); } });
    for (let k = 0; k < (low ? 10 : 26); k++) {
      const x = -128 + hash(k, 1) * 104, z = -60 - hash(k, 2) * 26;
      homes.push(x, groundAt(x, z) + 4 + hash(k, 3) * 9, z);
      seeds.push(1, hash(k, 4));
    }
    sparks.geometry.dispose();
    sparks.geometry = new BufferGeometry();
    sparks.geometry.setAttribute('position', new BufferAttribute(new Float32Array(homes), 3));
    sparks.geometry.setAttribute('aSeed', new BufferAttribute(new Float32Array(seeds), 2));
  }

  /** Screen-plane coordinates of a world point, in world units. */
  const across = (p: Vector3) => p.dot(right);
  const height = (p: Vector3) => p.dot(up);

  function aim(yaw: number, pitch: number) {
    right.set(Math.cos(yaw), 0, Math.sin(yaw));
    away.set(Math.sin(yaw), 0, -Math.cos(yaw));
    forward.copy(away).multiplyScalar(Math.cos(pitch)).setY(-Math.sin(pitch));
    up.copy(away).multiplyScalar(Math.sin(pitch)).setY(Math.cos(pitch));
  }

  const beach = new Vector3(-6, 3, 0);
  function shoot(frame: Frame) {
    const p = frame.progress;
    const { open, push, battle: wide, drift, end } = framing;
    const legs: [Shot, Shot, number] = p < 0.2 ? [open, push, smooth(0, 0.2, p)] : p < 0.38 ? [push, wide, smooth(0.2, 0.38, p)] : p < 0.8 ? [wide, drift, smooth(0.38, 0.8, p)] : [drift, end, smooth(0.8, 0.95, p)];
    const [from, to, t] = legs;
    const pitch = mix(from.pitch, to.pitch, t);
    const span = Math.exp(mix(Math.log(from.span), Math.log(to.span), t));
    aim(framing.yaw, pitch);

    const generation = p < 0.045 ? 0 : p < 0.09 ? 1 : p < 0.14 ? 2 : p < 0.87 ? 3 : p < 0.915 ? 2 : p < 0.96 ? 1 : 0;
    const scale = Math.max(1, Math.round(Math.min(screenW, screenH) / framing.rows[generation]));
    lowW = Math.ceil(screenW / scale);
    lowH = Math.ceil(screenH / scale);
    const texel = (span * scale) / screenH;

    const place = (shot: Shot) => {
      const anchor = shot.anchor === 'hero' ? heroFoot : beach;
      return [across(anchor) - (shot.nx * span * frame.aspect) / 2, height(anchor) - (shot.ny * span) / 2] as const;
    };
    const a = place(from), b = place(to);
    const lean = reducedMotion ? 0 : frame.pointer.x * span * 0.012;
    // Whole low-res pixels only, so still things stay still.
    const cx = Math.round((mix(a[0], b[0], t) + lean) / texel + Math.round(fx.shakeX)) * texel;
    const cy = Math.round(mix(a[1], b[1], t) / texel + Math.round(fx.shakeY)) * texel;
    centre.copy(right).multiplyScalar(cx).addScaledVector(up, cy);
    eye.copy(centre).addScaledVector(forward, -BACK);
    camera.right = (lowW * texel) / 2; camera.left = -camera.right;
    camera.top = (lowH * texel) / 2; camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    camera.matrix.makeBasis(right, up, scratch.copy(forward).negate()).setPosition(eye);
    camera.matrixWorldNeedsUpdate = true;
    camera.updateMatrixWorld();

    const stagePart = p < 0.8 ? smooth(0.2, 0.38, p) : 1 + smooth(0.8, 0.95, p);
    const [m0, m1] = stagePart <= 1 ? [framing.moon[0], framing.moon[1]] : [framing.moon[1], framing.moon[2]];
    const k = stagePart <= 1 ? stagePart : stagePart - 1;
    scratch.copy(heroFoot).setY(heroFoot.y + 8 * FAR_SCALE);
    const moonX = across(scratch) + mix(m0[0], m1[0], k), moonY = height(scratch) + mix(m0[1], m1[1], k);
    (resolve.uniforms.uMoon.value as Vector3).set(Math.round((moonX - cx) / texel + lowW / 2), Math.round((moonY - cy) / texel + lowH / 2), mix(m0[2], m1[2], k));
    uniforms.uMoonSide.value = moonX;
    scratch.copy(away).multiplyScalar(framing.horizon).setY(-0.6);
    resolve.uniforms.uHorizonY.value = Math.floor((height(scratch) - cy) / texel + lowH / 2);
    resolve.uniforms.uUnit.value = 1 / texel;
    resolve.uniforms.uGeneration.value = generation;
    resolve.uniforms.uFade.value = clamp((p - 0.88) / 0.11, 0, 1) * (6 / 7);
    (resolve.uniforms.uSize.value as Vector2).set(lowW, lowH);
    (upscale.uniforms.uOffset.value as Vector2).set(Math.floor((lowW * scale - screenW) / 2), Math.floor((lowH * scale - screenH) / 2));
    upscale.uniforms.uScale.value = scale;
    uniforms.uDot.value = texel < 0.25 ? 2 : 1;
    playable = p > 0.2 && p < 0.88;
    shown = p > 0.2;
    ashore.visible = shown;
    // The beach comes up out of the dark, and goes back into it as we leave.
    uniforms.uDawn.value = smooth(0.2, 0.33, p) * (1 - 0.8 * smooth(0.83, 0.93, p));
  }

  /** Which lane is the pointer over, and how far along it? */
  function hover(frame: Frame) {
    const sx = frame.pointer.x * (screenW / screenH) * camera.top * (screenH / (lowH * upscale.uniforms.uScale.value));
    const sy = frame.pointer.y * camera.top * (screenH / (lowH * upscale.uniforms.uScale.value));
    const plane = 5;
    scratch.copy(centre).addScaledVector(right, sx).addScaledVector(up, sy);
    scratch.addScaledVector(forward, (scratch.y - plane) / -forward.y);
    let lane = mark.lane;
    LANES.forEach((z, i) => { if (Math.abs(scratch.z - z) < Math.abs(scratch.z - LANES[lane]) - 2.5) lane = i; });
    if (lane !== mark.lane) { mark.lane = lane; mark.since = 0; }
    mark.x = clamp(Math.round(scratch.x), -58, 34);
  }

  function dress(frame: Frame) {
    const t = frame.time;
    // Bracket corners: snap in on a new lane, bite on a press.
    mark.since += frame.dt; mark.press += frame.dt;
    const wanted = playable && frame.progress > 0.3 && frame.progress < 0.82 ? 1 : 0;
    mark.strength = reducedMotion ? wanted : mark.strength + (wanted - mark.strength) * Math.min(1, frame.dt * 8);
    const grow = 1 + 0.45 * Math.exp(-mark.since * 14) - 0.22 * Math.exp(-mark.press * 9) * Math.cos(mark.press * 22);
    const halfX = 16 * grow, halfZ = 9.5 * grow;
    let i = 0;
    for (const ex of [-1, 1]) for (const ez of [-1, 1]) {
      const x = mark.x + ex * halfX, z = LANES[mark.lane] + ez * halfZ;
      const y = Math.max(groundAt(x, z), 0) + 0.9;
      bracket.setMatrixAt(i++, matrix.makeScale(9, 1, 1).setPosition(x - ex * 4, y, z));
      bracket.setMatrixAt(i++, matrix.makeScale(1, 1, 7).setPosition(x, y, z - ez * 3));
    }
    bracket.instanceMatrix.needsUpdate = true;
    bracket.visible = mark.strength > 0.5;
    (uniforms.uMark.value as Vector4).set(mark.x, LANES[mark.lane], mark.strength, Math.exp(-mark.press * 5));

    // Fire.
    lights.forEach(([x, y, z], n) => {
      const flick = 0.86 + 0.14 * Math.sin(t * 9 + n * 2.1) * Math.sin(t * 13.7 + n);
      torches[n].set(x, y + 4, z, flick * 1.05);
      for (let k = 0; k < FLAME; k++) {
        const beat = Math.sin(t * (10 + k * 3) + n * 4 + k * 1.9);
        const size = [3.2, 2.4, 1.7, 1.1][k] * (1 + beat * 0.14);
        flames.setMatrixAt(n * FLAME + k, matrix.makeScale(size, size * 1.2, size).setPosition(x - (k * k * 0.18 + beat * 0.25 * k), y + 0.6 + k * 1.9, z + Math.cos(t * 8 + k + n) * 0.2 * k));
      }
    });
    flames.instanceMatrix.needsUpdate = true;
    torches[7].set(-70, groundAt(-70, -66) + 14, -62, 0.6);
    (uniforms.uFlare.value as Vector4).set(fx.flare.x, fx.flare.y, fx.flare.z, fx.flare.power);

    // Boats ride the swell, and pull out when the beach is lost to them.
    const out = battle.boats * battle.boats * (3 - 2 * battle.boats) * 95;
    [-32, 6, 46].forEach((z, n) => {
      matrix.makeRotationZ(Math.sin(t * 0.9 + n * 2) * 0.035).setPosition(86 + [8, 0, 4][n] + out, 0.4 + Math.sin(t * 1.1 + n * 1.7) * 0.7, z);
      boats.setMatrixAt(n, matrix);
    });
    boats.instanceMatrix.needsUpdate = true;

    // The figure: sash ends stream down the wind, and a press at the opening lifts the blade.
    flourish = Math.max(0, flourish - frame.dt * 0.9);
    const lift = Math.sin(Math.min(1, flourish * 1.6) * Math.PI * 0.5);
    heroArm.rotation.z = mix(-0.92 + Math.sin(t * 0.8) * 0.02, 1.15, lift * lift);
    for (let n = 0; n < 2; n++) {
      let x = n ? -2.4 : -2.6, y = n ? 6.8 : 13.6, z = 1;
      for (let k = 0; k < RIBBON; k++) {
        const w = t * 3.1 - k * 0.42 + n * 1.7;
        const slope = 0.12 - k * 0.012 + Math.sin(w) * (0.15 + k * 0.035);
        x -= 0.82 * Math.cos(slope); y += 0.82 * Math.sin(slope) - 0.05; z += Math.cos(w * 0.8) * 0.12;
        const size = n ? 1.25 - k * 0.03 : 1 - k * 0.022;
        ribbons.setMatrixAt(n * RIBBON + k, matrix.makeScale(size, size * 1.15, size).setPosition(x, y, z));
      }
    }
    ribbons.instanceMatrix.needsUpdate = true;
  }

  function advance(seconds: number, step: number) {
    for (let t = 0; t < seconds; t += step) fx.update(step, battle.step(step));
  }

  function commit() {
    order.waiting = false;
    battle.send(mark.lane);
    // Without motion the battle is turn-based: each order plays out at once.
    if (reducedMotion) advance(2.6, 1 / 30);
  }

  stage(WIDE);
  // Start in the thick of it, not on an empty beach.
  advance(14, 1 / 30);
  fx.shakeX = fx.shakeY = 0;

  return {
    resize(width, height) {
      screenW = width; screenH = height;
      const next = width / height < 1 ? TALL : WIDE;
      if (next !== framing) stage(next);
      const scale = Math.max(1, Math.round(Math.min(width, height) / framing.rows[3]));
      data.setSize(Math.ceil(width / scale), Math.ceil(height / scale));
      image.setSize(data.width, data.height);
      (upscale.uniforms.uScreen.value as Vector2).set(width, height);
    },

    update(frame) {
      uniforms.uTime.value = frame.time;
      if (frame.dt > 0) {
        carry = Math.min(carry + frame.dt, STEP * 4);
        let slow = 1;
        while (carry >= STEP) { carry -= STEP; slow = Math.min(slow, battle.step(STEP)); }
        fx.update(frame.dt, slow);
      }
      shoot(frame);
      hover(frame);
      if (order.waiting) {
        // The pointer is smoothed, so a tap has to glide to its lane: go once the
        // lane has held still for a moment, or after 0.4 s at the latest.
        order.age += frame.dt || 1;
        if (order.age > 0.4 || (order.age > 0.1 && mark.since > 0.12)) commit();
      }
      dress(frame);
      army.update(battle);
    },

    render(target) {
      const autoClear = renderer.autoClear;
      const clearColour = renderer.getClearColor(new Color());
      const clearAlpha = renderer.getClearAlpha();
      renderer.autoClear = false;
      renderer.setClearColor(0x000000, 0);

      // Phones redraw the shadows on alternate frames; at this pixel size it does not show.
      if (shown && (!low || !shadowFresh)) {
        solid.overrideMaterial = shadowMaterial;
        renderer.setRenderTarget(shadowTarget);
        renderer.clear();
        renderer.render(solid, lamp);
        solid.overrideMaterial = null;
        shadowFresh = true;
      } else shadowFresh = false;
      data.viewport.set(0, 0, lowW, lowH);
      image.viewport.set(0, 0, lowW, lowH);
      renderer.setRenderTarget(data);
      renderer.clear();
      renderer.render(solid, camera);
      if (shown) renderer.render(soft, camera);
      resolve.render(renderer, image);
      upscale.render(renderer, target);

      renderer.setClearColor(clearColour, clearAlpha);
      renderer.autoClear = autoClear;
    },

    press() {
      if (!playable) { flourish = 1.4; return; }
      if (order.waiting) commit();
      order.waiting = true;
      order.age = 0;
      mark.press = 0;
    },

    audio: (context, out) => createScore(context, out, battle),

    readout() {
      const left = 5 - (battle.sent % 5);
      return { sent: String(battle.sent), held: String(battle.held), wave: String(battle.wave), next: left === 1 ? 'Champion next' : `Champion in ${left}` };
    },

    dispose() {
      army.dispose();
      fx.dispose();
      for (const mesh of [terrain, scenery, sea, spire, hero, heroArm, ship, sparks, boats, ribbons, flames, bracket]) mesh.geometry.dispose();
      for (const mesh of [boats, ribbons, flames, bracket]) mesh.dispose();
      for (const material of [voxelMaterial, terrainMaterial, seaMaterial, sparkMaterial, shadowMaterial, cursorMaterial]) material.dispose();
      for (const target of [shadowTarget, data, image]) { target.depthTexture?.dispose(); target.dispose(); }
      ramps.dispose();
      palette.dispose();
      resolve.dispose();
      upscale.dispose();
    },
  };
};
