import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  Group,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { AIR, COMMON, LAMP_GAP, PROJECT, ROAD_HALF, STREET_GLOW, STREET_HALF, STREET_LENGTH, alongRoad, celMaterial, glslColor, rawMaterial, type Uniforms } from './shared';
import { Builder, Kind } from './mesh';
import { BULB_SPAN, SPAN, bangka, bridge, bulbs, car, fisher, jeepney, lampPost, palm, stall, stiltHouses } from './props';
import { buildStreet } from './street';

/** Objects on this layer are left out of the mirrored pass. */
export const DIRECT_ONLY = 1;

const paintOver = {
  transparent: true,
  depthWrite: false,
  blending: CustomBlending,
  blendEquation: AddEquation,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
} as const;

/** Distances along the road, dense near the bike and sparse in the haze. */
function roadStations(low: boolean) {
  const s: number[] = [];
  const k = low ? 1.7 : 1;
  for (let x = -168; x < -24; x += 6 * k) s.push(x);
  for (let x = -24; x < 60; x += 1.0 * k) s.push(x);
  for (let x = 60; x < 220; x += 4 * k) s.push(x);
  for (let x = 220; x <= 850; x += 14 * k) s.push(x);
  return s;
}

type Tint = readonly [number, number, number];

/** Sweep a cross-section of [lateral, height] pairs along the road, from the road outwards. */
function ribbon(profile: readonly (readonly [number, number])[], stations: readonly number[], tint: Tint | readonly Tint[]) {
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const mat: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const [x0, y0] = profile[i];
    const [x1, y1] = profile[i + 1];
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    const flip = x1 < x0 ? -1 : 1;
    const n = [((y0 - y1) / l) * flip, ((x1 - x0) / l) * flip, 0];
    const shade = (Array.isArray(tint[0]) ? tint[Math.min(i, tint.length - 1)] : tint) as Tint;
    const start = position.length / 3;
    stations.forEach((s, k) => {
      position.push(x0, y0, s, x1, y1, s);
      for (let j = 0; j < 2; j++) {
        normal.push(...n);
        color.push(...shade);
        mat.push(0.2 + i * 0.07, 0.3, 1, 1);
      }
      if (k > 0) {
        const a = start + k * 2;
        index.push(a - 2, a - 1, a, a - 1, a + 1, a);
      }
    });
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('aTint', new BufferAttribute(new Float32Array(color), 3));
  g.setAttribute('aMat', new BufferAttribute(new Float32Array(mat), 4));
  g.setIndex(index);
  return g;
}

const instanced = (geometry: BufferGeometry, count: number) => {
  const g = new InstancedBufferGeometry();
  g.setIndex(geometry.getIndex());
  for (const [name, attribute] of Object.entries(geometry.attributes)) g.setAttribute(name, attribute);
  g.instanceCount = count;
  return g;
};

const quadStrip = (segments: number, count: number) => {
  const position: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= segments; i++) {
    position.push(i / segments, -1, 0, i / segments, 1, 0);
    if (i > 0) {
      const a = i * 2;
      index.push(a - 2, a - 1, a, a - 1, a + 1, a);
    }
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setIndex(index);
  g.instanceCount = count;
  return g;
};

/** A clump of grass: nine blades. */
function tuft() {
  const b = new Builder();
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const h = 0.34 + 0.22 * Math.sin(i * 5.3);
    const x = Math.cos(a) * 0.10;
    const u = Math.sin(a) * 0.10;
    b.quad([x * 2.6, h, u * 2.6], [x * 2.6, h, u * 2.6], [x - Math.sin(a) * 0.035, 0, u + Math.cos(a) * 0.035], [x + Math.sin(a) * 0.035, 0, u - Math.cos(a) * 0.035], { color: i % 2 ? '#4a5a3c' : '#38472f', kind: Kind.cloth });
  }
  return b.build();
}

