import {
  Color,
  DataTexture,
  DataUtils,
  GLSL3,
  HalfFloatType,
  LinearFilter,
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
import { LAMP, LAMP_GAP, PORT_END, PORT_GAP, PORT_LAMP, SEA, TUNNEL, PARKED } from './route';

const linear = (hex: string) => new Color(hex);
export const glslColor = (hex: string) => {
  const c = linear(hex);
  return `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`;
};
export const f = (n: number, digits = 3) => n.toFixed(digits);

/** Sky from horizon to zenith: toward the sun and away from it, with the last light and in the blue hour. */
const RAMPS = [
  ['#ffcb5e', '#ffa02c', '#fb6d18', '#c9391a', '#521c34', '#1f2066', '#111848'],
  ['#ff9234', '#cc5a26', '#38409c', '#2646b8', '#1b3496', '#122267', '#0b1341'],
  ['#ff8422', '#c04a1a', '#3b2a6a', '#223294', '#172470', '#0f174a', '#080d2b'],
  ['#8a4a4c', '#3a3f9c', '#1d3098', '#15257c', '#0f1a5c', '#0a113e', '#060a28'],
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
  return {
    tBrush: { value: null } as IUniform<Texture | null>,
    tRamp: { value: rampTexture() } as IUniform<DataTexture>,
    uTime: { value: 0 },
    /** +1 for the real view, -1 while drawing the mirrored world for wet ground and water. */
    uFlip: { value: 1 },
    uEye: { value: new Vector3() },
    uSun: { value: new Vector3(-0.57, 0.15, 0.82).normalize() },
    uNight: { value: 0 },
    /** Everything but the headlight, the tail light and the crossbar. */
    uDim: { value: 1 },
    uKey: { value: new Color() },
    uShadeLow: { value: new Color() },
    uShadeMid: { value: new Color() },
    uShadeTop: { value: new Color() },
    /** Height in metres above which the last sun still reaches. */
    uLine: { value: 0 },
    /** 0..1, the lamps along the way coming on. */
    uLamps: { value: 0 },
    uHead: { value: 0 },
    uTail: { value: 0 },
    uDash: { value: 0 },
    /** What the phone on the bar shows, as hours * 100 + minutes. */
    uClock: { value: 0 },
    /** 0..1, the crossbar turning into the bar that ends the ride. */
    uBar: { value: 0 },
    /** The lamp the bike is passing, as the bike sees it: direction and strength. */
    uLamp: { value: new Vector4(0, 1, 0, 0) },
    uLampTone: { value: linear('#ffa63c') },
    /** 0..1, how much of the light on something comes from the tunnel. Only the bike and what flies off it ever go in. */
    uInside: { value: 0 },
    /** Metres of tunnel lamps that have come on, counted from where he stands. */
    uWake: { value: 0 },
    /** Where the bike is on the road: metres along it, metres right of the middle. */
    uPlace: { value: new Vector2() },
    uBike: { value: new Vector4() },
    uSpeed: { value: 0 },
    uRush: { value: 0 },
    uResolution: { value: new Vector2(1, 1) },
  };
}

export type Uniforms = ReturnType<typeof createUniforms>;

/** The same uniforms with a light of its own for the bike and its rider, who spend a while in the tunnel. */
export function heroUniforms(shared: Uniforms): Uniforms {
  return {
    ...shared,
    uKey: { value: new Color() },
    uShadeLow: { value: new Color() },
    uShadeMid: { value: new Color() },
    uShadeTop: { value: new Color() },
    uLampTone: { value: new Color() },
    uInside: { value: 0 },
  };
}

export const COMMON = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
#define PI 3.14159265
#define SEA ${f(SEA)}
uniform sampler2D tBrush, tRamp;
uniform float uTime, uFlip, uNight, uDim, uLine, uLamps, uHead, uTail, uDash, uClock, uBar, uSpeed, uRush;
uniform vec2 uResolution;
uniform vec3 uEye, uSun, uKey, uShadeLow, uShadeMid, uShadeTop;
uniform vec4 uLamp, uBike;
uniform vec3 uLampTone;
uniform vec2 uPlace;
uniform float uInside, uWake;
${NOISE}
`;

export const PROJECT = /* glsl */ `
// Whatever hangs below the ground folds onto it in the mirrored pass, which spares every fragment a clip test.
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
  return smoothstep(0.30, 0.86, s);
}
// Orange and blue meet in the dark, never in pink.
vec3 meetSides(vec3 away, vec3 warm, float s) { return mix(away, warm, s) * (1.0 - vec3(2.0, 1.7, 1.5) * s * (1.0 - s)); }
vec3 skyRamp(float e, float s) {
  float x = clamp(e, 0.0, 1.0) * 0.996 + 0.002;
  vec3 dusk = meetSides(textureLod(tRamp, vec2(x, 0.375), 0.0).rgb, textureLod(tRamp, vec2(x, 0.125), 0.0).rgb, s);
  vec3 night = meetSides(textureLod(tRamp, vec2(x, 0.875), 0.0).rgb, textureLod(tRamp, vec2(x, 0.625), 0.0).rgb, s);
  return mix(dusk, night, uNight) * (1.0 - vec3(0.9, 0.7, 0.3) * uNight * (1.0 - uNight));
}
vec3 haze(vec3 dir) { return skyRamp(0.07, sunSide(dir)) * mix(0.62, 0.55, uNight); }
`;

/** Light from the lamps along the street, for a point given as [metres right, height, metres along]. */
export const LAMPLIGHT = /* glsl */ `
const vec3 SODIUM = ${glslColor('#ffa63c')};
float lampGlow(vec3 r) {
  bool port = r.z < ${f(PORT_END)};
  float gap = port ? ${f(PORT_GAP)} : ${f(LAMP_GAP)};
  vec2 lamp = port ? vec2(${f(PORT_LAMP.lat)}, ${f(PORT_LAMP.y)}) : vec2(${f(LAMP.lat)}, ${f(LAMP.y)});
  vec3 to = vec3(lamp - r.xy, (fract(r.z / gap) - 0.5) * gap);
  return uLamps * (port ? 26.0 : 9.0) / ((port ? 14.0 : 4.0) + dot(to, to));
}
`;

/** The tunnel's lamps. Points and directions are [right, up, along the road]. */
export const TUNNEL_LAMPS = /* glsl */ `
#define T_GAP ${f(TUNNEL.gap)}
const vec3 T_TONE = ${glslColor('#cffff0')};
const vec3 T_DARK = ${glslColor('#0b2a33')};
float lampOn(float k) {
  float since = (uWake - abs((k + 0.5) * T_GAP - ${f(PARKED)})) / 5.0;
  if (since <= 0.0) return 0.0;
  return since > 1.0 ? 1.0 : step(0.55 - 0.4 * since, hash11(k * 3.7 + floor(since * 9.0)));
}
/** What a smooth surface shows of them. */
float lampsSeen(vec3 p, vec3 r, float rough) {
  if (r.y < 0.04) return 0.0;
  float t = (${f(TUNNEL.lampY)} - p.y) / r.y;
  vec2 hit = p.xz + r.xz * t;
  if (hit.y > ${f(TUNNEL.to)}) return 0.0;
  float w = 0.13 + rough * t;
  float row = min(abs(hit.x - ${f(TUNNEL.rows[0])}), abs(hit.x - ${f(TUNNEL.rows[1])}));
  float u = abs(fract(hit.y / T_GAP) - 0.5) * T_GAP;
  return (1.0 - smoothstep(w * 0.6, w, row)) * (1.0 - smoothstep(${f(TUNNEL.lampHalf)}, ${f(TUNNEL.lampHalf)} + w * 2.0, u)) * lampOn(floor(hit.y / T_GAP)) / (1.0 + rough * t * 3.0);
}
/** Their light on a surface. */
float lampsOn(vec3 p, vec3 n) {
  float sum = 0.0;
  float k = floor(p.z / T_GAP);
  for (int i = -1; i <= 1; i++) {
    float at = k + float(i);
    float on = lampOn(at);
    for (int j = 0; j < 2; j++) {
      vec3 to = vec3(j == 0 ? ${f(TUNNEL.rows[0])} : ${f(TUNNEL.rows[1])}, ${f(TUNNEL.lampY)}, (at + 0.5) * T_GAP) - p;
      float d2 = dot(to, to);
      sum += on * max(dot(n, to) / sqrt(d2), 0.0) / (d2 + 1.2);
    }
  }
  return sum;
}
`;

export const CEL_VARYINGS = /* glsl */ `
VARY vec3 vWorld;
VARY vec3 vNormal2;
VARY vec3 vObj;
VARY vec3 vTint;
VARY vec3 vRoad;
flat VARY vec4 vMat;
`;

/** Shared by the bike, the rider and every prop: stepped light, coloured shadow, one crisp highlight. */
export const CEL_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
${CEL_VARYINGS.replaceAll('VARY', 'in')}
${LAMPLIGHT}
${TUNNEL_LAMPS}
uniform float uInk, uHaze, uHero, uSignal;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;

/** Turns a direction or a distance from the bike into the road's own terms. */
vec3 alongRoad(vec3 d) { return vec3(dot(d.xz, uBike.wz), d.y, dot(d.xz, vec2(uBike.z, -uBike.w))); }
float lampStreak(vec3 r, float rough) {
  return lampsSeen(vec3(uPlace.y, 0.0, uPlace.x) + alongRoad(vWorld - vec3(uBike.x, 0.0, uBike.y)), alongRoad(r), rough);
}

vec3 mirrorSky(vec3 r) {
  if (uInside > 0.99) return T_DARK * (0.35 + 0.5 * cut(r.y, 0.02));
  vec3 up = skyRamp(max(r.y, 0.0) * 1.1 + 0.02, sunSide(r)) * 1.15;
  return mix(mix(uShadeLow * 0.7, vec3(0.012, 0.012, 0.03), 0.5), up, cut(r.y, 0.02));
}

// Seven-segment digit in a unit cell.
float digit(vec2 p, int n) {
  int on = int[10](119, 36, 93, 109, 46, 107, 123, 37, 127, 111)[n];
  float lit = 0.0;
  #define SEG(B, X, Y, W, H) if ((on & B) != 0) lit = max(lit, step(abs(p.x - X), W) * step(abs(p.y - Y), H));
  SEG(1, 0.5, 0.94, 0.34, 0.06) SEG(2, 0.10, 0.72, 0.075, 0.17) SEG(4, 0.90, 0.72, 0.075, 0.17) SEG(8, 0.5, 0.5, 0.34, 0.06)
  SEG(16, 0.10, 0.28, 0.075, 0.17) SEG(32, 0.90, 0.28, 0.075, 0.17) SEG(64, 0.5, 0.06, 0.34, 0.06)
  return lit;
}
float clockFace(vec2 uv) {
  int t = int(uClock + 0.5);
  float lit = 0.0;
  vec2 p = (uv - vec2(0.12, 0.60)) / vec2(0.15, 0.135);
  for (int i = 0; i < 4; i++) {
    float left = float(i) * 1.26 + (i > 1 ? 0.55 : 0.0);
    vec2 q = p - vec2(left, 0.0);
    int n = i == 0 ? t / 1000 : i == 1 ? (t / 100) % 10 : i == 2 ? (t / 10) % 10 : t % 10;
    if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) lit = max(lit, digit(q, n));
  }
  vec2 c = p - vec2(2.66, 0.0);
  lit = max(lit, step(length((c - vec2(0.0, 0.30)) * vec2(1.0, 0.9)), 0.10));
  return max(lit, step(length((c - vec2(0.0, 0.70)) * vec2(1.0, 0.9)), 0.10));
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
#ifdef PLACE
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

  // The last sun, low across the water. As it sinks only what stands high still catches it.
  float key = dot(N, uSun) + grain * 0.16;
  float keyStep = 0.55 * cut(key, mix(0.06, 0.16, uHero)) + 0.45 * cut(key, 0.56);
  // Bronze must stay bronze: on the bike and the rider the evening sun keeps its strength but gives up most of its orange.
  float keyLuma = dot(uKey, vec3(0.2126, 0.7152, 0.0722));
  vec3 sun = mix(uKey, mix(vec3(keyLuma), uKey, kind < 0.5 ? 0.22 : 0.42) * (kind < 0.5 ? 0.62 : 0.80), uHero);
  // White stays white in the last light, or a white hull is just another orange one.
  sun = mix(sun, vec3(keyLuma) * vec3(1.12, 1.0, 0.84), (1.0 - uHero) * 0.62 * smoothstep(0.62, 0.80, min(vTint.r, min(vTint.g, vTint.b))));
  // Bare concrete keeps some of its grey.
  float grey = 1.0 - smoothstep(0.06, 0.30, max(vTint.r, max(vTint.g, vTint.b)) - min(vTint.r, min(vTint.g, vTint.b)));
  sun = mix(sun, vec3(keyLuma) * vec3(1.15, 1.0, 0.86), (1.0 - uHero) * 0.30 * grey);
  float sunlit = soft(vWorld.y + grain * 0.5, uLine, 0.12 + 0.02 * uLine);
  light = light * (1.0 - 0.6 * keyStep * sunlit * (1.0 - uHero)) + sun * keyStep * sunlit;
  float rim = cut(fres * (0.55 + 0.45 * clamp(dot(N, uSun) + 0.35, 0.0, 1.0)) + grain * 0.05, 0.60);
  light += mix(sun, uShadeTop * 1.6, 1.0 - sunlit) * rim * 0.95 * uHero;

  // The street lamp going over. Hero objects get its direction, props a painted pool.
  float lk = dot(N, uLamp.xyz) + grain * 0.14;
  vec3 lampTone = uLampTone * 1.15;
  float cloth = step(0.5, kind) * step(kind, 1.5);
  light += lampTone * uHero * uLamp.w * mix(0.45 * cut(lk, 0.25) + 0.75 * cut(lk, 0.68), 0.34 * soft(lk, 0.45, 0.45), cloth);
#ifndef DECK
  // What hangs over the street gets the lamps back from the wet road below.
  vec2 off = vWorld.xz - uBike.xy;
  light += lampTone * (1.0 - uHero) * uNight * uLamps * cut(-N.y, 0.6) * step(3.0, vWorld.y) * soft(0.62 / (1.0 + dot(off, off) / 420.0) + grain * 0.12, 0.26, 0.20) * 0.42;
#endif
#ifdef DECK
  // Light from the masts in the middle of each ramp, every 21 metres.
  vec3 mast = vec3(vRoad.x, vObj.y - vWorld.y + 7.0, (fract(vRoad.z / 21.0) - 0.5) * 21.0);
  float glow = uLamps * 26.0 / (30.0 + dot(mast, mast)) * step(abs(vRoad.x), 5.3) + grain * 0.10 * uLamps;
  light += lampTone * (0.45 * soft(glow, 0.12, 0.03) + 0.75 * soft(glow, 0.24, 0.04));
#elif defined(PLACE) && !defined(SEAWALL)
  float glow = lampGlow(vRoad) * (0.62 + 0.38 * N.y) + grain * 0.10 * uLamps;
  light += lampTone * (0.34 * soft(glow, 0.20, 0.05) + 0.62 * soft(glow, 0.46, 0.06) + 0.95 * soft(glow, 0.86, 0.10));
#endif

#ifdef DECK
  // Cast in lengths: a joint every few metres, and a paler cap on the parapet.
  float upright = step(abs(N.y), 0.35);
  float above = vWorld.y - vObj.y;
  albedo *= 1.0 - upright * (0.42 * step(fract(vRoad.z / 5.25), 0.012) + 0.16 * step(abs(above - 0.62), 0.045));
  // From below: five girders, and the dark between them.
  float soffit = step(0.6, -N.y) * step(abs(vRoad.x), 4.3);
  albedo *= 1.0 - soffit * 0.55 * cut(abs(fract(vRoad.x / 1.72 + 0.5) - 0.5), 0.27);
#endif
#ifdef SEAWALL
  // Old concrete: cast in lengths, a worn cap, rain that has run down it for years.
  float side = step(abs(N.y), 0.5);
  float length7 = abs(fract(vRoad.z / 6.0) - 0.5) * 6.0;
  float own2 = hash11(floor(vRoad.z / 6.0) + 2.0);
  float run = texture(tBrush, vec2(vWorld.y * 0.030 + own2, vRoad.z * 0.095)).g;
  float blot = texture(tBrush, vec2(vRoad.z * 0.016, vWorld.y * 0.10 + 0.3)).r;
  albedo *= 0.80 + 0.22 * own2;
  albedo *= 1.0 - side * 0.20 * soft(run + (vWorld.y - 0.5) * 0.30, 0.60, 0.05);
  albedo *= 1.0 - side * 0.14 * cut(blot - vWorld.y * 0.12, 0.50);
  albedo = mix(albedo, ${glslColor('#3a4a3c')}, side * 0.6 * cut(0.16 + (blot - 0.5) * 0.5 - vWorld.y, 0.0));
  albedo *= 1.0 - 0.75 * (1.0 - smoothstep(0.025, 0.045 + far * 0.002, 3.0 - length7));
#endif
  // The paint of the scooter is bronze in the evening and under the green lamps of the tunnel: coloured light only tints it a little.
  float lacquer = uHero * step(kind, 0.5);
  light = mix(light, dot(light, vec3(0.2126, 0.7152, 0.0722)) * vec3(1.08, 0.98, 0.98), 0.68 * lacquer);
  vec3 color = albedo * light;

  vec3 R = reflect(-V, N);
  if (kind < 0.5) {
    // Metallic lacquer: the flake turns pale where a plane faces the sky, the clear coat adds a thin cool edge.
    float plane = cut(R.y * 0.6 + R.x * 0.25 + grain * 0.12, 0.42);
    color += albedo * mix(vec3(1.0), vec3(1.30, 1.16, 1.06), uHero) * uShadeTop * plane * 0.42;
    vec3 seen = mirrorSky(R);
    seen = mix(seen, vec3(dot(seen, vec3(0.2126, 0.7152, 0.0722))), 0.55);
    color += seen * gloss * uHero * (0.030 + 0.16 * pow(fres, 3.0));
    vec3 h = normalize(uSun + V);
    color += mix(sun, uKey, 0.30) * gloss * 0.42 * cut(pow(max(dot(N, h), 0.0), 26.0), 0.5) * sunlit;
    vec3 hl = normalize(uLamp.xyz + V);
    float sheen = max(dot(N, hl), 0.0);
    color += lampTone * gloss * uLamp.w * uHero * (1.1 * cut(pow(sheen, 260.0), 0.5) + 0.10 * soft(pow(sheen, 16.0), 0.5, 0.35));
  } else if (kind < 1.5) {
    vec3 hl = normalize(uLamp.xyz + V);
    color += lampTone * gloss * 0.10 * uLamp.w * uHero * soft(pow(max(dot(N, hl), 0.0), 14.0), 0.5, 0.4);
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
    color += mix(skyRamp(0.10, 0.5), vec3(0.26, 0.34, 0.62), uNight) * uHero * 0.30 * (cut(0.024 - abs(wipe - 0.030), 0.0) + cut(0.005 - abs(wipe - 0.068), 0.0));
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
      color = mix(vec3(0.01, 0.014, 0.02), vTint * 1.05 * l, uDash);
    } else if (kind < 9.5) {
      // Lamps and windows only glimmer until the dusk brings them up.
      color = vTint * l * (vRoad.y < -90.0 ? 1.0 : mix(0.30, 1.0, uLamps));
    } else if (kind < 10.5) {
      // The phone: the time, and nothing else.
      color = mix(${glslColor('#0b0f22')}, vec3(0.92, 0.95, 1.0) * 1.15, clockFace(vObj.xy / vec2(0.0684, 0.1490) + 0.5)) * mix(0.02, 1.0, uDash);
    } else {
      // The crossbar. At the end it is drawn exactly as the bar that takes its place.
      vec3 upward = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));
      float y = dot(N, upward);
      float shade = 0.10 + 0.62 * pow(max(0.0, 1.0 - abs(y - 0.42) * 1.15), 2.0) + 0.10 * smoothstep(-0.4, -0.9, y);
      vec2 at = (gl_FragCoord.xy / uResolution * 2.0 - 1.0) * vec2(uResolution.x / uResolution.y, 1.0);
      vec3 end = pow(vec3(0.93, 0.95, 1.0) * shade * (0.55 + 0.45 * exp(-at.x * at.x * 0.55)), vec3(2.2));
      vec3 m = mix(uShadeLow * 0.4, uShadeTop * 1.1, cut(y, 0.05));
      color = mix(m * vTint + sun * 0.25 * cut(dot(R, uSun), 0.7) * sunlit, end, uBar);
    }
  }
  if (uInside > 0.0 && kind < 3.5) {
    // The lamps slide over lacquer, visor and helmet as he passes under them.
    float shine = kind < 0.5 ? 0.85 : kind < 1.5 ? 0.05 : kind < 2.5 ? 0.6 : 1.2;
    color += T_TONE * uInside * shine * (0.35 + 0.65 * gloss) * lampStreak(R, kind < 0.5 ? 0.05 : kind < 1.5 ? 0.25 : 0.03) * (0.45 + 0.55 * fres);
  }
  if (kind < 3.5) {
    color *= vMat.z;
    // Instrument glow on the rider's chest and visor; headlight spill on whatever is just ahead of it.
    vec3 toDash = vec3(uBike.x + uBike.z * 0.30, 1.06, uBike.y - uBike.w * 0.30) - vWorld;
    float dd = dot(toDash, toDash);
    float dashLight = uHero * uDash * soft(max(dot(N, normalize(toDash)), 0.0) * 0.050 / (dd + 0.03), 0.34, 0.16);
    color += (albedo + 0.02) * ${glslColor('#c4ccff')} * dashLight * 0.35;
    vec3 behind = vec3(uBike.x - uBike.z * 1.05, 0.72, uBike.y + uBike.w * 1.05) - vWorld;
    float td = dot(behind, behind);
    color += (albedo + 0.02) * vec3(1.0, 0.05, 0.04) * uHero * uTail * 0.6 * cut(dot(N, normalize(behind)) * 0.09 / (td + 0.03), 0.4);
  }
  float dimmed = kind > 10.5 ? max(uDim, uBar) : kind > 3.5 && kind < 5.5 ? max(uDim, uHead) : kind > 5.5 && kind < 6.5 ? 1.0 : uDim;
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
#ifdef PLACE
in vec2 aRoad;
#endif
void main() {
  vec3 p = position;
  float loose = max(aFlap, 0.0);
  float wave = sin(p.y * 21.0 - uTime * 23.0 + p.x * 9.0) + 0.6 * sin(p.y * 37.0 - uTime * 31.0 - p.x * 17.0);
  p += normal * loose * wave * 0.011 * clamp(uSpeed, 0.0, 1.4);
  p.z += loose * 0.05 * clamp(uSpeed, 0.0, 1.4);
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  vNormal2 = mat3(modelMatrix) * normal;
  vObj = position;
  vTint = aTint;
  vMat = aMat;
#ifdef PLACE
  vRoad = vec3(aRoad.x, position.y, aRoad.y);
#else
  vRoad = vec3(0.0, -99.0, 0.0);
#endif
  gl_Position = project(vWorld);
}
`;

