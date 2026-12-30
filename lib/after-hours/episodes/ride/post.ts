import {
  LinearFilter,
  RGBAFormat,
  RGBFormat,
  UnsignedByteType,
  UnsignedInt101111Type,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { FullscreenPass } from '../../fullscreen';
import { COLOR, NOISE } from '../../glsl';
import type { Uniforms } from './shared';

const HEAD = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
`;

/** Long vertical smear: what a wet road does to every light above it. */
const SMEAR = /* glsl */ `
${HEAD}
uniform sampler2D tMap;
uniform float uStep, uTop;
void main() {
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = -7; i <= 7; i++) {
    float f = float(i);
    float w = exp(-f * f * 0.045);
    sum += min(textureLod(tMap, vec2(vUv.x, clamp(vUv.y + f * uStep, 0.0, uTop)), 0.0).rgb, vec3(12.0)) * w;
    total += w;
  }
  outColor = vec4(sum / total, 1.0);
}
`;

const DOWN = /* glsl */ `
${HEAD}
uniform sampler2D tMap;
uniform vec2 uTexel;
uniform float uFirst;
vec3 tap(vec2 o) {
  vec3 c = textureLod(tMap, vUv + o * uTexel, 0.0).rgb;
  if (uFirst > 0.5) {
    float l = max(c.r, max(c.g, c.b));
    c = min(c, vec3(9.0)) * smoothstep(1.05, 2.4, l);
  }
  return c;
}
void main() {
  vec3 c = tap(vec2(0.0)) * 4.0;
  c += tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0));
  outColor = vec4(c / 8.0, 1.0);
}
`;

const UP = /* glsl */ `
${HEAD}
uniform sampler2D tMap, tAdd;
uniform vec2 uTexel;
uniform float uMix;
void main() {
  vec3 c = vec3(0.0);
  c += textureLod(tMap, vUv + vec2(-2.0, 0.0) * uTexel, 0.0).rgb + textureLod(tMap, vUv + vec2(2.0, 0.0) * uTexel, 0.0).rgb;
  c += textureLod(tMap, vUv + vec2(0.0, -2.0) * uTexel, 0.0).rgb + textureLod(tMap, vUv + vec2(0.0, 2.0) * uTexel, 0.0).rgb;
  c += 2.0 * (textureLod(tMap, vUv + vec2(-1.0, 1.0) * uTexel, 0.0).rgb + textureLod(tMap, vUv + vec2(1.0, 1.0) * uTexel, 0.0).rgb);
  c += 2.0 * (textureLod(tMap, vUv + vec2(-1.0, -1.0) * uTexel, 0.0).rgb + textureLod(tMap, vUv + vec2(1.0, -1.0) * uTexel, 0.0).rgb);
  outColor = vec4(c / 12.0 * uMix + textureLod(tAdd, vUv, 0.0).rgb, 1.0);
}
`;

const COMPOSE = /* glsl */ `
${HEAD}
${COLOR}
${NOISE}
uniform sampler2D tScene, tInfo, tBloom, tBrush;
uniform vec2 uRes;
uniform float uInkWidth, uBloom, uDim;
/** Darkens the corner that holds the words: strength, and 1 for a tall screen. */
uniform vec2 uWords;
/** The headlight looking straight at us: place and radius in half screen heights, strength. */
uniform vec4 uFlare;
/** The tunnel's mouth, the same way, and how far the eye has opened up for the dark. */
uniform vec4 uMouth;
uniform float uExposure;

// Ink sits where the part, or the direction it faces, changes across the pixel.
float ink(vec2 uv) {
  float wobble = texture(tBrush, uv * vec2(1.7, 1.1)).g;
  vec2 r = uInkWidth * (0.55 + 0.95 * wobble) / uRes;
  float e = 0.0;
  vec4 a, b;
  #define PAIR(D) a = textureLod(tInfo, uv + D * r, 0.0); b = textureLod(tInfo, uv - D * r, 0.0); \
    e = max(e, max(smoothstep(0.015, 0.05, abs(a.z - b.z)), 0.75 * smoothstep(0.42, 0.72, length(a.xy - b.xy))) * max(a.w, b.w));
  PAIR(vec2(1.0, 0.0))
  PAIR(vec2(0.0, 1.0))
  #ifndef LIGHT
  // Open sky and flat paint are settled after two pairs; only edges pay for the diagonals.
  if (e > 0.0 && e < 0.95) {
    PAIR(vec2(0.707, 0.707))
    PAIR(vec2(0.707, -0.707))
  }
  #endif
  return e;
}

