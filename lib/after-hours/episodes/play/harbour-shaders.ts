import { COLOR } from '../../glsl';

// Not My Trash in one look: bright, round, toy-like. The light, the water and the
// tone curve are the game's own, cut down to what this one view needs.

/** Tangents the harbour picture covers, seen from nine units above the water. */
export const PLATE = { half: 1.1918, top: 0.335, height: 0.625 };
export const EYE = 9;

const LIGHT = /* glsl */ `
const vec3 SUN = vec3(1.0, 0.75, 0.43);
const vec3 SKY_LIGHT = vec3(0.52, 0.79, 1.0);
const vec3 GROUND_LIGHT = vec3(0.58, 0.40, 0.22);
/** The game's tone curve: colours stay as clear as they were painted, only the brightest light rolls off. */
vec3 grade(vec3 c) {
  c = max(c, 0.0);
  float x = min(c.r, min(c.g, c.b));
  c -= x < 0.08 ? x - 6.25 * x * x : 0.04;
  float p = max(c.r, max(c.g, c.b));
  if (p < 0.76) return c;
  float n = 1.0 - 0.0576 / (p - 0.52);
  c *= n / p;
  return mix(vec3(n), c, 1.0 / (0.15 * (p - n) + 1.0));
}
`;

/** Ripples, foam and how clean each patch of water is: height, speed, foam, clean. */
export const RIPPLES = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tLast;
uniform vec2 uCell;      // size of one texel in uv
uniform vec2 uSpan;      // size of the whole field in the world
uniform vec4 uHull;      // where the hull was and where it is, in the field
uniform float uSpeed;
uniform vec4 uPokes[4];  // x, z, radius, strength
void main() {
  vec4 s = texture(tLast, vUv);
  vec4 l = texture(tLast, vUv - vec2(uCell.x, 0.0)), r = texture(tLast, vUv + vec2(uCell.x, 0.0));
  vec4 d = texture(tLast, vUv - vec2(0.0, uCell.y)), u = texture(tLast, vUv + vec2(0.0, uCell.y));
  vec4 near = (l + r + d + u) * 0.25;
  s.g = (s.g + (near.r - s.r) * 0.62) * 0.984;
  s.r = (s.r + s.g) * 0.997;
  s.b = mix(s.b, near.b, 0.10) * 0.978;
  s.a = mix(s.a, near.a, 0.34);

  vec2 at = vUv * uSpan;
  vec2 a = uHull.xy, b = uHull.zw - a;
  float along = clamp(dot(at - a, b) / max(dot(b, b), 1e-4), 0.0, 1.0);
  float hull = length(at - a - b * along);
  s.g -= exp(-hull * hull * 0.55) * uSpeed * 0.010;
  s.b = max(s.b, exp(-pow(abs(hull - 1.7), 2.0) * 3.0) * uSpeed * 0.8);
  for (int i = 0; i < 4; i++) {
    vec4 poke = uPokes[i];
    if (poke.w == 0.0) continue;
    float q = length(at - poke.xy) / poke.z;
    s.g -= exp(-q * q * 3.0) * poke.w * 0.22;
    s.b = max(s.b, exp(-q * q * 2.2) * poke.w);
    s.a = max(s.a, (1.0 - smoothstep(0.7, 2.3, q)) * poke.w);
  }
  outColor = vec4(clamp(s.rg, -1.5, 1.5), clamp(s.ba, 0.0, 1.0));
}
`;

export const HARBOUR = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tPlate;
uniform sampler2D tRipples;
uniform vec4 uWindow;   // left, right, bottom, top as tangents
uniform vec3 uEye;
uniform vec2 uYaw;      // cosine and sine of where the camera looks
uniform vec4 uField;    // left, near, width, depth of the ripples
uniform vec4 uBoat;     // x, z, sine and cosine of the heading
uniform vec4 uMark;     // x, z, strength, size of the ring under the pointer
uniform vec3 uSun;
uniform float uTime;
uniform float uClean;
uniform sampler2D tNoise;  // random numbers: each texel holds its own and those of its three neighbours
${COLOR}
${LIGHT}
vec2 hash22(vec2 p) { return texelFetch(tNoise, ivec2(p) & 255, 0).rb; }
float valueNoise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  vec4 n = texelFetch(tNoise, ivec2(i) & 255, 0);
  vec2 x = mix(n.rb, n.ga, f.x);
  return mix(x.x, x.y, f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * valueNoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
  return v;
}

vec3 turnToWorld(vec3 v) { return vec3(v.x * uYaw.x - v.z * uYaw.y, v.y, v.x * uYaw.y + v.z * uYaw.x); }

/** Value noise with its slope. */
vec3 slope(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  vec4 n = texelFetch(tNoise, ivec2(i) & 255, 0);
  float a = n.r, b = n.g, c = n.b, d = n.a;
  return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx));
}

vec3 sky(vec3 d) {
  float y = d.y / length(d.xz);
  vec3 color = mix(vec3(0.80, 0.80, 0.68), vec3(0.27, 0.64, 0.89), smoothstep(-0.02, 0.20, y));
  color = mix(color, vec3(0.05, 0.33, 0.76), smoothstep(0.12, 0.75, y));
  if (y <= 0.0) return color;
  vec2 p = d.xz / (max(d.y, 0.0) + 0.16 * length(d.xz)) * 0.62 + vec2(uTime * 0.006, 4.0);
  float big = fbm(p * vec2(1.0, 1.5));
  float cloud = smoothstep(0.50, 0.60, big);
  if (cloud == 0.0) return color;
  float belly = smoothstep(0.52, 0.80, fbm(p * vec2(1.0, 1.5) + vec2(0.05, 0.12)));
  return mix(color, mix(vec3(0.97, 0.97, 0.95), vec3(0.70, 0.79, 0.88), belly), cloud * smoothstep(0.0, 0.10, y));
}

vec4 plate(vec3 d) {
  float front = step(d.z, -0.05);
  vec2 t = d.xy / max(-d.z, 0.05);
  vec2 uv = vec2(0.5 + t.x / ${(PLATE.half * 2).toFixed(4)}, (${PLATE.top} - t.y) / ${PLATE.height});
  return texture(tPlate, clamp(uv, vec2(0.002, 0.004), vec2(0.998, 0.996))) * front * step(0.0, uv.y) * step(uv.y, 1.0);
}

/** Two straight walls: the quay of the barangay and the edge of the park. Positive is water. */
float quay(vec2 p) { return dot(p - vec2(34.0, -31.0), vec2(-0.784, 0.622)); }
float park(vec2 p) { return dot(p - vec2(-58.0, -147.0), vec2(0.675, 0.737)); }

vec3 mirrored(vec3 from, vec3 r) {
  float a = dot(r.xz, vec2(-0.784, 0.622)), b = dot(r.xz, vec2(0.675, 0.737));
  float ta = a < -0.01 ? -quay(from.xz) / a : 1e5, tb = b < -0.01 ? -park(from.xz) / b : 1e5;
  vec3 hit = from + r * min(ta, tb);
  vec4 land = plate(hit - vec3(0.0, ${EYE}.0, 0.0));
  vec3 color = land.a < 1.0 ? sky(vec3(r.x, max(r.y, 0.01), r.z)) : vec3(0.0);
  return mix(color, sRGBToLinear(land.rgb / max(land.a, 0.01)), land.a);
}

vec3 water(vec3 p, vec3 view, vec3 ray, out float murk) {
  // p and ray are in the world of the picture, view is the same point as the camera sees it.
  float far = length(ray), near = 1.0 - smoothstep(30.0, 130.0, far);
  vec3 rd = ray / far;
  vec2 cell = vec2((view.x - uField.x) / uField.z, (-view.z - uField.y) / uField.w);
  vec2 rim = smoothstep(vec2(0.0), vec2(0.04), cell) * smoothstep(vec2(1.0), vec2(0.96), cell);
  float inside = rim.x * rim.y;
  vec4 s = texture(tRipples, cell) * inside;
  float east = texture(tRipples, cell + vec2(0.0045, 0.0)).r, west = texture(tRipples, cell - vec2(0.0045, 0.0)).r;
  float north = texture(tRipples, cell + vec2(0.0, 0.0068)).r, south = texture(tRipples, cell - vec2(0.0, 0.0068)).r;
  vec2 push = vec2(west - east, north - south) * inside * 1.5;

  vec2 q = p.xz;
  vec2 lean = slope(q * 0.32 + vec2(uTime * 0.22, uTime * 0.10)).yz * 0.050
    + slope(mat2(0.8, 0.6, -0.6, 0.8) * q * 0.85 - vec2(uTime * 0.30, uTime * 0.12)).yz * 0.042 * near
    + slope(q * 2.3 + vec2(-uTime * 0.5, uTime * 0.4)).yz * 0.020 * near * near;
  vec3 n = normalize(vec3(-lean.x - push.x, 1.0, -lean.y - push.y));

  float clean = max(uClean, s.a * (0.35 + 0.65 * uClean + 0.25));
  clean = clamp(clean + (valueNoise(q * 0.16) - 0.5) * 0.30 * sin(clean * 3.1416), 0.0, 1.0);
  murk = 1.0 - clean;

  // Dirty: brown and olive in slow patches. Clean: turquoise over pale sand.
  // Each is only worked out where it shows: this is the most expensive picture of the three.
  vec3 body = vec3(0.050, 0.170, 0.095);
  if (clean < 0.5) {
    float patch_ = fbm(q * 0.055 + vec2(uTime * 0.012, 0.0));
    vec3 dirty = mix(vec3(0.070, 0.076, 0.018), vec3(0.200, 0.132, 0.048), smoothstep(0.34, 0.66, patch_));
    body = mix(dirty, body, smoothstep(0.0, 0.5, clean));
  } else {
    vec2 bed = q + rd.xz / max(-rd.y, 0.12) * 2.6 + n.xz * 3.5;
    float sand = fbm(bed * 0.11 + 7.0);
    vec3 pure = mix(vec3(0.010, 0.300, 0.330), vec3(0.070, 0.560, 0.500), smoothstep(0.30, 0.72, sand));
    if (near > 0.0) {
      float grass = smoothstep(0.54, 0.66, fbm(bed * 0.085 + 31.0)) * smoothstep(0.35, 0.60, valueNoise(bed * vec2(2.6, 0.9)));
      float web = abs(valueNoise(bed * 0.55 + uTime * 0.25) - valueNoise(bed * 0.62 - uTime * 0.21));
      pure = mix(pure, vec3(0.012, 0.190, 0.170), grass * 0.7 * near) + smoothstep(0.10, 0.0, web) * near * vec3(0.10, 0.22, 0.17);
    }
    body = mix(body, pure, smoothstep(0.45, 0.95, clean));
  }

  // Shadow of the boat, a little to the side the sun does not come from.
  vec2 b = view.xz - uBoat.xy + uSun.xz * 0.9;
  b = vec2(b.x * uBoat.w - b.y * uBoat.z, b.x * uBoat.z + b.y * uBoat.w);
  vec2 e = abs(b) - vec2(2.0, 3.4);
  float hull = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0);
  body *= 1.0 - 0.52 * smoothstep(1.3, -1.2, hull);

  float facing = clamp(dot(-rd, n), 0.0, 1.0);
  float shine = mix(0.05, 0.86, pow(1.0 - facing, 3.4));
  vec3 color = mix(body, mirrored(p, normalize(reflect(rd, n) * vec3(1.0, 1.0, 1.0))), shine * mix(0.62, 1.0, clean));

  // A film of oil, old foam in curls, and the small stuff nobody can pick up by hand.
  float film = murk * near > 0.0 ? smoothstep(0.50, 0.70, fbm(q * 0.075 - vec2(0.0, uTime * 0.02) + 3.0)) * murk * near : 0.0;
  if (film > 0.0) color += film * 0.026 * (0.5 + 0.5 * cos(6.2832 * (fbm(q * 0.16 + lean * 2.0) * 3.0 + vec3(0.0, 0.33, 0.67))));
  float old = near * smoothstep(0.25, 0.7, murk);
  if (old > 0.0) old *= smoothstep(0.35, 0.65, valueNoise(q * 0.22 + 5.0));
  if (old > 0.0) {
    vec2 drift = q * 0.10 + vec2(uTime * 0.010, 0.0);
    float curl = abs(fbm(drift + 1.6 * vec2(fbm(drift + 1.7), fbm(drift + 9.2))) - 0.50);
    color = mix(color, vec3(0.34, 0.31, 0.20), smoothstep(0.012, 0.0, curl) * old * 0.62);
  }
  vec2 grid = floor(q * 1.15), local = fract(q * 1.15) - 0.5;
  vec2 h = hash22(grid);
  float fleck = smoothstep(0.075, 0.045, length((local - (h - 0.5) * 0.7) * vec2(1.0, 1.0 + h.x)) / (0.5 + h.y)) * step(h.y * 0.9 + 0.08, murk) * (1.0 - smoothstep(22.0, 46.0, far));
  color = mix(color, h.x < 0.3 ? vec3(0.72, 0.72, 0.66) : h.x < 0.5 ? vec3(0.60, 0.07, 0.05) : h.x < 0.75 ? vec3(0.08, 0.28, 0.46) : vec3(0.62, 0.42, 0.07), fleck * 0.85);

  float sparkle = pow(max(dot(reflect(rd, n), turnToWorld(uSun)), 0.0), 260.0);
  color += sparkle * vec3(1.6, 1.35, 0.95) * mix(0.35, 1.2, clean);

  // Foam behind the boat, round every splash and along the wall.
  float froth = valueNoise(q * 2.4 + push * 3.0) * 0.6 + valueNoise(q * 6.5 - uTime * 0.3) * 0.4;
  float wall = min(quay(q), park(q));
  float edge = (1.0 - smoothstep(0.0, 1.9, wall + sin(uTime * 0.7 + q.x * 0.2) * 0.3)) * step(0.0, wall);
  float foam = smoothstep(1.0 - s.b * 0.95, 1.12 - s.b * 0.72, froth + 0.16) * step(0.02, s.b);
  foam = max(foam, smoothstep(1.0 - edge * 0.8, 1.15 - edge * 0.55, froth + 0.12));
  color = mix(color, mix(vec3(0.42, 0.40, 0.28), vec3(0.92, 0.98, 0.95), 0.25 + 0.75 * clean), foam * 0.86);

  // Where the boat is going.
  vec2 m = view.xz - uMark.xy;
  float r = length(m), a = atan(m.y, m.x) + uTime * 0.8;
  float ring = smoothstep(0.17, 0.07, abs(r - uMark.w)) * smoothstep(0.15, 0.30, abs(fract(a / 1.5708) - 0.5) * 2.0);
  color = mix(color, vec3(1.0, 0.90, 0.52), ring * uMark.z);

  return mix(color, vec3(0.55, 0.76, 0.78), smoothstep(60.0, 420.0, far) * 0.75);
}

void main() {
  vec3 d = vec3(mix(uWindow.x, uWindow.y, vUv.x), mix(uWindow.z, uWindow.w, vUv.y), -1.0);
  vec3 ray = turnToWorld(d);
  vec4 land = plate(ray);
  // Behind the painted town there is nothing to see.
  vec3 color = vec3(0.0);
  if (land.a >= 1.0) {
    outColor = vec4(land.rgb, 1.0);
    return;
  }
  if (d.y < -0.004) {
    float reach = uEye.y / -d.y;
    vec3 view = uEye + d * reach;
    float murk;
    color = water(turnToWorld(view), view, ray * reach, murk);
  } else {
    color = sky(ray);
  }
  outColor = vec4(land.rgb + linearToSRGB(grade(color)) * (1.0 - land.a), 1.0);
}
`;

