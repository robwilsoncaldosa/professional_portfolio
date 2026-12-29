import type { WebGLRenderTarget, WebGLRenderer } from 'three';
import { FullscreenPass } from '../../fullscreen';
import { NOISE } from '../../glsl';

// How one game becomes the next. Both changes follow the scroll, so they can be
// stopped halfway and run backwards.
//   reef to harbour: the sea of 1521 rises over the picture. When it falls, it is
//   the harbour of today, and the bottles were in the water on the way down.
//   harbour to house: a brownout. The picture dips twice, dies, and stays on the eye for a moment.

const FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tFrom;
uniform sampler2D tTo;
uniform float uAt;      // 0..1 through the change
uniform float uTime;
uniform float uAspect;
uniform float uDark;    // 0: the sea, 1: the brownout
${NOISE}

float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
vec2 turn(vec2 p, float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c) * p; }

// What floats past: a bottle, a bag, a slipper, a cup.
float litter(vec2 p, float kind) {
  if (kind < 1.0) return min(box(p + vec2(0.0, 0.10), vec2(0.17, 0.34), 0.08), min(box(p - vec2(0.0, 0.34), vec2(0.07, 0.12), 0.03), box(p - vec2(0.0, 0.47), vec2(0.085, 0.035), 0.01)));
  if (kind < 2.0) { p.x += sin(p.y * 7.0) * 0.05; float bag = box(p + vec2(0.0, 0.08), vec2(0.30 + p.y * 0.12, 0.30), 0.12); float h = abs(length((p - vec2(0.0, 0.30)) * vec2(1.0, 0.8)) - 0.17) - 0.035; return min(bag, h); }
  if (kind < 3.0) return box(p, vec2(0.17 + 0.05 * sin(p.y * 4.0 + 0.8), 0.42), 0.16);
  return box(p, vec2(0.17 + p.y * 0.16, 0.26), 0.03);
}

vec3 under(vec2 uv, float foul) {
  vec2 p = vec2(uv.x * uAspect, uv.y);
  float t = uTime * 0.4;
  vec3 top = mix(vec3(0.30, 0.74, 0.72), vec3(0.42, 0.46, 0.20), foul);
  vec3 low = mix(vec3(0.02, 0.20, 0.30), vec3(0.09, 0.10, 0.045), foul);
  vec3 color = mix(low, top, smoothstep(-0.1, 1.15, uv.y));
  float shaft = valueNoise(vec2(p.x * 5.0 - uv.y * 2.2 + t * 0.6, t * 0.5)) * valueNoise(vec2(p.x * 11.0 - uv.y * 4.6 - t * 0.4, 3.0 + t * 0.3));
  color += shaft * smoothstep(0.0, 1.0, uv.y) * mix(vec3(0.30, 0.42, 0.36), vec3(0.24, 0.23, 0.10), foul);
  color += (hash21(gl_FragCoord.xy) - 0.5) * 0.02;
  for (int i = 0; i < 9; i++) {
    float n = float(i);
    vec2 h = hash22(vec2(n * 3.1, 7.7));
    float size = mix(0.05, 0.15, fract(n * 0.37));
    vec2 at = vec2(h.x * uAspect + sin(uTime * 0.3 + n) * 0.03, fract(h.y * 0.9 + uAt * (0.5 + size * 3.0) + uTime * 0.008));
    vec2 q = turn(p - at, n * 1.9 + sin(uTime * 0.35 + n * 2.0) * 0.4) / size;
    float d = litter(q, mod(n, 4.0));
    float here = smoothstep(0.02, 0.34, uAt - 0.14 - h.x * 0.16);
    float body = smoothstep(0.03, -0.03, d) * here;
    float rim = smoothstep(0.05, 0.0, abs(d + 0.02)) * here;
    vec3 tint = mix(low, top, 0.18 + size * 1.2);
    color = mix(color, tint * 0.62, body * 0.82);
    color += rim * 0.10 * smoothstep(0.0, 1.0, uv.y);
  }
  for (int i = 0; i < 16; i++) {
    float n = float(i);
    vec2 h = hash22(vec2(n * 5.3, 1.7));
    float r = mix(0.003, 0.010, fract(n * 0.61));
    vec2 at = vec2(h.x * uAspect + sin(uTime * 1.4 + n * 2.0) * 0.008, fract(h.y + uTime * (0.07 + r * 6.0)));
    float d = length(p - at);
    color += (smoothstep(0.0025, 0.0, abs(d - r)) * 0.34 + smoothstep(r, 0.0, d) * 0.05) * (1.0 - foul * 0.6);
  }
  return color;
}