void main() {
  vec2 uv = vUv;
  vec4 info = textureLod(tInfo, uv, 0.0);
  // Edges of unlined, faraway shapes waver like a loaded brush.
  vec2 waver = (texture(tBrush, uv * vec2(2.3, 1.9)).rg - 0.5) * vec2(0.0016, 0.0022) * (1.0 - smoothstep(0.0, 0.05, info.w));
  vec3 c = texture(tScene, uv + waver).rgb;
  float line = ink(uv);
  c = mix(c, c * 0.10 + vec3(0.0035, 0.002, 0.009) * uDim, line * 0.94);
  c += texture(tBloom, uv).rgb * uBloom;
  c *= uExposure;
  if (uMouth.w > 0.001) {
    float away = length(((uv * 2.0 - 1.0) * vec2(uRes.x / uRes.y, 1.0) - uMouth.xy) * vec2(0.8, 1.0)) / uMouth.z;
    c += vec3(1.0, 0.50, 0.16) * uMouth.w * (0.75 * exp(-away * away * 0.9) + 0.30 * exp(-away * 0.75));
  }

  // Shoulder that keeps hue: bright paint stays paint, only lamps go to white.
  float peak = max(c.r, max(c.g, c.b));
  float mapped = peak < 0.62 ? peak : 0.62 + 0.38 * (1.0 - exp(-(peak - 0.62) / 0.62));
  c *= mapped / max(peak, 1e-4);
  c = mix(c, vec3(mapped), 0.55 * smoothstep(1.4, 6.0, peak));

  // Paper tooth and corner fall-off.
  float tooth = texture(tBrush, uv * uRes / vec2(1900.0, 760.0)).g - 0.5;
  c *= 1.0 + tooth * 0.045;
  vec2 q = uv - 0.5;
  c *= 1.0 - 0.42 * smoothstep(0.28, 0.80, length(q * vec2(1.0, 0.92)));
  float corner = mix(
    (1.0 - smoothstep(0.26, 0.60, uv.x)) * smoothstep(0.22, 0.66, uv.y),
    smoothstep(0.42, 0.72, uv.y), uWords.y);
  c *= 1.0 - uWords.x * corner;
  vec3 display = linearToSRGB(c);
  if (uFlare.w > 0.001) {
    // At full strength this is the disc the scene shares with the one before it.
    float d = length((uv * 2.0 - 1.0) * vec2(uRes.x / uRes.y, 1.0) - uFlare.xy);
    float r = uFlare.z;
    float core = 1.0 - smoothstep(r * 0.82, r, d);
    float halo = exp(-max(d - r * 0.8, 0.0) * 5.5 * mix(2.4, 1.0, smoothstep(0.0, 0.3, r)));
    vec3 flare = vec3(1.0, 0.965, 0.88) * core * smoothstep(0.05, 0.11, r) + vec3(1.0, 0.80, 0.52) * halo * 0.42;
    display = min(vec3(1.0), mix(display, vec3(0.0), core * smoothstep(0.05, 0.11, r) * uFlare.w) + flare * uFlare.w);
  }
  outColor = vec4(display, dot(display, vec3(0.299, 0.587, 0.114)));
}
`;

/**
 * Edge smoothing after the ink is on. Multisampling two float targets cost
 * more than the whole rest of the frame; this walks along each stair-step
 * instead. Alpha carries luma.
 */
const SMOOTH = /* glsl */ `
${HEAD}
${NOISE}
uniform sampler2D tMap;
uniform vec2 uRes;
uniform float uTime;
#define L(O) textureLod(tMap, vUv + (O) * px, 0.0).a
void main() {
  vec2 px = 1.0 / uRes;
  vec4 mid = textureLod(tMap, vUv, 0.0);
  float n = L(vec2(0.0, 1.0)), s = L(vec2(0.0, -1.0)), e = L(vec2(1.0, 0.0)), w = L(vec2(-1.0, 0.0));
  float high = max(mid.a, max(max(n, s), max(e, w)));
  float low = min(mid.a, min(min(n, s), min(e, w)));
  float range = high - low;
  vec2 shift = vec2(0.0);
  if (range > max(0.028, high * 0.11)) {
    float ne = L(vec2(1.0, 1.0)), nw = L(vec2(-1.0, 1.0)), se = L(vec2(1.0, -1.0)), sw = L(vec2(-1.0, -1.0));
    float across = abs(nw + ne - 2.0 * n) + 2.0 * abs(w + e - 2.0 * mid.a) + abs(sw + se - 2.0 * s);
    float upright = abs(nw + sw - 2.0 * w) + 2.0 * abs(n + s - 2.0 * mid.a) + abs(ne + se - 2.0 * e);
    bool flat2 = upright >= across;
    float a = flat2 ? s : w;
    float b = flat2 ? n : e;
    float ga = abs(a - mid.a), gb = abs(b - mid.a);
    float side = ga >= gb ? -1.0 : 1.0;
    float target = 0.5 * ((ga >= gb ? a : b) + mid.a);
    float limit = max(ga, gb) * 0.25;
    vec2 normal = flat2 ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
    vec2 along = flat2 ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec2 start = normal * side * 0.5;
    float back = 1.0, front = 1.0, endBack = 0.0, endFront = 0.0;
    bool doneBack = false, doneFront = false;
    for (int i = 0; i < STEPS; i++) {
      float stride = i < 3 ? 1.0 : 2.0;
      if (!doneBack) { endBack = L(start - along * back) - target; doneBack = abs(endBack) >= limit; if (!doneBack) back += stride; }
      if (!doneFront) { endFront = L(start + along * front) - target; doneFront = abs(endFront) >= limit; if (!doneFront) front += stride; }
      if (doneBack && doneFront) break;
    }
    float near = min(back, front);
    float end = back < front ? endBack : endFront;
    bool correct = (mid.a - target < 0.0) != (end < 0.0);
    float slide = correct ? 0.5 - near / (back + front) : 0.0;
    float sum = (2.0 * (n + s + e + w) + ne + nw + se + sw) / 12.0;
    float speck = smoothstep(0.0, 1.0, clamp(abs(sum - mid.a) / range, 0.0, 1.0));
    shift = normal * side * max(slide, speck * speck * 0.6);
  }
  vec3 c = textureLod(tMap, vUv + shift * px, 0.0).rgb;
  c += (hash21(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 160.0;
  outColor = vec4(c, 1.0);
}
`;

/** 32 bits a pixel with enough range for lamps; nothing here needs alpha. */
const light = { type: UnsignedInt101111Type, format: RGBFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false } as const;

export function createPost(shared: Uniforms, low: boolean) {
  const scene = new WebGLRenderTarget(4, 4, { ...light, count: 2, depthBuffer: true });
  scene.textures[1].type = UnsignedByteType;
  scene.textures[1].format = RGBAFormat;
  // Laid out exactly like the scene, so the graphics card can use one set of pipelines for both.
  const mirror = new WebGLRenderTarget(4, 4, { ...light, count: 2, depthBuffer: true });
  mirror.textures[1].type = UnsignedByteType;
  mirror.textures[1].format = RGBAFormat;
  const smearA = new WebGLRenderTarget(4, 4, light);
  const smearB = new WebGLRenderTarget(4, 4, light);
  const levels = low ? 4 : 5;
  const downs = Array.from({ length: levels }, () => new WebGLRenderTarget(4, 4, light));
  // The glow is gathered back only to quarter size; the finest level adds cost, not light.
  const ups = Array.from({ length: levels - 2 }, () => new WebGLRenderTarget(4, 4, light));
  const smear = new FullscreenPass(SMEAR, { tMap: { value: null }, uStep: { value: 0 }, uTop: { value: 1 } });
  const down = new FullscreenPass(DOWN, { tMap: { value: null }, uTexel: { value: new Vector2() }, uFirst: { value: 0 } });
  const up = new FullscreenPass(UP, { tMap: { value: null }, tAdd: { value: null }, uTexel: { value: new Vector2() }, uMix: { value: 1 } });
  const compose = new FullscreenPass((low ? '#define LIGHT\n' : '') + COMPOSE, {
    tScene: { value: scene.textures[0] },
    tInfo: { value: scene.textures[1] },
    tBloom: { value: ups[0].texture },
    tBrush: shared.tBrush,
    uRes: { value: new Vector2(1, 1) },
    uInkWidth: { value: 1.2 },
    uBloom: { value: 0.5 },
    uDim: shared.uDim,
    uWords: { value: new Vector2() },
    uFlare: { value: new Vector4() },
    uMouth: { value: new Vector4(0, 0, 1, 0) },
    uExposure: { value: 1 },
  });
  const inked = new WebGLRenderTarget(4, 4, { ...light, type: UnsignedByteType, format: RGBAFormat });
  const smooth = new FullscreenPass(`#define STEPS ${low ? 4 : 8}\n${SMOOTH}`, {
    tMap: { value: inked.texture },
    uRes: compose.uniforms.uRes,
    uTime: shared.uTime,
  });
  const passes = [smear, down, up, compose, smooth];
  const targets = [scene, mirror, smearA, smearB, inked, ...downs, ...ups];

  return {
    scene,
    mirror,
    /** For compiling them ahead of time. */
    materials: passes.map((pass) => pass.material),
    /** Somewhere to draw a finished picture nobody sees. */
    smearTarget: smearA,
    /** Mirrored world, crisp and smeared, for the road to sample. */
    crisp: mirror.texture as Texture,
    smeared: smearB.texture as Texture,
    resize(width: number, height: number) {
      const cap = low ? 0.72e6 : 1.85e6;
      const scale = Math.min(low ? 0.85 : 1, Math.sqrt(cap / (width * height)));
      const w = Math.max(2, Math.round(width * scale));
      const h = Math.max(2, Math.round(height * scale));
      scene.setSize(w, h);
      inked.setSize(w, h);
      const m = 0.38;
      mirror.setSize(Math.round(w * m), Math.round(h * m));
      smearA.setSize(Math.round(w * m), Math.round(h * 0.25));
      smearB.setSize(Math.round(w * m), Math.round(h * 0.25));
      downs.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
      ups.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2))));
      shared.uResolution.value.set(w, h);
      compose.uniforms.uRes.value.set(w, h);
      compose.uniforms.uInkWidth.value = Math.max(0.8, h / 1000);
    },
    /** The words sit top left on wide screens and across the top on tall ones. */
    words(strength: number, tall: boolean) {
      compose.uniforms.uWords.value.set(strength, tall ? 1 : 0);
    },
    flare(x: number, y: number, radius: number, strength: number) {
      compose.uniforms.uFlare.value.set(x, y, radius, strength);
    },
    mouth(x: number, y: number, radius: number, strength: number, exposure: number) {
      compose.uniforms.uMouth.value.set(x, y, Math.max(radius, 0.001), strength);
      compose.uniforms.uExposure.value = exposure;
    },
    /** Only what lies below the horizon can be seen in the road, so only that is drawn. `horizon` is 0..1 up the frame. */
    limitMirror(horizon: number) {
      const top = Math.min(1, Math.max(0.05, horizon + 0.02));
      mirror.scissorTest = true;
      mirror.scissor.set(0, 0, mirror.width, Math.ceil(mirror.height * top));
      smear.uniforms.uTop.value = top - 1.5 / mirror.height;
    },
    smear(renderer: WebGLRenderer) {
      smear.uniforms.tMap.value = mirror.texture;
      smear.uniforms.uStep.value = 0.0065;
      smear.render(renderer, smearA);
      smear.uniforms.tMap.value = smearA.texture;
      smear.uniforms.uStep.value = 0.019;
      smear.render(renderer, smearB);
    },
    finish(renderer: WebGLRenderer, target: WebGLRenderTarget | null) {
      let source: Texture = scene.textures[0];
      let sw = scene.width;
      let sh = scene.height;
      downs.forEach((t, i) => {
        down.uniforms.tMap.value = source;
        down.uniforms.uTexel.value.set(1 / sw, 1 / sh);
        down.uniforms.uFirst.value = i === 0 ? 1 : 0;
        down.render(renderer, t);
        source = t.texture;
        sw = t.width;
        sh = t.height;
      });
      for (let i = ups.length - 1; i >= 0; i--) {
        const from = i === ups.length - 1 ? downs[levels - 1] : ups[i + 1];
        up.uniforms.tMap.value = from.texture;
        up.uniforms.tAdd.value = downs[i + 1].texture;
        up.uniforms.uTexel.value.set(0.5 / from.width, 0.5 / from.height);
        up.uniforms.uMix.value = 0.95;
        up.render(renderer, ups[i]);
      }
      compose.render(renderer, inked);
      smooth.render(renderer, target);
    },
    dispose() {
      targets.forEach((t) => t.dispose());
      passes.forEach((p) => p.dispose());
    },
  };
}
