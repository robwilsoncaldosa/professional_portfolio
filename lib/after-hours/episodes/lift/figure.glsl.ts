/**
 * Signed distance field of the lifter and the barbell. Every body segment is
 * evaluated in its own bone space (side, along the bone, front), so muscles
 * are constants; only the ones that cross a joint use world space ends.
 */
export const FIGURE = /* glsl */ `
uniform vec3 uHip, uTorsoUp, uTorsoFront;
uniform vec3 uShoulder, uArmDown, uArmFront, uElbow;
uniform vec3 uHipJoint, uThighDown, uThighFront;
uniform vec3 uKnee, uShankDown, uShankFront, uAnkle;
uniform vec3 uHead, uHeadUp, uHeadFront;
uniform vec3 uGrip;
/** x: droop of the bar ends, y: how far the plates still are from their seat, z: figure present, w: barbell present */
uniform vec4 uBar;

const float PLATE_R = 0.31;
const float PLATE_X = 0.66;
const float PLATE_W = 0.068;
const float PLATES = 5.0;

const int ID_TORSO = 1, ID_ARM = 2, ID_FOREARM = 3, ID_HAND = 4, ID_THIGH = 5, ID_SHANK = 6, ID_SHOE = 7, ID_HEAD = 8, ID_HAIR = 9, ID_BAR = 10, ID_PLATE = 11, ID_FLOOR = 12;

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float ell(vec3 p, vec3 r) {
  float k0 = length(p / r), k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-4);
}
/** Tapered capsule with a muscle belly. */
float seg(vec3 p, vec3 a, vec3 b, float ra, float rb, float belly) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h) - belly * 4.0 * h * (1.0 - h);
}
/** The same, flattened to s along n. */
float slab(vec3 p, vec3 a, vec3 b, float ra, float rb, vec3 n, float s) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  vec3 q = pa - ba * h;
  q += n * dot(q, n) * (1.0 / s - 1.0);
  return (length(q) - mix(ra, rb, h)) * s;
}
vec3 bone(vec3 p, vec3 o, vec3 down, vec3 front) {
  vec3 v = p - o;
  return vec3(dot(v, cross(front, down)), dot(v, down), dot(v, front));
}
vec3 torsoSpace(vec3 p) { vec3 v = p - uHip; return vec3(p.x, dot(v, uTorsoUp), dot(v, uTorsoFront)); }
vec3 torsoPoint(vec3 q) { return uHip + vec3(q.x, 0.0, 0.0) + uTorsoUp * q.y + uTorsoFront * q.z; }
/** A slightly small head makes the body monumental. */
const float HEAD = 0.93;
vec3 headSpace(vec3 p) { vec3 v = p - uHead; return vec3(p.x, dot(v, uHeadUp), dot(v, uHeadFront)) / HEAD; }
vec3 bonePoint(vec3 o, vec3 down, vec3 front, vec3 q) { return o + cross(front, down) * q.x + down * q.y + front * q.z; }

float barY(float x) { float s = min(x, 1.12); return uGrip.y + uBar.x * (0.145 - s * s * 1.12); }

float sdTorso(vec3 q, vec3 p) {
  float d = ell(q - vec3(0.0, 0.03, -0.014), vec3(0.158, 0.135, 0.116));
  d = smin(d, ell(q - vec3(0.0, 0.19, 0.0), vec3(0.142, 0.17, 0.102)), 0.05);
  d = smin(d, ell(q - vec3(0.0, 0.39, -0.01), vec3(0.19, 0.19, 0.138)), 0.05);
  // Spinal erectors and the furrow between them.
  d = smin(d, seg(q, vec3(0.044, 0.06, -0.075), vec3(0.05, 0.5, -0.1), 0.046, 0.05, 0.0), 0.02);
  // Lats run from the waist to the arm, so they stretch with the pull.
  vec3 armpit = bonePoint(uShoulder, uArmDown, uArmFront, vec3(-0.04, 0.1, -0.03));
  d = smin(d, seg(p, torsoPoint(vec3(0.09, 0.15, -0.045)), mix(torsoPoint(vec3(0.195, 0.43, -0.05)), armpit, 0.4), 0.046, 0.07, 0.036), 0.024);
  // Traps, and the shelf behind them.
  d = smin(d, seg(q, vec3(0.022, 0.665, -0.034), vec3(0.2, 0.552, -0.034), 0.054, 0.04, 0.02), 0.028);
  d = smin(d, seg(q, vec3(0.055, 0.35, -0.095), vec3(0.14, 0.5, -0.085), 0.034, 0.056, 0.0), 0.03);
  // Pecs: sternum to humerus.
  vec3 insertion = bonePoint(uShoulder, uArmDown, uArmFront, vec3(-0.02, 0.08, 0.035));
  d = smin(d, slab(p, torsoPoint(vec3(0.07, 0.43, 0.104)), mix(torsoPoint(vec3(0.17, 0.472, 0.082)), insertion, 0.5), 0.08, 0.056, uTorsoFront, 0.66), 0.011);
  // Collar bone.
  d = smin(d, seg(q, vec3(0.024, 0.536, 0.078), vec3(0.19, 0.554, 0.03), 0.013, 0.013, 0.0), 0.034);
  // Rectus abdominis in rows, and the obliques.
  float row = clamp(floor((q.y - 0.214) / 0.068 + 0.5), -1.0, 1.0) * 0.068 + 0.214;
  d = smin(d, ell(q - vec3(0.04, row, 0.086 + (row - 0.214) * 0.12), vec3(0.05, 0.043, 0.026)), 0.012);
  d = smin(d, seg(q, vec3(0.112, 0.09, 0.03), vec3(0.138, 0.28, 0.04), 0.034, 0.026, 0.01), 0.016);
  d = smin(d, ell(q - vec3(0.0, -0.05, 0.035), vec3(0.08, 0.1, 0.085)), 0.04);
  // Weightlifting belt.
  float belt = smoothstep(0.057, 0.046, abs(q.y - 0.105));
  return d - 0.012 * belt;
}

float sdArm(vec3 p) {
  vec3 a = bone(p, uShoulder, uArmDown, uArmFront);
  float d = seg(a, vec3(0.0, 0.0, 0.0), vec3(0.0, 0.3, 0.0), 0.056, 0.04, 0.0);
  // Deltoid, three heads.
  float delt = ell(a - vec3(0.032, 0.042, 0.0), vec3(0.06, 0.108, 0.058));
  delt = smin(delt, seg(a, vec3(-0.012, -0.022, 0.042), vec3(0.022, 0.135, 0.018), 0.042, 0.018, 0.014), 0.01);
  delt = smin(delt, seg(a, vec3(0.0, -0.015, -0.046), vec3(0.022, 0.13, -0.016), 0.042, 0.018, 0.012), 0.01);
  d = smin(d, delt, 0.012);
  // Biceps, triceps and its outer head.
  d = smin(d, seg(a, vec3(-0.012, 0.09, 0.028), vec3(-0.002, 0.285, 0.022), 0.03, 0.022, 0.026), 0.01);
  d = smin(d, seg(a, vec3(-0.008, 0.06, -0.03), vec3(0.0, 0.285, -0.022), 0.038, 0.025, 0.018), 0.01);
  d = smin(d, seg(a, vec3(0.03, 0.09, -0.022), vec3(0.018, 0.23, -0.022), 0.024, 0.015, 0.016), 0.009);
  // Forearm: extensors outside, flexors inside, tapering to the wrist.
  vec3 f = bone(p, uElbow, uArmDown, uArmFront);
  d = smin(d, seg(f, vec3(0.022, -0.055, 0.014), vec3(0.007, 0.18, 0.012), 0.024, 0.02, 0.024), 0.01);
  d = smin(d, seg(f, vec3(-0.02, -0.005, 0.006), vec3(-0.005, 0.19, 0.004), 0.032, 0.02, 0.018), 0.01);
  d = smin(d, seg(f, vec3(0.002, 0.02, -0.022), vec3(0.0, 0.25, -0.004), 0.026, 0.023, 0.007), 0.012);
  d = smin(d, seg(f, vec3(0.0, 0.14, 0.0), vec3(0.0, 0.27, 0.004), 0.026, 0.026, 0.0), 0.016);
  return d;
}

float sdHand(vec3 p) {
  vec3 q = p - vec3(uGrip.x, barY(uGrip.x), uGrip.z);
  // Back of the hand, knuckles over the bar.
  vec3 b = abs(q - vec3(0.0, 0.03, 0.022)) - vec3(0.031, 0.03, 0.006);
  float d = length(max(b, 0.0)) + min(max(b.x, max(b.y, b.z)), 0.0) - 0.013;
  float x = q.x - (clamp(floor(q.x / 0.0225 + 0.5 + 0.5), -1.0, 2.0) - 0.5) * 0.0225;
  vec2 ring = vec2(length(q.yz) - 0.0285, x);
  d = smin(d, length(ring) - 0.0118, 0.006);
  d = smin(d, seg(q, vec3(-0.036, 0.04, 0.016), vec3(-0.05, -0.012, 0.028), 0.014, 0.0115, 0.0), 0.01);
  return d;
}

float sdLeg(vec3 p) {
  vec3 t = bone(p, uHipJoint, uThighDown, uThighFront);
  float d = seg(t, vec3(0.0, 0.0, 0.0), vec3(0.0, 0.42, 0.0), 0.095, 0.056, 0.0);
  // Quads: rectus, outer sweep, teardrop.
  d = smin(d, seg(t, vec3(0.006, 0.05, 0.046), vec3(0.0, 0.37, 0.036), 0.048, 0.026, 0.028), 0.013);
  d = smin(d, seg(t, vec3(0.052, 0.07, 0.014), vec3(0.036, 0.375, 0.02), 0.048, 0.026, 0.032), 0.012);
  d = smin(d, seg(t, vec3(-0.034, 0.2, 0.024), vec3(-0.036, 0.385, 0.026), 0.034, 0.033, 0.018), 0.01);
  // Adductors, hamstrings, glute.
  d = smin(d, seg(t, vec3(-0.04, 0.02, -0.01), vec3(-0.03, 0.27, -0.01), 0.062, 0.034, 0.0), 0.03);
  d = smin(d, seg(t, vec3(0.0, 0.05, -0.05), vec3(0.0, 0.4, -0.034), 0.058, 0.03, 0.026), 0.018);
  d = smin(d, seg(p, torsoPoint(vec3(0.075, 0.06, -0.08)), bonePoint(uHipJoint, uThighDown, uThighFront, vec3(0.03, 0.11, -0.06)), 0.076, 0.062, 0.024), 0.03);
  // Shorts stand off the leg and end in a hem.
  d -= 0.012 * smoothstep(0.236, 0.228, t.y);
  vec3 s = bone(p, uKnee, uShankDown, uShankFront);
  d = smin(d, ell(s - vec3(0.0, -0.004, 0.038), vec3(0.036, 0.044, 0.028)), 0.014);
  // Shin, both heads of the calf, tibialis, Achilles.
  float c = seg(s, vec3(0.0, 0.02, 0.014), vec3(0.0, 0.4, 0.004), 0.042, 0.03, 0.0);
  c = smin(c, seg(s, vec3(0.026, 0.03, -0.026), vec3(0.01, 0.23, -0.03), 0.032, 0.018, 0.032), 0.012);
  c = smin(c, seg(s, vec3(-0.026, 0.03, -0.026), vec3(-0.01, 0.26, -0.03), 0.034, 0.018, 0.036), 0.012);
  c = smin(c, seg(s, vec3(0.02, 0.04, 0.014), vec3(0.004, 0.33, 0.012), 0.026, 0.016, 0.014), 0.01);
  c = smin(c, seg(s, vec3(0.0, 0.16, -0.028), vec3(0.0, 0.42, -0.034), 0.034, 0.018, 0.0), 0.02);
  return smin(d, c, 0.02);
}

float sdShoe(vec3 p) {
  vec2 toe = normalize(vec2(0.26, 1.0));
  vec3 v = p - vec3(uAnkle.x, 0.0, uAnkle.z);
  vec3 q = vec3(v.x * toe.y - v.z * toe.x, p.y, v.x * toe.x + v.z * toe.y);
  float d = seg(q, vec3(0.0, 0.05, -0.035), vec3(0.002, 0.038, 0.1), 0.044, 0.04, 0.0);
  d = smin(d, ell(q - vec3(0.004, 0.026, 0.145), vec3(0.05, 0.036, 0.068)), 0.03);
  d = smin(d, seg(q, vec3(0.0, 0.05, -0.02), vec3(0.0, 0.12, -0.005), 0.042, 0.04, 0.0), 0.02);
  // Flat sole.
  vec2 e = vec2(length(max(abs(q.xz - vec2(0.003, 0.06)) - vec2(0.012, 0.11), 0.0)) - 0.044, abs(p.y - 0.012) - 0.01);
  d = min(d, length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.003);
  return max(d, -p.y);
}

float sdHead(vec3 q) {
  float d = ell(q - vec3(0.0, 0.026, -0.014), vec3(0.074, 0.086, 0.094));
  d = smin(d, ell(q - vec3(0.0, -0.045, 0.028), vec3(0.052, 0.068, 0.06)), 0.03);
  d = smin(d, seg(q, vec3(0.046, -0.052, 0.0), vec3(0.016, -0.1, 0.064), 0.017, 0.019, 0.0), 0.02);
  d = smin(d, seg(q, vec3(0.0, 0.014, 0.08), vec3(0.042, 0.012, 0.062), 0.012, 0.012, 0.0), 0.014);
  d = smin(d, seg(q, vec3(0.0, 0.0, 0.084), vec3(0.0, -0.03, 0.1), 0.008, 0.013, 0.0), 0.012);
  d = smin(d, ell(q - vec3(0.076, -0.01, -0.012), vec3(0.011, 0.03, 0.018)), 0.008);
  return d;
}
/** Close crop: a second skin over the skull above the hairline. */
float hairline(vec3 q) { return smoothstep(-0.004, 0.004, q.y - 0.064 + max(0.0, -q.z + 0.045) * 0.85 - 0.02 * smoothstep(0.03, 0.06, q.x)); }

float sdNeck(vec3 p) {
  vec3 base = torsoPoint(vec3(0.0, 0.53, -0.018));
  vec3 skull = uHead - uHeadUp * 0.05 - uHeadFront * 0.022;
  float d = seg(p, base, skull, 0.074, 0.06, 0.0);
  vec3 mastoid = uHead + vec3(0.056, 0.0, 0.0) - uHeadUp * 0.04 - uHeadFront * 0.024;
  return smin(d, seg(p, torsoPoint(vec3(0.018, 0.545, 0.05)), mastoid, 0.012, 0.018, 0.004), 0.014);
}

vec3 plateSpace(vec3 p) {
  float x = PLATE_X + 0.5 * PLATE_W * PLATES;
  float slope = -uBar.x * 2.24 * x;
  vec2 v = vec2(p.x - uBar.y - x, p.y - barY(x));
  vec2 dir = normalize(vec2(1.0, slope));
  return vec3(dot(v, dir), dot(v, vec2(-dir.y, dir.x)), p.z - uGrip.z);
}
float sdPlates(vec3 p) {
  vec3 q = plateSpace(p);
  float r = length(q.yz);
  float cell = clamp(floor(q.x / PLATE_W + 0.5), -(PLATES - 1.0) * 0.5, (PLATES - 1.0) * 0.5);
  float x = q.x - cell * PLATE_W;
  float R = PLATE_R - 0.012 * step(1.5, cell);
  // Rubber rim, dished face, steel hub.
  float dish = 0.014 * smoothstep(0.012, 0.0, abs(r - R * 0.6) - R * 0.21);
  vec2 e = vec2(r - R, abs(x) - PLATE_W * 0.5 + 0.0015 + dish) + 0.011;
  float d = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.011;
  float outer = PLATE_W * PLATES * 0.5;
  vec2 collar = vec2(r - 0.055, abs(q.x - outer - 0.018) - 0.022) + 0.006;
  d = min(d, length(max(collar, 0.0)) + min(max(collar.x, collar.y), 0.0) - 0.006);
  vec2 sleeve = vec2(r - 0.028, abs(q.x - 0.04) - outer - 0.075) + 0.004;
  return min(d, length(max(sleeve, 0.0)) + min(max(sleeve.x, sleeve.y), 0.0) - 0.004);
}
float sdBar(vec3 p) {
  float d = length(vec2(p.y - barY(p.x), p.z - uGrip.z)) - 0.0155;
  float ring = length(vec2(p.y - barY(p.x), p.z - uGrip.z)) - 0.034;
  return min(max(d, p.x - 0.7), max(ring, abs(p.x - 0.628) - 0.012));
}

float sdBarbell(vec3 p) {
  if (uBar.w < 0.5) return 1e3;
  return min(sdBar(p), sdPlates(p));
}

float bound(vec3 p, vec3 c, float r) { return length(p - c) - r; }

float sdFigure(vec3 p) {
  if (uBar.z < 0.5) return 1e3;
  float d = 1e3;
  vec3 q = torsoSpace(p);
  float b = length(q - vec3(0.0, clamp(q.y, 0.06, 0.5), 0.0)) - 0.28;
  if (b > 0.1) d = b; else d = sdTorso(q, p);
  b = bound(p, uHead, 0.15);
  if (b > 0.1) d = min(d, b);
  else {
    vec3 h = headSpace(p);
    d = smin(d, sdNeck(p), 0.035);
    d = smin(d, (sdHead(h) - 0.007 * hairline(h)) * HEAD, 0.014);
  }
  b = min(length(p - uHipJoint - uThighDown * clamp(dot(p - uHipJoint, uThighDown), 0.0, 0.445)) - 0.17,
          length(p - uKnee - uShankDown * clamp(dot(p - uKnee, uShankDown), 0.0, 0.44)) - 0.1);
  if (b > 0.08) d = min(d, b);
  else {
    float k = 0.045 * smoothstep(0.24, 0.1, length(p - uHipJoint)) + 0.001;
    d = smin(d, sdLeg(p), k);
  }
  b = bound(p, vec3(uAnkle.x + 0.02, 0.05, uAnkle.z + 0.06), 0.18);
  d = b > 0.08 ? min(d, b) : smin(d, sdShoe(p), 0.004);
  b = length(p - uShoulder - uArmDown * clamp(dot(p - uShoulder, uArmDown), 0.0, 0.58)) - 0.125;
  if (b > 0.08) d = min(d, b);
  else {
    float k = 0.034 * smoothstep(0.17, 0.07, length(p - uShoulder)) + 0.001;
    d = smin(d, sdArm(p), k);
    d = smin(d, sdHand(p), 0.008);
  }
  return d;
}

float map(vec3 p) {
  p.x = abs(p.x);
  return min(sdFigure(p), sdBarbell(p));
}

int identify(vec3 p) {
  p.x = abs(p.x);
  if (sdBarbell(p) < sdFigure(p)) return sdBar(p) < sdPlates(p) ? ID_BAR : ID_PLATE;
  vec3 q = torsoSpace(p);
  float best = sdTorso(q, p);
  int id = ID_TORSO;
  float d = sdArm(p);
  if (d < best) { best = d; id = dot(p - uElbow, uArmDown) > 0.0 ? ID_FOREARM : ID_ARM; }
  d = sdHand(p);
  if (d < best) { best = d; id = ID_HAND; }
  d = sdLeg(p);
  if (d < best) { best = d; id = dot(p - uKnee, uShankDown) > 0.0 ? ID_SHANK : ID_THIGH; }
  d = sdShoe(p);
  if (d < best) { best = d; id = ID_SHOE; }
  vec3 h = headSpace(p);
  d = min(sdNeck(p), (sdHead(h) - 0.007 * hairline(h)) * HEAD);
  if (d < best) { best = d; id = hairline(h) > 0.5 && h.y > -0.06 && length(h) < 0.125 ? ID_HAIR : ID_HEAD; }
  return id;
}
`;