/** One moving model with painted panels: a blue and red sidecar, for instance. */
export const driven = CEL_VERTEX.replace('vTint = aTint;', `vTint = aFlap < -1.5 ? ${glslColor('#c8321f')} * aTint : aFlap < -0.5 ? ${glslColor('#e4b13a')} * aTint : aTint;`);

/**
 * Many copies of one model, each standing at its own place. `aSpot` is where
 * and which way, `aInfo` its place along the street, its size and a number of
 * its own. `extra` may move `p` (right, up, back) before it is placed.
 */
export const placed = (extra = '') => /* glsl */ `
${COMMON}
${PROJECT}
${CEL_VARYINGS.replaceAll('VARY', 'out')}
in vec3 aTint;
in vec4 aMat;
in float aFlap;
in vec4 aSpot, aInfo;
in vec3 aDyeA, aDyeB;
void main() {
  vec3 p = position;
  vec3 n = normal;
  float own = aInfo.w;
  if (aFlap > 0.0) p.z += aFlap * 0.05 * sin(uTime * 2.1 + own * 9.0 + p.x * 2.0);
  p *= aInfo.z;
  ${extra}
  float c = cos(aSpot.w), s = sin(aSpot.w);
  vec3 right = vec3(c, 0.0, s), back = vec3(-s, 0.0, c);
  vWorld = aSpot.xyz + right * p.x + vec3(0.0, p.y, 0.0) + back * p.z;
  vNormal2 = right * n.x + vec3(0.0, n.y, 0.0) + back * n.z;
  vObj = position * 0.4 + own * 3.0;
  vTint = aFlap < -1.5 ? aDyeB * aTint : aFlap < -0.5 ? aDyeA * aTint : aTint;
  vMat = vec4(fract(aMat.x + own * 0.71), aMat.yzw);
  vRoad = vec3(aInfo.y + p.x, vWorld.y, aInfo.x - p.z);
  gl_Position = project(vWorld);
}
`;

export function celMaterial(
  shared: Uniforms,
  options: { ink?: number; haze?: number; hero?: boolean; place?: boolean; deck?: boolean; seawall?: boolean; vertexShader?: string } = {}
) {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    defines: { ...(options.place || options.deck || options.seawall ? { PLACE: 1 } : {}), ...(options.deck ? { DECK: 1 } : {}), ...(options.seawall ? { SEAWALL: 1 } : {}) },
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
