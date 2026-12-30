import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  RawShaderMaterial,
  RepeatWrapping,
  Scene,
  GLSL3,
  ClampToEdgeWrapping,
  UnsignedByteType,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { NOISE } from '../../glsl';
import { AIR, COMMON, glslColor, rawMaterial, type Uniforms } from './shared';

/**
 * Cloud field that repeats in x, evaluated only at stroke centres so every
 * brush dab carries one flat value.
 */
const FIELD = /* glsl */ `
${NOISE}
float pnoise(vec2 p, float period) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, period), x1 = mod(i.x + 1.0, period);
  return mix(mix(hash21(vec2(x0, i.y)), hash21(vec2(x1, i.y)), f.x), mix(hash21(vec2(x0, i.y + 1.0)), hash21(vec2(x1, i.y + 1.0)), f.x), f.y);
}
float pfbm(vec2 p, float period) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * pnoise(p, period); p = p * 2.0 + vec2(0.0, 7.3); period *= 2.0; a *= 0.5; }
  return v;
}
float field(vec2 uv) {
  float warp = pfbm(vec2(uv.x * 5.0, uv.y * 3.0) + vec2(0.0, 40.0), 5.0);
  float bands = pfbm(vec2(uv.x * 7.0, uv.y * 13.0 + warp * 4.2), 7.0);
  float mass = pfbm(vec2(uv.x * 4.0, uv.y * 4.5 + 11.0 + warp), 4.0);
  return clamp(bands * 0.68 + mass * 0.62 - 0.12, 0.0, 1.0);
}
`;

const STROKE_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
uniform float uCount, uFrom;
uniform vec2 uSize;
${FIELD}
out vec2 vLocal;
flat out vec4 vValue;
flat out float vSeed;
void main() {
  float copy = float(gl_InstanceID & 1);
  float id = uFrom + float(gl_InstanceID >> 1);
  vec2 r = hash22(vec2(id * 0.713 + 3.1, id * 0.291 + 7.7));
  vec2 r2 = hash22(vec2(id * 0.137 + 11.3, id * 0.913 + 1.9));
  float t = id / uCount;
  vec2 c = vec2(r.x, r.y * 1.08 - 0.04);
  float d = field(c);
  float below = field(c - vec2(0.0, 0.045));
  float gx = field(c + vec2(0.004, 0.0)) - field(c - vec2(0.004, 0.0));
  float gy = field(c + vec2(0.0, 0.008)) - field(c - vec2(0.0, 0.008));
  float slope = clamp(-gx / (abs(gy) + 0.02) * 0.6, -0.55, 0.55) + (r2.x - 0.5) * 0.22;
  float grow = mix(1.0, 0.26, sqrt(t));
  vec2 size = vec2(0.030, 0.021) * grow * (0.7 + 0.7 * r2.y);
  vec2 p = position.xy;
  vec2 o = vec2(cos(slope) * p.x * size.x * uSize.y / 1024.0 - sin(slope) * p.y * size.y * 0.25,
                sin(slope) * p.x * size.x * 4.0 + cos(slope) * p.y * size.y);
  vec2 at = c + o;
  at.x += copy * (c.x < 0.5 ? 1.0 : -1.0);
  vLocal = p;
  vSeed = r2.x * 40.0 + id;
  vValue = vec4(d + (r2.y - 0.5) * 0.035, r2.x, clamp(0.5 + (d - below) * 3.4, 0.0, 1.0), 1.0);
  gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0);
}
`;

const STROKE_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vLocal;
flat in vec4 vValue;
flat in float vSeed;
out vec4 outColor;
${NOISE}
void main() {
  float bristle = valueNoise(vec2(vLocal.x * 1.3 + vSeed, vLocal.y * 9.0 + vSeed));
  float edge = abs(vLocal.y) + bristle * 0.42;
  float ends = abs(vLocal.x) + valueNoise(vec2(vSeed, vLocal.y * 13.0)) * 0.55;
  float a = (1.0 - smoothstep(0.86, 0.96, edge)) * (1.0 - smoothstep(0.88, 0.98, ends));
  if (a < 0.02) discard;
  outColor = vec4(vValue.r + (bristle - 0.5) * 0.05, clamp(vValue.g + (bristle - 0.5) * 0.35, 0.0, 1.0), vValue.b, a);
}
`;