const ROAD_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
out vec2 vRoad;
out vec3 vWorld;
void main() {
  vRoad = position.xz;
  // The street ends at the quay; nothing is paved beyond it.
  if (position.z < uPasil - ${(STREET_LENGTH - 1).toFixed(1)}) vRoad.x = 0.0;
  vWorld = roadPos(position.z, vRoad.x, 0.0);
  gl_Position = project(vWorld);
}
`;

const ROAD_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
${STREET_GLOW}
in vec2 vRoad;
in vec3 vWorld;
uniform sampler2D tCrisp, tSmear;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;
void main() {
  float lat = vRoad.x;
  float s = vRoad.y;
  float sa = s + uS;
  vec3 toEye = uEye - vWorld;
  float far = length(toEye);
  vec3 V = toEye / far;
  vec2 uv = gl_FragCoord.xy / uResolution;

  // Dragged brushwork along the direction of travel.
  float drag = texture(tBrush, vec2(sa * 0.0105, lat * 0.115 + 0.2)).g;
  float fine = texture(tBrush, vec2(sa * 0.034 + 0.4, lat * 0.36)).g;
  float pools = texture(tBrush, vec2(sa * 0.0062 + 0.31, lat * 0.034 + 0.45)).r;
  float street = 1.0 - smoothstep(-0.15, 0.15, s - uPasil + (fine - 0.5) * 0.7);
  // Hand-poured concrete in the street: rounder marks, no direction of travel.
  float trowel = street > 0.0 ? valueNoise(vec2(lat, sa) * 1.1) * 0.6 + valueNoise(vec2(lat, sa) * 3.7) * 0.4 : 0.5;
  float grain = mix((drag - 0.5) * 0.65 + (fine - 0.5) * 0.35, (trowel - 0.5) * 0.42, street);
  vec3 ambient = mix(uShadeMid, uShadeTop, 0.35);
  vec3 stone = mix(${glslColor('#1f2439')}, ${glslColor('#2a314b')}, cut(grain, 0.02));
  stone = mix(stone, ${glslColor('#161a2b')}, cut(-grain, 0.13));
  float edge = abs(lat);
  // Slabs with a joint every few metres and a drain along each wall.
  float joint = min(abs(mod(s - uPasil, 4.2) - 2.1), abs(lat - 0.4));
  vec3 slab = mix(${glslColor('#33303c')}, ${glslColor('#3d3a46')}, soft(grain, 0.02, 0.05));
  slab *= 1.0 - 0.55 * (1.0 - smoothstep(0.012, 0.026, joint));
  slab *= mix(1.0, 0.55, soft(edge, ${(STREET_HALF - 0.42).toFixed(2)}, 0.03) * (1.0 - soft(edge, ${(STREET_HALF - 0.16).toFixed(2)}, 0.03)));
  stone = mix(stone, slab, street);
  stone *= mix(1.0, 0.74, soft(edge, 7.45, 0.06) * (1.0 - street));

  // Lane paint, worn by tyres.
  float px = fwidth(lat) + 0.004;
  float wear = 0.55 + 0.45 * cut(fine + drag * 0.5, 0.62);
  // Two lanes each way: solid edges, a double line in the middle, dashes between lanes.
  float side = 1.0 - smoothstep(0.06, 0.06 + px, abs(edge - 7.2));
  float middle = 1.0 - smoothstep(0.05, 0.05 + px, abs(edge - 0.13));
  float dash = (1.0 - smoothstep(0.06, 0.06 + px, abs(edge - 3.66))) * cut(0.5 - abs(fract(sa / 9.0) - 0.5) - 0.30, 0.0);
  float paint = max(max(side, middle), dash) * wear * (1.0 - street) * smoothstep(9.0, 14.0, s - uPasil);
  vec3 body = mix(stone, mix(${glslColor('#b9b2c4')}, ${glslColor('#d0a050')}, middle), paint * 0.85);
  vec3 lit = ambient * mix(1.0, 0.80, street);

  // Lamp pools: two flat rings with ragged edges, from alternating sides.
  float lampAt = sa / ${LAMP_GAP.toFixed(1)};
  float lampId = floor(lampAt + 0.5);
  float gap = abs(lampAt - lampId) * ${LAMP_GAP.toFixed(1)};
  float lampSide = mod(lampId, 2.0) < 0.5 ? 1.0 : -1.0;
  float ring = 1.0 - length(vec2(gap / 8.2, (lat - lampSide * 5.4) / 5.6)) + grain * 0.05;
  float lampLight = (0.35 * soft(ring, 0.16, 0.09) + 0.5 * soft(ring, 0.52, 0.11)) * (1.0 - street) * smoothstep(8.0, 16.0, s - uPasil);
  lit += ${glslColor('#ffb566')} * lampLight * mix(0.8, 3.4, uNight);
  if (street > 0.0) {
    float glow = streetGlow(vec3(lat, 0.0, s - uPasil), vec3(0.0, 1.0, 0.0)) + grain * 0.12;
    float pool = 0.30 * soft(glow, 0.14, 0.05) + 0.55 * soft(glow, 0.30, 0.05) + 0.75 * soft(glow, 0.52, 0.06);
    lit += ${glslColor('#ffb566')} * 2.3 * pool * street;
    lampLight = max(lampLight, pool * 0.6 * street);
  }
  // Stalls throw their light over the shoulder.
  float feast = bayAt(s) * soft(1.0 - (lat + 8.0) / 5.5 + grain * 0.1, 0.45, 0.16) * smoothstep(0.72, 0.3, abs(fract(sa / 17.0) - 0.5) * 2.0);
  lit += ${glslColor('#ffb566')} * 1.5 * feast;

  // Headlight on the ground ahead of the bike.
  vec2 q = vWorld.xz - uBike.xy;
  float along = dot(q, vec2(uBike.z, -uBike.w));
  float across = dot(q, vec2(uBike.w, uBike.z));
  float spread = 0.36 + 0.17 * max(along, 0.0);
  float beam = smoothstep(0.55, 1.35, along) * exp(-max(along - 1.0, 0.0) * 0.10) * exp(-across * across / (spread * spread) * 1.7);
  beam = (0.35 * soft(beam + grain * 0.07, 0.16, 0.08) + 0.65 * soft(beam + grain * 0.10, 0.48, 0.12)) * uHead;
  lit += ${glslColor('#dce8ff')} * beam * mix(mix(1.6, 4.6, uNight), 3.0, street) * (1.0 - 0.6 * paint);
  float glowBack = exp(-pow((along + 1.6) / 0.9, 2.0) - pow(across / 0.55, 2.0)) * uTail;
  lit += vec3(1.0, 0.03, 0.03) * 4.0 * soft(glowBack + grain * 0.2, 0.35, 0.18);

  // Lit patches lose their brush contrast, otherwise the strokes read as fur.
  body = mix(body, mix(${glslColor('#262c44')}, ${glslColor('#3a3742')}, street), clamp(lampLight * 1.3 + beam, 0.0, 1.0) * 0.72 * (1.0 - paint));
  vec3 color = body * lit;

  // Wet film: the mirrored world, crisp in puddles, dragged into streaks elsewhere.
  float puddle = soft(pools + grain * 0.16, 0.54, 0.02) * (1.0 - 0.25 * street);
  float strands = valueNoise(vec2(uv.x * uResolution.x / uResolution.y * 74.0, uv.y * 3.1)) * 0.6 + valueNoise(vec2(uv.x * uResolution.x / uResolution.y * 210.0, uv.y * 7.0 + 9.0)) * 0.4;
  float ripple = (fine - 0.5) * 0.006 + (strands - 0.5) * 0.008;
  vec3 smear = texture(tSmear, vec2(uv.x + ripple * 1.2, uv.y)).rgb;
  // Dull sky sinks into the asphalt; lamps, sun and LEDs keep their punch.
  float glare = max(smear.r, max(smear.g, smear.b));
  float hot = smoothstep(0.35, 1.2, glare);
  smear *= mix(0.34, 1.25, hot) * mix(1.0, 0.55 + 0.90 * soft(strands, 0.5, 0.12), 0.25 + 0.75 * hot);
  vec3 crisp = texture(tCrisp, vec2(uv.x + ripple * 0.18, uv.y + (drag - 0.5) * 0.006)).rgb;
  float graze = pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0);
  float film = mix(0.30, 0.88, graze) * mix(0.86, 1.0, puddle);
  film *= mix(1.0, 0.80, street);
  vec3 wet = mix(smear, crisp * 0.55, puddle * 0.62);
  color = color * (1.0 - film * 0.45) + wet * film * (1.0 - paint * 0.35);

  // Contact shadow keeps the tyres on the ground.
  float under = exp(-pow(along / 0.86, 4.0) - pow(across / 0.24, 2.0));
  color *= 1.0 - 0.82 * soft(under + grain * 0.1, 0.42, 0.16);

  color = mix(color, haze(-V), 1.0 - exp(-far * 0.0024));
  gColor = vec4(color * uDim, 1.0);
  gInfo = vec4(0.5, 0.5, 0.02, 0.0);
}
`;

