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
export const LAMP_GAP = 28;
export const TOWER_GAP = 168;
export const ROAD_HALF = 4.6;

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
    /** Light that comes in under the rising garage door: open height, strength, distance of the door ahead of the bike. */
    uDoor: { value: new Vector3() },
    uInside: { value: 1 },
    uHead: { value: 0 },
    uTail: { value: 0 },
    uDash: { value: 0 },
    /** Passing street lamp as the bike sees it: direction and strength. */
    uLamp: { value: new Vector4(0, 1, 0, 0) },
    uBike: { value: new Vector4() },
    uSpeed: { value: 0 },
    uRush: { value: 0 },
    uBridge: { value: new Vector2(1e5, 1e5) },
    uSea: { value: -2.4 },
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
uniform float uS, uCamS, uTime, uFlip, uNight, uDim, uInside, uHead, uTail, uDash, uSpeed, uRush, uSea;
uniform vec2 uDrift, uBridge, uResolution;
uniform vec3 uEye, uSun, uKey, uShadeLow, uShadeMid, uShadeTop, uDoor;
uniform vec4 uLamp, uBike;
${NOISE}
vec4 pathAt(float s) {
  float f = clamp((s - ${PATH_START.toFixed(1)}) / ${PATH_STEP.toFixed(1)}, 0.0, ${(PATH_COUNT - 2).toFixed(1)});
  int i = int(f);
  return mix(texelFetch(tPath, ivec2(i, 0), 0), texelFetch(tPath, ivec2(i + 1, 0), 0), fract(f));
}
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

/** Shared by the bike, the rider and every prop: stepped light, coloured shadow, one crisp highlight. */
export const CEL_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
${CEL_VARYINGS.replaceAll('VARY', 'in')}
uniform float uInk, uHaze, uHero, uSignal;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;

