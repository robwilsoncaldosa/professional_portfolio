import { HalfFloatType, LinearFilter, Mesh, NoColorSpace, PlaneGeometry, Scene, WebGLRenderTarget, Vector2, Vector3, type Texture, type WebGLRenderer } from 'three';
import { FullscreenPass } from '../../fullscreen';
import { COLOR, NOISE } from '../../glsl';

/**
 * The lens. A city this small has almost no depth of field: whatever is not in
 * focus melts, and every lamp out there becomes a disc.
 */

/** Half size: colour, and how large the blur of this point is (negative in front of the focus). */
const GATHER_IN = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tScene;
uniform vec2 uTexel;
uniform vec3 uFocus; // distance, strength, largest radius
float blurOf(float far) { return clamp(uFocus.y * (1.0 / uFocus.x - 1.0 / max(far, 0.01)), -uFocus.z, uFocus.z * 0.72); }
void main() {
  vec4 sum = vec4(0.0);
  float weight = 0.0, least = 1e4;
  for (int i = 0; i < 4; i++) {
    vec4 s = texture(tScene, vUv + (vec2(i & 1, i >> 1) - 0.5) * uTexel);
    float w = 1.0 / (1.0 + max(max(s.r, s.g), s.b) * 0.25);
    sum += vec4(min(s.rgb, vec3(24.0)), 1.0) * w;
    weight += w;
    least = min(least, s.a);
  }
  outColor = vec4(sum.rgb / weight, blurOf(least));
}
`;

const GATHER = (step: number) => /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tScene;
uniform vec2 uTexel;
uniform float uLargest;
void main() {
  vec4 here = texture(tScene, vUv);
  float own = abs(here.a);
  vec3 sum = here.rgb;
  // Every pixel starts at another angle: few samples, and the next pass blends them.
  float count = 1.0, veil = 0.0, angle = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  for (float radius = ${step.toFixed(1)}; radius < uLargest; radius += ${step.toFixed(1)} / radius) {
    angle += 2.39996323;
    vec4 s = texture(tScene, vUv + vec2(cos(angle), sin(angle)) * uTexel * radius);
    float size = abs(s.a);
    // Something behind this point may not spill over it.
    if (s.a > here.a) size = min(size, own * 2.0);
    float m = smoothstep(radius - 0.75, radius + 0.75, size);
    sum += mix(sum / count, s.rgb, m);
    count += 1.0;
    if (s.a < -1.0) veil += m;
  }
  outColor = vec4(sum / count, clamp(veil / count * 2.6, 0.0, 1.0));
}
`;

/** Closes the holes between the samples. */
const SMOOTH = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tScene;
uniform vec2 uTexel;
void main() {
  vec4 sum = texture(tScene, vUv) * 2.0;
  for (int i = 0; i < 4; i++) {
    vec2 d = vec2(float(i & 1) * 2.0 - 1.0, float(i >> 1) * 2.0 - 1.0);
    sum += texture(tScene, vUv + d * uTexel * 0.75) + texture(tScene, vUv + vec2(d.x + d.y, d.x - d.y) * 0.5 * uTexel * 1.4) * 0.5;
  }
  outColor = sum / 8.0;
}
`;

const SHRINK = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tScene;
uniform vec2 uTexel;
void main() {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) sum += texture(tScene, vUv + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * uTexel).rgb;
  outColor = vec4(sum * 0.25, 1.0);
}
`;

