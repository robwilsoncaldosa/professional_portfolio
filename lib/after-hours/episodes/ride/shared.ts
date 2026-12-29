import {
  Color,
  DataTexture,
  DataUtils,
  FloatType,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  NearestFilter,
  RGBAFormat,
  ShaderMaterial,
  DoubleSide,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
  type ShaderMaterialParameters,
  type Texture,
} from 'three';
import { NOISE } from '../../glsl';

/** Road samples kept on the GPU, in metres relative to the bike. */
export const PATH_START = -170;
export const PATH_STEP = 2;
export const PATH_COUNT = 512;
export const LAMP_GAP = 30;
/** Half width of the coast road and of the street in Pasil. */
export const ROAD_HALF = 8;
export const STREET_HALF = 3;
/** The street runs from the quay to the coast road, which it meets at u = 0. */
export const STREET_LENGTH = 74;
/** Where the scooter is parked, in metres before the coast road. */
export const PARKED = 36;

/** Warm lights in the street: [lateral, height, along, strength]. */
export const STREET_LIGHTS: readonly (readonly [number, number, number, number])[] = [
  [2.35, 2.15, -38.2, 1.25],
  [-2.7, 2.5, -45.5, 0.8],
  [2.6, 2.6, -52.5, 0.75],
  [-2.6, 2.6, -31.6, 0.95],
  [2.6, 2.5, -17.5, 0.85],
  [-2.2, 4.4, -66, 1.1],
  [-2.6, 2.6, -8, 0.7],
];

const linear = (hex: string) => new Color(hex);
export const glslColor = (hex: string) => {
  const c = linear(hex);
  return `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`;
};

/** Sky gradients from horizon to zenith: toward the sun, away from it, at dusk and at night. */
const RAMPS = [
  ['#ffd79a', '#ffa052', '#f2603c', '#b53a63', '#5a2a72', '#251a4e', '#12102b'],
  ['#e08a86', '#bd6088', '#7f448c', '#48317a', '#2a215a', '#17143c', '#0e0d25'],
  ['#5a5a9c', '#3f4c90', '#253a78', '#15285a', '#0d1a41', '#080f29', '#050a1b'],
  ['#2f4f8c', '#24427e', '#193166', '#10224c', '#0b183a', '#070e26', '#050919'],
];
const RAMP_STOPS = [0, 0.04, 0.095, 0.17, 0.28, 0.48, 1];

