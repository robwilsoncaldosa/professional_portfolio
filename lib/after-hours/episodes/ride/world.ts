import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShapeUtils,
  Vector2,
  Vector3,
  type Material,
  type Texture,
} from 'three';
import { buildTerraces } from './terraces';
import { buildBridge, buildDecks, buildWall, buildWires } from './bay';
import { boat, car, ferry, fisher, motorbike, palm, tricycle } from './props';
import { buildApron, buildMarket, worker } from './port';
import { APRON, BAY, COAST, CROSSING, EXIT, HALF, HOUSES_END, LAMP_GAP, LAST, MAST_GAP, PORT_END, PORT_GAP, PORT_LAMP, RAMP_NORTH, RAMP_SOUTH, ROAD, SEA, TERRACES, LANDFILL, TUNNEL, mapPoint } from './route';
import { AIR, COMMON, LAMPLIGHT, PROJECT, TUNNEL_LAMPS, celMaterial, driven, f, glslColor, placed, rawMaterial, type Uniforms } from './shared';
import { DAYLIGHT, TUNNEL_FRAGMENT, TUNNEL_VERTEX, buildPortal, buildTunnel } from './tunnel';
import { buildSheds, shanty } from './shore';
import { BEHIND, HOUSES, build, chance, post, potted, rack } from './town';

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

/** One copy of a model: where it stands, which way it looks, and the colours it brings. */
interface Copy {
  s: number;
  lat: number;
  y?: number;
  /** Extra turn, clockwise from above. */
  turn?: number;
  scale?: number;
  seed: number;
  a?: string;
  b?: string;
  /** World position, for things that do not belong to the street. */
  at?: readonly [number, number];
}

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((v) => ((v / 255 + 0.055) / 1.055) ** 2.4);
};


const WALLS = ['#c78a2c', '#a5432a', '#3d7d4a', '#2c62ac', '#cbb98e', '#8d8894', '#7e3a28', '#d9a640', '#4c86b0', '#b9642c'];
const TIMBER = ['#6b4a34', '#8a5a38', '#3f6a8c', '#5b4038', '#8c7a5c', '#47725a', '#9a4a2c'];
/** Bare board, faded paint. */
const HUTS = ['#8f7a62', '#a8583a', '#6f8a86', '#c9b48a', '#7a6458', '#5f7f9c', '#b08a4c', '#8a8790', '#5f7a5a', '#a9876a'];
const SHIRTS = ['#d23f2c', '#2f6cc0', '#e8b432', '#e6e2ea', '#3f8a52', '#e8742a', '#38406e', '#8c1f2c'];
const HULLS = ['#e9e6ec', '#2f72b8', '#e0a02a', '#c23c2a', '#2f8f6a', '#e9e6ec'];
const pick = (list: readonly string[], n: number) => list[Math.floor(chance(n) * list.length)];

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

/** The shore street and the separate six-lane carriageway share the wet surface pass. */
function ground(low: boolean) {
  const position: number[] = [];
  const road: number[] = [];
  const index: number[] = [];
  const step = low ? 3 : 1.5;
  const rows = Math.round((LAST + 170 - APRON.from) / step);
  const columns = 5;
  for (let i = 0; i <= rows; i++) {
    const s = APRON.from + i * step;
    const port = s < PORT_END;
    const left = port ? APRON.left : -4.25;
    const right = port ? 7.6 : HALF + 0.1;
    for (let c = 0; c <= columns; c++) {
      const lat = c === 0 ? left : -3.4 + ((right + 3.4) * (c - 1)) / (columns - 1);
      position.push(...ROAD.spot(s, lat, 0));
      road.push(lat, s);
      if (i > 0 && c > 0) {
        const a = i * (columns + 1) + c;
        const b = a - columns - 1;
        index.push(b - 1, b, a - 1, b, a, a - 1);
      }
    }
  }
  // Negative stations tell the road over the water from the town, including its apron at -48.
  for (let s = 0; s <= COAST.length; s += 2) {
    const i = position.length / 3;
    for (const lat of [-10, 10]) {
      position.push(...COAST.spot(s, lat));
      road.push(lat, -100 - s);
    }
    if (s > 0) index.push(i - 2, i - 1, i, i - 1, i + 1, i);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('aRoad', new BufferAttribute(new Float32Array(road), 2));
  g.setIndex(index);
  return g;
}

/** Everything on the landward side, down to the far hills. */
function land() {
  const outline: Vector2[] = [];
  for (let s = APRON.from; s <= LAST + 170; s += 4) {
    const [x, , z] = ROAD.spot(s, s < PORT_END ? APRON.left + 2 : -4);
    outline.push(new Vector2(x, z));
  }
  const [endX] = ROAD.spot(LAST + 170);
  const [startX] = ROAD.spot(APRON.from, APRON.left);
  outline.push(new Vector2(endX + 700, 900), new Vector2(endX + 1500, -1500), new Vector2(startX - 60, -1500), new Vector2(startX - 20, -140));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(outline.flatMap((p) => [p.x, -0.03, p.y])), 3));
  g.setIndex(ShapeUtils.triangulateShape(outline, []).flat());
  return g;
}

