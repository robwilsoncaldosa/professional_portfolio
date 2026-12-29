import { Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry } from 'three';

/** A field of unit pins: a front cap and four sides each. The back is never seen. */
export function pinGeometry(columns: number, rows: number) {
  const geometry = new InstancedBufferGeometry();
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const quad = (corners: number[][], n: number[]) => {
    const start = position.length / 3;
    corners.forEach((corner) => {
      position.push(...corner);
      normal.push(...n);
    });
    index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  const h = 0.5;
  quad([[-h, -h, 1], [h, -h, 1], [h, h, 1], [-h, h, 1]], [0, 0, 1]);
  quad([[h, -h, 0], [h, h, 0], [h, h, 1], [h, -h, 1]], [1, 0, 0]);
  quad([[-h, h, 0], [-h, -h, 0], [-h, -h, 1], [-h, h, 1]], [-1, 0, 0]);
  quad([[h, h, 0], [-h, h, 0], [-h, h, 1], [h, h, 1]], [0, 1, 0]);
  quad([[-h, -h, 0], [h, -h, 0], [h, -h, 1], [-h, -h, 1]], [0, -1, 0]);
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);

  const count = columns * rows;
  const cell = new Float32Array(count * 2);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    cell[i * 2] = i % columns;
    cell[i * 2 + 1] = Math.floor(i / columns);
    seed[i] = Math.random();
  }
  geometry.setAttribute('cell', new InstancedBufferAttribute(cell, 2));
  geometry.setAttribute('seed', new InstancedBufferAttribute(seed, 1));
  geometry.instanceCount = count;
  return geometry;
}

/** A CSS colour token exactly as the page shows it, so flat pins vanish into the paper. */
export function token(name: string) {
  const value = parseInt(getComputedStyle(document.documentElement).getPropertyValue(name).trim().slice(1), 16);
  const color = new Color();
  color.r = ((value >> 16) & 255) / 255;
  color.g = ((value >> 8) & 255) / 255;
  color.b = (value & 255) / 255;
  return color;
}

export const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
