import {
  BackSide, Camera, Color, DataTexture, DoubleSide, DynamicDrawUsage, GLSL3, HalfFloatType, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute,
  Matrix4, Mesh, NoColorSpace, Quaternion, RawShaderMaterial, Scene, Vector2, Vector3, Vector4, WebGLRenderTarget, Euler, type BufferGeometry, type IUniform, type Texture,
} from 'three';
import { FullscreenPass } from '../../fullscreen';
import type { Frame } from '../../types';
import { CLOUD, clamp, mix, readModels, readTexture, seeded, smooth, type Chapter, type ChapterContext } from './chapter';
import { EYE, HARBOUR, PLATE, RIPPLES, SOLID_FRAGMENT, SOLID_VERTEX } from './harbour-shaders';

// Not My Trash: steer the little yellow boat, scoop, and the bay clears. The quay is
// a picture taken inside the game; the boat, the litter and the fish are its models.

const HUES = [0xffffff, 0xe8322a, 0xffc22c, 0x2f86d8, 0x3cb54a, 0xf47b20, 0xf27ab0, 0x8f5bd0, 0x3a55c0, 0xaab4c0, 0x4145ba, 0xa96f3c, 0xf0d4aa, 0x24a99c, 0xc033ac, 0x78c8d2].map((hex) => new Color(hex));
/** Which hues each kind of litter comes in. */
const LITTER: Record<string, number[]> = {
  wrapper: [2, 1, 3, 4, 5, 7, 14], bottle: [3, 1, 4, 15, 0], can: [1, 4, 3, 2, 5], cup: [1, 0, 0, 15, 1], bag: [0, 1, 3, 6, 4, 9], box: [0], slipper: [3, 1, 4, 6, 2, 10],
  jug: [0], crate: [0], tire: [0], sachet: [2, 1, 3, 4, 6, 7, 15], foam: [0], husk: [0], ball: [1, 3, 5, 2], basin: [1, 3, 4, 6, 13], sack: [0], chair: [0, 0, 3, 4, 1], bucket: [3, 1, 4, 9],
};
const FISH = ['tamban', 'danggit', 'molmol', 'clownfish'];

const BOAT = 1.28;
const BOW = 2.5 * BOAT;
const REACH = 6.2;
const FIELD = { left: -36, near: 9, width: 72, depth: 48 };
const RIPPLE_SIZE = { width: 288, height: 192 };

interface Piece {
  kind: string;
  slot: number;
  /** Where it was put, in parts of the view, so every screen shape gets a full bay. */
  u: number;
  v: number;
  home: Vector2;
  size: number;
  turn: number;
  tilt: number;
  phase: number;
  tint: Color;
  /** 0 floating, 1 on its way into the basket, 2 in the basket. */
  state: 0 | 1 | 2;
  t: number;
  from: Vector3;
  rest: Vector3;
}

interface Drop { at: Vector3; speed: Vector3; age: number; size: number }

class Herd {
  readonly geometry = new InstancedBufferGeometry();
  readonly place: InstancedBufferAttribute;
  readonly turn: InstancedBufferAttribute;
  readonly tint: InstancedBufferAttribute;
  readonly meshes: Mesh[];

  constructor(source: BufferGeometry, count: number, materials: RawShaderMaterial[]) {
    const { geometry } = this;
    geometry.setIndex(source.index);
    for (const name of ['position', 'normal', 'color']) geometry.setAttribute(name, source.getAttribute(name));
    const make = () => new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
    this.place = make();
    this.turn = make();
    this.tint = make();
    geometry.setAttribute('aPlace', this.place);
    geometry.setAttribute('aTurn', this.turn);
    geometry.setAttribute('aTint', this.tint);
    geometry.instanceCount = count;
    this.meshes = materials.map((material) => {
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      return mesh;
    });
  }

  set(i: number, at: Vector3, size: number, turn: Quaternion, here = 1, tint?: Color) {
    this.place.setXYZW(i, at.x, at.y, at.z, size);
    this.turn.setXYZW(i, turn.x, turn.y, turn.z, turn.w);
    this.tint.setXYZW(i, tint?.r ?? 1, tint?.g ?? 1, tint?.b ?? 1, here);
  }