const SEA_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
out vec3 vWorld;
void main() {
  vWorld = vec3(uEye.x + position.x, uSea, uEye.z + position.z);
  gl_Position = project(vWorld);
}
`;

const SEA_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
in vec3 vWorld;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;
// Where lamps stand behind the water: the island to the north-east and, later, Talisay's shore ahead.
float shoreLights(float at) {
  float island = smoothstep(-2.95, -2.75, at) * (1.0 - smoothstep(-1.95, -1.6, at));
  float shore = smoothstep(-0.50, -0.30, at) * (1.0 - smoothstep(0.25, 0.6, at)) * uNight;
  return max(island * 0.8, shore);
}
void main() {
  vec3 toEye = uEye - vWorld;
  float far = length(toEye);
  vec3 V = toEye / far;
  vec2 w = vWorld.xz + uDrift;
  float flow = uTime * 0.22;
  // Swell built from the same dabs as the clouds, three sizes, coarse ones surviving distance.
  float a = texture(tBrush, vec2(w.x * 0.0031 + flow * 0.004, w.y * 0.0125 + flow * 0.010)).g;
  float b = texture(tBrush, vec2(w.y * 0.0118 - flow * 0.012, w.x * 0.0470 + flow * 0.02)).g;
  float c = texture(tBrush, vec2(w.x * 0.0400 + flow * 0.03, w.y * 0.1550)).g;
  float swell = (a - 0.5) * 0.5 + (b - 0.5) * 0.6 * exp(-far * 0.004) + (c - 0.5) * 0.5 * exp(-far * 0.016);
  vec3 dir = -V;
  float side = sunSide(dir);
  float e = abs(dir.y);
  float tilt = max(e * 1.1 + 0.05 + swell * 0.34, 0.0);
  vec3 sky = skyRamp(tilt, side);
  vec3 deep = mix(${glslColor('#17336e')}, ${glslColor('#050b1e')}, uNight);
  // The sun is behind the mountains, so the bay takes the pink of the sky above it, cut with its own blue.
  float warm = clamp(0.62 + swell * 1.7 + side * 0.4 + uNight, 0.0, 1.0);
  sky = mix(${glslColor('#4a6cb4')} * (0.66 + swell * 1.3), sky * mix(${glslColor('#ffe0e6')} * 1.25, vec3(1.0), uNight), warm);
  float fres = mix(0.24, 0.86, pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0));
  vec3 color = mix(deep, sky * 0.78, fres);
  color = mix(color, deep * 1.15, cut(-swell, 0.105) * 0.62);
  color = mix(color, sky * 1.2, cut(swell, 0.17) * 0.45);
  // Broken path of light under the afterglow.
  float az = dot(normalize(dir.xz), normalize(uSun.xz));
  float path = smoothstep(0.955, 0.9995, az);
  float chop = cut(swell + path * 0.30, 0.235);
  color += uKey * chop * path * 0.60 * (1.0 - 0.8 * uNight);
  // City lamps dragged down the water, broken into dashes that open up toward the viewer.
  float at = atan(dir.x, -dir.z);
  float lane = at * 330.0 + (b - 0.5) * 1.3 * exp(-far * 0.003);
  float col = floor(lane);
  float beads = valueNoise(vec2(col * 7.13, log(far) * 34.0 - flow * 1.6));
  float thin = 1.0 - smoothstep(0.20, 0.50, abs(fract(lane) - 0.5));
  float lampCol = step(0.60, hash11(col)) * thin * shoreLights(at);
  float reach = exp(-e * (16.0 + 40.0 * hash11(col + 3.0)));
  color += mix(vec3(1.0, 0.50, 0.20), vec3(0.85, 0.8, 0.95), step(0.86, hash11(col + 9.0))) * lampCol * reach * soft(beads + reach * 0.35, 0.62, 0.08) * mix(0.35, 0.95, uNight);
  color = mix(color, mix(${glslColor('#6f6fb0')} * 0.8, skyRamp(0.03, side) * 0.78, warm), 1.0 - exp(-far * 0.0011));
  gColor = vec4(color * uDim, 1.0);
  gInfo = vec4(0.5, 0.5, 0.01, 0.0);
}
`;