/**
 * Paints the shared brush texture once at load. R cloud density, G a random
 * tone per dab (used everywhere as hand-made grain), B light from below.
 */
export async function paintBrushTexture(renderer: WebGLRenderer, low: boolean, breathe: () => Promise<void>) {
  const target = new WebGLRenderTarget(low ? 2048 : 4096, low ? 512 : 1024, {
    type: UnsignedByteType,
    generateMipmaps: false,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    wrapS: RepeatWrapping,
    wrapT: ClampToEdgeWrapping,
    depthBuffer: false,
  });
  target.texture.wrapT = RepeatWrapping;
  target.texture.anisotropy = low ? 2 : 8;
  const strokes = low ? 9000 : 17000;
  const quad = new InstancedBufferGeometry();
  quad.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const slices = 8;
  quad.instanceCount = Math.ceil(strokes / slices) * 2;
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: STROKE_VERTEX,
    fragmentShader: STROKE_FRAGMENT,
    uniforms: { uCount: { value: strokes }, uFrom: { value: 0 }, uSize: { value: [4096, 1024] } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new Mesh(quad, material);
  mesh.frustumCulled = false;
  const scene = new Scene();
  scene.add(mesh);
  const camera = new Camera();
  await renderer.compileAsync(scene, camera);
  for (let i = 0; i < slices; i++) {
    const previous = renderer.getRenderTarget();
    const automatic = renderer.autoClear;
    renderer.setRenderTarget(target);
    if (i === 0) {
      renderer.setClearColor(0x808080, 1);
      renderer.clear();
    }
    renderer.autoClear = false;
    material.uniforms.uFrom.value = (i * quad.instanceCount) / 2;
    target.texture.generateMipmaps = i === slices - 1;
    renderer.render(scene, camera);
    renderer.autoClear = automatic;
    renderer.setRenderTarget(previous);
    await breathe();
  }
  quad.dispose();
  material.dispose();
  return target;
}

const SKY_VERTEX = /* glsl */ `
${COMMON}
out vec3 vDir;
void main() {
  mat4 back = inverse(projectionMatrix * mat4(mat3(viewMatrix)));
  vec4 p = back * vec4(position.xy, 1.0, 1.0);
  vDir = p.xyz / p.w;
  gl_Position = vec4(position.xy, 0.99999, 1.0);
}
`;

const SKY_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
in vec3 vDir;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;

float ridge(float az, float freq, float seed) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * valueNoise(vec2(az * freq + seed, seed)); freq *= 2.1; a *= 0.48; }
  return v;
}

// Skyline cells: x is azimuth, returns tower height and window light.
vec4 towers(float az, float el, float cell, float tall, float seed) {
  float id = floor(az / cell);
  float f = fract(az / cell);
  float h = hash21(vec2(id, seed));
  // The city stands inland, behind the houses, and once more small at the end of the coast.
  float at = id * cell;
  float cluster = exp(-pow((at + 0.35) / 0.36, 2.0)) + 0.6 * exp(-pow((at + 1.05) / 0.16, 2.0)) + 0.30 * exp(-pow((at - 0.55) / 0.2, 2.0));
  float height = tall * (0.16 + 0.84 * h * h) * (0.20 + 0.80 * cluster);
  float inset = 0.06 + 0.16 * hash21(vec2(id, seed + 4.0));
  float step2 = hash21(vec2(id, seed + 9.0)) > 0.6 && el > height * 0.8 ? 0.18 : 0.0;
  float body = step(inset + step2, f) * step(f, 1.0 - inset - step2) * step(el, height);
  vec2 grid = vec2(f * 5.0, el / (cell * 0.24));
  vec2 pane = fract(grid);
  float on = step(0.80 - 0.22 * uNight, hash21(floor(grid) + id * 13.0)) * step(0.28, pane.x) * step(0.42, pane.y);
  float warm = hash21(floor(grid) * 1.7 + id);
  return vec4(body, body * on, warm, height);
}