// Indoors a mirror only finds light where it looks out through the open door.
vec3 mirrorSky(vec3 r) {
  float s = sunSide(r);
  vec3 up = skyRamp(max(r.y, 0.0) * 1.1 + 0.02, s) * 1.15;
  vec3 low = mix(uShadeLow * 0.7, vec3(0.012, 0.012, 0.03), 0.5);
  vec3 c = mix(low, up, cut(r.y, 0.02));
  float out2 = uDoor.y * smoothstep(-0.05, 0.35, dot(r.xz, vec2(uBike.z, -uBike.w))) * soft(uDoor.x * 0.20 - 0.06 - r.y, 0.0, 0.05);
  return mix(c, c * mix(0.03, 0.85, out2), uInside);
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

  // Dusk key, low over the sea.
  float key = dot(N, uSun) + grain * 0.16;
  float keyStep = 0.55 * cut(key, 0.16) + 0.45 * cut(key, 0.56);
  light += uKey * keyStep * (1.0 - uInside);
  float rim = cut(fres * (0.55 + 0.45 * clamp(dot(N, uSun) + 0.35, 0.0, 1.0)) + grain * 0.05, 0.60);
  light += uKey * rim * 0.85 * (1.0 - uInside) * uHero;

  // Garage door: the sun reaches only as high as the shutter has risen.
  vec3 doorDir = normalize(vec3(uBike.z, 0.0, -uBike.w) + vec3(0.0, 0.16, 0.0));
  float ahead = uDoor.z - dot(vWorld.xz - uBike.xy, vec2(uBike.z, -uBike.w));
  float reach = uDoor.x - (vWorld.y + max(ahead, 0.0) * 0.16) + grain * 0.035;
  float doorLit = cut(reach, 0.0) * uDoor.y;
  float dk = dot(N, doorDir) + grain * 0.14;
  light += ${glslColor('#ffc4a0')} * 1.6 * doorLit * (0.5 * cut(dk, 0.12) + 0.5 * cut(dk, 0.62));

  // The street lamp going over. Hero objects get its direction, props a painted pool.
  float lk = dot(N, uLamp.xyz) + grain * 0.14;
  vec3 lampTone = ${glslColor('#ffc27a')};
  light += lampTone * uHero * uLamp.w * (0.45 * cut(lk, 0.25) + 0.75 * cut(lk, 0.68));
  light += lampTone * (1.0 - uHero) * vPool * (0.35 + 0.9 * cut(N.y + grain * 0.2, 0.35));

  vec3 color = albedo * light;

  vec3 R = reflect(-V, N);
  if (kind < 0.5) {
    // Matte titanium: a wide soft plane change and a thin bright edge.
    float plane = cut(R.y * 0.6 + R.x * 0.25 + grain * 0.12, 0.42);
    color += albedo * uShadeTop * plane * 0.38;
    vec3 h = normalize(uSun + V);
    color += uKey * gloss * 0.5 * cut(pow(max(dot(N, h), 0.0), 26.0), 0.5) * (1.0 - uInside);
    vec3 hl = normalize(uLamp.xyz + V);
    color += lampTone * gloss * uLamp.w * uHero * 0.9 * cut(pow(max(dot(N, hl), 0.0), 34.0), 0.5);
    vec3 hd = normalize(doorDir + V);
    color += ${glslColor('#ffc58c')} * gloss * doorLit * 0.9 * cut(pow(max(dot(N, hd), 0.0), 22.0), 0.5);
  } else if (kind < 1.5) {
    vec3 hl = normalize(uLamp.xyz + V);
    color += lampTone * gloss * 0.28 * uLamp.w * uHero * cut(pow(max(dot(N, hl), 0.0), 18.0), 0.5);
    vec3 hd = normalize(doorDir + V);
    color += ${glslColor('#ff9a5c')} * gloss * 0.35 * doorLit * cut(pow(max(dot(N, hd), 0.0), 12.0), 0.5);
    color += uShadeTop * gloss * 0.10 * cut(fres, 0.72);
  } else if (kind < 2.5) {
    float band = R.y + grain * 0.1;
    vec3 m = mix(uShadeLow * 0.5, uShadeTop * 1.35, cut(band, 0.05));
    m = mix(m, uShadeMid * 0.6, cut(band, 0.42));
    m += uKey * 0.35 * cut(dot(R, uSun), 0.80) * (1.0 - uInside);
    color = min(albedo * (m * 1.2 + min(light, vec3(1.6)) * 0.45), vec3(0.95));
  } else if (kind < 3.5) {
    color = albedo * light * 0.6 + mirrorSky(R) * (0.22 + 0.78 * pow(fres, 2.0)) * gloss;
    // Two slanted wipes of light, the shorthand for glass in ink drawing.
    float wipe = fract((vObj.x + vObj.y * 0.8 + 0.03) / 0.4) * 0.4;
    color += mix(skyRamp(0.10, 0.5), vec3(0.30, 0.36, 0.55), max(uInside, uNight)) * uHero * 0.30 * mix(1.0, 0.10 + 0.6 * uDoor.y, uInside) * (cut(0.024 - abs(wipe - 0.030), 0.0) + cut(0.005 - abs(wipe - 0.068), 0.0));
    color += lampTone * uLamp.w * uHero * 1.6 * cut(dot(R, uLamp.xyz), 0.955);
  } else {
    float l = vMat.z;
    if (kind < 4.5) {
      // Projector lens: dark bowl, hot core when switched on.
      vec3 bowl = mix(vec3(0.05, 0.055, 0.075), mirrorSky(R), 0.35 + 0.5 * fres);
      color = mix(bowl, mix(vec3(1.0, 0.98, 0.92), vec3(0.72, 0.86, 1.0), cut(fres, 0.5)) * 5.5 * l, uHead);
    } else if (kind < 5.5) {
      color = mix(vec3(0.16, 0.17, 0.2), vec3(0.86, 0.93, 1.0) * 3.2 * l, uHead);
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
  ${place}
  vec4 at = pathAt(s);
  vec3 right = vec3(cos(at.z), 0.0, sin(at.z));
  vec3 back = vec3(-sin(at.z), 0.0, cos(at.z));
  vWorld = vec3(at.x, 0.0, at.y) + right * p.x + vec3(0.0, p.y, 0.0) + back * p.z;
  vNormal2 = right * n.x + vec3(0.0, n.y, 0.0) + back * n.z;
  vObj = vec3(p.x, p.y, p.z + s + uS) * 0.4;
  vTint = aTint;
  vMat = aMat;
  float gap = abs(fract((s - p.z + uS) / ${LAMP_GAP.toFixed(1)} + 0.5) - 0.5) * ${LAMP_GAP.toFixed(1)};
  vPool = exp(-gap * gap / 22.0) * mix(0.55, 1.1, uNight) * step(p.y, 6.5) * smoothstep(-6.0, 2.0, p.x + 2.0);
  if (pool >= 0.0) vPool = pool;
  gl_Position = s > 9e5 ? vec4(2.0, 2.0, 2.0, 1.0) : project(vWorld);
}
`;

export function celMaterial(
  shared: Uniforms,
  options: { ink?: number; haze?: number; hero?: boolean; vertexShader?: string } = {}
) {
  return new ShaderMaterial({
    glslVersion: GLSL3,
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
