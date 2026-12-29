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
import { AIR, COMMON, LAMP_GAP, PROJECT, ROAD_HALF, TOWER_GAP, alongRoad, celMaterial, glslColor, rawMaterial, type Uniforms } from './shared';
import { bangka, garage, jeepney, lampPost, palm, pylon, railPost } from './props';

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
  for (let x = 60; x < 220; x += 3 * k) s.push(x);
  for (let x = 220; x <= 850; x += 14 * k) s.push(x);
  return s;
}

/** Sweep a cross-section ([lateral, height] pairs) along the road. */
function ribbon(profile: readonly (readonly [number, number])[], stations: readonly number[], tint: readonly [number, number, number], mirror: boolean) {
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const mat: number[] = [];
  const index: number[] = [];
  for (const side of mirror ? [1, -1] : [1]) {
    for (let i = 0; i < profile.length - 1; i++) {
      const [x0, y0] = profile[i];
      const [x1, y1] = profile[i + 1];
      const l = Math.hypot(x1 - x0, y1 - y0) || 1;
      const n = [((y0 - y1) / l) * side, (x1 - x0) / l, 0];
      const start = position.length / 3;
      stations.forEach((s, k) => {
        position.push(x0 * side, y0, s, x1 * side, y1, s);
        for (let j = 0; j < 2; j++) {
          normal.push(...n);
          color.push(...tint);
          mat.push(0.2 + i * 0.07, 0.3, 1, 1);
        }
        if (k > 0) {
          const a = start + k * 2;
          index.push(a - 2, a - 1, a, a - 1, a + 1, a);
        }
      });
    }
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

const ON_BRIDGE = /* glsl */ `
bool onBridge(float s) { return s > uBridge.x && s < uBridge.y; }
`;

const ROAD_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
out vec2 vRoad;
out vec3 vWorld;
void main() {
  vRoad = position.xz;
  vWorld = roadPos(position.z, position.x, 0.0);
  gl_Position = project(vWorld);
}
`;

const ROAD_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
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
  float room = cut(uDoor.z - s, 0.0) * uInside;
  // Trowelled concrete indoors: rounder marks, no direction of travel.
  float trowel = valueNoise(vec2(lat, sa) * 1.1) * 0.6 + valueNoise(vec2(lat, sa) * 3.7) * 0.4;
  float grain = mix((drag - 0.5) * 0.65 + (fine - 0.5) * 0.35, (trowel - 0.5) * 0.42, room);
  vec3 ambient = mix(uShadeMid, uShadeTop, 0.35);
  vec3 stone = mix(${glslColor('#1f2439')}, ${glslColor('#2a314b')}, cut(grain, 0.02));
  stone = mix(stone, ${glslColor('#161a2b')}, cut(-grain, 0.13));
  // Garage slab: plain grey, one saw-cut joint each way.
  vec2 joint = abs(vec2(lat - 1.35, mod(s - uDoor.z, 2.4) - 1.2));
  vec3 slab = mix(${glslColor('#2b2a33')}, ${glslColor('#33313b')}, soft(grain, 0.02, 0.05));
  slab *= 1.0 - 0.7 * (1.0 - smoothstep(0.010, 0.022, min(joint.x, joint.y)));
  stone = mix(stone, slab, room);
  float edge = abs(lat);
  stone *= mix(1.0, 0.72, soft(edge, 3.95, 0.05));

  // Lane paint, worn by tyres.
  float px = fwidth(lat) + 0.004;
  float wear = 0.55 + 0.45 * cut(fine + drag * 0.5, 0.62);
  float side = 1.0 - smoothstep(0.055, 0.055 + px, abs(edge - 3.52));
  float dash = (1.0 - smoothstep(0.06, 0.06 + px, edge)) * cut(0.5 - abs(fract(sa / 7.0) - 0.5) - 0.285, 0.0);
  float paint = max(side, dash) * wear * (1.0 - room);
  vec3 body = mix(stone, ${glslColor('#b9b2c4')}, paint * 0.85);
  vec3 lit = ambient;

  // Lamp pools: two flat rings with ragged edges.
  float gap = abs(fract(sa / ${LAMP_GAP.toFixed(1)} + 0.5) - 0.5) * ${LAMP_GAP.toFixed(1)};
  float ring = 1.0 - length(vec2(gap / 7.4, (lat - 2.3) / 4.6)) + grain * 0.05;
  float lampLight = 0.35 * soft(ring, 0.16, 0.09) + 0.5 * soft(ring, 0.52, 0.11);
  lit += ${glslColor('#ffb566')} * lampLight * mix(0.8, 3.4, uNight) * (1.0 - uInside);

  // Headlight on the ground ahead of the bike.
  vec2 q = vWorld.xz - uBike.xy;
  float along = dot(q, vec2(uBike.z, -uBike.w));
  float across = dot(q, vec2(uBike.w, uBike.z));
  float spread = 0.36 + 0.17 * max(along, 0.0);
  float beam = smoothstep(0.55, 1.35, along) * exp(-max(along - 1.0, 0.0) * 0.10) * exp(-across * across / (spread * spread) * 1.7);
  beam = (0.35 * soft(beam + grain * 0.07, 0.16, 0.08) + 0.65 * soft(beam + grain * 0.10, 0.48, 0.12)) * uHead;
  lit += ${glslColor('#dce8ff')} * beam * mix(mix(1.6, 4.6, uNight), 7.5, room) * (1.0 - 0.6 * paint);
  float glowBack = exp(-pow((along + 1.6) / 0.9, 2.0) - pow(across / 0.55, 2.0)) * uTail;
  lit += vec3(1.0, 0.03, 0.03) * mix(4.0, 2.2, room) * soft(glowBack + grain * 0.2, 0.35, 0.18);

  // Sunset pushed under the rising shutter.
  float reach = uDoor.x - max(uDoor.z - s, 0.0) * 0.16 + grain * 0.03;
  float open = soft(reach, 0.0, 0.012) * cut(3.25 - edge, 0.0) * mix(0.30, 1.0, room);
  lit += ${glslColor('#ffbd94')} * 2.2 * open * uDoor.y;

  // Lit patches lose their brush contrast, otherwise the strokes read as fur.
  body = mix(body, mix(${glslColor('#262c44')}, ${glslColor('#2f2d37')}, room), clamp(lampLight * 1.3 + beam, 0.0, 1.0) * 0.72 * (1.0 - paint));
  vec3 color = body * lit;

  // Wet film: the mirrored world, crisp in puddles, dragged into streaks elsewhere.
  float puddle = soft(pools + grain * 0.16, 0.54, 0.02) * (1.0 - 0.75 * room);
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
  film *= mix(1.0, 0.62, room);
  vec3 wet = mix(smear, crisp * 0.55, puddle * 0.62);
  // Behind a closed shutter the slab has only the bike's own lamps to reflect.
  wet *= mix(1.0, max(hot, clamp(uDoor.y, 0.0, 1.0)), room);
  color = color * (1.0 - film * 0.45) + wet * film * (1.0 - paint * 0.35);

  // Contact shadow keeps the tyres on the ground.
  float under = exp(-pow(along / 0.86, 4.0) - pow(across / 0.24, 2.0));
  color *= 1.0 - 0.82 * soft(under + grain * 0.1, 0.42, 0.16);

  color = mix(color, haze(-V), (1.0 - exp(-far * 0.0024)) * (1.0 - room));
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
  // The water keeps its own blue away from the sun, so the frame has a cool half.
  float warm = clamp(side * 1.9 - 0.10 + uNight, 0.0, 1.0);
  sky = mix(${glslColor('#4a6cb4')} * (0.72 + swell * 1.3), sky, warm);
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
  float lampCol = step(0.60, hash11(col)) * thin * smoothstep(-2.1, -1.4, at) * (1.0 - smoothstep(0.3, 0.8, at));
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
${ON_BRIDGE}
out vec3 vWorld;
out vec2 vCable;
void main() {
  int id = gl_InstanceID;
  float side = (id & 1) == 0 ? 1.0 : -1.0;
  float dir = (id & 2) == 0 ? 1.0 : -1.0;
  int rest = id >> 2;
  float i = float(rest % 12);
  float k = float(rest / 12);
  float base = floor((uS + uCamS) / ${TOWER_GAP.toFixed(1)});
  float tower = (base + k) * ${TOWER_GAP.toFixed(1)} - uS;
  float foot = tower + dir * (9.0 + i * 6.55);
  if (!onBridge(tower)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 A = roadPos(foot, side * 4.97, 0.30);
  vec3 B = roadPos(tower + dir * 0.6, side * 0.55, 43.0 + i * 1.55);
  vec3 p = mix(A, B, position.x);
  vec3 toEye = uEye * vec3(1.0, uFlip, 1.0) - p;
  float far = length(toEye);
  vec3 wide = normalize(cross(B - A, toEye));
  float real = 0.062;
  float width = max(real, far * 0.00075);
  p += wide * position.y * width;
  vWorld = p;
  vCable = vec2(position.x, position.y) ;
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
  vec3 c = mix(uShadeLow, uShadeMid, step(0.0, vCable.y)) * 0.8;
  // Uplight at the anchors dies quickly, so the cables cross the sky (and the page's text) as quiet dark lines.
  float up = exp(-vWorld.y * 0.21) + 0.30 * smoothstep(36.0, 58.0, vWorld.y);
  c += ${glslColor('#ffcf96')} * up * mix(0.35, 0.95, uNight) * (0.45 + 0.55 * step(0.0, vCable.y));
  c = mix(c, haze(normalize(vWorld - uEye)), 1.0 - exp(-far * 0.0042));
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
  float s = (base + float(gl_InstanceID)) * ${LAMP_GAP.toFixed(1)} - uS;
  float half2 = 0.35 + uStretch;
  float at = s + mix(-half2, half2, position.x);
  vec3 p = roadPos(at, 2.86, 8.90);
  vec3 q = roadPos(at + 0.5, 2.86, 8.90);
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
  float a = shape * pow(max(1.0 - vLocal.x, 0.0), 2.2) * vFade * uHead * mix(mix(0.02, 0.07, uNight), 0.095, uInside) * uDim;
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
  float lat = mix(-7.5, 8.5, r.y);
  float y = 0.25 + 2.7 * r2.x * r2.x;
  // Keep the bike's own volume clear.
  if (abs(lat - uBike.x) < 1.1 && y < 2.1) lat += lat > uBike.x ? 1.7 : -1.7;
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
  float lampBase = floor((uS + uCamS) / ${LAMP_GAP.toFixed(1)});
  s = (lampBase + float(gl_InstanceID)) * ${LAMP_GAP.toFixed(1)} - uS;
  if (s < uDoor.z + 6.0 && uInside > 0.02) s = 1e6;
  pool = p.y > 6.0 ? 0.35 : 0.9 * exp(-pow((p.y - 0.0) / 3.0, 2.0)) * uNight;
`;

const postPlace = /* glsl */ `
  float postSide = (gl_InstanceID & 1) == 0 ? 1.0 : -1.0;
  float postBase = floor((uS + uCamS) / 2.8);
  s = (postBase - 2.0 + float(gl_InstanceID >> 1)) * 2.8 - uS;
  p.x = postSide * (p.x + 4.78);
  n.x *= postSide;
  if (s < uDoor.z + 0.5 && uInside > 0.02) s = 1e6;
`;

const stripPlace = /* glsl */ `
  s = p.z;
  p.z = 0.0;
`;

const bankPlace = /* glsl */ `
  s = p.z;
  p.z = 0.0;
  float edgeTone = texture(tBrush, vec2((s + uS) * 0.031, p.y * 0.2 + p.x * 0.07)).g;
  if (abs(p.x) > 5.4) { p.x += sign(p.x) * edgeTone * 1.6; p.y += edgeTone * 0.5; }
  p.y = p.y < -1.0 ? uSea - 0.4 : p.y;
  if (s > uBridge.x && s < uBridge.y) p = vec3(sign(p.x) * 5.0, min(p.y, -1.2), 0.0);
`;

const pylonPlace = /* glsl */ `
  float towerBase = floor((uS + uCamS) / ${TOWER_GAP.toFixed(1)});
  s = (towerBase + float(gl_InstanceID)) * ${TOWER_GAP.toFixed(1)} - uS;
  pool = (0.9 * exp(-pow((p.y - 6.0) / 13.0, 2.0)) + 0.75 * smoothstep(34.0, 58.0, p.y)) * mix(0.4, 1.15, uNight);
  if (!(s > uBridge.x && s < uBridge.y)) s = 1e6;
`;

const palmPlace = /* glsl */ `
  float palmBase = floor((uS + uCamS) / 13.0);
  float palmId = palmBase + float(gl_InstanceID);
  float r1 = hash11(palmId * 1.37);
  float r2 = hash11(palmId * 2.11 + 5.0);
  s = (palmId + r1 * 0.8) * 13.0 - uS;
  float turn = r2 * 6.2832;
  float size = 0.82 + 0.45 * r1;
  p *= size;
  p.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p.xz;
  n.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * n.xz;
  float bend2 = max(p.y - 2.0, 0.0);
  p.x += sin(uTime * 0.9 + palmId) * 0.012 * bend2;
  // Groves, not a hedge: long gaps leave the horizon open.
  float grove = valueNoise(vec2(palmId * 0.21, 3.0));
  p.x += -9.2 - 5.0 * r2;
  if (grove < 0.52 || (s > uBridge.x - 24.0 && s < uBridge.y + 24.0) || (s < uDoor.z + 24.0 && uInside > 0.02)) s = 1e6;
  pool = 0.0;
`;

const bangkaPlace = /* glsl */ `
  float boatBase = floor((uS + uCamS) / 74.0);
  float boatId = boatBase + float(gl_InstanceID);
  float b1 = hash11(boatId * 3.17);
  float b2 = hash11(boatId * 1.71 + 2.0);
  s = (boatId + b1 * 0.7) * 74.0 - uS;
  float turn = 0.5 + b2 * 2.4;
  mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  float roll = sin(uTime * 0.8 + boatId * 2.0) * 0.045;
  p.xy = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * p.xy;
  p.xz = spin * p.xz;
  n.xz = spin * n.xz;
  p.y += uSea + 0.10 + sin(uTime * 0.7 + boatId) * 0.09;
  p.x += 24.0 + 52.0 * b2;
  pool = 0.55 * exp(-dot(position.xz, position.xz) * 0.12);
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
  const flat: [number, number][] = [[-ROAD_HALF, 0], [0, 0], [ROAD_HALF, 0]];
  place(ribbon(flat, stations, [0, 0, 0], false), road, { direct: true, order: 3 });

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

  // Kerb, parapet and two tubes of guard rail on both sides.
  const strip = celMaterial(shared, { ink: 0.75, vertexShader: alongRoad(stripPlace) });
  place(ribbon([[ROAD_HALF, 0], [4.62, 0.16], [4.70, 0.34], [4.96, 0.34], [5.02, -0.6]], stations, [0.17, 0.155, 0.22], true), strip);
  const pipe = (x: number, y: number, r: number): [number, number][] =>
    Array.from({ length: 7 }, (_, i) => [x - Math.cos((i / 6) * Math.PI * 2) * r, y + Math.sin((i / 6) * Math.PI * 2) * r]);
  place(ribbon(pipe(4.74, 0.90, 0.048), stations, [0.27, 0.27, 0.36], true), strip);
  place(ribbon(pipe(4.79, 0.62, 0.038), stations, [0.27, 0.27, 0.36], true), strip);
  const posts = celMaterial(shared, { ink: 0.6, vertexShader: alongRoad(postPlace) });
  place(instanced(railPost(), low ? 60 : 120), posts);
  // Rock shoulder down to the water; folds away where the deck leaves land.
  const bank = celMaterial(shared, { ink: 0.25, vertexShader: alongRoad(bankPlace) });
  place(ribbon([[5.02, 0.1], [5.8, 0.0], [7.0, -0.7], [8.4, -1.6], [10.4, -3.0]], stations, [0.052, 0.042, 0.075], true), bank, { direct: true });

  const lamps = celMaterial(shared, { ink: 0.7, vertexShader: alongRoad(lampPlace) });
  place(instanced(lampPost(), low ? 9 : 16), lamps);
  const towers = celMaterial(shared, { ink: 0.6, haze: 0.0036, vertexShader: alongRoad(pylonPlace) });
  place(instanced(pylon(), 5), towers);
  const cables = rawMaterial(shared, { vertexShader: CABLE_VERTEX, fragmentShader: CABLE_FRAGMENT });
  place(quadStrip(10, 5 * 48), cables, { direct: low });

  const palms = celMaterial(shared, { ink: 0.35, vertexShader: alongRoad(palmPlace) });
  place(instanced(palm(), low ? 14 : 26), palms, { direct: low });
  const boats = celMaterial(shared, { ink: 0.6, vertexShader: alongRoad(bangkaPlace) });
  place(instanced(bangka(), low ? 4 : 6), boats, { direct: true });

  // Hero props placed by the story.
  const jeepMaterial = celMaterial(shared, { ink: 0.8 });
  const jeep = place(jeepney(), jeepMaterial);
  const roomMaterial = celMaterial(shared, { ink: 0.45, haze: 0 });
  const room = place(garage(), roomMaterial);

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
    room,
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