const CABLE_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
out vec3 vWorld;
out vec2 vCable;
void main() {
  // Two fans per tower, drawn as single lines: at this distance the near and far planes fall together.
  int id = gl_InstanceID;
  float dir = (id & 1) == 0 ? 1.0 : -1.0;
  float tower = (id & 2) == 0 ? ${(-SPAN).toFixed(1)} : ${SPAN.toFixed(1)};
  float i = float(id >> 2);
  vec3 A = (modelMatrix * vec4(tower + dir * (12.0 + i * 7.6), 0.0, 0.0, 1.0)).xyz;
  vec3 B = (modelMatrix * vec4(tower + dir * 0.6, 43.0 + i * 1.65, 0.0, 1.0)).xyz;
  vec3 p = mix(A, B, position.x);
  vec3 toEye = uEye * vec3(1.0, uFlip, 1.0) - p;
  vec3 wide = normalize(cross(B - A, toEye));
  p += wide * position.y * length(toEye) * 0.00052;
  vWorld = p;
  vCable = vec2(position.x, position.y);
  gl_Position = project(p);
}
`;

const CABLE_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
in vec3 vWorld;
in vec2 vCable;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;
void main() {
  vec3 toEye = uEye * vec3(1.0, uFlip, 1.0) - vWorld;
  float far = length(toEye);
  vec3 c = mix(uShadeLow, uShadeMid, 0.35) * 0.62;
  c += ${glslColor('#ffcf96')} * (exp(-vCable.x * 5.0) * 0.30 + 0.20 * smoothstep(0.7, 1.0, vCable.x)) * mix(0.5, 1.0, uNight);
  c = mix(c, haze(normalize(vWorld - uEye)), 1.0 - exp(-far * 0.00055));
  gColor = vec4(c * uDim, 1.0);
  gInfo = vec4(0.5, 0.5, 0.0, 0.0);
}
`;