void main() {
  if (uDark > 0.5) {
    // Two dips and then nothing. The amounts are the voltage of a tired line.
    float a = uAt;
    float power = 1.0 - 0.55 * smoothstep(0.06, 0.09, a) + 0.45 * smoothstep(0.13, 0.15, a) - 0.72 * smoothstep(0.21, 0.23, a) + 0.52 * smoothstep(0.28, 0.30, a);
    power *= 1.0 - smoothstep(0.38, 0.43, a);
    vec3 from = texture(tFrom, vUv).rgb;
    float light = dot(from, vec3(0.25, 0.65, 0.10));
    vec3 color = mix(vec3(light) * vec3(1.0, 0.62, 0.30), from, smoothstep(0.35, 1.0, power)) * power;
    // What was bright is dark on the eye now, and the other way round.
    float ghost = smoothstep(0.40, 0.45, a) * (1.0 - smoothstep(0.45, 0.72, a));
    vec2 look = (vUv - 0.5) * 1.02 + 0.5;
    float old = dot(texture(tFrom, look).rgb, vec3(0.3, 0.6, 0.1));
    color += (1.0 - old) * (1.0 - old) * ghost * vec3(0.085, 0.060, 0.120);
    float next = smoothstep(0.50, 0.66, a);
    outColor = vec4(mix(color, texture(tTo, vUv).rgb, next), 1.0);
    return;
  }
  float level = uAt < 0.5 ? smoothstep(0.0, 0.44, uAt) : 1.0 - smoothstep(0.56, 1.0, uAt);
  float x = vUv.x * uAspect;
  float swell = sin(x * 3.1 + uTime * 1.5) * 0.020 + sin(x * 7.3 - uTime * 2.1) * 0.009 + (valueNoise(vec2(x * 9.0, uTime * 0.9)) - 0.5) * 0.020;
  float line = mix(-0.08, 1.10, level) + swell * smoothstep(0.0, 0.06, level) * smoothstep(1.0, 0.9, level);
  float depth = line - vUv.y;
  float foul = smoothstep(0.16, 0.60, uAt);
  bool rising = uAt < 0.5;
  vec3 above = rising ? texture(tFrom, vUv).rgb : texture(tTo, vUv).rgb;
  if (depth < 0.0) {
    // The wet edge lifts the picture a little, like a lens.
    float lens = exp(depth * 70.0);
    vec2 bent = vUv + vec2(0.0, lens * 0.03);
    vec3 color = rising ? texture(tFrom, bent).rgb : texture(tTo, bent).rgb;
    color = mix(color, vec3(0.96, 0.99, 0.95), exp(depth * 260.0) * 0.8);
    outColor = vec4(color, 1.0);
    return;
  }
  vec3 water = under(vUv, foul);
  vec2 wobble = vec2(valueNoise(vUv * vec2(9.0, 16.0) + uTime * 0.7), valueNoise(vUv * vec2(11.0, 14.0) - uTime * 0.6)) - 0.5;
  vec3 seen = rising ? texture(tFrom, vUv + wobble * 0.035).rgb : texture(tTo, vUv + wobble * 0.035).rgb;
  float murk = rising ? smoothstep(0.02, 0.36, uAt) : 1.0 - smoothstep(0.70, 1.0, uAt) * 0.45;
  vec3 color = mix(seen * mix(vec3(0.62, 0.90, 0.90), vec3(0.62, 0.62, 0.36), foul), water, clamp(murk + depth * 0.5, 0.0, 1.0));
  // Foam and the bright skin of the surface seen from below.
  float foam = exp(-depth * 120.0) + exp(-depth * 26.0) * smoothstep(0.45, 0.75, valueNoise(vec2(x * 30.0 + uTime, depth * 90.0 - uTime * 2.0))) * 0.75;
  color = mix(color, mix(vec3(0.95, 1.0, 0.97), vec3(0.86, 0.85, 0.68), foul), clamp(foam, 0.0, 1.0) * 0.9);
  outColor = vec4(mix(above, color, smoothstep(0.0, 0.002, depth)), 1.0);
}
`;

export class Handover {
  private readonly pass = new FullscreenPass(FRAGMENT, {
    tFrom: { value: null }, tTo: { value: null }, uAt: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uDark: { value: 0 },
  });

  render(renderer: WebGLRenderer, target: WebGLRenderTarget | null, from: WebGLRenderTarget, to: WebGLRenderTarget, at: number, time: number, dark: boolean) {
    const { uniforms } = this.pass;
    uniforms.tFrom.value = from.texture;
    uniforms.tTo.value = to.texture;
    uniforms.uAt.value = at;
    uniforms.uTime.value = time;
    uniforms.uAspect.value = from.width / from.height;
    uniforms.uDark.value = dark ? 1 : 0;
    this.pass.render(renderer, target);
  }

  get material() {
    return this.pass.material;
  }

  dispose() {
    this.pass.dispose();
  }
}
