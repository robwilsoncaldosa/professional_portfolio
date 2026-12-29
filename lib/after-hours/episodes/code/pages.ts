import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RedFormat } from 'three';
import { LEGEND } from './light.glsl';
import type { Key } from './plan';

/** Everything that is printed: the legends on the keys and the code on the monitor. */

/** Characters across the monitor, and how many stay free on the left: the longest line stands in the middle. */
const COLUMNS = 44;
const MARGIN = 6;

/** Real lines from this folder: the city is typing itself. */
const SNIPPETS = {
  press: `// one key goes down
const { x, z } = keys[key];
speed[key] -= force;
held[key] = 0.09;
glow[key] = 1;
wave(x, z, force * 0.04);`,
  spring: `// every key hangs on a spring
const pull = (goal - y[i]) * K;
const drag = speed[i] * D;
speed[i] += (pull - drag) * h;
y[i] += speed[i] * h;`,
  scooter: `// my ride, on my keys
const turn = time * 0.72;
bike.x = Math.cos(turn) * 2.1;
bike.z = Math.sin(turn) * 2.1;
bike.lean = 0.24;
bike.light = 9;`,
  boat: `// water, made of keys
const long = x * 0.9 + t * 1.5;
const short = z * 1.2 - t;
return 0.4 * Math.sin(long)
  + 0.2 * Math.sin(short);`,
  warrior: `// a hero, up on the reef
const beat = time % 3.6;
const hit = beat > 2.4;
sword.turn = hit ? -0.5 : 1.9;
if (hit && !was) wave(1.6);`,
} as const;
export type Snippet = keyof typeof SNIPPETS;

/** What has to be typed, in order. Editors indent by themselves. */
export const strokesOf = (name: Snippet) => {
  const strokes: { character: string; column: number; row: number }[] = [];
  SNIPPETS[name].split('\n').forEach((line, row, all) => {
    const indent = line.length - line.trimStart().length;
    for (let column = indent; column < line.length; column++) strokes.push({ character: line[column], column: column + MARGIN + 1, row: row + 2 });
    const next = all[row + 1];
    if (next !== undefined) strokes.push({ character: '\n', column: MARGIN + next.length - next.trimStart().length, row: row + 3 });
  });
  return strokes;
};
export type Stroke = ReturnType<typeof strokesOf>[number];

const TOKENS = /(\/\/.*$)|\b(const|return|if)\b|([-+*%=?:<>!&|]+)/g;

const fontOf = (name: string, fallback: string) => {
  const page = document.querySelector('.after-hours') ?? document.body;
  return getComputedStyle(page).getPropertyValue(name).trim() || fallback;
};

const sheet = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, width, height);
  const texture = new CanvasTexture(canvas);
  texture.format = RedFormat;
  texture.colorSpace = NoColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  return { canvas, pen, texture };
};

/** One cell per legend, white on black. Returns which cell a key needs. */
export async function printLegends(keys: readonly Key[]) {
  const font = fontOf('--font-show', 'Helvetica, Arial, sans-serif');
  await document.fonts.load(`600 100px ${font}`, 'AQ1').catch(() => []);
  const legends = [...new Set(keys.map(({ legend }) => legend))].filter((legend) => legend && legend !== ':');
  const size = 192;
  const { pen, texture } = sheet(LEGEND.columns * size, LEGEND.rows * size);
  pen.fillStyle = pen.strokeStyle = '#fff';
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  pen.lineWidth = size * 0.075;
  pen.lineCap = pen.lineJoin = 'round';
  legends.forEach((legend, index) => {
    const x = ((index % LEGEND.columns) + 0.5) * size, y = (Math.floor(index / LEGEND.columns) + 0.5) * size;
    const quarter = ['Right', 'Down', 'Left', 'Up'].indexOf(legend);
    if (quarter >= 0) {
      pen.save();
      pen.translate(x, y);
      pen.rotate((quarter * Math.PI) / 2);
      pen.beginPath();
      pen.moveTo(-size * 0.24, 0);
      pen.lineTo(size * 0.24, 0);
      pen.moveTo(size * 0.05, -size * 0.19);
      pen.lineTo(size * 0.24, 0);
      pen.lineTo(size * 0.05, size * 0.19);
      pen.stroke();
      pen.restore();
      return;
    }
    const word = legend.length > 1;
    pen.font = `600 ${size * (word ? 0.32 : 0.74)}px ${font}`;
    const box = pen.measureText(legend);
    // Capitals and digits share a line; signs sit in the middle of the key.
    const signs = /[^A-Z0-9]/i.test(legend);
    const drop = signs ? (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2 : size * (word ? 0.115 : 0.265);
    pen.fillText(legend, x, y + drop, size * 0.94);
  });
  texture.needsUpdate = true;
  return { texture, cellOf: (legend: string) => legends.indexOf(legend) };
}

/** The monitor's page. */
export async function createPages(aspect: number) {
  const font = fontOf('--font-code', 'ui-monospace, Menlo, monospace');
  await Promise.all([500, 600, 800].map((weight) => document.fonts.load(`${weight} 40px ${font}`, 'const').catch(() => [])));
  const rows = Math.round(COLUMNS / (aspect * 1.78));
  const width = 1564, height = Math.round(width / aspect);
  const cell = width / COLUMNS, line = height / rows;
  const names = Object.keys(SNIPPETS) as Snippet[];
  const sheets = names.map(() => sheet(width, height));
  const guest = sheet(width, Math.round(line));
  guest.pen.font = `500 100px ${font}`;
  const size = Math.min((cell / guest.pen.measureText('0').width) * 100, line * 0.8);

  const write = ({ pen }: typeof guest, text: string, column: number, y: number, weight: number, ink: number) => {
    pen.font = `${weight} ${size}px ${font}`;
    pen.fillStyle = `rgb(${ink * 255} 0 0)`;
    pen.textBaseline = 'middle';
    pen.textAlign = 'center';
    Array.from(text, (character, i) => pen.fillText(character, (column + i + 0.5) * cell, y));
  };
  names.forEach((name, index) =>
    SNIPPETS[name].split('\n').forEach((text, row) => {
      const weights = Array.from(text, () => [600, 0.97]);
      for (const match of text.matchAll(TOKENS)) weights.fill(match[1] ? [500, 0.7] : match[2] ? [800, 1] : [600, 0.84], match.index, match.index + match[0].length);
      Array.from(text, (character, i) => write(sheets[index], character, MARGIN + i, (row + 2.5) * line, weights[i][0], weights[i][1]));
    })
  );

  return {
    pages: Object.fromEntries(names.map((name, index) => [name, sheets[index].texture])) as Record<Snippet, CanvasTexture>,
    guest: guest.texture,
    columns: COLUMNS,
    rows,
    /** What somebody types on their own keyboard, on the last line. */
    greet(text: string) {
      guest.pen.fillStyle = '#000';
      guest.pen.fillRect(0, 0, guest.canvas.width, guest.canvas.height);
      if (text) {
        write(guest, 'you:', MARGIN, line / 2, 500, 0.5);
        write(guest, text.slice(-(COLUMNS - 2 * MARGIN - 5)), MARGIN + 5, line / 2, 800, 1);
      }
      guest.texture.needsUpdate = true;
    },
    dispose() {
      sheets.forEach(({ texture }) => texture.dispose());
      guest.texture.dispose();
    },
  };
}
export type Pages = Awaited<ReturnType<typeof createPages>>;