  flush() {
    this.place.needsUpdate = this.turn.needsUpdate = this.tint.needsUpdate = true;
  }
}

const FINISH = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tScene;
uniform float uTall;
${CLOUD}
void main() { outColor = vec4(cloud(texture(tScene, vUv).rgb, 1.0, vec2(vUv.x, 1.0 - vUv.y), uTall, 0.95), 1.0); }
`;

const NOISE_SIDE = 256;
function createNoise() {
  const random = seeded(1565);
  const values = Uint8Array.from({ length: NOISE_SIDE * NOISE_SIDE }, () => random() * 256);
  const data = new Uint8Array(values.length * 4);
  const at = (x: number, y: number) => values[(y % NOISE_SIDE) * NOISE_SIDE + (x % NOISE_SIDE)];
  for (let i = 0; i < values.length; i++) {
    const [x, y] = [i % NOISE_SIDE, Math.floor(i / NOISE_SIDE)];
    data.set([at(x, y), at(x + 1, y), at(x, y + 1), at(x + 1, y + 1)], i * 4);
  }
  const texture = new DataTexture(data, NOISE_SIDE, NOISE_SIDE);
  texture.needsUpdate = true;
  return texture;
}

export async function createHarbour(context: ChapterContext): Promise<Chapter> {
  const [plate, models] = await Promise.all([readTexture('harbour.webp', { premultiply: true }), readModels('harbour.bin')]);
  context.renderer.initTexture(plate);
  return new Harbour(context, plate, models);
}

class Harbour implements Chapter {
  private readonly shared: Record<string, IUniform> = {
    uTime: { value: 0 }, uClean: { value: 0 }, uSun: { value: new Vector3() }, uView: { value: new Matrix4() },
  };
  private readonly noise = createNoise();
  private readonly back: FullscreenPass;
  private readonly finish = new FullscreenPass(FINISH, { tScene: { value: null }, uTall: { value: 0 } });
  private readonly ripples: FullscreenPass;
  private fields: [WebGLRenderTarget, WebGLRenderTarget];
  private readonly image = new WebGLRenderTarget(2, 2, { samples: 4, colorSpace: NoColorSpace });
  private readonly scene = new Scene();
  private readonly camera = new Camera();
  private readonly materials: RawShaderMaterial[];
  private readonly herds = new Map<string, Herd>();
  private readonly pieces: Piece[] = [];
  private readonly fish: { kind: string; slot: number; u: number; v: number; radius: number; speed: number; depth: number; phase: number; from: number }[] = [];
  private readonly drops: Drop[] = [];
  private readonly random = seeded(38);
  private readonly window = { half: 0.7, top: 0.28, bottom: 0.58 };
  private yaw = 0;
  private aspect = 1.6;
  private time = 0;
  private backlog = 0;
  private picked = 0;
  private clean = 0;
  private readonly boat = { x: 4, z: -25, heading: -0.55, speed: 0, turn: 0, dip: 9, load: 0 };
  private readonly hull = new Vector2();
  private readonly aim = new Vector2(4, -25);
  private readonly lastPointer = new Vector2(9, 9);
  private still = 99;
  private rest = 0;
  private readonly pokes = [0, 1, 2, 3].map(() => new Vector4());
  private leap = -1;
  private turnCount = 0;

  constructor(private readonly context: ChapterContext, private readonly plate: Texture, private readonly models: Map<string, BufferGeometry>) {
    const { shared } = this;
    const low = context.quality === 'low';
    this.back = new FullscreenPass(HARBOUR, {
      ...shared, tPlate: { value: plate }, tNoise: { value: this.noise }, tRipples: { value: null }, uWindow: { value: new Vector4() }, uEye: { value: new Vector3(0, EYE, 0) }, uYaw: { value: new Vector2(1, 0) },
      uField: { value: new Vector4(FIELD.left, FIELD.near, FIELD.width, FIELD.depth) }, uBoat: { value: new Vector4() }, uMark: { value: new Vector4() },
    });
    this.ripples = new FullscreenPass(RIPPLES, {
      tLast: { value: null }, uCell: { value: new Vector2(1 / RIPPLE_SIZE.width, 1 / RIPPLE_SIZE.height) }, uSpan: { value: new Vector2(FIELD.width, FIELD.depth) },
      uHull: { value: new Vector4() }, uSpeed: { value: 0 }, uPokes: { value: this.pokes },
    });
    const field = () => new WebGLRenderTarget(RIPPLE_SIZE.width, RIPPLE_SIZE.height, { type: HalfFloatType, depthBuffer: false, colorSpace: NoColorSpace });
    this.fields = [field(), field()];

    const material = (grow: number, swim: number) => new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader: SOLID_VERTEX, fragmentShader: SOLID_FRAGMENT, transparent: true, depthWrite: true, side: grow ? BackSide : DoubleSide,
      uniforms: { ...shared, uGrow: { value: grow }, uSwim: { value: swim } },
    });
    const [solid, line, swimmer] = (this.materials = [material(0, 0), material(0.045, 0), material(0, 1)]);

    const add = (name: string, geometry: BufferGeometry, count: number, look: RawShaderMaterial[], order: number) => {
      const herd = new Herd(geometry, count, look);
      herd.meshes.forEach((mesh) => { mesh.renderOrder = order; this.scene.add(mesh); });
      this.herds.set(name, herd);
    };
    const model = (name: string) => {
      const geometry = models.get(name);
      if (!geometry) throw new Error(`harbour.bin has no ${name}`);
      return geometry;
    };

    const { random } = this;
    const kinds = Object.keys(LITTER);
    const small = ['wrapper', 'bottle', 'cup', 'bag', 'sachet', 'slipper', 'can', 'foam'];
    const counts = new Map<string, number>();
    const heaps = Array.from({ length: 9 }, () => [random() * 1.7 - 0.85, 0.1 + random() * 0.8]);
    for (let i = 0; i < (low ? 76 : 112); i++) {
      const kind = random() < 0.62 ? small[Math.floor(random() * small.length)] : kinds[Math.floor(random() * kinds.length)];
      const slot = counts.get(kind) ?? 0;
      counts.set(kind, slot + 1);
      const heap = heaps[i % heaps.length];
      const spread = random() < 0.6 ? 0.24 : 0;
      const u = spread ? heap[0] + (random() + random() - 1) * spread * 1.7 : random() * 1.9 - 0.95;
      const v = spread ? heap[1] + (random() + random() - 1) * spread : random();
      this.pieces.push({
        kind, slot, u: clamp(u, -0.96, 0.96), v: clamp(v), home: new Vector2(), size: 1.15 + random() * 0.4, turn: random() * 6.28, tilt: random() * 0.5 - 0.25, phase: random() * 6.28,
        tint: HUES[LITTER[kind][Math.floor(random() * LITTER[kind].length)]], state: 0, t: 0, from: new Vector3(), rest: new Vector3(),
      });
    }
    counts.forEach((count, kind) => add(kind, model(kind), count, [solid, line], 3));

    const shoal = low ? 16 : 28;
    for (let i = 0; i < shoal; i++) {
      this.fish.push({ kind: FISH[i % 4], slot: Math.floor(i / 4), u: random() * 1.8 - 0.9, v: random(), radius: 2 + random() * 4, speed: (0.25 + random() * 0.3) * (random() < 0.5 ? -1 : 1), depth: 0.5 + random() * 0.9, phase: random() * 6.28, from: 0.3 + (i / shoal) * 0.55 });
    }
    FISH.forEach((kind) => add(kind, model(kind), Math.ceil(shoal / 4), [swimmer], 1));
    add('boat', model('boat'), 1, [solid], 2);
    add('rider', model('rider'), 1, [solid], 2);

    const ball = new IcosahedronGeometry(0.11, 1);
    const white = new Float32Array(ball.getAttribute('position').count * 4).fill(1);
    ball.setAttribute('color', new BufferAttribute(white, 4));
    ball.deleteAttribute('uv');
    models.set('drop', ball);
    add('drop', ball, 48, [solid], 4);
  }

  private get tall() {
    return this.aspect < 1;
  }

  /** From parts of the view to a place on the water. */
  private spot(u: number, v: number, into: Vector2) {
    const { half, bottom } = this.window;
    const down = mix(bottom * 0.84, 0.2, v);
    const z = EYE / down;
    into.set(u * half * z * 0.93, -z);
    return this.keep(into, 3);
  }

  /** Nothing goes through the quay wall. */
  private keep(at: Vector2, room: number) {
    const [c, s] = [Math.cos(this.yaw), Math.sin(this.yaw)];
    for (const [nx, nz, distance] of [[-0.784, 0.622, 45.94], [0.675, 0.737, 147.49]]) {
      const x = at.x * c - at.y * s;
      const z = at.x * s + at.y * c;
      const gap = x * nx + z * nz + distance - room;
      if (gap >= 0) continue;
      at.x -= gap * (nx * c + nz * s);
      at.y -= gap * (nz * c - nx * s);
    }
    return at;
  }

  resize(width: number, height: number) {
    this.aspect = width / height;
    this.image.setSize(width, height);
    const { window, tall } = this;
    const span = tall ? 1.16 : 0.86;
    window.top = span * (tall ? 0.43 : 0.33);
    window.bottom = span - window.top;
    window.half = (span / 2) * this.aspect;
    // Look as far right as the picture goes: that is where the barangay is.
    this.yaw = Math.min(tall ? 0.62 : 0.3, Math.atan(PLATE.half * 0.8) - Math.atan(window.half));
    for (const piece of this.pieces) if (piece.state === 0) this.spot(piece.u, piece.v, piece.home);
    const [c, s] = [Math.cos(this.yaw), Math.sin(this.yaw)];
    const sun = [0.62, 0.62, 0.48];
    this.shared.uSun.value.set(sun[0] * c + sun[2] * s, sun[1], -sun[0] * s + sun[2] * c).normalize();
  }

  update(frame: Frame, at: number) {
    this.time += frame.dt;
    const { window, boat } = this;
    const eye: Vector3 = this.back.uniforms.uEye.value;
    eye.set((clamp(at) - 0.5) * 2.4 + frame.pointer.x * 0.5, EYE, 0);

    const moved = Math.hypot(frame.pointer.x - this.lastPointer.x, frame.pointer.y - this.lastPointer.y);
    if (moved > 0.0015) this.still = this.lastPointer.x > 8 ? 99 : 0;
    this.lastPointer.set(frame.pointer.x, frame.pointer.y);
    if (this.still < 5) {
      const down = Math.max(0.19, -mix(-window.bottom, window.top, (frame.pointer.y + 1) / 2));
      const reach = EYE / Math.min(down, window.bottom * 0.86);
      this.aim.set(clamp(frame.pointer.x, -0.94, 0.94) * window.half * reach + eye.x, -reach);
      this.keep(this.aim, 5);
    }
    if (this.context.reducedMotion && this.still < 5) this.settle();

    this.backlog = Math.min(0.1, this.backlog + frame.dt);
    while (this.backlog >= 1 / 60) {
      this.backlog -= 1 / 60;
      this.step(1 / 60);
    }

    const { uniforms } = this.back;
    this.shared.uTime.value = this.time;
    this.shared.uClean.value = this.clean;
    uniforms.uWindow.value.set(-window.half, window.half, -window.bottom, window.top);
    uniforms.uYaw.value.set(Math.cos(this.yaw), Math.sin(this.yaw));
    uniforms.uBoat.value.set(boat.x, boat.z, Math.sin(boat.heading), Math.cos(boat.heading));
    const calling = this.still < 5 ? smooth(1.5, 5, Math.hypot(this.aim.x - boat.x, this.aim.y - boat.z)) * 0.8 : 0;
    uniforms.uMark.value.set(this.aim.x, this.aim.y, calling, 1.5);
    uniforms.tRipples.value = this.fields[0].texture;
    this.finish.uniforms.uTall.value = this.tall ? 1 : 0;

    const view: Matrix4 = this.shared.uView.value;
    const near = 1;
    view.makePerspective(-window.half * near, window.half * near, window.top * near, -window.bottom * near, near, 240);
    view.multiply(new Matrix4().makeTranslation(-eye.x, -eye.y, -eye.z));
    this.pose();
  }

  /** Without motion the boat is simply where the pointer put it. */
  private settle() {
    const { boat, aim } = this;
    boat.x = aim.x;
    boat.z = aim.y;
    this.still = 6;
  }

  private step(dt: number) {
    const { boat, aim, hull } = this;
    this.still += dt;
    this.rest -= dt;
    // Left alone, the boat potters over to the next heap by itself.
    if (this.still >= 5 && this.rest < 0) {
      this.rest = 7;
      const next = this.nearest(boat.x, boat.z).find((piece) => Math.hypot(piece.home.x - boat.x, piece.home.y - boat.z) > 7);
      if (next) aim.copy(next.home);
      else this.spot(this.random() * 1.4 - 0.5, this.random() * 0.7, aim);
      this.keep(aim, 6);
    }
    const [dx, dz] = [aim.x - boat.x, aim.y - boat.z];
    const away = Math.hypot(dx, dz);
    const auto = this.still >= 5;
    let error = 0;
    if (away > 1.2) {
      error = Math.atan2(dx, dz) - boat.heading;
      error = Math.atan2(Math.sin(error), Math.cos(error));
    }
    boat.turn += (clamp(error * 3.4, -2.6, 2.6) * (auto ? 0.45 : 1) - boat.turn) * Math.min(1, dt * 9);
    boat.heading += boat.turn * dt;
    const want = away > 1.2 ? Math.min(auto ? 2.6 : 12, away * 1.7) * Math.max(0.12, Math.cos(error)) : 0;
    boat.speed += (want - boat.speed) * Math.min(1, dt * 3.2);
    boat.dip += dt;
    hull.set(boat.x, boat.z);
    boat.x += Math.sin(boat.heading) * boat.speed * dt;
    boat.z += Math.cos(boat.heading) * boat.speed * dt;
    const kept = this.keep(new Vector2(boat.x, boat.z), 4.5);
    boat.x = kept.x;
    boat.z = kept.y;

    this.clean += (this.picked / this.pieces.length - this.clean) * Math.min(1, dt * 1.9);
    for (const piece of this.pieces) {
      if (piece.state !== 1) continue;
      piece.t += dt / 0.46;
      if (piece.t >= 1) piece.state = 2;
    }
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      drop.age += dt;
      drop.speed.y -= 17 * dt;
      drop.at.addScaledVector(drop.speed, dt);
      if (drop.at.y < -0.1) this.drops.splice(i, 1);
    }
    if (this.leap >= 0) this.leap += dt;

    const { uniforms } = this.ripples;
    const local = (x: number, z: number) => [x - FIELD.left, -z - FIELD.near];
    uniforms.uHull.value.set(...local(hull.x, hull.y), ...local(boat.x + Math.sin(boat.heading) * 1.6, boat.z + Math.cos(boat.heading) * 1.6));
    uniforms.uSpeed.value = clamp(boat.speed / 9);
    uniforms.tLast.value = this.fields[0].texture;
    // Switched off during the rehearsal, it would only wipe the field, and an empty field is a clean bay.
    if (this.ripples.material.visible) {
      this.ripples.render(this.context.renderer, this.fields[1]);
      this.fields.reverse();
    }
    this.pokes.forEach((poke) => poke.set(0, 0, 1, 0));
  }

  private nearest(x: number, z: number) {
    const far = ({ home }: Piece) => (home.x - x) ** 2 + (home.y - z) ** 2;
    return this.pieces.filter(({ state }) => state === 0).sort((a, b) => far(a) - far(b));
  }

  press() {
    const { boat, random, context } = this;
    const [fx, fz] = [Math.sin(boat.heading), Math.cos(boat.heading)];
    const mouth = new Vector2(boat.x + fx * (BOW + 1), boat.z + fz * (BOW + 1));
    boat.dip = 0;
    boat.speed += 3.5;
    // Everything close comes in. If the boat is in open water, the three nearest pieces drift over, so a press never does nothing.
    const found = this.nearest(mouth.x, mouth.y).filter(({ home }, i) => i < 3 || (i < 10 && home.distanceTo(mouth) < REACH));
    found.forEach((piece, i) => {
      piece.state = 1;
      piece.t = -i * 0.07;
      piece.from.set(piece.home.x, 0, piece.home.y);
      const pile = this.picked + i;
      piece.rest.set((random() - 0.5) * 1.5, 0.12 + Math.min(0.5, pile * 0.03) + random() * 0.2, 1.7 + random() * 1.3);
    });
    this.picked += found.length;
    this.pokes[0].set(mouth.x - FIELD.left, -mouth.y - FIELD.near, 3.4, 1);
    found.slice(0, 3).forEach(({ home }, i) => this.pokes[i + 1].set(home.x - FIELD.left, -home.y - FIELD.near, 1.5, 0.8));
    const done = found.length > 0 && this.picked === this.pieces.length;
    if (done || (found.length === 0 && (this.leap < 0 || this.leap > 1.6))) this.leap = 0;
    for (let i = 0; i < 16 && this.drops.length < 48; i++) {
      const angle = random() * 6.28;
      this.drops.push({ at: new Vector3(mouth.x + Math.cos(angle) * 0.8, 0.1, mouth.y + Math.sin(angle) * 0.8), speed: new Vector3(Math.cos(angle) * (1 + random() * 2.6), 4 + random() * 4.5, Math.sin(angle) * (1 + random() * 2.6)), age: 0, size: 0.6 + random() * 1.3 });
    }
    // With no pointer to follow, the boat goes on to the next heap.
    if (this.still >= 5) this.rest = 0.5;
    const pan = clamp(boat.x / (this.window.half * -boat.z), -1, 1) * 0.6;
    context.cue(this.turnCount++ % 2 ? 'play-scoop-2' : 'play-scoop-1', { gain: 0.6, rate: 0.95 + random() * 0.1, pan });
    if (done || found.length > 5 || found.length === 0) context.cue('play-splash', { gain: done ? 0.6 : 0.35, pan, delay: 0.16 });
    if (context.reducedMotion) {
      for (let i = 0; i < 90; i++) this.step(1 / 60);
      this.clean = this.picked / this.pieces.length;
    }
  }

  private pose() {
    const { boat, time, herds } = this;
    const turn = new Quaternion();
    const euler = new Euler(0, 0, 0, 'YXZ');
    const at = new Vector3();
    const dip = Math.sin(clamp(boat.dip / 0.62) * Math.PI) * 0.24;
    const place = new Vector3(boat.x, Math.sin(time * 1.7) * 0.05 + 0.06 - dip * 0.4, boat.z);
    euler.set(Math.sin(time * 1.3) * 0.018 + dip - boat.speed * 0.006, boat.heading, Math.sin(time * 1.1 + 1) * 0.025 + boat.turn * 0.05);
    const stance = new Quaternion().setFromEuler(euler);
    herds.get('boat')?.set(0, place, BOAT, stance);
    herds.get('rider')?.set(0, at.copy(place).setY(place.y + Math.abs(Math.sin(time * 2.2)) * 0.03), BOAT, stance);

    const gone = new Vector3(0, -50, 0);
    let heaped = 0;
    for (const piece of this.pieces) if (piece.state === 2) heaped++;
    let buried = heaped - 16; // only the top of the pile is worth drawing
    for (const piece of this.pieces) {
      const herd = herds.get(piece.kind);
      if (!herd) continue;
      if (piece.state === 0 || (piece.state === 1 && piece.t <= 0)) {
        at.set(piece.home.x + Math.sin(time * 0.31 + piece.phase) * 0.35, Math.sin(time * 1.5 + piece.phase) * 0.05 + 0.02, piece.home.y + Math.cos(time * 0.27 + piece.phase) * 0.35);
        euler.set(piece.tilt + Math.sin(time * 1.2 + piece.phase) * 0.08, piece.turn + Math.sin(time * 0.2 + piece.phase) * 0.4, Math.sin(time * 1.4 + piece.phase * 2) * 0.09);
        herd.set(piece.slot, at, piece.size, turn.setFromEuler(euler), 1, piece.tint);
        continue;
      }
      if (piece.state === 2 && buried-- > 0) {
        herd.set(piece.slot, gone, 0, turn, 0);
        continue;
      }
      const home = piece.rest.clone().multiplyScalar(BOAT).applyQuaternion(stance).add(place);
      const t = piece.state === 2 ? 1 : clamp(piece.t);
      at.lerpVectors(piece.from, home, t * t * (3 - 2 * t));
      at.y += Math.sin(t * Math.PI) * 2.6;
      euler.set(piece.tilt * 2 + t * 5, piece.turn + boat.heading, t * 4);
      turn.setFromEuler(euler);
      herd.set(piece.slot, at, piece.size * mix(1, 0.86, t), turn, 1, piece.tint);
    }

    const shoal = new Vector2();
    this.fish.forEach((fish, i) => {
      const herd = herds.get(fish.kind);
      const here = smooth(fish.from, fish.from + 0.12, this.clean);
      this.spot(fish.u, fish.v, shoal);
      const angle = time * fish.speed + fish.phase;
      at.set(shoal.x + Math.cos(angle) * fish.radius, -fish.depth, shoal.y + Math.sin(angle) * fish.radius * 0.7);
      let pitch = 0;
      // The whole bay is clean: they jump, one after the other.
      const jump = this.leap >= 0 ? (this.leap - (i % 9) * 0.13) / 1.05 : -1;
      if (jump > 0 && jump < 1 && i < 18) {
        at.y += Math.sin(jump * Math.PI) * 3.4;
        pitch = -Math.cos(jump * Math.PI) * 0.9;
      }
      euler.set(pitch, Math.atan2(-Math.sin(angle) * fish.speed, Math.cos(angle) * 0.7 * fish.speed), 0);
      herd?.set(fish.slot, at, fish.kind === 'molmol' ? 1.25 : 1.75, turn.setFromEuler(euler), here);
    });

    const drops = herds.get('drop');
    turn.identity();
    for (let i = 0; i < 48; i++) {
      const drop = this.drops[i];
      drops?.set(i, drop?.at ?? gone, drop?.size ?? 0, turn, drop ? 0.85 : 0);
    }
    herds.forEach((herd) => herd.flush());
  }

  render(target: WebGLRenderTarget | null) {
    const { renderer } = this.context;
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.image);
    renderer.clear(false, true, false);
    this.back.render(renderer, this.image);
    renderer.render(this.scene, this.camera);
    renderer.autoClear = autoClear;
    this.finish.uniforms.tScene.value = this.image.texture;
    this.finish.render(renderer, target);
  }

  get shaders() {
    return [...this.materials, this.back.material, this.finish.material, this.ripples.material];
  }

  readout() {
    return { a: `Bay ${Math.round((this.picked / this.pieces.length) * 100)}% clean`, b: `Picked up ${this.picked}` };
  }

  dispose() {
    this.plate.dispose();
    this.noise.dispose();
    this.models.forEach((geometry) => geometry.dispose());
    this.herds.forEach(({ geometry }) => geometry.dispose());
    this.materials.forEach((material) => material.dispose());
    this.fields.forEach((field) => field.dispose());
    this.image.dispose();
    [this.back, this.finish, this.ripples].forEach((pass) => pass.dispose());
  }
}
