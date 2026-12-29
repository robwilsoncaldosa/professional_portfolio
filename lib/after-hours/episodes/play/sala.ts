import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DataArrayTexture, DepthFormat, DepthTexture, DoubleSide, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh,
  NearestFilter, NoColorSpace, OneFactor, PerspectiveCamera, Points, RawShaderMaterial, Raycaster, RepeatWrapping, Scene, SRGBColorSpace, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget, type IUniform,
} from 'three';
import { FullscreenPass } from '../../fullscreen';
import { breather } from '../opening/rehearse';
import { MEET } from '../../meet';
import type { Frame } from '../../types';
import { clamp, mix, readImage, readModels, seeded, smooth, type Chapter, type ChapterContext } from './chapter';
import { BLUR, DEPTH_FRAGMENT, DEPTH_VERTEX, DUST_FRAGMENT, DUST_VERTEX, FILM, FLAME_FRAGMENT, FLAME_VERTEX, ROOM_FRAGMENT, ROOM_VERTEX } from './sala-shaders';

// Balay-Balay: the sala of the game, its furniture and its blanket fort. The visitor
// holds the flashlight. It is old and fails now and then, and when it comes back
// one thing is not where it was. Knock, wait, and something knocks back. That is all.

type Prop = 'chair' | 'lump' | 'plate' | 'plate2' | 'shoe' | 'shoe2' | 'daster' | 'fan';
interface Place { at: [number, number, number]; yaw: number }

const HOME: Record<Prop, Place | null> = {
  chair: { at: [-0.05, 0, -1.5], yaw: 126 },
  lump: { at: [-1.02, 0.03, 0.1], yaw: 0 },
  fan: { at: [-2.35, 0, 1.85], yaw: 125 },
  plate: null, plate2: null, shoe: null, shoe2: null, daster: null,
};
/** What changes in the dark, one step each time. After the last one the room is as it was, which is not better. */
const STEPS: Partial<Record<Prop, Place | null>>[] = [
  { plate: { at: [-0.74, 0.02, 0.8], yaw: 0 } },
  { chair: { at: [-0.05, 0, -1.42], yaw: 215 } },
  { plate2: { at: [-1.1, 0.02, 0.92], yaw: 40 } },
  { lump: { at: [-0.12, 0.03, 0.98], yaw: 60 } },
  { shoe: { at: [-0.32, 0.01, 1.32], yaw: 60 }, shoe2: { at: [-0.44, 0.01, 1.36], yaw: 74 } },
  { chair: { at: [-1.75, 0, 0.95], yaw: 60 }, fan: { at: [-2.35, 0, 1.85], yaw: 95 } },
  { lump: null, plate: null },
];

const LAMP = new Vector3(-1, 0.85, -0.75);
const CANDLES = [[-0.08, 1.02, -2.42], [-0.34, 0.9, -2.26], [-0.62, 1.02, -2.42]];
const TORCH_POWER = 24;
const LAYERS = 17;
const SIDE = 512;
/** How wide the beam is, as a slope from its axis. */
const BEAM = 0.8 / 1.8;
/** When the bulb has a bad contact, in seconds from the start of an outage. */
const DIPS = [[0, 0.06], [0.14, 0.19], [0.31, 9]];

export async function createSala(context: ChapterContext): Promise<Chapter> {
  const [image, models] = await Promise.all([readImage('sala.webp'), readModels('sala.bin')]);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const paper = canvas.getContext('2d', { willReadFrequently: true });
  if (!paper) throw new Error('no canvas to unpack the textures');
  // One cloth at a time, with a pause in between: the visitor is still playing the game before this one.
  const size = SIDE * SIDE * 4;
  const data = new Uint8Array(size * LAYERS);
  for (let layer = 0; layer < LAYERS; layer++) {
    paper.clearRect(0, 0, SIDE, SIDE);
    paper.drawImage(image, 0, -layer * SIDE);
    data.set(paper.getImageData(0, 0, SIDE, SIDE).data, layer * size);
    await breather(12);
  }
  image.close();
  const cloth = new DataArrayTexture(data, SIDE, SIDE, LAYERS);
  canvas.width = canvas.height = 0;
  cloth.colorSpace = SRGBColorSpace;
  cloth.wrapS = cloth.wrapT = RepeatWrapping;
  cloth.magFilter = LinearFilter;
  cloth.minFilter = LinearMipmapLinearFilter;
  cloth.generateMipmaps = true;
  cloth.anisotropy = 4;
  cloth.needsUpdate = true;
  context.renderer.initTexture(cloth);
  return new Sala(context, cloth, models);
}

