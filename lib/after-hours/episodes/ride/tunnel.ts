import { COAST, SEA, TUNNEL } from './route';
import { Builder, Kind, loft, type P3, type Surface } from './mesh';
import { AIR, COMMON, PROJECT, TUNNEL_LAMPS, f, glslColor } from './shared';
import { cloth } from './town';

/** The tunnel the ride begins in: one half of the road, lit by its own lamps and by the evening at its mouth. */
const UP: P3 = [0, 0, 1];
const { from, to, inner, outer, wall, top, gap, rows, lampY, lampHalf } = TUNNEL;
const tile = cloth('#a9b8b0', 0.9);
const plaster = cloth('#77807f', 0.15);
const soffit = cloth('#4d565a', 0.1);
const iron = cloth('#20262b', 0.3);

/** Everything seen from inside. */
export function buildTunnel() {
  const b = new Builder();
  b.along(COAST, () => {
    const n = Math.ceil((to - from) / 5);
    const along = Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
    const strip = (x0: number, y0: number, x1: number, y1: number, look: Surface, same = false) => b.add(along.map((u) => [[x0, y0, u], [x1, y1, u]]), look, { same });
    for (const [x, turn] of [[outer, 1], [inner, -1]] as const) {
      const into = (d: number) => x - turn * d;
      // A kerb, the tiled band, the painted wall over it and the haunch.
      strip(into(0), 0, into(0), 0.22, iron);
      strip(into(0), 0.22, into(0), 2.7, tile);
      strip(into(0), 2.7, into(0), wall, plaster);
      strip(into(0), wall, into(1.0), top, soffit);
      // Cable tray.
      strip(into(0.02), 3.55, into(0.24), 3.55, iron);
      strip(into(0.24), 3.55, into(0.24), 3.72, iron, true);
    }
    strip(inner + 1, top, outer - 1, top, soffit);
    // Behind him it bends away: nothing to see but black.
    b.quad([inner, top, from], [outer, top, from], [inner, 0, from], [outer, 0, from], cloth('#000000'));
    for (let k = Math.ceil(from / gap); (k + 1) * gap < to - 1; k++) {
      const u = (k + 0.5) * gap;
      for (const x of rows) {
        b.box(x - 0.17, x + 0.17, lampY + 0.03, lampY + 0.16, u - lampHalf - 0.08, u + lampHalf + 0.08, iron);
        b.box(x - 0.12, x + 0.12, lampY - 0.05, lampY + 0.03, u - lampHalf, u + lampHalf, { color: '#ffffff', kind: Kind.glow });
        b.box(x - 0.02, x + 0.02, lampY + 0.16, top, u - 0.02, u + 0.02, iron, { same: true });
      }
      // Pairs of fans under the ceiling, a niche with a hose reel in the outer wall.
      if (k % 6 === 2) for (const x of [4.2, 5.8]) {
        b.add(loft([{ at: [x, 5.05, u + 2.4], w: 0.40, h: 0.40 }, { at: [x, 5.05, u + 2.5], w: 0.52, h: 0.52 }, { at: [x, 5.05, u + 5.4], w: 0.52, h: 0.52 }, { at: [x, 5.05, u + 5.5], w: 0.40, h: 0.40 }], 6, 14, UP), cloth('#5e6d72', 0.5));
        for (const end of [u + 2.42, u + 5.48]) b.add(loft([{ at: [x, 5.05, end], w: 0.40, h: 0.40 }, { at: [x, 5.05, end], w: 0.02, h: 0.02 }], 1, 12, UP), iron);
        for (const at of [u + 3.0, u + 4.9]) b.box(x - 0.03, x + 0.03, 5.5, top, at - 0.03, at + 0.03, iron, { same: true });
      }
      if (k % 4 === 1) {
        b.box(outer - 0.10, outer, 0.8, 1.9, u + 3.2, u + 4.1, cloth('#b3341f', 0.6));
        b.box(outer - 0.06, outer, 2.0, 2.3, u + 3.35, u + 3.95, { color: '#58ff9a', kind: Kind.signal });
      }
    }
  });
  return b.build();
}