const FINISH = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tScene;
uniform sampler2D tSoft;
uniform sampler2D tBloomA;
uniform sampler2D tBloomB;
uniform sampler2D tBloomC;
uniform sampler2D tNext;
uniform vec3 uFocus;
uniform vec2 uResolution;
uniform float uBloom;
uniform float uFilm;   // vignette and grain, 0 on the shared frames
uniform float uCalm;   // darkens the place of the words
uniform vec4 uWords;   // where that is: half size, then middle
uniform float uArrived;
uniform float uTime;
${COLOR}${NOISE}
vec3 wide(sampler2D t, vec2 texel) {
  vec3 sum = texture(t, vUv).rgb * 0.36;
  for (int i = 0; i < 4; i++) sum += texture(t, vUv + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * texel).rgb * 0.16;
  return sum;
}
void main() {
  vec4 sharp = texture(tScene, vUv);
  vec4 soft = texture(tSoft, vUv);
  float blur = abs(uFocus.y * (1.0 / uFocus.x - 1.0 / max(sharp.a, 0.01)));
  vec3 color = mix(sharp.rgb, soft.rgb, max(smoothstep(0.35, 1.5, blur), soft.a));
  vec3 bloom = wide(tBloomA, 4.0 / uResolution) * 0.4 + wide(tBloomB, 16.0 / uResolution) * 0.33 + wide(tBloomC, 64.0 / uResolution) * 0.27;
  color += bloom * uBloom;

  vec2 p = (vUv - 0.5) * vec2(uResolution.x / uResolution.y, 1.0) * 2.0;
  vec2 w = abs(vUv - uWords.zw) / uWords.xy;
  color *= 1.0 - uCalm * (1.0 - smoothstep(0.55, 1.25, length(w)));
  color *= mix(1.0, 1.0 - 0.34 * smoothstep(0.7, 2.1, length(p * vec2(0.8, 1.05))), uFilm);
  color = linearToSRGB(acesFilm(color));
  float grain = hash21(gl_FragCoord.xy + fract(uTime * 7.13) * 91.0) + hash21(gl_FragCoord.xy * 1.37 + fract(uTime * 3.7) * 53.0) - 1.0;
  color += grain * 0.026 * uFilm * (1.0 - 0.6 * luma(color));
  if (uArrived > 0.0) color = mix(color, texture(tNext, vUv).rgb, uArrived);
  outColor = vec4(color, 1.0);
}
`;

const target = (depth: boolean, samples = 0) =>
  new WebGLRenderTarget(2, 2, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: NoColorSpace, depthBuffer: depth, samples });

export interface Look {
  /** Distance that is sharp, and how fast everything else is not. */
  focus: number;
  blur: number;
  film: number;
  calm: number;
  next: Texture | null;
  arrived: number;
  time: number;
}

export class Lens {
  /** Draw the city into this one: linear light, with the distance in alpha. */
  readonly scene = target(true, 4);
  private readonly half = [target(false), target(false), target(false)] as const;
  private readonly bloom = [target(false), target(false), target(false)] as const;
  private height = 2;
  private readonly strength = new Vector3();
  private readonly gatherIn = new FullscreenPass(GATHER_IN, { tScene: { value: null }, uTexel: { value: new Vector2() }, uFocus: { value: this.strength } });
  private readonly gather: FullscreenPass;
  private readonly all: FullscreenPass[];
  private readonly smooth = new FullscreenPass(SMOOTH, { tScene: { value: null }, uTexel: { value: new Vector2() } });
  private readonly shrink = new FullscreenPass(SHRINK, { tScene: { value: null }, uTexel: { value: new Vector2() } });
  private readonly finish = new FullscreenPass(FINISH, {
    tScene: { value: this.scene.texture },
    tSoft: { value: this.half[2].texture },
    tBloomA: { value: this.bloom[0].texture },
    tBloomB: { value: this.bloom[1].texture },
    tBloomC: { value: this.bloom[2].texture },
    tNext: { value: null },
    uFocus: { value: this.strength },
    uResolution: { value: [1, 1] },
    uBloom: { value: 0.13 },
    uFilm: { value: 1 },
    uCalm: { value: 0 },
    uWords: { value: [0.4, 0.45, 0.16, 0.76] },
    uArrived: { value: 0 },
    uTime: { value: 0 },
  });
  /** All passes in one scene, only so that their shaders can be compiled ahead of time. */
  readonly passes = new Scene();
  private readonly stand = new PlaneGeometry();

  constructor(low: boolean) {
    this.gather = new FullscreenPass(GATHER(low ? 5 : 4.4), { tScene: { value: null }, uTexel: { value: new Vector2() }, uLargest: { value: 1 } });
    this.all = [this.gatherIn, this.gather, this.smooth, this.shrink, this.finish];
    for (const { material } of this.all) this.passes.add(new Mesh(this.stand, material));
  }

  resize(width: number, height: number, words: readonly number[]) {
    this.height = height;
    this.scene.setSize(width, height);
    const part = (of: WebGLRenderTarget, by: number) => of.setSize(Math.max(1, Math.round(width / by)), Math.max(1, Math.round(height / by)));
    this.half.forEach((each) => part(each, 2));
    part(this.bloom[0], 8);
    part(this.bloom[1], 32);
    part(this.bloom[2], 96);
    this.finish.uniforms.uResolution.value = [width, height];
    this.finish.uniforms.uWords.value = words;
  }

  private step(renderer: WebGLRenderer, pass: FullscreenPass, from: WebGLRenderTarget, into: WebGLRenderTarget) {
    pass.uniforms.tScene.value = from.texture;
    pass.uniforms.uTexel.value.set(1 / from.width, 1 / from.height);
    pass.render(renderer, into);
  }

  render(renderer: WebGLRenderer, to: WebGLRenderTarget | null, { focus, blur, film, calm, next, arrived, time }: Look) {
    const { half, bloom } = this;
    // Radii are in half-size pixels, so the picture looks the same at every resolution.
    const largest = this.height * 0.017;
    this.strength.set(focus, blur * this.height * 0.085, largest);
    this.gather.uniforms.uLargest.value = largest;
    this.step(renderer, this.gatherIn, this.scene, half[0]);
    this.step(renderer, this.gather, half[0], half[1]);
    this.step(renderer, this.smooth, half[1], half[2]);
    this.step(renderer, this.shrink, half[2], bloom[0]);
    this.step(renderer, this.shrink, bloom[0], bloom[1]);
    this.step(renderer, this.shrink, bloom[1], bloom[2]);
    const { uniforms } = this.finish;
    uniforms.uFilm.value = film;
    uniforms.uCalm.value = calm;
    uniforms.tNext.value = next;
    uniforms.uArrived.value = next ? arrived : 0;
    uniforms.uTime.value = time;
    this.finish.render(renderer, to);
  }

  dispose() {
    [this.scene, ...this.half, ...this.bloom].forEach((each) => each.dispose());
    this.all.forEach((pass) => pass.dispose());
    this.stand.dispose();
  }
}
