import { GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Camera, CustomBlending, DynamicDrawUsage, Mesh, OneFactor, OneMinusSrcAlphaFactor, RawShaderMaterial, Scene, Sphere, Vector3, Vector4, type Texture, type WebGLRenderTarget } from 'three';
import type { Frame } from '../../types';
import { FullscreenPass } from '../../fullscreen';
import { NOISE } from '../../glsl';
import { CLOUD, clamp, mix, readJson, readTexture, seeded, smooth, type Chapter, type ChapterContext } from './chapter';
import { FPS, LANES, LINE, ReefBattle, type Clip, type Unit } from './reef-battle';

// Bagani: a lane battle on the reef at Mactan. The painting and the
// fighters come straight from the game. Colours stay display-encoded all the way,
// like any 2D game, so nothing here is converted.

type Cell = [x: number, y: number, w: number, h: number, footX: number, footY: number];
interface Atlas { size: [number, number]; units: Record<Unit, Partial<Record<Clip, Cell[]>>> }

const PAINTING = { width: 2172, height: 724, horizon: 122 };
const MAX = 260;

/** What one instance is. */
const enum Kind { Fighter, Shadow, Mirror, Ring, Spark, Lane, Arrow, Drops, Bar }

const FIELD = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tPainting;
uniform vec4 uView;    // left, top, width, height of what is seen, in pixels of the painting
uniform float uTime;
uniform float uTall;   // 1 on phones
uniform float uPress;
uniform vec2 uPressAt;
uniform vec3 uFrame;   // how many frames wide and high the picture is, and how far it has become the scene with words on it
${NOISE}
${CLOUD}
vec3 paint(vec2 p) { return texture(tPainting, clamp(p / vec2(${PAINTING.width}.0, ${PAINTING.height}.0), 0.001, 0.999)).rgb; }