/** The outside of it: portal, roof and the bank it runs into. */
export function buildPortal() {
  const b = new Builder();
  const face = cloth('#a49d92', 0.1);
  const grass = cloth('#33472f');
  b.along(COAST, () => {
    const ends = [from, to];
    b.add(ends.map((u) => [[-10.8, 7.3, u], [10.8, 7.3, u]]), face);
    for (const side of [-1, 1]) {
      b.add(ends.map((u) => [[side * 10.8, 7.3, u], [side * 30, SEA - 1, u - 6]]), grass);
      b.quad([side * 10.8, 7.3, to], [side * 10.8, 7.3, to], [side * 10.8, SEA - 1, to], [side * 30, SEA - 1, to - 6], grass);
      const x0 = side * inner;
      const x1 = side * outer;
      // The frame round each mouth.
      b.quad([x0, 8.2, to + 0.02], [side * 10.8, 8.2, to + 0.02], [x0, top, to + 0.02], [side * 10.8, top, to + 0.02], face, { same: true });
      b.quad([x1, top, to + 0.02], [side * 10.8, top, to + 0.02], [x1, 0, to + 0.02], [side * 10.8, SEA, to + 0.02], face, { same: true });
    }
    b.quad([-inner, 8.2, to + 0.02], [inner, 8.2, to + 0.02], [-inner, 0, to + 0.02], [inner, 0, to + 0.02], face, { same: true });
    b.quad([-outer, top, to - 4], [-inner, top, to - 4], [-outer, 0, to - 4], [-inner, 0, to - 4], cloth('#06090d'));
  });
  return b.build();
}

export const TUNNEL_VERTEX = /* glsl */ `
${COMMON}
${PROJECT}
in vec3 aTint;
in vec4 aMat;
in vec2 aRoad;
out vec3 vWorld, vFace, vTint, vRoad;
flat out vec4 vMat;
void main() {
  vWorld = position;
  vFace = normal;
  vTint = aTint;
  vRoad = vec3(aRoad.x, position.y, aRoad.y);
  vMat = aMat;
  gl_Position = project(vWorld);
}
`;

const heading = COAST.heading((from + to) / 2);
const ahead = `vec3(${f(Math.sin(heading), 5)}, 0.0, ${f(-Math.cos(heading), 5)})`;
const right = `vec3(${f(Math.cos(heading), 5)}, 0.0, ${f(Math.sin(heading), 5)})`;

/** The evening coming in at the mouth, for a point in the tunnel. Shared with the road. */
export const DAYLIGHT = /* glsl */ `
float daylight(vec3 p, vec3 n) {
  vec3 to = vec3(clamp(p.x, 2.0, 8.0), 2.6, ${f(to)} + 2.0) - p;
  float d2 = dot(to, to);
  return max(dot(n, to) / sqrt(d2), 0.0) * 34.0 / (d2 + 26.0) + 5.0 / (d2 + 30.0);
}
`;