class Sala implements Chapter {
  private readonly scene = new Scene();
  private readonly glow = new Scene();
  private readonly camera = new PerspectiveCamera(60, 1, 0.08, 30);
  private readonly torchEye = new PerspectiveCamera(62, 1, 0.12, 12);
  private readonly lampEye = new PerspectiveCamera(140, 1, 0.05, 8);
  private readonly shared: Record<string, IUniform>;
  private readonly materials: RawShaderMaterial[] = [];
  private readonly depth: RawShaderMaterial;
  private readonly torchMap: WebGLRenderTarget;
  private readonly lampMap: WebGLRenderTarget;
  private readonly image: WebGLRenderTarget;
  private readonly blurs: [WebGLRenderTarget, WebGLRenderTarget];
  private readonly blur = new FullscreenPass(BLUR, { tScene: { value: null }, uStep: { value: new Vector2() }, uCut: { value: 0 } });
  private readonly film = new FullscreenPass(FILM, { tScene: { value: null }, tGlow: { value: null }, uTime: { value: 0 }, uTall: { value: 0 }, uGrain: { value: 1 }, uSpot: { value: new Vector4(0, 0, 1, 0) }, uExact: { value: 0 }, uAspect: { value: 1 } });
  private readonly props = new Map<Prop, Mesh>();
  private readonly fort: Mesh;
  private readonly extra: BufferGeometry[] = [];
  private readonly ray = new Raycaster();
  private readonly random = seeded(1998);
  private readonly window = { half: 0.9, top: 0.57, bottom: 0.57 };
  private aspect = 1.6;
  private time = 0;
  private readonly aim = new Vector2(0.45, -0.25);
  private readonly swing = new Vector2();
  /** Where the light points: at what the visitor aims at, and at the middle when the scene ends. */
  private readonly held = new Vector2();
  private readonly heading = new Vector3();
  private readonly forward = new Vector3();
  private readonly from = new Vector3();
  private readonly lastPointer = new Vector2(9, 9);
  private still = 99;
  private awake = false;
  private sinceWake = 0;
  private power = 0;
  private lamp = 1;
  private outage = -1;
  private untilOutage = 11;
  private step = 0;
  private changed = false;
  private readonly knocks: { at: Vector3; out: boolean; age: number }[] = [];
  private knocked = 0;
  private waiting = 0;
  private answers = 0;
  private sincePress = 99;
  private sinceAnswer = 99;
  private nextAnswer = 0;
  private lampDirty = true;