void main() {
  vec2 p = vec2(uView.x + vUv.x * uView.z, uView.y + (1.0 - vUv.y) * uView.w);
  p.y = min(p.y, 2.0 * ${PAINTING.height}.0 - p.y); // below its lower edge the sand goes on
  vec2 q = p;
  vec3 raw = paint(p);
  // Water is where blue beats red. Rocks, sand and leaves stay still.
  float wet = smoothstep(0.02, 0.14, raw.b - raw.r) * smoothstep(118.0, 150.0, p.y);
  float deep = (p.y - ${PAINTING.horizon}.0) / 600.0;
  float size = mix(0.25, 1.0, clamp(deep * 1.6, 0.0, 1.0));
  vec2 flow = vec2(valueNoise(p * vec2(0.012, 0.034) / size + vec2(uTime * 0.35, uTime * 0.2)), valueNoise(p * vec2(0.016, 0.04) / size - vec2(uTime * 0.28, uTime * 0.33))) - 0.5;
  q += flow * vec2(15.0, 7.0) * size * wet;
  // Palms in the morning wind.
  float leaf = smoothstep(0.0, 0.08, raw.g - max(raw.r, raw.b) + 0.03) * (1.0 - smoothstep(150.0, 230.0, p.y)) * step(1200.0, p.x);
  q.x += leaf * sin(uTime * 1.3 + p.x * 0.012) * 2.6 * (1.0 - smoothstep(10.0, 150.0, p.y));
  vec3 color = paint(q);

  if (p.y < 0.0) {
    // Phones see more sky than the painter painted.
    vec3 top = vec3(0.40, 0.52, 0.75);
    float up = clamp(-p.y / 420.0, 0.0, 1.0);
    vec3 sky = mix(top, vec3(0.10, 0.20, 0.42), pow(up, 0.6));
    float cloud = smoothstep(0.52, 0.78, fbm(vec2(p.x * 0.0042 + uTime * 0.004, p.y * 0.012))) * (1.0 - up);
    // The painted sky goes on as its own reflection and runs out softly, but over the palms only its topmost rows.
    float palms = smoothstep(1330.0, 1380.0, q.x);
    vec2 mirror = vec2(q.x / ${PAINTING.width}.0, min(-p.y, mix(90.0, 9.0, palms)) / ${PAINTING.height}.0);
    vec3 painted = textureLod(tPainting, mirror, palms * clamp(-p.y / 9.0, 0.0, 4.0)).rgb;
    color = mix(sky + cloud * vec3(0.30, 0.18, 0.15), painted, smoothstep(mix(-110.0, -24.0, smoothstep(1860.0, 1910.0, q.x)), -2.0, p.y)); // the tallest ones are cut off there
  }

  // Light sliding over the ripples, strongest where the sand shows through.
  float ripple = abs(valueNoise(p * vec2(0.020, 0.052) + vec2(uTime * 0.5, -uTime * 0.36)) - valueNoise(p * vec2(0.024, 0.047) - vec2(uTime * 0.42, uTime * 0.3)));
  float line = smoothstep(0.075, 0.0, ripple);
  float shine = dot(color, vec3(0.3, 0.6, 0.1));
  color += line * wet * smoothstep(0.32, 0.75, shine) * vec3(0.17, 0.18, 0.13);

  // The ring where the visitor pressed.
  float d = length((p - uPressAt) * vec2(1.0, 2.4));
  float ring = uPress < 1.0 ? exp(-pow((d - uPress * 190.0) / 9.0, 2.0)) * (1.0 - uPress) : 0.0;
  color += ring * vec3(0.55, 0.52, 0.40);

  outColor = vec4(cloud(color, 1.0, (vec2(vUv.x, 1.0 - vUv.y) - 0.5) * uFrame.xy + 0.5, uTall, 0.88 * uFrame.z), 1.0);
}
`;

const VERTEX = /* glsl */ `
precision highp float;
in vec2 position;
in vec4 aRect;   // x, y, width, height in pixels of the painting; a negative width mirrors
in vec4 aCell;   // x, y, width, height in pixels of the atlas
in vec4 aLook;   // kind, strength, water line (0..1 down the sprite), a number of its own
uniform vec4 uView;
out vec2 vAt;
out vec2 vCell;
out vec2 vScreen;
flat out vec4 vLook;
flat out vec4 vBox;
uniform vec2 uAtlas;
void main() {
  vAt = position;
  vLook = aLook;
  vBox = aCell;
  vCell = (aCell.xy + position * aCell.zw) / uAtlas;
  vec2 p = aRect.xy + position * aRect.zw;
  vec2 screen = (p - uView.xy) / uView.zw;
  vScreen = screen;
  gl_Position = vec4(screen.x * 2.0 - 1.0, 1.0 - screen.y * 2.0, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vAt;
in vec2 vCell;
flat in vec4 vLook;
flat in vec4 vBox;
uniform sampler2D tFighters;
uniform vec2 uAtlas;
uniform float uTime;
uniform float uTall;
in vec2 vScreen;
uniform vec3 uFrame;
out vec4 outColor;
${NOISE}
${CLOUD}
vec4 sprite(vec2 uv) {
  vec2 half_ = 0.75 / uAtlas;
  return texture(tFighters, clamp(uv, vBox.xy / uAtlas + half_, (vBox.xy + vBox.zw) / uAtlas - half_));
}
const vec3 SEA = vec3(0.25, 0.58, 0.55);

void main() {
  float kind = vLook.x, k = vLook.y;
  vec4 c = vec4(0.0);
  if (kind < 0.5) {
    float line = vLook.z + sin(vAt.x * 14.0 + uTime * 3.0 + vLook.w) * 0.006;
    float under = smoothstep(line - 0.006, line + 0.008, vAt.y);
    vec2 bend = vec2(sin(vAt.y * 46.0 + uTime * 4.0 + vLook.w), 0.0) * 2.4 * under / uAtlas;
    c = sprite(vCell + bend);
    c.rgb = mix(c.rgb, SEA * c.a, under * 0.62);
    c *= 1.0 - under * 0.45;
    if (k < 0.99) c = vec4(mix(vec3(0.36, 0.42, 0.40) * c.a, c.rgb, k), c.a); // the crowd far up the beach
  } else if (kind < 1.5) {
    vec2 p = vAt * 2.0 - 1.0;
    c.a = (1.0 - smoothstep(0.25, 1.0, length(p))) * 0.42 * k;
    c.rgb = vec3(0.02, 0.10, 0.12) * c.a;
  } else if (kind < 2.5) {
    float fade = 1.0 - vAt.y;
    vec2 bend = vec2(sin(vAt.y * 30.0 + uTime * 3.4 + vLook.w) * 4.0 * vAt.y, 0.0) / uAtlas;
    vec4 s = sprite(vec2(vCell.x, (2.0 * vBox.y + vBox.w) / uAtlas.y - vCell.y) + bend);
    c = vec4(mix(s.rgb, SEA * 0.7 * s.a, 0.45), s.a) * fade * fade * 0.34 * k;
  } else if (kind < 3.5) {
    vec2 p = vAt * 2.0 - 1.0;
    float r = length(p) + (valueNoise(p * 4.0 + uTime * 1.6 + vLook.w) - 0.5) * 0.28;
    float wave = fract(uTime * 0.8 + vLook.w);
    float a = exp(-pow((r - 0.52) / 0.09, 2.0)) * 0.75 + exp(-pow((r - mix(0.5, 0.95, wave)) / 0.06, 2.0)) * (1.0 - wave) * 0.5;
    c = vec4(vec3(0.93, 0.98, 0.95), 1.0) * clamp(a, 0.0, 1.0) * k;
  } else if (kind < 4.5) {
    vec2 p = vAt * 2.0 - 1.0;
    float age = vLook.z, r = length(p), a = atan(p.y, p.x);
    float spoke = pow(abs(cos(a * 3.5 + vLook.w * 6.0)), 12.0);
    float reach = mix(0.35, 1.0, sqrt(age));
    float star = smoothstep(reach, reach * 0.3, r) * spoke * step(age * 0.75, r) + exp(-r * r * 26.0) * (1.0 - age);
    c = vec4(mix(vec3(1.0, 0.98, 0.86), vec3(1.0, 0.74, 0.28), age), 1.0) * clamp(star * (1.0 - age * age) * 1.4, 0.0, 1.0) * k;
  } else if (kind < 5.5) {
    float edge = smoothstep(0.0, 0.42, vAt.y) * smoothstep(1.0, 0.58, vAt.y);
    float net = smoothstep(0.10, 0.0, abs(valueNoise(vAt * vec2(26.0, 5.0) + uTime * 0.7) - valueNoise(vAt * vec2(23.0, 6.0) - uTime * 0.6)));
    c = vec4(1.0, 0.93, 0.70, 1.0) * edge * (0.16 + net * 0.40) * k * smoothstep(0.0, 0.16, vAt.x) ;
  } else if (kind < 6.5) {
    vec2 p = vec2(vAt.x, abs(vAt.y - 0.5) * 2.0);
    float bar = abs(p.x - 0.18 - p.y * 0.52);
    c = vec4(1.0, 0.95, 0.78, 1.0) * smoothstep(0.17, 0.10, bar) * smoothstep(1.0, 0.92, p.y) * k;
  } else if (kind < 7.5) {
    float age = vLook.z;
    for (int i = 0; i < 9; i++) {
      vec2 h = hash22(vec2(float(i) * 7.3, vLook.w * 31.0));
      vec2 at = vec2(0.5 + (h.x - 0.5) * (0.35 + age * 0.75), 0.96 - (0.35 + h.y * 1.25) * age * (1.5 - age * 1.35));
      vec2 d = (vAt - at) * vec2(1.0, 0.8);
      c += vec4(0.92, 0.99, 0.97, 1.0) * smoothstep(0.055 * (1.1 - age) * (0.5 + h.y), 0.0, length(d));
    }
    c = clamp(c, 0.0, 1.0) * k;
  } else {
    vec2 p = vAt;
    vec3 on = vLook.w > 0.5 ? vec3(0.36, 0.82, 0.36) : vec3(0.86, 0.27, 0.22);
    float frame = step(0.03, p.x) * step(p.x, 0.97) * step(0.22, p.y) * step(p.y, 0.78);
    c = vec4(mix(vec3(0.12, 0.07, 0.05), mix(vec3(0.25, 0.16, 0.12), on, step(p.x, 0.03 + 0.94 * vLook.z)), frame), 1.0) * k;
  }
  if (c.a < 0.004) discard;
  outColor = vec4(cloud(c.rgb, c.a, (vScreen - 0.5) * uFrame.xy + 0.5, uTall, 0.88 * uFrame.z), c.a);
}
`;

/** How far out the water reaches at a height of the painting: read off the picture. */
const SHORE: [number, number][] = [[150, 1240], [185, 1500], [240, 1690], [295, 1780], [340, 1800], [390, 1830], [430, 1900], [465, 1950], [500, 1920], [550, 1870], [600, 1780], [640, 1775], [690, 1690], [724, 1560]];
function shoreAt(y: number) {
  const i = SHORE.findIndex(([at]) => at > y);
  if (i <= 0) return SHORE[i === 0 ? 0 : SHORE.length - 1][1];
  const [a, b] = [SHORE[i - 1], SHORE[i]];
  return mix(a[1], b[1], (y - a[0]) / (b[0] - a[0]));
}

export async function createBagani({ renderer, reducedMotion, cue }: ChapterContext): Promise<Chapter> {
  const [painting, fighters, atlas] = await Promise.all([readTexture('reef.webp'), readTexture('fighters.webp', { premultiply: true }), readJson<Atlas>('fighters.json')]);
  renderer.initTexture(painting);
  renderer.initTexture(fighters);
  return new Bagani(painting, fighters, atlas, reducedMotion, cue, renderer);
}

class Bagani implements Chapter {
  private readonly view = new Vector4(0, 0, 1, 1);
  private readonly frame = { value: new Vector3(1, 1, 1) };
  private readonly field: FullscreenPass;
  private readonly scene = new Scene();
  private readonly camera = new Camera();
  private readonly geometry = new InstancedBufferGeometry();
  private readonly material: RawShaderMaterial;
  private readonly rects = new InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(DynamicDrawUsage);
  private readonly cells = new InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(DynamicDrawUsage);
  private readonly looks = new InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(DynamicDrawUsage);
  private count = 0;
  private readonly battle = new ReefBattle();
  private readonly crowd: { x: number; y: number; scale: number; unit: Unit; shift: number }[] = [];
  private readonly splashes: { x: number; row: number; age: number; seed: number }[] = [];
  private aspect = 1.6;
  private time = 0;
  private backlog = 0;
  private lane = 2;
  private lanePower = 0;
  private sincePress = 9;
  private fresh: { fighter: ReturnType<ReefBattle['send']>; until: number } | null = null;
  private lastClash = -1;
  private seed = 0;

  constructor(
    painting: Texture,
    private readonly fighters: Texture,
    private readonly atlas: Atlas,
    private readonly still: boolean,
    private readonly cue: ChapterContext['cue'],
    private readonly renderer: ChapterContext['renderer']
  ) {
    this.field = new FullscreenPass(FIELD, {
      tPainting: { value: painting }, uView: { value: this.view }, uTime: { value: 0 }, uTall: { value: 0 }, uPress: { value: 1 }, uPressAt: { value: [0, 0] }, uFrame: this.frame,
    });
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.geometry.boundingSphere = new Sphere(); // flat corners have no sphere of their own
    this.geometry.setAttribute('aRect', this.rects);
    this.geometry.setAttribute('aCell', this.cells);
    this.geometry.setAttribute('aLook', this.looks);
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false, transparent: true, side: 2,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      uniforms: { tFighters: { value: fighters }, uAtlas: { value: atlas.size }, uView: { value: this.view }, uTime: { value: 0 }, uTall: { value: 0 }, uFrame: this.frame },
    });
    const mesh = new Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);

    const random = seeded(27);
    for (let i = 0; i < 34; i++) {
      const y = 206 + (i / 34) * 62 + random() * 5;
      const units: Unit[] = ['spear', 'kampilan', 'spear'];
      this.crowd.push({ x: shoreAt(y) + 26 + random() * 330, y, scale: 0.26 + (y - 206) * 0.0026, unit: units[i % 3], shift: random() * 9 });
    }
    // The visitor arrives in the middle of it, not before it starts.
    for (let i = 0; i < 60 * 7; i++) this.battle.step(1 / 60, 0.6, 850, 2010);
    this.battle.held = 0;
    this.battle.clashes = [];
  }

  private get tall() {
    return this.aspect < 1;
  }

  private rowY(row: number) {
    return this.tall ? 342 + row * 96 : 408 + row * 91;
  }

  private rowScale(row: number) {
    return 0.86 + row * 0.075;
  }

  resize(width: number, height: number) {
    this.aspect = width / height;
  }

  update(frame: Frame, at: number) {
    const { view, battle } = this;
    this.time += frame.dt;
    // It comes out of a screen in the scene before, still rolling, and comes to rest.
    const near = 1 + 0.07 * (1 - frame.enter) ** 3;
    if (this.tall) {
      // The painting fills the lower part; the sky above it is made up in the shader.
      view.w = (PAINTING.height / 0.6) * near;
      view.y = PAINTING.height - view.w * 0.965;
    } else {
      view.w = Math.min(PAINTING.height, (PAINTING.width - 60) / this.aspect) * near;
      view.y = PAINTING.height - view.w;
    }
    view.z = view.w * this.aspect;
    const pan = (clamp(at) - 0.5) * (this.tall ? 60 : 130) + frame.pointer.x * 10;
    view.x = clamp(LINE - view.z * (this.tall ? 0.56 : 0.63) + pan, 0, PAINTING.width - view.z);
    const [wide, high] = frame.spread;
    view.x -= (view.z * (wide - 1)) / 2;
    view.y -= (view.w * (high - 1)) / 2;
    view.z *= wide;
    view.w *= high;
    this.frame.value.set(wide, high, smooth(0.05, 0.9, frame.enter));

    const pointed = (view.y + (0.5 - frame.pointer.y / 2) * view.w - this.rowY(0) + 48) / (this.rowY(1) - this.rowY(0));
    const over = pointed > -0.7;
    const lane = clamp(Math.floor(pointed), 0, LANES - 1);
    if (over && lane !== this.lane) {
      this.lane = lane;
      battle.lead(lane);
    }
    this.lanePower += ((over ? 1 : 0.35) - this.lanePower) * (this.still ? 1 : 1 - Math.exp(-frame.dt * 8));
    // A tap can arrive a moment before the smoothed pointer does. The new warrior is already running, and turns into the right lane.
    if (this.fresh) {
      if (this.time > this.fresh.until || this.fresh.fighter.leaving) this.fresh = null;
      else this.fresh.fighter.lane = this.lane;
    }

    this.sincePress += frame.dt;
    this.advance(frame.dt, at);
    this.build();

    const { uniforms } = this.field;
    uniforms.uTime.value = this.time;
    uniforms.uTall.value = this.tall ? 1 : 0;
    uniforms.uPress.value = clamp(this.sincePress / 0.7);
    this.material.uniforms.uTime.value = this.time;
    this.material.uniforms.uTall.value = uniforms.uTall.value;
  }

  private advance(dt: number, at: number) {
    const { view, battle } = this;
    this.backlog = Math.min(0.1, this.backlog + dt);
    while (this.backlog >= 1 / 60) {
      this.backlog -= 1 / 60;
      battle.step(1 / 60, smooth(0.1, 0.9, at), view.x, view.x + view.z);
    }
    for (const fighter of battle.fighters) {
      if (fighter.clip === 'run' && this.depth(fighter.x, fighter.row) > 5 && Math.floor(fighter.t * 2.6) !== Math.floor((fighter.t - dt) * 2.6)) this.splash(fighter.x, fighter.row);
    }
    for (let i = this.splashes.length - 1; i >= 0; i--) if ((this.splashes[i].age += dt * 2.4) > 1) this.splashes.splice(i, 1);
    if (battle.clashes.length) {
      const { x, blocked } = battle.clashes[0];
      // The battle is silent by itself. Steel is heard for a moment after the visitor sent a warrior.
      if (this.sincePress < 2.6 && this.time - this.lastClash > 0.55) {
        this.lastClash = this.time;
        const names = ['play-clash-1', 'play-clash-2', 'play-clash-3'] as const;
        this.cue(names[this.seed++ % 3], { gain: blocked ? 0.42 : 0.26, rate: 0.94 + (this.seed % 5) * 0.03, pan: clamp((x - view.x) / view.z) * 1.4 - 0.7 });
      }
      battle.clashes = [];
    }
  }

  private splash(x: number, row: number) {
    if (this.splashes.length < 26) this.splashes.push({ x, row, age: 0, seed: (this.seed = (this.seed * 7 + 3) % 97) / 97 });
  }

  private depth(x: number, row: number) {
    return smooth(0, 240, shoreAt(this.rowY(row)) - x) * 31;
  }

  press() {
    const { view, battle, lane } = this;
    const edge = view.x + view.z;
    const fighter = battle.send(lane, edge - 24, lane);
    this.fresh = { fighter, until: this.time + 0.45 };
    this.sincePress = 0;
    this.field.uniforms.uPressAt.value = [edge - 40, this.rowY(lane)];
    for (let i = 0; i < 3; i++) this.splash(edge - 30 - i * 26, lane);
    this.cue('play-send', { gain: 0.38, rate: 0.97 + (this.seed++ % 3) * 0.03, pan: 0.4 });
    // Without motion every press shows the next moment of the battle.
    if (this.still) for (let i = 0; i < 70; i++) battle.step(1 / 60, 0.6, view.x, edge);
  }

  private put(kind: Kind, x: number, y: number, w: number, h: number, strength: number, line = 0, own = 0, cell?: Cell) {
    if (this.count >= MAX) return;
    const i = this.count++ * 4;
    const [rects, cells, looks] = [this.rects.array, this.cells.array, this.looks.array];
    rects[i] = x; rects[i + 1] = y; rects[i + 2] = w; rects[i + 3] = h;
    if (cell) for (let k = 0; k < 4; k++) cells[i + k] = cell[k];
    looks[i] = kind; looks[i + 1] = strength; looks[i + 2] = line; looks[i + 3] = own;
  }

  private cell(unit: Unit, clip: Clip, t: number): Cell {
    const clips = this.atlas.units[unit];
    const cells = clips[clip] ?? clips.idle ?? [];
    if (clip === 'idle') {
      const beat = [0, 1, 2, 1];
      return cells[beat[Math.floor(t * 4) % 4]];
    }
    const i = Math.floor(t * (clip === 'run' ? 15 : FPS));
    return cells[clip === 'run' ? i % cells.length : Math.min(i, cells.length - 1)];
  }

  /** Everything on the reef, back to front. */
  private build() {
    const { battle, view, time } = this;
    this.count = 0;
    for (const { x, y, scale, unit, shift } of this.crowd) {
      const cell = this.cell(unit, 'idle', time * 0.7 + shift);
      this.put(Kind.Fighter, x + cell[4] * scale, y - cell[5] * scale, -cell[2] * scale, cell[3] * scale, 0.72, 2, shift, cell);
    }

    const row = this.lane;
    const y = this.rowY(row);
    this.put(Kind.Lane, view.x + view.z * 0.24, y - 44, view.z * 0.78, 66, this.lanePower);
    const rush = Math.max(0, 1 - this.sincePress / 0.6);
    for (let i = 0; i < 3; i++) {
      const beat = (time * 0.7 + i / 3) % 1;
      this.put(Kind.Arrow, view.x + view.z * (0.972 - i * 0.028) - rush * 60, y - 21, 20, 26, this.lanePower * (0.3 + 0.6 * Math.sin(beat * Math.PI) + rush));
    }

    const order = [...battle.fighters].sort((a, b) => a.row - b.row || b.side - a.side || a.x - b.x);
    for (const fighter of order) {
      const scale = this.rowScale(fighter.row);
      const foot = this.rowY(fighter.row);
      const depth = this.depth(fighter.x, fighter.row) * scale;
      this.put(Kind.Shadow, fighter.x - 52 * scale, foot - 9, 104 * scale, 20 * scale, 1);
      if (depth < 3) continue;
      const cell = this.cell(fighter.unit, fighter.clip, fighter.t);
      const facing = fighter.leaving ? -fighter.side : fighter.side;
      this.put(Kind.Mirror, fighter.x - facing * cell[4] * scale, foot - depth * 0.4, facing * cell[2] * scale, cell[3] * scale * 0.62, 1, 0, fighter.full, cell);
    }
    for (const fighter of order) {
      const scale = this.rowScale(fighter.row);
      const foot = this.rowY(fighter.row);
      const depth = this.depth(fighter.x, fighter.row) * scale;
      const cell = this.cell(fighter.unit, fighter.clip, fighter.t);
      const facing = fighter.leaving ? -fighter.side : fighter.side;
      const top = foot + depth * 0.55 - cell[5] * scale;
      const line = depth < 2 ? 2 : (foot - depth * 0.35 - top) / (cell[3] * scale);
      this.put(Kind.Fighter, fighter.x - facing * cell[4] * scale, top, facing * cell[2] * scale, cell[3] * scale, 1, line, fighter.x * 0.01, cell);
      if (depth > 4) this.put(Kind.Ring, fighter.x - 46 * scale, foot - depth * 0.35 - 13 * scale, 92 * scale, 27 * scale, 0.75, 0, (fighter.full * 0.37 + fighter.lane * 0.21) % 1);
      if (fighter.hp < fighter.full && !fighter.leaving) this.put(Kind.Bar, fighter.x - 21, top - 14, 42, 9, 0.95, clamp(fighter.hp / fighter.full), fighter.side < 0 ? 1 : 0);
    }
    for (const { x, row: at, age, seed } of this.splashes) this.put(Kind.Drops, x - 34, this.rowY(at) - 52, 68, 60, 0.9, age, seed);
    for (const { x, row: at, age, blocked } of battle.sparks) {
      const size = (blocked ? 92 : 66) * this.rowScale(at);
      this.put(Kind.Spark, x - size / 2, this.rowY(at) - 78 * this.rowScale(at) - size / 2, size, size, blocked ? 1 : 0.75, clamp(age / 0.34), (x * 0.13) % 1);
    }
    this.geometry.instanceCount = this.count;
    for (const attribute of [this.rects, this.cells, this.looks]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.count * 4);
      attribute.needsUpdate = true;
    }
  }

  render(target: WebGLRenderTarget | null) {
    this.field.render(this.renderer, target);
    const { autoClear } = this.renderer;
    this.renderer.autoClear = false;
    this.renderer.render(this.scene, this.camera);
    this.renderer.autoClear = autoClear;
  }

  get shaders() {
    return [this.field.material, this.material];
  }

  readout() {
    return { a: `Warriors ${this.battle.warriors}`, b: `Held ${this.battle.held}` };
  }

  dispose() {
    this.field.uniforms.tPainting.value.dispose();
    this.fighters.dispose();
    this.field.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
