import {
  BufferGeometry,
  Float32BufferAttribute,
  LinearFilter,
  NoColorSpace,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  type Texture,
} from 'three';
import type { Episode, EpisodeFactory } from '../types';
import { NOISE } from '../glsl';
import { createPortraitSound } from './portrait-sound';

// The opening and the credits: Rob's half-photo, half-illustration portrait
// as a cloud of points. In the opening it holds, then blows past the camera
// into the first episode. In the credits the same points come home.

const IMAGE = '/personal/portrait.webp';
const IMAGE_ASPECT = 1024 / 1536;

const VERTEX = /* glsl */ `
attribute vec2 place;
attribute vec4 chance;
uniform sampler2D tPortrait;
uniform float uTime;
uniform float uBurst;
uniform float uGather;
uniform float uPointSize;
uniform vec2 uPointer;
uniform float uPress;
uniform float uSplit;
varying vec3 vColor;
varying float vFade;
${NOISE}

void main() {
  // Now and then a few rows slip sideways, like a bad tape.
  float row = floor(place.y * 90.0);
  float beat = floor(uTime * 9.0);
  float slip = step(0.965, hash21(vec2(row * 0.13, beat))) * step(0.86, hash11(floor(uTime * 0.7) + 3.0)) * uSplit;
  vec2 uv = place;
  vec3 color = texture2D(tPortrait, uv).rgb;
  float light = dot(color, vec3(0.3, 0.6, 0.1));

  // The illustrated half stands forward in layers; the photo half stays calm.
  float drawn = smoothstep(0.42, 0.6, uv.x);
  vec3 home = vec3((uv.x - 0.5) * ${(2 * IMAGE_ASPECT).toFixed(4)}, (uv.y - 0.5) * 2.0, light * mix(0.06, 0.2, drawn));
  home.x += slip * (hash11(row + beat) - 0.5) * 0.35;

  // A soft oval so the picture has no edges.
  float oval = length((uv - vec2(0.5, 0.52)) * vec2(1.72, 1.86));
  float keep = 1.0 - smoothstep(0.62, 0.99, oval + (chance.x - 0.5) * 0.42);

  vec2 away = home.xy - uPointer;
  float reach = exp(-dot(away, away) * 16.0);
  home.xy += normalize(away + 1e-4) * reach * (0.035 + 0.3 * uPress) * (0.4 + chance.y);
  home.z += reach * (0.09 + 0.6 * uPress) * chance.z;
  home.z += sin(uTime * 0.7 + chance.w * 6.28) * 0.012;

  // Scattered state: a loose swirling cloud around the camera path.
  float angle = chance.x * 6.2832 + home.y * 1.4;
  vec3 cloud = vec3(cos(angle), sin(angle), 0.0) * (0.7 + chance.y * 3.4);
  cloud.z = mix(-3.5, 3.2, chance.z);
  cloud.xy += (vec2(valueNoise(cloud.xy + uTime * 0.05), valueNoise(cloud.yx - uTime * 0.05)) - 0.5) * 0.8;

  float lead = clamp((uv.x * 0.45 + chance.w * 0.55), 0.0, 1.0);
  float gather = smoothstep(lead * 0.55, lead * 0.55 + 0.45, uGather);
  gather = 1.0 - pow(1.0 - gather, 3.0);
  float burst = smoothstep((1.0 - lead) * 0.4, (1.0 - lead) * 0.4 + 0.6, uBurst);
  burst *= burst;

  vec3 p = mix(cloud, home, gather);
  p += vec3(home.xy * 1.6 + (chance.xy - 0.5) * 2.4, 1.0 + chance.z * 3.4) * burst;

  vec4 view = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * view;
  float loose = max(1.0 - gather, burst);
  gl_PointSize = uPointSize * mix(1.0, 0.55 + chance.y * 1.1, loose) * (4.0 / max(0.2, -view.z));

  vec3 signal = vec3(1.0, 0.12, 0.24);
  vColor = mix(color * 1.06, mix(color, signal, 0.8) * (0.5 + chance.w), loose * step(0.35, chance.x));
  vColor = mix(vColor, signal, slip * 0.75);
  vFade = keep * mix(1.0, 0.75, loose) * smoothstep(0.15, 0.6, -view.z) * (1.0 - smoothstep(0.8, 1.0, uBurst));
  if (vFade < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying float vFade;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.42, 0.56, d)) * vFade;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vColor, a);
}
`;

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export const createPortraitEpisode =
  (mode: 'opening' | 'credits'): EpisodeFactory =>
  ({ renderer, quality, reducedMotion }) => {
    const columns = quality === 'high' ? 340 : 200;
    const rows = Math.round(columns / IMAGE_ASPECT);
    const count = columns * rows;
    const place = new Float32Array(count * 2);
    const chance = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      place[i * 2] = ((i % columns) + 0.5) / columns;
      place[i * 2 + 1] = (Math.floor(i / columns) + 0.5) / rows;
      for (let k = 0; k < 4; k++) chance[i * 4 + k] = Math.random();
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('place', new Float32BufferAttribute(place, 2));
    geometry.setAttribute('chance', new Float32BufferAttribute(chance, 4));

    const uniforms = {
      tPortrait: { value: null as Texture | null },
      uTime: { value: 0 },
      uBurst: { value: 0 },
      uGather: { value: 0 },
      uPointSize: { value: 3 },
      uPointer: { value: new Vector2(9, 9) },
      uPress: { value: 0 },
      uSplit: { value: reducedMotion ? 0 : 1 },
    };
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    });
    const points = new Points(geometry, material);
    points.frustumCulled = false;
    const scene = new Scene();
    scene.add(points);
    const camera = new PerspectiveCamera(30, 1, 0.05, 30);
    const base = new Vector2();
    let texture: Texture | null = null;
    let sinceShown = 0;

    const episode: Episode = {
      async load() {
        texture = await new TextureLoader().loadAsync(IMAGE);
        texture.colorSpace = NoColorSpace; // shown exactly as the picture was made
        texture.minFilter = LinearFilter;
        texture.generateMipmaps = false;
        uniforms.tPortrait.value = texture;
      },
      resize(width, height) {
        const portrait = width < height;
        camera.aspect = width / height;
        // Desktop: right of centre, clear of the title. Phone: upper middle.
        const side = mode === 'credits' ? -1 : 1;
        const credits = mode === 'credits';
        base.set(portrait ? 0 : -side * (credits ? 0.36 : 0.54) * camera.aspect, portrait ? (credits ? -0.74 : -0.42) : 0.02);
        camera.position.z = portrait ? (credits ? 6.6 : 5.1) : 4.05;
        camera.updateProjectionMatrix();
        const half = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
        // Big enough that neighbouring points just overlap at this distance.
        uniforms.uPointSize.value = (height / rows / half) * (camera.position.z / 4) * 1.5;
      },
      update({ time, dt, progress, pointer, aspect }) {
        sinceShown += dt;
        uniforms.uTime.value = time;
        if (mode === 'opening') {
          uniforms.uGather.value = reducedMotion ? 1 : Math.min(1, sinceShown / 2.6);
          uniforms.uBurst.value = smooth(0.3, 1, progress);
        } else {
          uniforms.uGather.value = reducedMotion ? 1 : smooth(0, 0.5, progress);
        }
        const push = pointer.down && !reducedMotion ? 1 : 0;
        uniforms.uPress.value += (push - uniforms.uPress.value) * (1 - Math.exp(-dt * 6));
        const drift = reducedMotion ? 0 : 1;
        camera.position.x = base.x + pointer.x * 0.22 * drift;
        camera.position.y = base.y + pointer.y * 0.12 * drift;
        camera.lookAt(base.x, base.y, 0);
        const reachY = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
        if (!reducedMotion) uniforms.uPointer.value.set(base.x + pointer.x * reachY * aspect, base.y + pointer.y * reachY);
      },
      render(target) {
        renderer.setRenderTarget(target);
        renderer.setClearColor(0x000000, 1);
        renderer.clear();
        renderer.render(scene, camera);
      },
      audio: (context, out) =>
        createPortraitSound(context, out, () => Math.max(1 - uniforms.uGather.value, uniforms.uBurst.value)),
      dispose() {
        geometry.dispose();
        material.dispose();
        texture?.dispose();
      },
    };
    return episode;
  };