  constructor(private readonly context: ChapterContext, private readonly cloth: DataArrayTexture, private readonly models: Map<string, BufferGeometry>) {
    const low = context.quality === 'low';
    const map = (size: number) => {
      const target = new WebGLRenderTarget(size, size, { depthBuffer: true, colorSpace: NoColorSpace });
      target.depthTexture = new DepthTexture(size, size, UnsignedIntType);
      target.depthTexture.format = DepthFormat;
      target.depthTexture.minFilter = target.depthTexture.magFilter = NearestFilter;
      return target;
    };
    this.torchMap = map(low ? 768 : 1536);
    this.lampMap = map(low ? 768 : 1536);
    this.image = new WebGLRenderTarget(2, 2, { type: HalfFloatType, samples: low ? 2 : 4, colorSpace: NoColorSpace });
    const half = () => new WebGLRenderTarget(2, 2, { type: HalfFloatType, depthBuffer: false, colorSpace: NoColorSpace });
    this.blurs = [half(), half()];

    this.shared = {
      tCloth: { value: cloth }, tTorchDepth: { value: this.torchMap.depthTexture }, tLampDepth: { value: this.lampMap.depthTexture },
      uTorchMatrix: { value: new Matrix4() }, uLampMatrix: { value: new Matrix4() }, uTorch: { value: new Vector4() }, uTorchX: { value: new Vector3() }, uTorchY: { value: new Vector3() }, uTorchZ: { value: new Vector3() },
      uLamp: { value: new Vector4(LAMP.x, LAMP.y, LAMP.z, 1) }, uCandle: { value: new Vector4(-0.34, 1.2, -2.24, 0.1) }, uNight: { value: 1 }, uTime: { value: 0 }, uPower: { value: 1 },
      uKnock: { value: new Vector4() }, uShake: { value: 0 }, uEye: { value: new Vector3() }, uSize: { value: 8 },
    };
    const room = (isCloth: boolean) => this.keep(new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: ROOM_VERTEX, fragmentShader: ROOM_FRAGMENT, side: DoubleSide, uniforms: { ...this.shared, uCloth: { value: isCloth ? 1 : 0 } } }));
    const [solid, soft] = [room(false), room(true)];
    this.depth = this.keep(new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: DEPTH_VERTEX, fragmentShader: DEPTH_FRAGMENT, side: DoubleSide }));

    const mesh = (name: string, material = solid) => {
      const geometry = models.get(name);
      if (!geometry) throw new Error(`sala.bin has no ${name}`);
      const made = new Mesh(geometry, material);
      made.frustumCulled = false;
      this.scene.add(made);
      return made;
    };
    mesh('room');
    mesh('mat');
    this.fort = mesh('fort', soft);
    for (const [prop, model] of [['chair', 'chair'], ['lump', 'lump'], ['plate', 'plate'], ['plate2', 'plate'], ['shoe', 'shoe'], ['shoe2', 'shoe'], ['daster', 'daster'], ['fan', 'fan']] as [Prop, string][]) this.props.set(prop, mesh(model));
    this.arrange();

    const light = { glslVersion: GLSL3, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, uniforms: this.shared } as const;
    const flames = new BufferGeometry();
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
    flames.setAttribute('position', new BufferAttribute(new Float32Array(CANDLES.flatMap(([x, y, z]) => corners.flatMap(() => [x, y + 0.17, z]))), 3));
    flames.setAttribute('uv', new BufferAttribute(new Float32Array(CANDLES.flatMap(() => corners.flat())), 2));
    flames.setIndex(CANDLES.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => k + i * 4)));
    const fire = new Mesh(flames, this.keep(new RawShaderMaterial({ ...light, vertexShader: FLAME_VERTEX, fragmentShader: FLAME_FRAGMENT })));
    const motes = new BufferGeometry();
    motes.setAttribute('position', new BufferAttribute(new Float32Array(Array.from({ length: (low ? 160 : 420) * 3 }, () => this.random())), 3));
    const dust = new Points(motes, this.keep(new RawShaderMaterial({ ...light, vertexShader: DUST_VERTEX, fragmentShader: DUST_FRAGMENT })));
    fire.frustumCulled = dust.frustumCulled = false;
    this.glow.add(fire, dust);
    this.extra.push(flames, motes);

    this.lampEye.position.copy(LAMP);
    this.lampEye.lookAt(LAMP.x + 0.5, LAMP.y - 0.75, LAMP.z + 1);
  }

  private keep(material: RawShaderMaterial) {
    this.materials.push(material);
    return material;
  }

  private get tall() {
    return this.aspect < 1;
  }

  /** Puts everything where it is after `step` changes. */
  private arrange() {
    const now = { ...HOME };
    for (let i = 0; i < this.step; i++) Object.assign(now, STEPS[i]);
    this.props.forEach((mesh, prop) => {
      const place = now[prop];
      mesh.visible = place !== null;
      if (!place) return;
      mesh.position.set(...place.at);
      mesh.rotation.y = (place.yaw * Math.PI) / 180;
      if (prop === 'lump') mesh.scale.setScalar(0.86);
    });
    this.lampDirty = true;
  }

  private change() {
    this.step = (this.step + 1) % (STEPS.length + 1);
    this.arrange();
  }

  resize(width: number, height: number) {
    this.aspect = width / height;
    this.lampDirty = true; // the rehearsal drew its shadows with half the room missing
    this.image.setSize(width, height);
    this.blurs.forEach((blur) => blur.setSize(Math.max(2, width >> 3), Math.max(2, height >> 3)));
    const { window, tall } = this;
    const span = tall ? 1.72 : Math.max(1.16, 1.86 / this.aspect);
    window.top = span * (tall ? 0.62 : 0.46);
    window.bottom = span - window.top;
    window.half = (span / 2) * this.aspect;
    this.shared.uSize.value = height * 0.0085;
  }

  update(frame: Frame, at: number) {
    const { shared } = this;
    this.time += frame.dt;
    const { time } = this;

    // The way in: dark first, then the click of the switch.
    if (at < 0.012) { this.awake = false; this.power = 0; this.sinceWake = 0; }
    else if (!this.awake && at > 0.03) {
      this.awake = true;
      this.sinceWake = 0;
      this.outage = -1;
      this.untilOutage = 9;
      this.context.cue('play-torch', { gain: 0.7, pan: 0.2 });
    }
    this.sinceWake += frame.dt;
    if (this.context.reducedMotion) { this.power = this.awake ? 1 : 0; this.lamp = 1; } else this.failing(frame.dt, frame.leave > 0);
    this.answering(frame.dt);

    this.look(frame, at);
    this.scene.updateMatrixWorld();

    // The end: everything else goes out, and the beam closes to one small circle.
    const out = 1 - smooth(0.04, 0.5, frame.leave);
    const flicker = 0.93 + 0.07 * Math.sin(time * 9.1) * Math.sin(time * 5.3 + 1);
    shared.uTime.value = time;
    shared.uLamp.value.w = out * 1.15 * this.lamp * (0.96 + 0.04 * Math.sin(time * 7.3) * Math.sin(time * 3.1));
    shared.uCandle.value.w = out * 0.085 * flicker;
    shared.uNight.value = out;
    shared.uPower.value = flicker;
    this.film.uniforms.uTime.value = time;
    this.film.uniforms.uTall.value = this.tall ? 1 : 0;
  }

  /** The bulb gives up for a moment, the room uses it. */
  private failing(dt: number, leaving: boolean) {
    const { context, random } = this;
    if (!this.awake) return;
    if (this.outage < 0) {
      this.power = this.sinceWake < 0.12 ? 0.35 : this.sinceWake < 0.17 ? 0.05 : 1;
      this.lamp += (1 - this.lamp) * Math.min(1, dt * 2.2);
      const listening = this.waiting > 0 || this.answers > 0;
      if (!listening && !leaving) this.untilOutage -= dt;
      if (this.untilOutage < 0) {
        this.outage = 0;
        this.changed = false;
      }
      return;
    }
    const before = this.outage;
    this.outage += dt;
    const { outage } = this;
    this.power = 0.8;
    for (const [start, end] of DIPS) if (outage >= start && outage < end) this.power = 0.03;
    if (outage > 0.31) this.power = 0;
    this.lamp += ((outage > 0.4 ? 0.16 : 1) - this.lamp) * Math.min(1, dt * 7);
    if (before < 0.55 && outage >= 0.55) context.cue('play-breath', { gain: 0.42, pan: 0.45, rate: 0.92 });
    if (!this.changed && outage > 1) {
      this.changed = true;
      this.change();
    }
    if (outage > 1.75) {
      this.outage = -1;
      this.sinceWake = 0;
      this.untilOutage = 8 + random() * 5;
      context.cue('play-torch', { gain: 0.65, pan: 0.2 });
    }
  }

  /** After a pause the same number of knocks comes back, from inside. */
  private answering(dt: number) {
    const { knocks, shared } = this;
    this.sincePress += dt;
    this.sinceAnswer += dt;
    if (this.waiting > 0 && this.sincePress > 1.7) {
      this.answers = Math.min(5, this.waiting);
      this.waiting = 0;
      this.nextAnswer = 0;
    }
    if (this.answers > 0) {
      this.nextAnswer -= dt;
      if (this.nextAnswer <= 0) {
        this.answers--;
        this.nextAnswer = 0.46;
        this.sinceAnswer = 0;
        knocks.push({ at: new Vector3(-0.42, 0.72, -0.35), out: true, age: 0 });
        this.lamp *= 0.62;
        this.context.cue('play-knock', { gain: 0.5, rate: 0.82, pan: 0.5 });
        if (this.answers === 0) this.untilOutage = Math.min(this.untilOutage, 2.6);
      }
    }
    for (let i = knocks.length - 1; i >= 0; i--) if ((knocks[i].age += dt) > 1.4) knocks.splice(i, 1);
    const last = knocks[knocks.length - 1];
    const push = last ? Math.exp(-last.age * 9) * Math.cos(last.age * 16) : 0;
    if (last) shared.uKnock.value.set(last.at.x, last.at.y, last.at.z, push * (last.out ? 0.085 : -0.075));
    else shared.uKnock.value.w = 0;
    shared.uShake.value = last ? Math.exp(-last.age * 3.2) : 0;
  }

  private look(frame: Frame, at: number) {
    const { camera, window, shared, aim, swing, held, heading, forward, from, time, tall } = this;
    const { pointer } = frame;
    const moved = Math.hypot(pointer.x - this.lastPointer.x, pointer.y - this.lastPointer.y);
    if (moved > 0.0015) this.still = this.lastPointer.x > 8 ? 99 : 0;
    this.lastPointer.set(pointer.x, pointer.y);
    this.still += frame.dt;

    // Nobody holding it: the light looks round by itself, and keeps coming back to the fort.
    const idle = this.still > 5;
    const goalX = idle ? (tall ? 0.05 : 0.38) + Math.sin(time * 0.31) * 0.42 : pointer.x;
    const goalY = idle ? (tall ? -0.38 : -0.18) + Math.sin(time * 0.23 + 1.3) * 0.22 : pointer.y;
    if (this.context.reducedMotion) aim.set(goalX, goalY);
    else {
      // A wrist, not a cursor: it starts at once, overshoots a little and settles.
      const pull = idle ? 5 : 210;
      swing.x += ((goalX - aim.x) * pull - swing.x * (idle ? 4.4 : 23)) * frame.dt;
      swing.y += ((goalY - aim.y) * pull - swing.y * (idle ? 4.4 : 23)) * frame.dt;
      aim.addScaledVector(swing, frame.dt);
    }

    const jolt = shared.uShake.value * 0.004;
    const step = clamp(at) * 0.34;
    camera.position.set(1.0 - 0.77 * step + Math.sin(time * 0.9) * 0.006, 0.95 + Math.sin(time * 1.8) * 0.006 + Math.sin(time * 61) * jolt, 2.35 - 0.62 * step);
    if (tall) camera.position.set(0.62 - 0.6 * step, 1.12, 2.72 - 0.62 * step);
    camera.up.set(0, 1, 0);
    if (tall) heading.set(-0.50, -0.02, -0.86);
    else heading.set(-0.771, -0.134, -0.623);
    heading.add(camera.position);
    heading.x += pointer.x * 0.03;
    heading.y += pointer.y * 0.015;
    camera.lookAt(heading);
    const { near, far } = camera;
    camera.projectionMatrix.makePerspective(-window.half * near, window.half * near, window.top * near, -window.bottom * near, near, far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    shared.uEye.value.copy(camera.position);

    const { leave } = frame;
    const steady = 1 - smooth(0.05, 0.72, leave);
    held.copy(aim).multiplyScalar(steady);
    const x = held.x * window.half + Math.sin(time * 1.7) * 0.004 * steady;
    const y = mix(-window.bottom, window.top, (held.y + 1) / 2) + Math.sin(time * 2.3 + 1) * 0.004 * steady;
    forward.set(x, y, -1).normalize().transformDirection(camera.matrixWorld);
    from.set(0.2, -0.2, -0.3).multiplyScalar(0.25 + 0.75 * steady).applyMatrix4(camera.matrixWorld);
    const { torchEye } = this;
    torchEye.position.copy(from);
    torchEye.lookAt(forward.multiplyScalar(3.4).add(camera.position));
    torchEye.updateMatrixWorld();
    shared.uTorchMatrix.value.multiplyMatrices(torchEye.projectionMatrix, torchEye.matrixWorldInverse);
    // A bulb that is out just then comes back on: the next scene needs its light.
    const power = mix(this.power, 1, smooth(0, 0.2, leave));
    shared.uTorch.value.set(from.x, from.y, from.z, TORCH_POWER * power);
    torchEye.matrixWorld.extractBasis(shared.uTorchX.value, shared.uTorchY.value, shared.uTorchZ.value);
    shared.uTorchZ.value.negate();

    const wide = BEAM / ((window.top + window.bottom) / 2);
    const radius = mix(wide, MEET.light.radius, smooth(0.12, 0.86, leave));
    shared.uTorchX.value.multiplyScalar(wide / radius);
    shared.uTorchY.value.multiplyScalar(wide / radius);
    this.film.uniforms.uSpot.value.set(held.x * this.aspect, held.y, radius, smooth(0.04, 0.6, leave));
    this.film.uniforms.uExact.value = smooth(0.62, 0.94, leave);
    this.film.uniforms.uAspect.value = this.aspect;
  }

  press() {
    const { camera, ray, held, fort, context } = this;
    this.knocked++;
    this.waiting++;
    this.sincePress = 0;
    this.answers = 0;
    ray.setFromCamera(held, camera);
    const hit = ray.intersectObject(fort)[0];
    // Wherever the light is, the knuckles go to the blankets.
    this.knocks.push({ at: hit?.point ?? new Vector3(-0.35, 0.7, -0.1), out: false, age: 0 });
    context.cue('play-knock', { gain: 0.75, rate: 0.98 + (this.knocked % 3) * 0.02, pan: 0.15 });
    if (!context.reducedMotion) return;
    // Without motion the answer and the change are simply there.
    this.waiting = 0;
    this.sinceAnswer = 0;
    this.change();
  }

  render(target: WebGLRenderTarget | null) {
    const { renderer } = this.context;
    const { scene, shared } = this;
    const { autoClear } = renderer;
    renderer.autoClear = true;
    scene.overrideMaterial = this.depth;
    if (this.lampDirty) {
      this.lampDirty = false;
      this.lampEye.updateMatrixWorld();
      shared.uLampMatrix.value.multiplyMatrices(this.lampEye.projectionMatrix, this.lampEye.matrixWorldInverse);
      renderer.setRenderTarget(this.lampMap);
      renderer.render(scene, this.lampEye);
    }
    if (shared.uTorch.value.w > 0.2) {
      renderer.setRenderTarget(this.torchMap);
      renderer.render(scene, this.torchEye);
    }
    scene.overrideMaterial = null;
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(this.image);
    renderer.render(scene, this.camera);
    renderer.autoClear = false;
    renderer.render(this.glow, this.camera);
    renderer.autoClear = autoClear;

    const { uniforms } = this.blur;
    const [a, b] = this.blurs;
    uniforms.tScene.value = this.image.texture;
    uniforms.uCut.value = 0.32;
    uniforms.uStep.value.set(1 / a.width, 0);
    this.blur.render(renderer, a);
    uniforms.tScene.value = a.texture;
    uniforms.uCut.value = 0;
    uniforms.uStep.value.set(0, 1 / a.height);
    this.blur.render(renderer, b);
    this.film.uniforms.tScene.value = this.image.texture;
    this.film.uniforms.tGlow.value = b.texture;
    this.film.render(renderer, target);
  }

  get shaders() {
    return [...this.materials, this.blur.material, this.film.material];
  }

  /** The line comes first: phones only have room for one, and it is the one that matters. */
  readout() {
    const line = this.waiting > 0 ? 'Listen' : this.answers > 0 || this.sinceAnswer < 6 ? 'Do not answer' : this.outage >= 0 ? 'Stay still' : 'It is quiet';
    return { a: line, b: `Knocks ${this.knocked}` };
  }

  dispose() {
    this.cloth.dispose();
    this.models.forEach((geometry) => geometry.dispose());
    this.extra.forEach((geometry) => geometry.dispose());
    this.materials.forEach((material) => material.dispose());
    for (const target of [this.torchMap, this.lampMap, this.image, ...this.blurs]) {
      target.depthTexture?.dispose();
      target.dispose();
    }
    this.blur.dispose();
    this.film.dispose();
  }
}