/** Everything solid: boat, litter, fish and drops share one shader. */
export const SOLID_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec3 normal;
in vec4 color;
in vec4 aPlace;  // position and size
in vec4 aTurn;   // quaternion
in vec4 aTint;   // colour, and how much of it is there
uniform mat4 uView;
uniform float uGrow;
uniform float uSwim;
uniform float uTime;
out vec3 vNormal;
out vec3 vWorld;
out vec3 vColor;
flat out float vHere;
vec3 spin(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 p = position;
  p.x += uSwim * sin(uTime * 8.0 + aPlace.w * 90.0 + p.z * 3.0) * smoothstep(0.35, -0.9, p.z) * 0.20;
  vNormal = spin(aTurn, normal);
  vWorld = aPlace.xyz + spin(aTurn, p * aPlace.w) + vNormal * uGrow;
  vec3 base = color.rgb * color.rgb;
  vColor = base * mix(vec3(1.0), aTint.rgb, color.a * color.a);
  vHere = aTint.a;
  gl_Position = uView * vec4(vWorld, 1.0);
  if (uGrow > 0.0) gl_Position.z += 0.012 * gl_Position.w; // the line stays behind its own thing, also when that is as thin as paper
}
`;

export const SOLID_FRAGMENT = /* glsl */ `
precision highp float;
in vec3 vNormal;
in vec3 vWorld;
in vec3 vColor;
flat in float vHere;
out vec4 outColor;
uniform vec3 uSun;
uniform float uClean;
uniform float uGrow;
${COLOR}
${LIGHT}
void main() {
  if (vHere < 0.01) discard;
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
  float sun = max(dot(n, uSun), 0.0);
  vec3 light = SUN * sun * 0.95 + mix(GROUND_LIGHT, SKY_LIGHT, n.y * 0.5 + 0.5) * 0.52;
  vec3 color = uGrow > 0.0 ? vec3(0.018, 0.020, 0.016) : vColor * light * 1.08;
  // Under the surface things take the colour of the water and fade with depth.
  float under = max(-vWorld.y, 0.0);
  color = mix(color, mix(vec3(0.06, 0.07, 0.02), vec3(0.03, 0.34, 0.34), uClean), 1.0 - exp(-under * mix(2.4, 0.45, uClean)));
  float seen = exp(-under * mix(5.0, 0.30, sqrt(uClean)));
  outColor = vec4(linearToSRGB(grade(color)), seen * vHere);
}
`;
