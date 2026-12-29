import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoColorSpace,
  Scene,
  Texture,
  type ColorSpace,
  type Material,
  type WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import type { Shot, SoundName } from '../../sampler';
import type { EpisodeContext, Frame } from '../../types';

/** One of the three games. Each draws itself in its own way; `play.ts` decides which one is on. */
export interface Chapter {
  resize(width: number, height: number): void;
  /** `at` is 0..1 inside this chapter, a little under and over while it arrives and leaves. */
  update(frame: Frame, at: number): void;
  /** Same rule as an episode: display-encoded colours. */
  render(target: WebGLRenderTarget | null): void;
  press(frame: Frame): void;
  /** Has the shaders built beside the page, so arriving does not stop the scroll. */
  compile(): Promise<unknown>;
  readout(): Record<'a' | 'b', string>;
  dispose(): void;
}

export interface ChapterContext extends EpisodeContext {
  /** Plays a recording, or does nothing while the sound is off. */
  cue: (name: SoundName, shot?: Shot) => void;
}

/** A calm, dark corner for the words, as if a cloud stood there. */
export const CLOUD = /* glsl */ `
vec3 cloud(vec3 color, float alpha, vec2 s, float tall, float strength) {
  float shade = tall > 0.5
    ? 1.0 - smoothstep(0.34, 0.56, s.y)
    : (1.0 - smoothstep(0.22, 0.66, s.x + max(s.y - 0.36, 0.0) * 0.9)) * (1.0 - smoothstep(0.40, 0.80, s.y));
  color = mix(color, color * vec3(0.20, 0.27, 0.40) + vec3(0.005, 0.015, 0.035) * alpha, shade * strength);
  return color * (1.0 - 0.28 * smoothstep(0.78, 1.0, s.y));
}
`;

const FILES = '/after-hours/play/';

async function file(name: string) {
  const response = await fetch(FILES + name);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response;
}

export const readJson = async <T>(name: string) => (await (await file(name)).json()) as T;

/** Row 0 is the top of the picture: image bitmaps are never flipped. */
export async function readImage(name: string, premultiply = false) {
  const blob = await (await file(name)).blob();
  return createImageBitmap(blob, { premultiplyAlpha: premultiply ? 'premultiply' : 'none', colorSpaceConversion: 'none' });
}

export async function readTexture(name: string, { premultiply = false, colorSpace = NoColorSpace }: { premultiply?: boolean; colorSpace?: ColorSpace } = {}) {
  const texture = new Texture(await readImage(name, premultiply));
  texture.colorSpace = colorSpace;
  texture.flipY = false;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

interface PackedMesh {
  name: string;
  n: number;
  tris: number;
  c: [number, number, number];
  s: [number, number, number];
  pos: number;
  nor: number;
  col?: number;
  uv?: number;
  uo?: [number, number];
  us?: [number, number];
  idx: number;
}

/**
 * Models taken from the games themselves, quantised and zipped. Every component is
 * stored as one run of differences, so undoing it is a running sum.
 */
export async function readModels(name: string) {
  const zipped = (await file(name)).body;
  if (!zipped) throw new Error(`${name}: empty`);
  const data = await new Response(zipped.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const headLength = new DataView(data).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, headLength))) as { meshes: PackedMesh[] };
  const start = 4 + headLength;

  const sum = <T extends Int16Array | Int8Array | Uint8Array | Uint16Array>(source: T, count: number, parts: number, write: (value: number, index: number, part: number) => void) => {
    const last = source.slice(0, 1) as T; // wraps around like the numbers did when they were packed
    for (let part = 0; part < parts; part++) {
      last[0] = 0;
      for (let i = 0; i < count; i++) {
        last[0] += source[part * count + i];
        write(last[0], i, part);
      }
    }
  };

  return new Map(head.meshes.map((mesh) => {
    const { n } = mesh;
    const geometry = new BufferGeometry();
    const position = new Float32Array(n * 3);
    sum(new Int16Array(data, start + mesh.pos, n * 3), n, 3, (v, i, k) => { position[i * 3 + k] = mesh.c[k] + (v / 32767) * mesh.s[k]; });
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    const normal = new Int8Array(n * 4);
    sum(new Int8Array(data, start + mesh.nor, n * 3), n, 3, (v, i, k) => { normal[i * 4 + k] = v; });
    geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
    if (mesh.col !== undefined) {
      const color = new Uint8Array(n * 4);
      sum(new Uint8Array(data, start + mesh.col, n * 4), n, 4, (v, i, k) => { color[i * 4 + k] = v; });
      geometry.setAttribute('color', new BufferAttribute(color, 4, true));
    }
    if (mesh.uv !== undefined && mesh.uo && mesh.us) {
      const { uo, us } = mesh;
      const uv = new Float32Array(n * 2);
      sum(new Uint16Array(data, start + mesh.uv, n * 2), n, 2, (v, i, k) => { uv[i * 2 + k] = uo[k] + (v / 65535) * us[k]; });
      geometry.setAttribute('uv', new BufferAttribute(uv, 2));
    }
    const index = new Uint16Array(mesh.tris * 3);
    sum(new Uint16Array(data, start + mesh.idx, index.length), index.length, 1, (v, i) => { index[i] = v; });
    geometry.setIndex(new BufferAttribute(index, 1));
    return [mesh.name, geometry] as const;
  }));
}

export function compileAll(renderer: WebGLRenderer, materials: Material[]) {
  const scene = new Scene();
  const point = new BufferGeometry();
  point.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
  materials.forEach((material) => scene.add(new Mesh(point, material)));
  return renderer.compileAsync(scene, new Camera()).then(() => point.dispose());
}

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Small seeded generator, so a scene is laid out the same way every time. */
export function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