void main() {
  vec3 dir = normalize(vDir);
  dir.y *= uFlip;
  float el = dir.y;
  float az = atan(dir.x, -dir.z);
  float lod = uFlip < 0.0 ? 2.0 : 0.0;
  vec4 b = textureLod(tBrush, vec2(az / PI + 0.13, pow(max(el, 0.0) / 0.9, 0.62)), lod);
  // Every dab is either warm or cool, the way broken colour is laid down.
  float side = sunSide(dir);
  side = mix(side, soft(side + (b.g - 0.5) * 0.9, 0.5, 0.16), 0.85 * smoothstep(0.02, 0.10, el));
  float painted = el + (b.g - 0.5) * 0.085 * smoothstep(0.0, 0.16, el);
  vec3 c = skyRamp(painted, side);

  // Cloud banks: three flat tones, lit from under by the sun that has just gone.
  float cover = smoothstep(0.015, 0.09, el) * (1.0 - 0.75 * smoothstep(0.26, 0.62, el));
  float d = b.r + (cover - 1.0) * 0.16;
  float bank = cut(d, 0.485);
  float heavy = cut(d, 0.575);
  float lit = b.b * (1.0 - 0.45 * smoothstep(0.15, 0.6, el)) + (side - 0.35) * 0.22;
  vec3 shade = mix(meetSides(${glslColor('#22308e')}, ${glslColor('#8e2b1e')}, side), ${glslColor('#0b1138')}, uNight);
  shade = mix(shade, skyRamp(el * 1.25 + 0.03, side) * 0.72, smoothstep(0.10, 0.32, el));
  vec3 mid = mix(meetSides(${glslColor('#3550bc')}, ${glslColor('#e2551b')}, side), ${glslColor('#17225f')}, uNight) * (1.0 - 1.6 * uNight * (1.0 - uNight));
  vec3 hot = mix(meetSides(${glslColor('#e8742c')}, ${glslColor('#ffb640')}, side * side), ${glslColor('#33489c')}, uNight) * (1.0 - 1.6 * uNight * (1.0 - uNight));
  vec3 cloud = mix(shade, mid, cut(lit, 0.44) * (1.0 - 0.72 * smoothstep(0.13, 0.34, el)));
  cloud = mix(cloud, hot, cut(lit, 0.60) * (1.0 - 0.95 * smoothstep(0.08, 0.24, el)));
  float veil = mix(0.92, 0.38, smoothstep(0.12, 0.55, el));
  c = mix(c, cloud, bank * veil);
  c = mix(c, mix(shade, cloud, 0.55), heavy * 0.5 * veil);

  // Stars arrive with the dark.
  vec2 sg = vec2(az * 95.0, el * 95.0);
  vec2 sc = hash22(floor(sg));
  float star = smoothstep(0.11, 0.03, length(fract(sg) - 0.2 - 0.6 * sc)) * step(0.86, hash21(floor(sg) + 5.0));
  c += vec3(0.75, 0.85, 1.0) * star * smoothstep(0.55, 1.0, uNight) * smoothstep(0.10, 0.30, el) * (1.0 - bank * 0.9) * (0.3 + 0.7 * sc.x);

  if (el < 0.24) {
    vec3 air = skyRamp(0.05, side);
    float wob = (b.g - 0.5) * 0.004;
    // Hills inland, from the west round to the north; the sun has just gone down beyond their southern foot.
    float land = smoothstep(-2.25, -1.55, az) * (1.0 - smoothstep(0.35, 1.0, az));
    float foot = smoothstep(-2.42, -2.1, az) * (1.0 - smoothstep(0.7, 1.15, az));
    float peak = exp(-pow((az + 0.55) / 0.42, 2.0));
    float far1 = 0.010 * foot + (0.030 + 0.120 * pow(ridge(az, 2.6, 3.0), 1.4) + 0.085 * peak * (0.6 + 0.8 * ridge(az, 3.4, 5.0))) * land;
    float far2 = 0.005 * foot + (0.012 + 0.060 * ridge(az, 4.3, 9.0) + 0.045 * peak) * land;
    vec3 m1 = mix(mix(air, ${glslColor('#2f3f78')}, 0.74), ${glslColor('#141f55')}, uNight * 0.85);
    vec3 m2 = mix(mix(air, ${glslColor('#1c3a4a')}, 0.86), ${glslColor('#0b133c')}, uNight * 0.92);
    float back = step(0.0001, foot);
    c = mix(c, m1, cut(far1 - el + wob, 0.0) * back);
    float near2 = cut(far2 - el + wob, 0.0) * back;
    c = mix(c, m2, near2);
    // House lights climb the slopes in crooked strings.
    vec2 hg = vec2(az * 150.0, el * 170.0 + sin(az * 31.0) * 2.2);
    vec2 hc = hash22(floor(hg));
    float climb = el / max(far2, 0.004);
    float house = smoothstep(0.24, 0.08, length(fract(hg) - 0.25 - 0.5 * hc)) * step(0.60 + 0.36 * climb, hash21(floor(hg) + 3.0));
    c += mix(vec3(1.0, 0.55, 0.22), vec3(1.0, 0.86, 0.62), step(0.7, hc.y)) * house * near2 * uLamps;
    // Low land on the far side of the water.
    float isleAt = smoothstep(0.75, 1.1, az) * (1.0 - smoothstep(2.35, 2.75, az));
    float isle = (0.0045 + 0.012 * ridge(az, 5.0, 21.0)) * isleAt;
    float onIsle = cut(isle - el + wob * 0.5, 0.0) * step(0.001, isleAt);
    c = mix(c, mix(mix(air, ${glslColor('#2c2f7e')}, 0.62), ${glslColor('#0f1848')}, uNight * 0.85), onIsle);
    if (az > -1.6 && az < 1.0) {
      float town = smoothstep(-1.5, -1.1, az) * (1.0 - smoothstep(0.7, 0.95, az));
      vec4 t1 = towers(az, el, 0.0165, 0.145 * town, 1.0);
      vec4 t2 = towers(az + 0.004, el, 0.0112, 0.050 * town, 6.0);
      vec3 wall1 = mix(mix(air, ${glslColor('#2b2a6e')}, 0.80), ${glslColor('#0c1642')}, uNight * 0.9);
      vec3 wall2 = mix(mix(air, ${glslColor('#1d1c52')}, 0.90), ${glslColor('#080f30')}, uNight * 0.9);
      c = mix(c, wall1, t1.x);
      c += t1.y * mix(vec3(1.0, 0.55, 0.22), vec3(0.75, 0.85, 1.0), step(0.78, t1.z)) * 1.1 * uLamps;
      c = mix(c, wall2, t2.x);
      c += t2.y * mix(vec3(1.0, 0.60, 0.26), vec3(1.0, 0.85, 0.6), t2.z) * 1.3 * uLamps;
    }
    // Lamps along the island's waterline.
    float bead = fract(az * 170.0);
    float shore = smoothstep(0.34, 0.12, length(vec2(bead - 0.5, (el - 0.0030) * 170.0))) * step(0.36, hash11(floor(az * 170.0)));
    c += vec3(1.0, 0.55, 0.22) * 1.6 * shore * isleAt * uLamps;
  }
  c *= uDim;
  gColor = vec4(c, 1.0);
  gInfo = vec4(0.5, 0.5, 0.0, 0.0);
}
`;

export function createSky(shared: Uniforms) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const material = rawMaterial(shared, {
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    depthWrite: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  // Drawn after the solid world so covered pixels cost nothing.
  mesh.renderOrder = 5;
  return {
    mesh,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