function rampTexture() {
  const width = 256;
  const data = new Uint16Array(width * RAMPS.length * 4);
  RAMPS.forEach((row, y) => {
    const stops = row.map(linear);
    for (let x = 0; x < width; x++) {
      const e = x / (width - 1);
      const i = Math.min(RAMP_STOPS.findLastIndex((s) => s <= e), stops.length - 2);
      const k = (e - RAMP_STOPS[i]) / (RAMP_STOPS[i + 1] - RAMP_STOPS[i]);
      const c = stops[i].clone().lerp(stops[i + 1], k);
      data.set([c.r, c.g, c.b, 1].map((v) => DataUtils.toHalfFloat(v)), (y * width + x) * 4);
    }
  });
  const texture = new DataTexture(data, width, RAMPS.length, RGBAFormat, HalfFloatType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createUniforms() {
  const path = new DataTexture(new Float32Array(PATH_COUNT * 4), PATH_COUNT, 1, RGBAFormat, FloatType);
  path.minFilter = NearestFilter;
  path.magFilter = NearestFilter;
  return {
    tBrush: { value: null } as IUniform<Texture | null>,
    tRamp: { value: rampTexture() } as IUniform<DataTexture>,
    tPath: { value: path } as IUniform<DataTexture>,
    /** Absolute road distance at the bike and the camera's offset from it. */
    uS: { value: 0 },
    uCamS: { value: 0 },
    /** Where the bike is in the open world, so the sea stays anchored. */
    uDrift: { value: new Vector2() },
    uTime: { value: 0 },
    /** +1 for the real view, -1 while drawing the mirrored world for the wet road. */
    uFlip: { value: 1 },
    uEye: { value: new Vector3() },
    uSun: { value: new Vector3(0.6, 0.12, -0.8).normalize() },
    uNight: { value: 0 },
    uDim: { value: 1 },
    uKey: { value: new Color() },
    uShadeLow: { value: new Color() },
    uShadeMid: { value: new Color() },
    uShadeTop: { value: new Color() },
    /** How far the houses shade the bike, 0 on the open road. */
    uInside: { value: 1 },
    /** Metres to the place where the street meets the coast road; negative once it is behind. */
    uPasil: { value: PARKED },
    /** Start and end of Talisay, in metres ahead. */
    uBay: { value: new Vector2(1e5, 1e5) },
    uHead: { value: 0 },
    uTail: { value: 0 },
    uDash: { value: 0 },
    /** Passing street lamp as the bike sees it: direction and strength. */
    uLamp: { value: new Vector4(0, 1, 0, 0) },
    uBike: { value: new Vector4() },
    uSpeed: { value: 0 },
    uRush: { value: 0 },
    uSea: { value: -1.9 },
    uResolution: { value: new Vector2(1, 1) },
  };
}

export type Uniforms = ReturnType<typeof createUniforms>;

export const COMMON = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
#define PI 3.14159265
uniform sampler2D tBrush, tRamp, tPath;
uniform float uS, uCamS, uTime, uFlip, uNight, uDim, uInside, uHead, uTail, uDash, uSpeed, uRush, uSea, uPasil;
uniform vec2 uDrift, uBay, uResolution;
uniform vec3 uEye, uSun, uKey, uShadeLow, uShadeMid, uShadeTop;
uniform vec4 uLamp, uBike;
${NOISE}
vec4 pathAt(float s) {
  float f = clamp((s - ${PATH_START.toFixed(1)}) / ${PATH_STEP.toFixed(1)}, 0.0, ${(PATH_COUNT - 2).toFixed(1)});
  int i = int(f);
  return mix(texelFetch(tPath, ivec2(i, 0), 0), texelFetch(tPath, ivec2(i + 1, 0), 0), fract(f));
}
// 1 inside Talisay, easing in and out over a few metres.
float bayAt(float s) { return smoothstep(0.0, 24.0, s - uBay.x) * (1.0 - smoothstep(-24.0, 0.0, s - uBay.y)); }
vec3 roadPos(float s, float lat, float y) {
  vec4 p = pathAt(s);
  return vec3(p.x + cos(p.z) * lat, y, p.y + sin(p.z) * lat);
}
`;

export const PROJECT = /* glsl */ `
// Whatever hangs below the road folds onto it in the mirrored pass, which spares every fragment a clip test.
vec4 project(vec3 world) {
  if (uFlip < 0.0) world.y = max(world.y, 0.0);
  return projectionMatrix * viewMatrix * vec4(world.x, world.y * uFlip, world.z, 1.0);
}
`;

/** Everything a fragment needs to colour air: the painted gradient and distance haze. */
export const AIR = /* glsl */ `
float cut(float x, float e) { float w = max(fwidth(x), 0.004); return smoothstep(e - w, e + w, x); }
float soft(float x, float e, float w) { return smoothstep(e - w, e + w, x); }
float sunSide(vec3 dir) {
  float s = dot(normalize(dir.xz + 1e-5), normalize(uSun.xz)) * 0.5 + 0.5;
  return s * s * s;
}
vec3 skyRamp(float e, float s) {
  float x = clamp(e, 0.0, 1.0) * 0.996 + 0.002;
  vec3 dusk = mix(textureLod(tRamp, vec2(x, 0.375), 0.0).rgb, textureLod(tRamp, vec2(x, 0.125), 0.0).rgb, s);
  vec3 night = mix(textureLod(tRamp, vec2(x, 0.875), 0.0).rgb, textureLod(tRamp, vec2(x, 0.625), 0.0).rgb, s);
  return mix(dusk, night, uNight);
}
vec3 haze(vec3 dir) { return skyRamp(0.07, sunSide(dir)) * mix(0.62, 0.5, uNight); }
`;

export const CEL_VARYINGS = /* glsl */ `
VARY vec3 vWorld;
VARY vec3 vNormal2;
VARY vec3 vObj;
VARY vec3 vTint;
VARY float vPool;
flat VARY vec4 vMat;
`;

const glslLights = `const vec4 LIGHTS[${STREET_LIGHTS.length}] = vec4[](${STREET_LIGHTS.map((l) => `vec4(${l.map((v) => v.toFixed(2)).join(', ')})`).join(', ')});`;

/** Painted pools from the street's own lamps, for a point in street space (lateral, height, along). */
export const STREET_GLOW = /* glsl */ `
${glslLights}
float streetGlow(vec3 p, vec3 n) {
  float sum = 0.0;
  for (int i = 0; i < ${STREET_LIGHTS.length}; i++) {
    vec3 to = LIGHTS[i].xyz - p;
    float d2 = dot(to, to);
    sum += LIGHTS[i].w * (0.35 + 0.65 * max(dot(n, to) / sqrt(d2 + 0.01), 0.0)) / (1.0 + d2 * 0.22);
  }
  return sum;
}
`;

/** Shared by the bike, the rider and every prop: stepped light, coloured shadow, one crisp highlight. */
export const CEL_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
${CEL_VARYINGS.replaceAll('VARY', 'in')}
#ifdef STREET
${STREET_GLOW}
#endif
uniform float uInk, uHaze, uHero, uSignal;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;

// Between the houses a mirror finds only the strip of sky overhead and the two open ends.
vec3 mirrorSky(vec3 r) {
  float s = sunSide(r);
  vec3 up = skyRamp(max(r.y, 0.0) * 1.1 + 0.02, s) * 1.15;
  vec3 low = mix(uShadeLow * 0.7, vec3(0.012, 0.012, 0.03), 0.5);
  vec3 c = mix(low, up, cut(r.y, 0.02));
  float side = abs(dot(r.xz, vec2(uBike.w, uBike.z)));
  return c * mix(1.0, 0.16 + 0.84 * soft(r.y - side * 0.85, 0.02, 0.05), uInside);
}

void main() {
  float kind = vMat.w;
  vec3 eye = vec3(uEye.x, uEye.y * uFlip, uEye.z);
  vec3 toEye = eye - vWorld;
  float far = length(toEye);
  vec3 V = toEye / far;
  vec3 N = normalize(vNormal2);
  if (dot(N, V) < -0.1) N = -N;

  // Brush grain nudges every threshold so terminators look painted, not computed.
  vec2 grainUv = vObj.zy * vec2(0.55, 0.9) + vObj.x * vec2(0.31, 0.47);
  float grain = (texture(tBrush, grainUv).g - 0.5) * (vMat.w < 0.5 ? 0.38 : 0.8);
#ifdef STREET
  grain *= 0.6;
#endif

  if (uHero > 0.5 && kind > 0.5 && kind < 1.5 && vMat.y < 0.32) {
    // Cloth gathers: a wandering ripple along each sleeve and leg tips the normal.
    vec2 fold = vec2(vObj.y * 21.0 + vObj.z * 9.0, vObj.x * 4.0 + vObj.z * 2.5 + vMat.x * 9.0);
    float bendTo = valueNoise(fold + vec2(0.45, 0.0)) - valueNoise(fold - vec2(0.45, 0.0));
    N = normalize(N + vec3(0.0, bendTo * 0.40, 0.0));
  }

  vec3 albedo = vTint;
  float gloss = vMat.y;
  float sky = N.y * 0.5 + 0.5 + grain * 0.10;
  vec3 light = mix(uShadeLow, uShadeMid, cut(sky, 0.40));
  light = mix(light, uShadeTop, cut(sky, 0.80));

  float facing = max(dot(N, V), 0.0);
  float fres = 1.0 - facing;

  // Dusk key, low over the mountains. In the street it only reaches the roofs.
  float key = dot(N, uSun) + grain * 0.16;
  float keyStep = 0.55 * cut(key, 0.16) + 0.45 * cut(key, 0.56);
  // Bronze must stay bronze: on the bike and the rider the evening sun keeps its strength but gives up most of its orange.
  float keyLuma = dot(uKey, vec3(0.2126, 0.7152, 0.0722));
  vec3 sun = mix(uKey, mix(vec3(keyLuma), uKey, kind < 0.5 ? 0.22 : 0.42) * (kind < 0.5 ? 0.62 : 0.80), uHero);
#ifdef STREET
  float sunlit = 0.05 + 0.95 * soft(vWorld.y + grain * 0.8, 5.0, 0.12);
#else
  float sunlit = 1.0 - 0.90 * uInside * uHero;
#endif
  light += sun * keyStep * sunlit;
  float rim = cut(fres * (0.55 + 0.45 * clamp(dot(N, uSun) + 0.35, 0.0, 1.0)) + grain * 0.05, 0.60);
  light += sun * rim * 0.95 * (1.0 - 0.86 * uInside) * uHero;

  // The street lamp going over. Hero objects get its direction, props a painted pool.
  float lk = dot(N, uLamp.xyz) + grain * 0.14;
  vec3 lampTone = ${glslColor('#ffc27a')};
  light += lampTone * uHero * uLamp.w * (0.45 * cut(lk, 0.25) + 0.75 * cut(lk, 0.68));
#ifdef STREET
  float glow = streetGlow(vec3(vObj.x, vObj.y, -vObj.z), N * vec3(1.0, 1.0, -1.0)) + grain * 0.10;
  light *= 0.92;
  light += lampTone * (0.30 * soft(glow, 0.16, 0.05) + 0.62 * soft(glow, 0.40, 0.06) + 1.05 * soft(glow, 0.82, 0.10));
#else
  light += lampTone * (1.0 - uHero) * vPool * (0.35 + 0.9 * cut(N.y + grain * 0.2, 0.35));
#endif

  vec3 color = albedo * light;

  vec3 R = reflect(-V, N);
  if (kind < 0.5) {
    // Metallic lacquer: the flake lifts a warm copper where a plane faces the sky, the clear coat adds a thin cool edge.
    float plane = cut(R.y * 0.6 + R.x * 0.25 + grain * 0.12, 0.42);
    color += albedo * mix(vec3(1.0), vec3(1.28, 0.98, 0.80), uHero) * uShadeTop * plane * 0.42;
    color += mirrorSky(R) * gloss * uHero * (0.030 + 0.16 * pow(fres, 3.0));
    vec3 h = normalize(uSun + V);
    color += mix(sun, uKey, 0.30) * gloss * 0.42 * cut(pow(max(dot(N, h), 0.0), 26.0), 0.5) * sunlit;
    vec3 hl = normalize(uLamp.xyz + V);
    color += lampTone * gloss * uLamp.w * uHero * 0.9 * cut(pow(max(dot(N, hl), 0.0), 34.0), 0.5);
  } else if (kind < 1.5) {
    vec3 hl = normalize(uLamp.xyz + V);
    color += lampTone * gloss * 0.28 * uLamp.w * uHero * cut(pow(max(dot(N, hl), 0.0), 18.0), 0.5);
    color += uShadeTop * gloss * 0.10 * cut(fres, 0.72);
  } else if (kind < 2.5) {
    float band = R.y + grain * 0.1;
    vec3 m = mix(uShadeLow * 0.5, uShadeTop * 1.35, cut(band, 0.05));
    m = mix(m, uShadeMid * 0.6, cut(band, 0.42));
    m += uKey * 0.35 * cut(dot(R, uSun), 0.80) * sunlit;
    color = min(albedo * (m * 1.2 + min(light, vec3(1.6)) * 0.45), vec3(0.95));
  } else if (kind < 3.5) {
    color = albedo * light * 0.6 + mirrorSky(R) * (0.22 + 0.78 * pow(fres, 2.0)) * gloss;
    // Two slanted wipes of light, the shorthand for glass in ink drawing.
    float wipe = fract((vObj.x + vObj.y * 0.8 + 0.03) / 0.4) * 0.4;
    color += mix(skyRamp(0.10, 0.5), vec3(0.30, 0.36, 0.55), max(uInside * 0.8, uNight)) * uHero * 0.30 * mix(1.0, 0.35, uInside) * (cut(0.024 - abs(wipe - 0.030), 0.0) + cut(0.005 - abs(wipe - 0.068), 0.0));
    color += lampTone * uLamp.w * uHero * 1.6 * cut(dot(R, uLamp.xyz), 0.955);
  } else {
    float l = vMat.z;
    if (kind < 4.5) {
      // Projector lens: dark bowl, hot core when switched on.
      vec3 bowl = mix(vec3(0.05, 0.055, 0.075), mirrorSky(R), 0.35 + 0.5 * fres);
      color = mix(bowl, mix(vec3(1.0, 0.98, 0.92), vec3(0.72, 0.86, 1.0), cut(fres, 0.5)) * 4.2 * l, uHead);
    } else if (kind < 5.5) {
      color = mix(vec3(0.16, 0.17, 0.2), vec3(0.80, 0.90, 1.0) * 1.7 * l, uHead);
    } else if (kind < 6.5) {
      color = mix(vec3(0.16, 0.008, 0.012), vec3(1.0, 0.045, 0.035) * 4.2 * l, uTail);
      color += vec3(1.0, 0.35, 0.22) * uTail * l * 1.1 * cut(facing, 0.9);
    } else if (kind < 7.5) {
      color = mix(${glslColor('#a5521c')} * (light + 0.12), vec3(1.0, 0.42, 0.06) * 3.4, uSignal);
    } else if (kind < 8.5) {
      color = mix(vec3(0.01, 0.014, 0.02), vTint * 2.2 * l, uDash);
    } else {
      color = vTint * l;
    }
  }
  if (kind < 3.5) {
    color *= vMat.z;
    // Instrument glow on the rider's chest and visor; headlight spill on whatever is just ahead of it.
    vec3 toDash = vec3(uBike.x + uBike.z * 0.30, 1.06, uBike.y - uBike.w * 0.30) - vWorld;
    float dd = dot(toDash, toDash);
    float dashLight = uHero * uDash * soft(max(dot(N, normalize(toDash)), 0.0) * 0.050 / (dd + 0.03), 0.34, 0.16);
    color += (albedo + 0.02) * ${glslColor('#78c4ff')} * dashLight * 0.55;
    vec3 behind = vec3(uBike.x - uBike.z * 1.05, 0.72, uBike.y + uBike.w * 1.05) - vWorld;
    float td = dot(behind, behind);
    color += (albedo + 0.02) * vec3(1.0, 0.05, 0.04) * uHero * uTail * 0.6 * cut(dot(N, normalize(behind)) * 0.09 / (td + 0.03), 0.4);
  }
  float dimmed = kind > 5.5 && kind < 6.5 ? 1.0 : uDim;
  float air = (1.0 - exp(-far * uHaze)) * (kind > 3.5 ? 0.35 : 1.0);
  color = mix(color, haze(-V), air);
  gColor = vec4(color * dimmed, 1.0);
  gInfo = vec4(N.xz * 0.5 + 0.5, vMat.x, uInk * (kind > 3.5 && kind < 8.5 ? 0.55 : 1.0) * exp(-far * 0.012));
}
`;

const CEL_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
${CEL_VARYINGS.replaceAll('VARY', 'out')}
in vec3 aTint;
in vec4 aMat;
in float aFlap;
void main() {
  vec3 p = position;
  float wave = sin(p.y * 21.0 - uTime * 23.0 + p.x * 9.0) + 0.6 * sin(p.y * 37.0 - uTime * 31.0 - p.x * 17.0);
  p += normal * aFlap * wave * 0.011 * clamp(uSpeed, 0.0, 1.4);
  p.z += aFlap * 0.05 * clamp(uSpeed, 0.0, 1.4);
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vNormal2 = mat3(modelMatrix) * normal;
  vObj = position;
  vTint = aTint;
  vMat = aMat;
  vPool = 0.0;
  gl_Position = project(vWorld);
}
`;

/**
 * Vertex stage for things that live along the road. `place` runs with
 * `p` = local (right, up, back) and must set `s` (metres ahead of the bike)
 * and may change `p`; set `s` to 1e6 to drop an instance and `pool` to
 * replace the default street-lamp light.
 */
export const alongRoad = (place: string, extra = '') => /* glsl */ `
${COMMON}
${PROJECT}
${CEL_VARYINGS.replaceAll('VARY', 'out')}
in vec3 aTint;
in vec4 aMat;
${extra}
void main() {
  vec3 p = position;
  vec3 n = normal;
  float s = 0.0;
  float pool = -1.0;
  vec3 dye = vec3(1.0);
  ${place}
  vec4 at = pathAt(s);
  vec3 right = vec3(cos(at.z), 0.0, sin(at.z));
  vec3 back = vec3(-sin(at.z), 0.0, cos(at.z));
  vWorld = vec3(at.x, 0.0, at.y) + right * p.x + vec3(0.0, p.y, 0.0) + back * p.z;
  vNormal2 = right * n.x + vec3(0.0, n.y, 0.0) + back * n.z;
  vObj = vec3(p.x, p.y, p.z + s + uS) * 0.4;
  vTint = aTint * dye;
  vMat = aMat;
  float gap = abs(fract((s - p.z + uS) / ${LAMP_GAP.toFixed(1)} + 0.5) - 0.5) * ${LAMP_GAP.toFixed(1)};
  vPool = exp(-gap * gap / 22.0) * mix(0.55, 1.1, uNight) * step(p.y, 6.5);
  if (pool >= 0.0) vPool = pool;
  gl_Position = s > 9e5 ? vec4(2.0, 2.0, 2.0, 1.0) : project(vWorld);
}
`;

export function celMaterial(
  shared: Uniforms,
  options: { ink?: number; haze?: number; hero?: boolean; street?: boolean; vertexShader?: string } = {}
) {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    defines: options.street ? { STREET: 1 } : {},
    vertexShader: options.vertexShader ?? CEL_VERTEX,
    fragmentShader: CEL_FRAGMENT,
    uniforms: {
      ...shared,
      uInk: { value: options.ink ?? 1 },
      uHaze: { value: options.haze ?? 0.0022 },
      uHero: { value: options.hero ? 1 : 0 },
      uSignal: { value: 0 },
    },
    side: DoubleSide,
  });
}

export function rawMaterial(shared: Uniforms, parameters: ShaderMaterialParameters) {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    side: DoubleSide,
    ...parameters,
    uniforms: { ...shared, ...parameters.uniforms },
  });
}