export const TUNNEL_FRAGMENT = /* glsl */ `
${COMMON}
${AIR}
${TUNNEL_LAMPS}
${DAYLIGHT}
in vec3 vWorld, vFace, vTint, vRoad;
flat in vec4 vMat;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gInfo;
void main() {
  float kind = vMat.w;
  vec3 eye = vec3(uEye.x, uEye.y * uFlip, uEye.z);
  vec3 toEye = eye - vWorld;
  float far = length(toEye);
  vec3 V = toEye / far;
  vec3 N = normalize(vFace);
  if (dot(N, V) < 0.0) N = -N;
  vec3 n = vec3(dot(N, ${right}), N.y, dot(N, ${ahead}));
  vec3 v = vec3(dot(V, ${right}), V.y, dot(V, ${ahead}));
  vec3 p = vRoad;
  bool upright = abs(n.x) > 0.9;
  bool tiled = vMat.y > 0.8;
  // Paint dragged along the walls, damp running down them.
  vec2 brushAt = upright ? vec2(p.z * 0.021, p.y * 0.12 + n.x * 0.3) : vec2(p.z * 0.017, p.x * 0.09);
  float grain = texture(tBrush, brushAt).g - 0.5;
  float damp = texture(tBrush, vec2(p.y * 0.045 + n.x * 0.2, p.z * 0.085)).r;
  vec3 albedo = vTint;
  if (tiled) {
    vec2 cell = vec2(p.z / 0.6, p.y / 0.3);
    vec2 edge = abs(fract(cell) - 0.5);
    float soften = exp(-far * 0.07);
    albedo *= 1.0 - 0.38 * soften * max(smoothstep(0.455, 0.485, edge.x), smoothstep(0.44, 0.475, edge.y));
    albedo *= 0.90 + 0.16 * step(0.6, hash21(floor(cell))) * soften;
    albedo = mix(albedo, ${glslColor('#b8431f')}, step(1.5, p.y) * step(p.y, 1.8));
  }
  if (upright) albedo *= 1.0 - 0.22 * soft(damp + (p.y - 2.0) * 0.03, 0.60, 0.06);
  // A joint in the concrete every few metres.
  albedo *= 1.0 - 0.5 * (1.0 - smoothstep(0.03, 0.05 + far * 0.002, abs(fract(p.z / 12.0) - 0.5) * 12.0)) * step(kind, 1.5);

  float lit = lampsOn(p, n) * (1.0 + grain * 0.25);
  float wash = lit * 5.2 + grain * 0.035;
  vec3 light = T_DARK * (0.55 + 0.45 * n.y);
  light += T_TONE * (0.05 * soft(wash, 0.13, 0.03) + 0.09 * soft(wash, 0.24, 0.02) + 0.14 * soft(wash, 0.35, 0.02) + 0.24 * soft(wash, 0.50, 0.03) + 0.5 * soft(wash, 1.2, 0.2));
  float day = daylight(p, n) + grain * 0.12;
  vec3 gold = ${glslColor('#ff9a36')};
  light += gold * (0.22 * soft(day, 0.10, 0.03) + 0.55 * soft(day, 0.24, 0.04) + 1.2 * soft(day, 0.52, 0.08));
  vec3 color = albedo * light;
  if (tiled) {
    vec3 r = reflect(-v, n);
    r.y += grain * 0.10;
    float fres = 0.10 + 0.90 * pow(1.0 - max(dot(n, v), 0.0), 3.0);
    color += T_TONE * lampsSeen(p, r, 0.16) * 0.55 * fres;
    // Down the wall the mouth shows as a long gold sheen.
    float out2 = ${f(to)} - p.z;
    vec2 seen = p.xy + r.xy * out2 / max(r.z, 0.001);
    color += gold * step(0.02, r.z) * soft(1.0 - max(abs(seen.x - 5.0) / 7.0, abs(seen.y - 2.9) / 5.0) + grain * 0.4, 0.0, 0.18) * fres * 0.9;
  }
  float on = lampOn(floor(p.z / T_GAP));
  if (kind > 8.5) color = mix(vec3(0.05, 0.08, 0.09), T_TONE * 3.6, on);
  else if (kind > 6.5) color = vTint * mix(0.15, 1.0, on);

  // Dust: cold between the lamps, gold toward the mouth.
  float look = max(dot(-v, vec3(0.0, 0.0, 1.0)), 0.0);
  vec3 dust = T_DARK * 0.8 * min(uWake / 40.0, 1.0) + gold * pow(look, 5.0) * 0.55 * exp(-max(${f(to)} - p.z, 0.0) * 0.022);
  color = mix(color, dust, 1.0 - exp(-far * 0.011));
  gColor = vec4(color * uDim, 1.0);
  gInfo = vec4(N.xz * 0.5 + 0.5, vMat.x, 0.8 * exp(-far * 0.03));
}
`;