const STREAK_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
uniform float uStretch;
out vec2 vLocal;
out float vLevel;
void main() {
  // Lamp heads smear along the road as speed rises, like light in a long exposure.
  float base = floor((uS + uCamS) / ${LAMP_GAP.toFixed(1)});
  float lampId = base + float(gl_InstanceID);
  float s = lampId * ${LAMP_GAP.toFixed(1)} - uS;
  float lampLat = (mod(lampId, 2.0) < 0.5 ? 1.0 : -1.0) * 6.05;
  if (s < uPasil + 12.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float half2 = 0.35 + uStretch;
  float at = s + mix(-half2, half2, position.x);
  vec3 p = roadPos(at, lampLat, 8.90);
  vec3 q = roadPos(at + 0.5, lampLat, 8.90);
  vec3 toEye = uEye * vec3(1.0, uFlip, 1.0) - p;
  float far = length(toEye);
  vec3 wide = normalize(cross(q - p, toEye));
  p += wide * position.y * max(0.17, far * 0.0016);
  vLocal = vec2(position.x * 2.0 - 1.0, position.y);
  vLevel = smoothstep(1.5, 8.0, far) * exp(-far * 0.0022);
  gl_Position = project(p);
}
`;

const STREAK_FRAGMENT = /* glsl */ `
${COMMON}
in vec2 vLocal;
in float vLevel;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;
void main() {
  float body = 1.0 - smoothstep(0.35, 1.0, length(vec2(pow(abs(vLocal.x), 3.0), vLocal.y)));
  vec3 c = mix(${glslColor('#ffae55')}, ${glslColor('#fff0d0')}, body) * body * 5.0 * vLevel * mix(0.75, 1.15, uNight) * uDim;
  gColor = vec4(c, body * 0.7 * uDim);
  gInfo = vec4(0.0);
}
`;

const BEAM_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
out vec2 vLocal;
out float vFade;
void main() {
  vec3 fwd = vec3(uBike.z, 0.0, -uBike.w);
  vec3 axis = normalize(fwd + vec3(0.0, -0.11, 0.0));
  vec3 start = vec3(uBike.x, 0.69, uBike.y) + fwd * 0.80;
  float t = position.x;
  vec3 p = start + axis * t * 7.5;
  // One billboard direction for the whole shaft, or it would kink near the lens.
  vec3 toEye = normalize(uEye - (start + axis * 2.2));
  vec3 wide = normalize(cross(axis, toEye));
  p += wide * position.y * (0.10 + t * 1.25);
  // Across in metres; the fragment divides by the width so the falloff stays straight.
  vLocal = vec2(t, position.y * (0.10 + t * 1.25));
  // Looking down the shaft it has no side to show.
  vFade = 1.0 - pow(abs(dot(axis, toEye)), 6.0);
  gl_Position = project(p);
}
`;

const BEAM_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
in vec2 vLocal;
in float vFade;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;
void main() {
  vec2 q = vec2(vLocal.x * 7.5, vLocal.y);
  float dust = valueNoise(q * vec2(1.4, 2.6) + vec2(-uTime * 0.12, uTime * 0.05)) * 0.6 + valueNoise(q * vec2(4.2, 7.0) + vec2(-uTime * 0.2, 3.0)) * 0.4;
  float core = 1.0 - abs(vLocal.y) / (0.10 + vLocal.x * 1.25);
  float shape = smoothstep(0.0, 0.42, core) * (0.45 + 0.35 * soft(core, 0.50, 0.07) + 0.30 * soft(dust, 0.52, 0.14));
  float a = shape * pow(max(1.0 - vLocal.x, 0.0), 2.2) * vFade * uHead * mix(mix(0.02, 0.07, uNight), 0.045, uInside) * uDim;
  gColor = vec4(${glslColor('#cfe0ff')} * a, 0.0);
  gInfo = vec4(0.0);
}
`;

const BEACON_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
out vec2 vLocal;
out float vNear;
void main() {
  // Instance 0 is the lamp itself, instance 1 its smear on the wet deck.
  vec3 p = vec3(uBike.x - uBike.z * 1.0, 0.82, uBike.y + uBike.w * 1.0);
  float far = length(uEye - p);
  vec4 clip = project(p);
  vec2 size = vec2(max(0.16 / far, 0.0085));
  vec2 local = vec2(position.x * 2.0 - 1.0, position.y);
  if (gl_InstanceID == 1) {
    clip = project(vec3(p.x, 0.0, p.z));
    size = vec2(max(0.10 / far, 0.0050), 0.075);
    clip.y -= size.y * 0.95 * clip.w;
  }
  clip.xy += local * size * vec2(uResolution.y / uResolution.x, 1.0) * clip.w;
  vLocal = local;
  vNear = float(gl_InstanceID);
  gl_Position = far < 9.0 ? vec4(2.0, 2.0, 2.0, 1.0) : clip;
}
`;

const BEACON_FRAGMENT = /* glsl */ `
${COMMON}
uniform float uBeacon;
in vec2 vLocal;
in float vNear;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;
void main() {
  float d = length(vLocal);
  float a;
  if (vNear < 0.5) {
    a = 1.0 - smoothstep(0.35, 0.95, d);
  } else {
    float broken = valueNoise(vec2(3.0, vLocal.y * 9.0 + uS * 0.6));
    a = (1.0 - smoothstep(0.1, 1.0, abs(vLocal.x))) * smoothstep(-1.0, 0.7, vLocal.y) * smoothstep(1.0, 0.8, vLocal.y) * (0.25 + 0.75 * smoothstep(0.35, 0.6, broken)) * 0.34;
  }
  gColor = vec4(vec3(1.0, 0.05, 0.035) * a * 6.5 * uBeacon, a * uBeacon * 0.5);
  gInfo = vec4(0.0);
}
`;

const WIND_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
uniform float uWind, uGust;
out vec2 vLocal;
out float vAlpha;
void main() {
  float id = float(gl_InstanceID);
  vec2 r = hash22(vec2(id * 1.7, 4.0));
  vec2 r2 = hash22(vec2(id * 2.9, 11.0));
  float span = 90.0;
  // Strokes drift backwards a little faster than the road.
  float s = mod(r.x * span - uS * (0.35 + 0.5 * r2.x) - uGust * 1.4, span) - 22.0;
  float len = mix(1.6, 6.5, r2.y) * (0.5 + 1.3 * uWind);
  float lat = mix(-10.0, 9.5, r.y);
  float y = 0.25 + 2.7 * r2.x * r2.x;
  // Keep the bike's own volume clear.
  if (abs(lat - uBike.x) < 1.1 && y < 2.1) lat += lat > uBike.x ? 1.7 : -1.7;
  if (s < uPasil) lat = clamp(lat, -2.4, 2.4);
  vec3 p = roadPos(s + (position.x - 0.5) * len, lat, y);
  vec3 q = roadPos(s + (position.x - 0.5) * len + 0.4, lat, y);
  vec3 toEye = uEye - p;
  float far = length(toEye);
  vec3 wide = normalize(cross(q - p, toEye));
  float taper = sin(position.x * PI);
  p += wide * position.y * taper * (0.007 + 0.0011 * far) * (0.5 + r.x) * (0.8 + uRush);
  vLocal = vec2(position.x, position.y);
  float show = step(hash11(id * 3.3), 0.15 + 0.85 * uWind);
  vAlpha = show * smoothstep(0.12, 0.6, uWind) * smoothstep(1.6, 5.0, far) * (1.0 - smoothstep(35.0, 70.0, far));
  gl_Position = project(p);
}
`;

const WIND_FRAGMENT = /* glsl */ `
${COMMON}
in vec2 vLocal;
in float vAlpha;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;
void main() {
  float a = vAlpha * (1.0 - smoothstep(0.5, 1.0, abs(vLocal.y))) * 0.55 * uDim;
  vec3 c = mix(${glslColor('#ffe1c4')}, ${glslColor('#b8cdfb')}, uNight) * 0.9;
  gColor = vec4(c * a, a);
  gInfo = vec4(0.0);
}
`;

const SPRAY_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
uniform float uSpray, uSprayClock;
out vec2 vLocal;
out float vAge;
flat out float vSeed;
flat out float vMist;
void main() {
  float id = float(gl_InstanceID);
  vec2 r = hash22(vec2(id * 1.31, 2.0));
  vec2 r2 = hash22(vec2(id * 0.77, 8.0));
  vec2 r3 = hash22(vec2(id * 2.17, 5.0));
  bool rear = id < 0.0 || mod(id, 4.0) > 0.5;
  bool mist = mod(id, 3.0) < 0.5;
  float age = fract(r.x + uSprayClock * (0.7 + 0.6 * r2.x) * (mist ? 0.55 : 1.0));
  float side = r.y < 0.5 ? -1.0 : 1.0;
  float axle = rear ? -0.78 : 0.50;
  float back = age * (mist ? 2.6 : 2.0) * (0.5 + r2.y) * (0.6 + uSpray * 0.7);
  float out2 = side * (0.05 + age * (rear ? 0.42 : 0.55) * r3.x);
  float vy = (mist ? 0.75 : 1.55) * (0.35 + r3.y);
  float y = 0.03 + (rear ? 0.10 : 0.02) + vy * age - (mist ? 0.55 : 1.75) * age * age;
  if (y < 0.0 || uSpray < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 fwd = vec2(uBike.z, -uBike.w);
  vec2 rgt = vec2(uBike.w, uBike.z);
  vec2 at = uBike.xy + fwd * (axle - back) + rgt * out2;
  vec3 p = vec3(at.x, y, at.y);
  vec3 drift = normalize(vec3(-fwd.x, (vy - 3.5 * age) * 0.35, -fwd.y));
  vec3 toEye = normalize(uEye - p);
  vec3 wide = normalize(cross(drift, toEye));
  float size = mist ? mix(0.05, 0.26, age) : mix(0.0065, 0.003, age) * (0.6 + r3.x);
  float len = mist ? size * 1.7 : size * (5.0 + 16.0 * uSpray);
  p += drift * (position.x - 0.5) * 2.0 * len + wide * position.y * size;
  vLocal = vec2(position.x * 2.0 - 1.0, position.y);
  vAge = age;
  vSeed = id;
  vMist = mist ? 1.0 : 0.0;
  gl_Position = project(p);
}
`;

const SPRAY_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
uniform float uSpray;
in vec2 vLocal;
in float vAge;
flat in float vSeed;
flat in float vMist;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;
void main() {
  float d = length(vLocal);
  vec3 light = uShadeTop * 0.62 + uKey * 0.07 + ${glslColor('#ffc27a')} * uLamp.w * 0.22;
  vec3 c = light;
  float a;
  if (vMist > 0.5) {
    // Hand-cut puffs: noise eats the edge as they age.
    float n = valueNoise(vLocal * 2.6 + vSeed);
    float puff = 1.0 - d - n * 0.55 - vAge * 0.35;
    a = soft(puff, 0.12, 0.10) * 0.20 * (1.0 - vAge) * smoothstep(0.0, 0.15, vAge);
    c = mix(light * 0.62, light, cut(puff + vLocal.y * 0.12, 0.26));
    c += vec3(1.0, 0.06, 0.05) * uTail * 0.35 * (1.0 - vAge);
  } else {
    a = (1.0 - smoothstep(0.55, 1.0, length(vec2(vLocal.x, vLocal.y)))) * (1.0 - vAge * vAge) * 0.95;
    c = light * 1.35;
  }
  a *= clamp(uSpray, 0.0, 1.0) * uDim;
  gColor = vec4(c * a, a);
  gInfo = vec4(0.0);
}
`;

const lampPlace = /* glsl */ `
  float lampId = floor((uS + uCamS) / ${LAMP_GAP.toFixed(1)}) + float(gl_InstanceID);
  s = lampId * ${LAMP_GAP.toFixed(1)} - uS;
  float lampSide = mod(lampId, 2.0) < 0.5 ? 1.0 : -1.0;
  pool = p.y > 6.0 ? 0.35 : 0.9 * exp(-pow(p.y / 3.0, 2.0)) * uNight;
  p.x = lampSide * (p.x + 8.62);
  n.x *= lampSide;
  if (s < uPasil + 12.0) s = 1e6;
`;

/** Low wall between the road and the sea. It ends where the beach begins. */
const wallPlace = /* glsl */ `
  s = p.z;
  p.z = 0.0;
  p.y = mix(p.y, -2.6, max(1.0 - smoothstep(4.0, 5.0, s - uPasil), bayAt(s)));
  pool = 0.55 * exp(-pow((abs(fract((s + uS) / ${(LAMP_GAP * 2).toFixed(1)}) - 0.5) * 2.0 ) * 3.0, 2.0)) * uNight;
`;

const beachPlace = /* glsl */ `
  s = p.z;
  p.z = 0.0;
  float shore = texture(tBrush, vec2((s + uS) * 0.006, 0.3 + p.x * 0.01)).g;
  if (p.x < -10.0) p.x -= shore * 5.0;
  p.y = mix(-4.0, p.y, bayAt(s));
  pool = 0.8 * smoothstep(1.0, 0.25, abs(fract((s + uS) / 17.0) - 0.5) * 2.0) * smoothstep(-21.0, -13.0, p.x);
`;

/** Reclaimed land on the right: a kerb and grass, then flat ground carried sideways so bends never fold it. */
const LAND_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
out vec3 vWorld;
out float vOff;
void main() {
  float s = clamp(position.z, -168.0, 840.0);
  vec3 p = roadPos(s, ${ROAD_HALF.toFixed(1)}, 0.0);
  p += vec3(position.x, position.x > 0.0 ? 0.10 : 0.0, -(position.z - s));
  vWorld = p;
  vOff = position.x;
  gl_Position = project(p);
}
`;

const LAND_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
in vec3 vWorld;
in float vOff;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;
void main() {
  vec3 toEye = uEye - vWorld;
  float far = length(toEye);
  vec2 w = vWorld.xz + uDrift;
  float a = texture(tBrush, w * vec2(0.011, 0.021)).g - 0.5;
  float b = texture(tBrush, w.yx * vec2(0.060, 0.110)).g - 0.5;
  float t = a * 0.6 + b * 0.6 * exp(-far * 0.02);
  vec3 c = mix(${glslColor('#2c3a30')}, ${glslColor('#3d4a34')}, cut(t, 0.03));
  c = mix(c, ${glslColor('#1e2830')}, cut(-t, 0.10));
  // Bare earth near the kerb and worn paths across the fill.
  c = mix(c, ${glslColor('#4a3f42')}, max(1.0 - smoothstep(0.5, 1.1, vOff + b), cut(a, 0.24)));
  vec3 light = mix(uShadeMid, uShadeTop, 0.45) + uKey * 0.14;
  c *= light;
  c = mix(c, haze(-toEye / far), 1.0 - exp(-far * 0.0030));
  gColor = vec4(c * uDim, 1.0);
  gInfo = vec4(0.5, 0.5, 0.03, 0.0);
}
`;

const tuftPlace = /* glsl */ `
  float tuftId = floor((uS + uCamS) / 1.7) + float(gl_InstanceID) - 4.0;
  float r1 = hash11(tuftId * 1.93);
  float r2 = hash11(tuftId * 2.71 + 3.0);
  s = (tuftId + r2) * 1.7 - uS;
  float turn = r1 * 6.2832;
  p *= 0.45 + 0.75 * r2 * r2;
  p.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p.xz;
  p.x += p.y * 0.10 * sin(uTime * 2.6 + tuftId * 1.7) + 8.7 + 6.5 * r1 * r1;
  p.y += 0.08;
  if (s < uPasil + 3.0) s = 1e6;
`;

const palmPlace = /* glsl */ `
  float palmId = floor((uS + uCamS) / 11.0) + float(gl_InstanceID);
  float r1 = hash11(palmId * 1.37);
  float r2 = hash11(palmId * 2.11 + 5.0);
  s = (palmId + r1 * 0.8) * 11.0 - uS;
  float turn = r2 * 6.2832;
  float size = 0.82 + 0.45 * r1;
  p *= size;
  p.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p.xz;
  n.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * n.xz;
  float bend2 = max(p.y - 2.0, 0.0);
  p.x += sin(uTime * 0.9 + palmId) * 0.012 * bend2;
  // Groves on the land side with long gaps for the mountains; on the beach a few lean toward the water.
  float grove = valueNoise(vec2(palmId * 0.21, 3.0));
  float beach = step(uBay.x + 14.0, s) * step(s, uBay.y - 14.0) * step(0.62, hash11(palmId * 4.7));
  p.x = beach > 0.5 ? p.x - 0.10 * bend2 - 18.0 - 3.0 * r2 : p.x + 12.0 + 9.0 * r2;
  if (beach < 0.5 && grove < 0.50 || s < uPasil + 16.0) s = 1e6;
  pool = 0.0;
`;

const spinTo = /* glsl */ `
  mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  p.xz = spin * p.xz;
  n.xz = spin * n.xz;
`;

const bangkaPlace = /* glsl */ `
  float boatId = floor((uS + uCamS) / 46.0) + float(gl_InstanceID);
  float b1 = hash11(boatId * 3.17);
  float b2 = hash11(boatId * 1.71 + 2.0);
  s = (boatId + b1 * 0.7) * 46.0 - uS;
  if (aTint.r > 0.6 && aMat.w < 1.5) dye = mix(vec3(1.0), b1 < 0.33 ? vec3(0.25, 0.55, 0.72) : b1 < 0.6 ? vec3(0.95, 0.62, 0.12) : vec3(1.0), 0.85);
  float turn = 0.5 + b2 * 2.4;
  float roll = sin(uTime * 0.8 + boatId * 2.0) * 0.045;
  p.xy = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * p.xy;
  ${spinTo}
  p.y += uSea + 0.10 + sin(uTime * 0.7 + boatId) * 0.09;
  p.x -= 21.0 + 46.0 * b2;
  pool = 0.55 * exp(-dot(position.xz, position.xz) * 0.12);
  if (s < uPasil + 10.0) s = 1e6;
`;

const stiltPlace = /* glsl */ `
  float homeId = floor((uS + uCamS) / 104.0) + float(gl_InstanceID);
  float h1 = hash11(homeId * 2.37 + 1.0);
  s = (homeId + 0.3 * h1) * 104.0 - uS;
  float turn = (h1 - 0.5) * 0.5;
  ${spinTo}
  p.y += uSea;
  p.x -= 36.0 + 20.0 * h1;
  pool = 0.35 * smoothstep(2.6, 0.0, p.y - uSea);
  if (s < uPasil + 20.0 || s > uBay.x - 30.0) s = 1e6;
`;

const fisherPlace = /* glsl */ `
  float manId = floor((uS + uCamS) / 34.0) + float(gl_InstanceID);
  float m1 = hash11(manId * 5.13);
  s = (manId + 0.8 * m1) * 34.0 - uS;
  if (aTint.r > aTint.b * 2.0 && aTint.g < 0.1) dye = m1 < 0.5 ? vec3(0.35, 1.8, 3.4) : vec3(1.1, 3.4, 2.4);
  p.x -= 8.62;
  pool = 0.3 * uNight;
  if (hash11(manId * 1.9) < 0.30 || s < uPasil + 14.0 || s > uBay.x - 12.0) s = 1e6;
`;

const stallPlace = /* glsl */ `
  float stallId = floor((uS + uCamS) / 17.0) + float(gl_InstanceID);
  s = (stallId + 0.5) * 17.0 - uS;
  p.x -= 9.4;
  pool = 1.15 * exp(-dot(position - vec3(-2.2, 2.1, 0.0), position - vec3(-2.2, 2.1, 0.0)) * 0.055);
  if (s < uBay.x + 26.0 || s > uBay.y - 26.0 || hash11(stallId * 3.1) < 0.18) s = 1e6;
`;

const bulbPlace = /* glsl */ `
  float bulbId = floor((uS + uCamS) / ${BULB_SPAN.toFixed(1)}) + float(gl_InstanceID);
  s = bulbId * ${BULB_SPAN.toFixed(1)} - uS;
  // Hung along the road's own curve, so each span meets the next.
  s -= p.z;
  p.z = 0.0;
  p.x -= 8.95;
  pool = 0.4;
  if (s < uBay.x + 22.0 || s > uBay.y - 22.0) s = 1e6;
`;

export function createWorld(shared: Uniforms, low: boolean, crisp: Texture, smeared: Texture) {
  const group = new Group();
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const stations = roadStations(low);

  const place = (geometry: BufferGeometry, material: Material, options: { direct?: boolean; order?: number; parent?: Object3D } = {}) => {
    geometries.add(geometry);
    materials.add(material);
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = options.order ?? 0;
    if (options.direct) mesh.layers.set(DIRECT_ONLY);
    (options.parent ?? group).add(mesh);
    return mesh;
  };

  const road = rawMaterial(shared, {
    vertexShader: ROAD_VERTEX,
    fragmentShader: ROAD_FRAGMENT,
    uniforms: { tCrisp: { value: crisp }, tSmear: { value: smeared } },
  });
  place(ribbon([[-ROAD_HALF, 0], [0, 0], [ROAD_HALF, 0]], stations, [0, 0, 0]), road, { direct: true, order: 3 });

  const sea = rawMaterial(shared, { vertexShader: SEA_VERTEX, fragmentShader: SEA_FRAGMENT });
  const disc = new BufferGeometry();
  const ringPosition: number[] = [];
  const ringIndex: number[] = [];
  const radii = [0, 8, 20, 50, 120, 300, 900, 3000, 9000];
  radii.forEach((r, i) => {
    for (let j = 0; j <= 48; j++) {
      const a = (j / 48) * Math.PI * 2;
      ringPosition.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      if (i > 0 && j > 0) {
        const p = i * 49 + j;
        ringIndex.push(p - 50, p - 49, p - 1, p - 49, p, p - 1);
      }
    }
  });
  disc.setAttribute('position', new BufferAttribute(new Float32Array(ringPosition), 3));
  disc.setIndex(ringIndex);
  place(disc, sea, { direct: true, order: 4 });

  // Sea side: a low wall with a painted cap, rocks below it, sand in Talisay.
  const wall = celMaterial(shared, { ink: 0.7, vertexShader: alongRoad(wallPlace) });
  place(ribbon([[-7.95, 0], [-8.36, 0.02], [-8.40, 0.40], [-8.46, 0.45], [-8.82, 0.45], [-8.88, 0.40], [-8.92, -0.5], [-11.2, -2.4]], stations, [[0.10, 0.09, 0.13], [0.17, 0.155, 0.22], [0.27, 0.25, 0.32], [0.27, 0.25, 0.32], [0.27, 0.25, 0.32], [0.17, 0.155, 0.22], [0.045, 0.04, 0.07]]), wall);
  const beach = celMaterial(shared, { ink: 0, vertexShader: alongRoad(beachPlace) });
  place(ribbon([[-7.95, 0.01], [-10, 0.0], [-14.5, -0.35], [-19, -1.2], [-26, -2.6]], stations, [0.30, 0.22, 0.17]), beach, { direct: true });
  // Land side.
  const land = rawMaterial(shared, { vertexShader: LAND_VERTEX, fragmentShader: LAND_FRAGMENT });
  place(ribbon([[0, 0], [0.04, 0], [0.8, 0], [4, 0], [14, 0], [60, 0], [260, 0], [2600, 0]], [-1600, ...stations, 5200], [0, 0, 0]), land, { direct: true, order: 4 });
  const kerb = celMaterial(shared, { ink: 0.6, vertexShader: alongRoad(/* glsl */ `s = p.z; p.z = 0.0; if (s < uPasil + 1.0) p.y = -0.2;`) });
  place(ribbon([[8.0, 0], [8.03, 0.16], [8.28, 0.17], [8.30, 0.05]], stations, [0.24, 0.225, 0.28]), kerb);
  const tufts = celMaterial(shared, { ink: 0.2, vertexShader: alongRoad(tuftPlace) });
  place(instanced(tuft(), low ? 24 : 60), tufts, { direct: true });

  const lamps = celMaterial(shared, { ink: 0.7, vertexShader: alongRoad(lampPlace) });
  place(instanced(lampPost(), low ? 9 : 15), lamps);
  const palms = celMaterial(shared, { ink: 0.35, vertexShader: alongRoad(palmPlace) });
  place(instanced(palm(), low ? 16 : 30), palms, { direct: low });
  const boats = celMaterial(shared, { ink: 0.6, vertexShader: alongRoad(bangkaPlace) });
  place(instanced(bangka(), low ? 5 : 8), boats, { direct: true });
  const homes = celMaterial(shared, { ink: 0.55, vertexShader: alongRoad(stiltPlace) });
  const homesMesh = place(instanced(stiltHouses(), low ? 2 : 4), homes, { direct: true });
  const fishers = celMaterial(shared, { ink: 0.7, vertexShader: alongRoad(fisherPlace) });
  const fishersMesh = place(instanced(fisher(), low ? 3 : 5), fishers, { direct: true });
  const stalls = celMaterial(shared, { ink: 0.6, vertexShader: alongRoad(stallPlace) });
  const stallMesh = place(instanced(stall(), low ? 6 : 12), stalls);
  const strings = celMaterial(shared, { ink: 0.3, vertexShader: alongRoad(bulbPlace) });
  const stringMesh = place(instanced(bulbs(), low ? 14 : 28), strings);

  // The long bridge out over the channel, seen from the coast.
  const span = new Group();
  span.scale.setScalar(2);
  place(bridge(), celMaterial(shared, { ink: 0.35, haze: 0.00055 }), { parent: span, direct: true });
  place(quadStrip(8, 4 * 12), rawMaterial(shared, { vertexShader: CABLE_VERTEX, fragmentShader: CABLE_FRAGMENT }), { parent: span, direct: true });
  group.add(span);

  // Hero props placed by the story.
  const traffic = celMaterial(shared, { ink: 0.8 });
  const jeep = place(jeepney(), traffic);
  const carGeometry = car();
  const cars = [0, 1, 2].map(() => place(carGeometry, traffic));
  const street = place(buildStreet(), celMaterial(shared, { ink: 0.7, haze: 0.0018, street: true }));

  // Light and weather, drawn last.
  const streaks = rawMaterial(shared, { vertexShader: STREAK_VERTEX, fragmentShader: STREAK_FRAGMENT, uniforms: { uStretch: { value: 0 } }, ...paintOver });
  place(quadStrip(8, low ? 9 : 16), streaks, { order: 10 });
  const spray = rawMaterial(shared, { vertexShader: SPRAY_VERTEX, fragmentShader: SPRAY_FRAGMENT, uniforms: { uSpray: { value: 0 }, uSprayClock: { value: 0 } }, ...paintOver });
  place(quadStrip(1, low ? 70 : 170), spray, { direct: true, order: 11 });
  place(quadStrip(12, 1), rawMaterial(shared, { vertexShader: BEAM_VERTEX, fragmentShader: BEAM_FRAGMENT, ...paintOver }), { direct: true, order: 9 });
  const beacon = rawMaterial(shared, { vertexShader: BEACON_VERTEX, fragmentShader: BEACON_FRAGMENT, uniforms: { uBeacon: { value: 0 } }, ...paintOver, depthTest: false });
  place(quadStrip(1, 2), beacon, { direct: true, order: 13 });
  const wind = rawMaterial(shared, { vertexShader: WIND_VERTEX, fragmentShader: WIND_FRAGMENT, uniforms: { uWind: { value: 0 }, uGust: { value: 0 } }, ...paintOver });
  place(quadStrip(10, low ? 26 : 60), wind, { direct: true, order: 12 });

  return {
    group,
    jeep,
    cars,
    street,
    span,
    /** Only needed on their own stretch of road. */
    coast: [homesMesh, fishersMesh],
    bay: [stallMesh, stringMesh],
    streaks,
    spray,
    wind,
    beacon,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export type World = ReturnType<typeof createWorld>;