/** Water around the eye, dense near it, out to the horizon. */
function disc() {
  const position: number[] = [];
  const index: number[] = [];
  [0, 8, 20, 50, 120, 300, 900, 3000, 9000].forEach((r, i) => {
    for (let j = 0; j <= 48; j++) {
      const a = (j / 48) * Math.PI * 2;
      position.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      if (i > 0 && j > 0) {
        const p = i * 49 + j;
        index.push(p - 50, p - 49, p - 1, p - 49, p, p - 1);
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setIndex(index);
  return g;
}

const ROAD_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
in vec2 aRoad;
out vec2 vRoad;
out vec3 vWorld;
void main() {
  vRoad = aRoad;
  vWorld = position;
  gl_Position = project(vWorld);
}
`;

const ROAD_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
${LAMPLIGHT}
${TUNNEL_LAMPS}
${DAYLIGHT}
in vec2 vRoad;
in vec3 vWorld;
uniform sampler2D tCrisp, tSmear;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;
void main() {
  float lat = vRoad.x;
  bool highway = vRoad.y <= -100.0;
  float s = highway ? -100.0 - vRoad.y : vRoad.y;
  vec3 toEye = uEye - vWorld;
  float far = length(toEye);
  vec3 V = toEye / far;
  vec2 uv = gl_FragCoord.xy / uResolution;

  // Dragged brushwork along the direction of travel, rounder marks on the port's concrete.
  float port = highway ? 0.0 : 1.0 - smoothstep(-0.4, 0.4, s - ${f(PORT_END)});
  float drag = texture(tBrush, vec2(s * 0.0105, lat * 0.115 + 0.2)).g;
  float fine = texture(tBrush, vec2(s * 0.034 + 0.4, lat * 0.36)).g;
  float pools = texture(tBrush, vec2(s * 0.0062 + 0.31, lat * 0.034 + 0.45)).r;
  float trowel = valueNoise(vec2(lat, s) * 1.1) * 0.6 + valueNoise(vec2(lat, s) * 3.7) * 0.4;
  float grain = (trowel - 0.5) * mix(0.30, 0.42, port) + (drag - 0.5) * 0.08 * (1.0 - port);
  float inside = highway ? step(${f(TUNNEL.inner - 0.3)}, lat) * step(${f(TUNNEL.from)}, s) * step(s, ${f(TUNNEL.to)}) : 0.0;
  vec3 ambient = mix(mix(uShadeMid, uShadeTop, 0.35), T_DARK, inside);
  vec3 stone = mix(${glslColor('#2b2d3c')}, ${glslColor('#34374a')}, soft(grain, 0.02, 0.03));
  stone = mix(stone, ${glslColor('#232534')}, soft(-grain, 0.10, 0.03));
  // Old repairs, square cut, and a drain along the houses.
  vec2 cell = floor(vec2((lat + 9.0) / 2.6, s / 7.0));
  float patched = step(0.80, hash21(cell)) * step(0.12, fract(s / 7.0)) * step(fract(s / 7.0), 0.75);
  stone = mix(stone, ${glslColor('#23212f')}, patched * 0.8);
  if (!highway) stone *= mix(1.0, 0.45, soft(-lat, 3.02, 0.03) * (1.0 - soft(-lat, 3.28, 0.03)));
  if (!highway) stone = mix(stone, ${glslColor('#5b5664')} * (0.9 + grain), soft(-lat, 3.28, 0.03));
  float joint = min(abs(mod(s, 6.4) - 3.2), abs(mod(lat + 60.0, 5.2) - 2.6));
  vec3 slab = mix(${glslColor('#35333f')}, ${glslColor('#454250')}, soft(grain, 0.02, 0.05));
  slab *= 1.0 - 0.55 * (1.0 - smoothstep(0.018, 0.034, joint));
  stone = mix(stone, slab, port);

  // A worn line down the middle, a yellow edge along the quay.
  float px = fwidth(lat) + 0.004;
  float wear = cut(fine + drag * 0.5, 0.58);
  float middle = (1.0 - smoothstep(0.05, 0.05 + px, abs(lat))) * step(0.45, fract(s / 6.0)) * (1.0 - port);
  float edge = (1.0 - smoothstep(0.09, 0.09 + px, abs(lat - 6.4))) * port;
  float paint = max(middle, edge) * (0.35 + 0.65 * wear);
  vec3 body = mix(stone, mix(${glslColor('#c9c3cf')}, ${glslColor('#d9a02c')}, port), paint * 0.8);

  float glow = lampGlow(vec3(lat, 0.0, s)) + grain * 0.16 * uLamps;
  if (highway) {
    float x = abs(lat);
    float lane = min(abs(x - 3.4), abs(x - 6.4));
    float dash = step(0.55, fract(s / 8.0)) * (1.0 - smoothstep(0.075, 0.075 + px, lane));
    float verge = min(abs(x - 0.65), abs(x - 9.25));
    float stripe = 1.0 - smoothstep(0.085, 0.085 + px, verge);
    paint = max(dash, stripe) * (0.75 + 0.25 * wear);
    body = mix(stone, x < 1.0 ? ${glslColor('#fbba48')} : ${glslColor('#eee8df')}, paint);
    float pitch = ${f(MAST_GAP)};
    vec2 delta = vec2(x - 2.2, mod(s, pitch) - pitch * 0.5);
    glow = uLamps * 35.0 / (68.0 + dot(delta, delta)) + grain * 0.12;
  }
  glow *= 1.0 - inside;
  float pool = 0.30 * soft(glow, 0.14, 0.04) + 0.55 * soft(glow, 0.27, 0.05) + 0.75 * soft(glow, 0.42, 0.06);
  // Doors and shop fronts throw their own light over the sill.
  float door = highway ? 0.0 : step(-3.6, lat) * soft(1.0 - (lat + 4.0) / 3.2 + grain * 0.3, 0.45, 0.10) * step(0.45, hash11(floor(s / 5.7) + 3.0)) * soft(1.0 - abs(fract(s / 5.7) - 0.5) * 2.0, 0.42, 0.10) * (1.0 - port) * step(s, ${f(HOUSES_END)});
  vec3 lit = ambient + SODIUM * (2.5 * pool + 1.6 * door * uLamps);

  if (inside > 0.0) {
    vec3 at = vec3(lat, 0.0, s);
    float wash = lampsOn(at, vec3(0.0, 1.0, 0.0)) * 9.0 + grain * 0.35;
    lit += T_TONE * (0.35 * soft(wash, 0.55, 0.10) + 0.55 * soft(wash, 0.95, 0.10));
    float day = daylight(at, vec3(0.0, 1.0, 0.0)) + grain * 0.10;
    lit += ${glslColor('#ff9a36')} * (0.5 * soft(day, 0.14, 0.04) + 1.4 * soft(day, 0.32, 0.05) + 2.4 * soft(day, 0.62, 0.08));
  }

  // Headlight on the ground ahead of the bike.
  vec2 q = vWorld.xz - uBike.xy;
  float along = dot(q, vec2(uBike.z, -uBike.w));
  float across = dot(q, vec2(uBike.w, uBike.z));
  float spread = 0.36 + 0.17 * max(along, 0.0);
  float beam = smoothstep(0.55, 1.35, along) * exp(-max(along - 1.0, 0.0) * 0.10) * exp(-across * across / (spread * spread) * 1.7);
  beam = (0.35 * soft(beam + grain * 0.07, 0.16, 0.08) + 0.65 * soft(beam + grain * 0.10, 0.48, 0.12)) * uHead;
  lit += ${glslColor('#fff0d6')} * beam * mix(1.6, 4.2, max(uNight, inside * 0.7)) * (1.0 - 0.6 * paint);
  float glowBack = exp(-pow((along + 1.6) / 0.9, 2.0) - pow(across / 0.55, 2.0)) * uTail;
  lit += vec3(1.0, 0.03, 0.03) * 4.0 * soft(glowBack + grain * 0.2, 0.35, 0.18);

  // Lit patches lose their brush contrast, otherwise the strokes read as fur.
  body = mix(body, ${glslColor('#383440')}, clamp(pool * 0.8 + beam, 0.0, 1.0) * 0.7 * (1.0 - paint));
  vec3 color = body * lit;

  // Wet film: the mirrored world, crisp in puddles, dragged into streaks elsewhere.
  // Water seeps in and stays, so the tunnel's floor is one long mirror.
  float puddle = soft(pools + grain * 0.16 + 0.05 * port + 0.10 * inside, 0.54, 0.02);
  float strands = valueNoise(vec2(uv.x * uResolution.x / uResolution.y * 74.0, uv.y * 3.1)) * 0.6 + valueNoise(vec2(uv.x * uResolution.x / uResolution.y * 210.0, uv.y * 7.0 + 9.0)) * 0.4;
  float ripple = (trowel - 0.5) * 0.006 + (strands - 0.5) * 0.008;
  vec3 smear = texture(tSmear, vec2(uv.x + ripple * 1.2, uv.y)).rgb;
  float glare = max(smear.r, max(smear.g, smear.b));
  float hot = smoothstep(0.35, 1.2, glare);
  smear *= mix(0.30, 1.25, hot) * mix(1.0, 0.55 + 0.90 * soft(strands, 0.5, 0.12), hot);
  vec3 crisp = texture(tCrisp, vec2(uv.x + ripple * 0.18, uv.y + (trowel - 0.5) * 0.006)).rgb;
  float graze = pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0);
  // The port is hosed down all day; the street only shines where water stands.
  float film = mix(0.30, 0.88, graze) * mix(mix(0.55, 0.92, port), 1.0, puddle);
  vec3 wet = mix(smear, crisp * mix(0.55, 0.85, inside), puddle * mix(0.62, 0.75, inside));
  color = color * (1.0 - film * 0.45) + wet * film * (1.0 - paint * 0.35);

  // Contact shadow keeps the tyres on the ground.
  float under = exp(-pow(along / 0.86, 4.0) - pow(across / 0.24, 2.0));
  color *= 1.0 - 0.82 * soft(under + grain * 0.1, 0.42, 0.16);

  color = mix(color, mix(haze(-V), T_DARK * 0.8, inside), 1.0 - exp(-far * mix(0.0016, 0.009, inside)));
  gColor = vec4(color * uDim, 1.0);
  gInfo = vec4(0.5, 0.5, 0.02, 0.0);
}
`;

const SEA_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
out vec3 vWorld;
void main() {
  vWorld = vec3(uEye.x + position.x, SEA, uEye.z + position.z);
  gl_Position = project(vWorld);
}
`;

const SEA_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
in vec3 vWorld;
uniform sampler2D tCrisp, tSmear;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;
void main() {
  vec3 toEye = uEye - vWorld;
  float far = length(toEye);
  vec3 V = toEye / far;
  vec2 w = vWorld.xz;
  vec2 uv = gl_FragCoord.xy / uResolution;
  float flow = uTime * 0.22;
  // Swell built from the same dabs as the clouds, three sizes, coarse ones surviving distance.
  float a = texture(tBrush, vec2(w.x * 0.0031 + flow * 0.004, w.y * 0.0125 + flow * 0.010)).g;
  float b = texture(tBrush, vec2(w.y * 0.0118 - flow * 0.012, w.x * 0.0470 + flow * 0.02)).g;
  float c = texture(tBrush, vec2(w.x * 0.0400 + flow * 0.03, w.y * 0.1550)).g;
  float swell = (a - 0.5) * 0.5 + (b - 0.5) * 0.6 * exp(-far * 0.004) + (c - 0.5) * 0.5 * exp(-far * 0.016);
  // What stands behind the water lies on it, broken into flat dabs that close up toward the horizon.
  float open2 = 1.0 / (1.0 + far * 0.018);
  vec2 shove = vec2(swell * 0.030, -abs(swell) * 0.10) * (0.12 + open2);
  vec3 crisp = texture(tCrisp, uv + shove).rgb;
  vec3 smear = texture(tSmear, uv + vec2(shove.x * 0.6, 0.0)).rgb;
  float glare = max(smear.r, max(smear.g, smear.b));
  // Harbour water is green, and keeps some of that even where it shines.
  vec3 seen = mix(crisp, smear, 0.34) * mix(vec3(0.56, 0.98, 0.64), vec3(1.0), clamp(uNight * 1.3 + far * 0.004, 0.0, 1.0));
  // Lamps run down the water as long broken strokes.
  float dash = soft(texture(tBrush, vec2(uv.x * 3.0 + 0.2, log(far) * 0.9 - flow * 0.05)).g + swell * 0.8, 0.52, 0.05);
  seen += smear * smoothstep(0.30, 1.1, glare) * mix(0.25, 1.25, dash);
  vec3 deep = mix(${glslColor('#0c5243')}, ${glslColor('#08183a')}, uNight);
  float fres = mix(0.22, 0.88, pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0));
  vec3 color = mix(deep, seen * 0.86, fres);
  color = mix(color, deep * 0.9, cut(-swell, 0.105) * 0.55);
  color = mix(color, seen * 1.18, cut(swell, 0.17) * 0.45);
  // Broken path of light under the afterglow.
  float az = dot(normalize(V.xz), -normalize(uSun.xz));
  float path = smoothstep(0.90, 0.9995, az);
  color += uKey * cut(swell + path * 0.30, 0.235) * path * 0.50 * (1.0 - uNight);
  color = mix(color, skyRamp(0.03, sunSide(-V)) * 0.7, 1.0 - exp(-far * 0.00045));
  gColor = vec4(color * uDim, 1.0);
  gInfo = vec4(0.5, 0.5, 0.01, 0.0);
}
`;

const LAND_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
out vec3 vWorld;
void main() {
  vWorld = position;
  gl_Position = project(vWorld);
}
`;

const LAND_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
in vec3 vWorld;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;
void main() {
  vec3 toEye = uEye - vWorld;
  float far = length(toEye);
  vec2 w = vWorld.xz;
  float t = (texture(tBrush, w * vec2(0.011, 0.021)).g - 0.5) * 0.6 + (texture(tBrush, w.yx * vec2(0.060, 0.110)).g - 0.5) * 0.6 * exp(-far * 0.02);
  vec3 c = mix(${glslColor('#2f3a2c')}, ${glslColor('#454a30')}, cut(t, 0.03));
  c = mix(c, ${glslColor('#3d3330')}, cut(-t, 0.06));
  c *= mix(uShadeMid, uShadeTop, 0.45);
  c = mix(c, haze(-toEye / far), 1.0 - exp(-far * 0.0022));
  gColor = vec4(c * uDim, 1.0);
  gInfo = vec4(0.5, 0.5, 0.03, 0.0);
}
`;

/** Points of light: lamps, and the headlights moving on the bridge. They never get smaller than a pixel or two. */
const BEAD_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
uniform float uStretch;
in vec4 aBead;
in vec3 aGlow;
out vec2 vLocal;
out vec3 vTone;
void main() {
  vec3 eye = uEye * vec3(1.0, uFlip, 1.0);
  float far = length(eye - aBead.xyz);
  vec4 clip = project(aBead.xyz);
  float size = max(aBead.w / far, 0.0021);
  vLocal = vec2(position.x * 2.0 - 1.0, position.y);
  // Speed drags the near ones out along the way he rides.
  vec4 tip = project(aBead.xyz + vec3(uBike.z, 0.0, -uBike.w) * uStretch * smoothstep(90.0, 10.0, far));
  vec2 pull = tip.w > 0.1 && clip.w > 0.1 ? (tip.xy / tip.w - clip.xy / clip.w) * vec2(uResolution.x / uResolution.y, 1.0) : vec2(0.0);
  float l = length(pull);
  vec2 dir = l > 1e-4 ? pull / l : vec2(1.0, 0.0);
  vec2 off = dir * vLocal.x * (size + min(l, 0.35)) + vec2(-dir.y, dir.x) * vLocal.y * size;
  clip.xy += off * vec2(uResolution.y / uResolution.x, 1.0) * clip.w;
  vTone = aGlow * exp(-far * 0.0006) * smoothstep(1.0, 5.0, far);
  gl_Position = clip;
}
`;

const BEAD_FRAGMENT = /* glsl */ `
${COMMON}
in vec2 vLocal;
in vec3 vTone;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;
void main() {
  float body = 1.0 - smoothstep(0.30, 1.0, length(vLocal));
  float on = uLamps * uDim * body;
  gColor = vec4(vTone * on, on * 0.7);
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
  float a = shape * pow(max(1.0 - vLocal.x, 0.0), 2.2) * vFade * uHead * mix(0.022, 0.07, max(uNight, uInside * 0.8)) * uDim;
  gColor = vec4(${glslColor('#cfe0ff')} * a, 0.0);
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
  float s = mod(r.x * span - uGust * (1.75 + 0.5 * r2.x), span) - 22.0;
  float len = mix(0.8, 2.6, r2.y) * (0.5 + 1.3 * uWind);
  float lat = mix(-3.4, 9.5, r.y);
  float y = 0.25 + 2.7 * r2.x * r2.x;
  // Keep the bike's own volume clear.
  if (abs(lat) < 1.1 && y < 2.1) lat += lat > 0.0 ? 1.7 : -1.7;
  vec3 ahead = vec3(uBike.z, 0.0, -uBike.w);
  vec3 p = vec3(uBike.x, y, uBike.y) + vec3(uBike.w, 0.0, uBike.z) * lat + ahead * (s + (position.x - 0.5) * len);
  vec3 q = p + ahead * 0.4;
  vec3 toEye = uEye - p;
  float far = length(toEye);
  vec3 wide = normalize(cross(q - p, toEye));
  float taper = sin(position.x * PI);
  p += wide * position.y * taper * (0.003 + 0.0008 * far) * (0.5 + r.x) * (0.8 + uRush);
  vLocal = vec2(position.x, position.y);
  float show = step(hash11(id * 3.3), 0.15 + 0.85 * uWind);
  vAlpha = show * smoothstep(0.12, 0.6, uWind) * smoothstep(4.0, 9.0, far) * (1.0 - smoothstep(30.0, 60.0, far));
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
  float a = vAlpha * (1.0 - smoothstep(0.5, 1.0, abs(vLocal.y))) * 0.32 * uDim;
  vec3 c = mix(${glslColor('#ffd9a8')}, ${glslColor('#b8cdfb')}, uNight) * 0.9;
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


const SODIUM = rgb('#ffa94a').map((v) => v * 4.6);
const COOL = rgb('#e8f1ff').map((v) => v * 4.2);

/** Moving lights on the bridge and the coast road. */
const LANES = 90;

export async function createWorld(shared: Uniforms, hero: Uniforms, low: boolean, crisp: Texture, smeared: Texture, breathe: () => Promise<void>) {
  const group = new Group();
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();

  /** Things that only part of the way can see: they are drawn between two places on the road and nowhere else. */
  const stretches: { mesh: Mesh; from: number; to: number }[] = [];
  const between = (mesh: Mesh, from: number, to: number) => stretches.push({ mesh, from, to });
  const place = (geometry: BufferGeometry, material: Material, options: { direct?: boolean; order?: number } = {}) => {
    geometries.add(geometry);
    materials.add(material);
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = options.order ?? 0;
    if (options.direct) mesh.layers.set(DIRECT_ONLY);
    group.add(mesh);
    return mesh;
  };

  /** Puts every copy of a model in its place. */
  const stand = (model: BufferGeometry, material: Material, copies: readonly Copy[], options: { direct?: boolean } = {}) => {
    const g = instanced(model, copies.length);
    const spot: number[] = [];
    const info: number[] = [];
    const dyeA: number[] = [];
    const dyeB: number[] = [];
    for (const c of copies) {
      const [x, y, z] = c.at ? [c.at[0], c.y ?? 0, c.at[1]] : ROAD.spot(c.s, c.lat, c.y ?? 0);
      spot.push(x, y, z, (c.at ? 0 : ROAD.heading(c.s)) + (c.turn ?? 0));
      info.push(c.s, c.lat, c.scale ?? 1, c.seed);
      dyeA.push(...rgb(c.a ?? '#8d8894'));
      dyeB.push(...rgb(c.b ?? '#8d8894'));
    }
    g.setAttribute('aSpot', new InstancedBufferAttribute(new Float32Array(spot), 4));
    g.setAttribute('aInfo', new InstancedBufferAttribute(new Float32Array(info), 4));
    g.setAttribute('aDyeA', new InstancedBufferAttribute(new Float32Array(dyeA), 3));
    g.setAttribute('aDyeB', new InstancedBufferAttribute(new Float32Array(dyeB), 3));
    return place(g, material, options);
  };

  const mirrors = () => ({ tCrisp: { value: crisp }, tSmear: { value: smeared } });
  place(ground(low), rawMaterial(shared, { vertexShader: ROAD_VERTEX, fragmentShader: ROAD_FRAGMENT, uniforms: mirrors() }), { direct: true, order: 3 });
  place(land(), rawMaterial(shared, { vertexShader: LAND_VERTEX, fragmentShader: LAND_FRAGMENT }), { direct: true, order: 4 });
  place(disc(), rawMaterial(shared, { vertexShader: SEA_VERTEX, fragmentShader: SEA_FRAGMENT, uniforms: mirrors() }), { direct: true, order: 4 });

  between(place(buildTunnel(), rawMaterial(shared, { vertexShader: TUNNEL_VERTEX, fragmentShader: TUNNEL_FRAGMENT }), { order: -1 }), -Infinity, TUNNEL.to + 40);
  await breathe();

  // The bridge.
  const bridge = buildBridge();
  const stone = celMaterial(shared, { ink: 0.8, haze: 0.0006 });
  place(bridge.geometry, stone);
  between(place(buildPortal(), stone), -Infinity, TUNNEL.to + 60);
  between(place(buildTerraces(), stone), BAY - 4, Infinity);
  if (bridge.road) place(bridge.road, celMaterial(shared, { ink: 0.8, haze: 0.0006, seawall: true }));
  if (bridge.below) place(bridge.below, stone, { direct: true });
  place(buildDecks(low), celMaterial(shared, { ink: 0.8, haze: 0.0006, deck: true }));
  await breathe();
  await breathe();

  // The port, and what lies along the whole way.
  const along = celMaterial(shared, { ink: 0.7, haze: 0.0016, place: true });
  /** The town is out of sight in the tunnel, and once he has left it behind. */
  const shore = [EXIT - 70, LANDFILL + 110] as const;
  between(place(buildMarket(), along), BAY + 6, shore[1]);
  await breathe();
  between(place(buildApron(), along), BAY + 6, shore[1]);
  await breathe();
  between(place(buildWall(), along), ...shore);
  between(place(buildWires(), celMaterial(shared, { ink: 0, haze: 0.0016, place: true }), { direct: low }), ...shore);

  // Houses, shoulder to shoulder from the port to the far end of the second cove.
  const town = celMaterial(shared, { ink: 0.7, haze: 0.0016, place: true, vertexShader: placed() });
  const rows: Copy[][] = HOUSES.map(() => []);
  let s = PORT_END + 1.5;
  let last = -1;
  for (let n = 0; s < HOUSES_END + 40; n++) {
    let kind = Math.floor(chance(n + 0.3) * HOUSES.length);
    if (kind === last) kind = (kind + 3) % HOUSES.length;
    last = kind;
    const { width } = HOUSES[kind];
    rows[kind].push({ s: s + width / 2, lat: -4.35 - 0.5 * chance(n * 3.1), seed: chance(n * 5.7), a: pick(WALLS, n * 1.7 + 1), b: pick(chance(n * 2.2) < 0.5 ? WALLS : TIMBER, n * 2.9 + 2) });
    s += width + 0.12 + 0.6 * chance(n * 7.7) ** 3;
  }
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].length) between(stand(build(HOUSES[i].build), town, rows[i]), ...shore);
    if (i % 3 === 2) await breathe();
  }
  await breathe();

  // Opposite the tunnel's mouth the shore is lower and closer packed: tin roofs three deep, and the market's long ones.
  const sheds = ROAD.near(1398, 218);
  const stacks: Copy[][] = Array.from({ length: 6 }, () => []);
  for (let row = 0, n = 0; row < 3; row++) for (let u = HOUSES_END + 46 + row * 4; u < LAST + 66; u += 10.9, n++) {
    if (row < 2 && Math.abs(u - sheds) < 43) continue;
    stacks[Math.floor(chance(n * 1.9 + 0.2) * stacks.length)].push({
      s: u + chance(n) * 1.2, lat: [4.4, -6.5, -17][row] + chance(n * 2.7) * 1.2, y: [0, 0.4, 1.5][row], scale: [1, 1.12, 1.3][row] * (0.94 + 0.16 * chance(n * 3.3)),
      turn: (chance(n * 6.1) - 0.5) * 0.16, seed: chance(n * 8.3), a: pick(HUTS, n * 1.7 + 0.3), b: pick(HUTS, n * 2.3 + 5),
    });
  }
  stacks.forEach((copies, i) => copies.length && between(stand(shanty(i), town, copies), EXIT - 70, CROSSING - 40));
  between(stand(buildSheds(), town, [{ s: sheds, lat: -4.4, seed: 0.3 }]), EXIT - 70, CROSSING - 40);
  await breathe();

  const crowd: Copy[][] = BEHIND.map(() => []);
  const put = (copy: Copy) => crowd[Math.floor(chance(copy.seed * 91) * BEHIND.length)].push({ ...copy, a: pick(WALLS, copy.seed * 37), b: pick(WALLS, copy.seed * 53 + 4) });
  for (let r = 0, n = 0; r < (low ? 1 : 2); r++) for (let u = PORT_END + 4; u < HOUSES_END + 70; u += 8.6, n++) {
    // On the inside of a bend there is less room for the rows behind.
    if (ROAD.bend(u) < -0.004 && (n % 2 || r)) continue;
    put({ s: u + 3 * chance(n), lat: -15.5 - r * 10 - 2 * chance(n + 0.5), seed: chance(n * 1.3 + r), turn: (chance(n * 4.4) - 0.5) * 0.3, scale: 0.9 + 0.35 * chance(n * 6.1) });
  }
  for (let i = 0; i < 17; i++) put({ s: APRON.from - 4 + i * 8.4, lat: APRON.left - 5 - 3 * chance(i * 3.3), seed: chance(i * 2.7 + 40), scale: 0.9 + 0.4 * chance(i * 9.1) });
  for (let i = 0; i < 9; i++) put({ s: HOUSES_END + 52 + i * 26 + 9 * chance(i * 2.2), lat: -34 - 16 * chance(i * 5.3), seed: chance(i * 3.9 + 70), turn: chance(i) - 0.5 });
  crowd.forEach((copies, i) => between(stand(build(BEHIND[i]), town, copies), ...shore));

  const posts: Copy[] = [];
  const lights: number[] = [];
  const glows: number[] = [];
  const light = (at: readonly number[], size: number, tone: readonly number[]) => {
    lights.push(at[0], at[1], at[2], size);
    glows.push(...tone);
  };
  for (let k = Math.ceil(PORT_END / LAMP_GAP - 0.5); (k + 0.5) * LAMP_GAP < LAST + 80; k++) {
    posts.push({ s: (k + 0.5) * LAMP_GAP, lat: -3.4, seed: 0 });
    light(ROAD.spot((k + 0.5) * LAMP_GAP, -2.05, 5.5), 0.17, SODIUM);
  }
  for (let i = -2; i < 3; i++) if ((i + 0.5) * PORT_GAP < 72) for (const side of [-0.95, 0.95]) light(ROAD.spot((i + 0.5) * PORT_GAP, PORT_LAMP.lat + side, PORT_LAMP.y), 0.2, SODIUM);
  between(stand(post(), town, posts), ...shore);
  bridge.lamps.forEach((at) => light(at, 0.42, SODIUM));

  const promenade: Copy[] = [];
  for (let i = 0; i < 48; i++) {
    const s = LANDFILL + i * 14;
    if (Math.abs(s - TERRACES) < 145) continue;
    const [x, , z] = COAST.spot(s, i % 3 ? 21 : -20);
    promenade.push({ at: [x, z], lat: 0, s, seed: chance(i), scale: 1.15 + 0.45 * chance(i * 3), turn: i });
  }
  // Things on and behind the wall.
  const wall = (count: number, gap: number, offset: number, from = PORT_END + 10, to = HOUSES_END + 30) =>
    Array.from({ length: count }, (_, i) => ({ s: from + offset + i * gap + gap * 0.6 * chance(i * 3.7 + offset), lat: HALF + 0.17, y: 0.8, seed: chance(i * 1.9 + offset) })).filter((c) => c.s < to);
  between(stand(potted(), town, wall(20, 17, 3)), ...shore);
  between(stand(rack(), town, wall(9, 41, 12).map((c) => ({ ...c, y: 0.78, lat: HALF + 0.3 }))), ...shore);
  between(stand(fisher(), town, wall(9, 37, 26).map((c, i) => ({ ...c, y: 0, a: pick(SHIRTS, i * 3 + 1) })), { direct: low }), ...shore);
  stand(palm(), celMaterial(shared, { ink: 0.35, haze: 0.0016, place: true, vertexShader: placed(/* glsl */ `p.x += sin(uTime * 0.9 + own * 20.0) * 0.012 * max(p.y - 2.0, 0.0);`) }),
    promenade.concat(Array.from({ length: low ? 16 : 30 }, (_, i) => (i < 12
      ? { s: PORT_END + 20 + i * 31, lat: -11 - 2 * chance(i), seed: chance(i * 7), turn: 6.28 * chance(i * 3), scale: 1.25 + 0.4 * chance(i * 5) }
      : { s: HOUSES_END + 44 + (i - 12) * 13, lat: -7 - 9 * chance(i * 1.7), seed: chance(i * 7), turn: 6.28 * chance(i * 3), scale: 0.95 + 0.4 * chance(i * 5) }))), { direct: low });

  await breathe();

  // Boats: moored along the quay, lying in both coves, and two still out with a lantern.
  const afloat = celMaterial(shared, { ink: 0.7, haze: 0.0016, place: true, vertexShader: placed(/* glsl */ `
    float roll = sin(uTime * 0.8 + own * 20.0) * 0.04;
    p.xy = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * p.xy;
    p.y += sin(uTime * 0.7 + own * 31.0) * 0.07;`) });
  const moored: Copy[] = [];
  for (let i = 0; i < 9; i++) moored.push({ s: APRON.from + 10 + i * 13.4, lat: 11.4 + 0.5 * chance(i), turn: 0.05 * (chance(i * 3) - 0.5) + (i % 3 === 1 ? Math.PI : 0), scale: 1.0 + 0.25 * chance(i * 5), seed: chance(i * 9) });
  for (let i = 0; i < 6; i++) moored.push({ s: APRON.from + 18 + i * 19, lat: 19 + 4 * chance(i * 4), turn: 1.1 + 0.8 * chance(i * 2), scale: 1.1, seed: chance(i * 11) });
  for (const [mx, my] of [[505, 222], [528, 250], [560, 262], [482, 246], [455, 214], [838, 152], [872, 138], [905, 150], [948, 141], [985, 156], [858, 186], [1040, 158]]) {
    const n = mx * 0.013;
    moored.push({ s: 0, lat: 0, at: mapPoint(mx, my), turn: 6.28 * chance(n), scale: 0.95 + 0.25 * chance(n * 3), seed: chance(n * 7) });
  }
  const afloatCopies = moored.map((c, i) => ({ ...c, y: SEA + 0.12, a: pick(HULLS, i * 2.3), b: pick(HULLS, i * 3.1 + 5) }));
  // The ones that make the view: white in the middle, blue and green farther off.
  const near = (s: number, lat: number) => {
    const [x, , z] = COAST.spot(s, lat);
    return [x, z] as const;
  };
  afloatCopies.push(
    { s: 0, lat: 0, at: near(BAY + 42, 44), y: SEA + 0.12, turn: -1.1, scale: 1.15, seed: 0.21, a: '#2358a8', b: '#8fb4dc' },
    { s: 0, lat: 0, at: near(BAY + 34, 57), y: SEA + 0.12, turn: 1.75, scale: 1.1, seed: 0.62, a: '#2f8f5a', b: '#dfe8d4' },
    { s: 0, lat: 0, at: near(BAY + 62, 50), y: SEA + 0.12, turn: 1.4, scale: 1.2, seed: 0.45, a: '#e9e6ec', b: '#2f72b8' },
    { s: 0, lat: 0, at: near(BAY + 1, 56), y: SEA + 0.12, turn: -1.5, scale: 1.05, seed: 0.83, a: '#c23c2a', b: '#e9e6ec' },
  );
  between(stand(boat(false), afloat, afloatCopies), ...shore);
  between(stand(ferry(), afloat, [{ s: 0, lat: 0, at: near(BAY + 21, 27), y: SEA + 0.12, turn: Math.PI - 0.22, scale: 1.12, seed: 0.1 }]), EXIT - 70, CROSSING);
  const out = ([[700, 520], [250, 260], [1120, 330], [195, 318], [298, 304], [860, 342]] as const).map(([mx, my], i) => ({ s: 0, lat: 0, at: mapPoint(mx, my), y: SEA + 0.12, turn: 1.2 + i * 1.9, seed: i * 0.37, a: HULLS[i], b: HULLS[(i + 2) % HULLS.length], scale: 1.2 }));
  between(stand(boat(true), afloat, out), ...shore);

  // People.
  const folk = (list: readonly (readonly [number, number, number])[]) => list.map(([u, lat, turn], i) => ({ s: u, lat, turn, seed: chance(i * 4.1), scale: 0.93 + 0.1 * chance(i * 2.3), a: pick(SHIRTS, i * 1.3 + 0.7), b: pick(SHIRTS, i * 2.1 + 3) }));
  between(stand(worker(false), town, folk([
    [18.6, 4.2, 1.2], [23.6, 6.4, -2.6], [19.4, -5.9, 0.6], [16.2, -4.6, 2.8], [3, -6.4, 2.2], [-6, -12, 0.4], [6, -15, 3.4], [-14, -11.5, 1.4], [-22, -16, 5], [12, -11.6, 1.9], [20, -13, 0.4], [61.6, 4.4, 1.9], [-28, -9, 0.3], [52, -9, 2], [66, -5.4, 1.2],
    [104, -3.7, 0.2], [139, -3.6, 3.3], [171, -3.7, 1.6], [214, 2.6, 1.7], [252, -3.6, 0.1], [297, -3.7, 3.1], [341, -3.7, 1.4], [388, -3.6, 0.2], [402, 2.6, 1.5],
  ])), ...shore);
  between(stand(worker(true), town, folk([[11, -2.6, 2.6], [36, -8.6, -1.3], [-3, 1.6, 2.9], [57, 1.6, -1.9], [-18, -12, 1.2]])), BAY + 6, shore[1]);

  await breathe();

  // Traffic, moved by the story.
  const traffic = celMaterial(shared, { ink: 0.8, haze: 0.0016 });
  const painted = celMaterial(shared, { ink: 0.8, haze: 0.0016, vertexShader: driven });
  const others = [place(tricycle(), painted), place(motorbike(), traffic), place(car(), traffic), place(tricycle(), painted)];

  // Lamps as points, and the lights that move.
  const still = quadStrip(1, lights.length / 4);
  still.setAttribute('aBead', new InstancedBufferAttribute(new Float32Array(lights), 4));
  still.setAttribute('aGlow', new InstancedBufferAttribute(new Float32Array(glows), 3));
  const beads = rawMaterial(shared, { vertexShader: BEAD_VERTEX, fragmentShader: BEAD_FRAGMENT, uniforms: { uStretch: { value: 0 } }, ...paintOver });
  place(still, beads, { order: 10 });
  const moving = quadStrip(1, LANES);
  const movingAt = new InstancedBufferAttribute(new Float32Array(LANES * 4), 4).setUsage(DynamicDrawUsage);
  const movingTone = new InstancedBufferAttribute(new Float32Array(LANES * 3), 3).setUsage(DynamicDrawUsage);
  moving.setAttribute('aBead', movingAt);
  moving.setAttribute('aGlow', movingTone);
  place(moving, rawMaterial(shared, { vertexShader: BEAD_VERTEX, fragmentShader: BEAD_FRAGMENT, uniforms: { uStretch: { value: 0 } }, ...paintOver }), { order: 10 });

  const cars = Array.from({ length: LANES }, (_, i) => {
    const outer = i % 3 === 0 ? 3 : 0;
    const [line, lane, speed] = i < 50 ? ([COAST, i % 2 ? 1.9 + outer : -1.9 - outer, 15] as const) : i < 70 ? ([RAMP_NORTH, i % 2 ? 1.8 : 3.6, 13] as const) : ([RAMP_SOUTH, i % 2 ? -1.8 : -3.6, 13] as const);
    return { line, lane, speed: speed * (0.85 + 0.3 * chance(i * 5.1)), from: chance(i * 3.3) * line.length };
  });
  const car3 = new Vector3();

  const spray = rawMaterial(hero, { vertexShader: SPRAY_VERTEX, fragmentShader: SPRAY_FRAGMENT, uniforms: { uSpray: { value: 0 }, uSprayClock: { value: 0 } }, ...paintOver });
  place(quadStrip(1, low ? 60 : 130), spray, { direct: true, order: 11 });
  place(quadStrip(12, 1), rawMaterial(hero, { vertexShader: BEAM_VERTEX, fragmentShader: BEAM_FRAGMENT, ...paintOver }), { direct: true, order: 9 });
  const wind = rawMaterial(shared, { vertexShader: WIND_VERTEX, fragmentShader: WIND_FRAGMENT, uniforms: { uWind: { value: 0 }, uGust: { value: 0 } }, ...paintOver });
  place(quadStrip(10, low ? 22 : 46), wind, { direct: true, order: 12 });

  return {
    group,
    /** Leaves out what cannot be seen from this place on the road. */
    show(s: number) {
      for (const { mesh, from, to } of stretches) mesh.visible = s > from && s < to;
    },
    others,
    beads,
    spray,
    wind,
    /** Cars far away on the bridge: only their lights can be seen. */
    lights(time: number, eyeX: number, eyeZ: number) {
      for (let i = 0; i < LANES; i++) {
        const c = cars[i];
        const way = c.lane > 0 ? 1 : -1;
        const { length } = c.line;
        const u = (((c.from + way * time * c.speed) % length) + length) % length;
        const h = c.line.at(u, c.lane, 0.75, car3);
        // Coming toward us they are white, going away red.
        const near = (Math.sin(h) * (eyeX - car3.x) - Math.cos(h) * (eyeZ - car3.z)) * way > 0;
        // They come up out of nothing at the ends of the road.
        // Distant traffic is represented by just a light. Hide it before it
        // could pass the camera without a vehicle attached.
        const fade = c.line === COAST ? Math.min(1, Math.max(0, (Math.hypot(car3.x - eyeX, car3.z - eyeZ) - 55) / 60)) : 1;
        movingAt.setXYZW(i, car3.x, car3.y, car3.z, fade * (near ? 0.34 : 0.2) * Math.min(1, u / 40, (length - u) / 40));
        if (near) movingTone.setXYZ(i, COOL[0], COOL[1], COOL[2]);
        else movingTone.setXYZ(i, 2.6, 0.08, 0.06);
      }
      movingAt.needsUpdate = true;
      movingTone.needsUpdate = true;
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export type World = Awaited<ReturnType<typeof createWorld>>;
