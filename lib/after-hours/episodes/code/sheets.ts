import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, SRGBColorSpace } from 'three';
import { fontOf } from './pages';

/**
 * The two open pages of the notebook: web development on the left, AI on the
 * right. The words are there already; the pencil draws a small neural network
 * next to them, every node joined to every node of the next layer.
 */

/** Both pages together, in units. */
const ACROSS = 4.4, DOWN = 2.95;

type Point = readonly [u: number, v: number];
const line = (...points: Point[]) => points;
const many = (count: number, at: (k: number) => Point) => Array.from({ length: count + 1 }, (_, i) => at(i / count));

/** A node, as tall as it is wide on the paper. */
const NODE = { u: 0.0155, v: (0.0155 * ACROSS) / DOWN } as const;
const column = (u: number, count: number, apart: number): readonly Point[] => Array.from({ length: count }, (_, i) => [u, 0.45 + (i - (count - 1) / 2) * apart] as const);
const LAYERS = [column(0.635, 3, 0.095), column(0.755, 4, 0.08), column(0.875, 2, 0.105)] as const;

/** A circle by hand: it starts somewhere at the top and goes a little past its own beginning. */
const node = ([u, v]: Point, i: number) => many(18, (k) => {
  const angle = k * 6.8 - 1.9 + i * 0.4, wide = 1 + Math.sin(k * 5 + i) * 0.05;
  return [u + Math.cos(angle) * NODE.u * wide, v + Math.sin(angle) * NODE.v * wide];
});
/** From the edge of one node to the edge of another. */
const join = (a: Point, b: Point) => {
  const du = b[0] - a[0], dv = ((b[1] - a[1]) * DOWN) / ACROSS, far = Math.hypot(du, dv), u = (du / far) * NODE.u * 1.15, v = (dv / far) * NODE.v * 1.15;
  return line([a[0] + u, a[1] + v], [b[0] - u, b[1] - v]);
};
const joined = (layer: readonly Point[], next: readonly Point[]) => {
  const lines: ReturnType<typeof join>[] = [];
  for (const a of layer)
    for (const b of next)
      lines.push(join(a, b));
  return lines;
};
const into = ([u, v]: Point) => [line([u, v], [u + 0.034, v - 0.001]), line([u + 0.025, v - 0.012], [u + 0.035, v - 0.001], [u + 0.024, v + 0.011])];

/** Every stroke of the pencil in order. u runs over both pages, v from the top down. */
const STROKES: readonly (readonly Point[])[] = [
  ...LAYERS[0].map(node),
  ...LAYERS[0].flatMap(([, v]) => into([0.578, v])),
  ...LAYERS[1].map(node),
  ...joined(LAYERS[0], LAYERS[1]),
  ...LAYERS[2].map(node),
  ...joined(LAYERS[1], LAYERS[2]),
  ...LAYERS[2].flatMap(([, v]) => into([0.897, v])),
];

const long = (a: Point, b: Point) => Math.hypot((a[0] - b[0]) * ACROSS, (a[1] - b[1]) * DOWN);
/** The way of the tip: on the paper and, between two strokes, above it. */
const way: { from: Point; to: Point; pen: boolean; start: number; end: number }[] = [];
let total = 0;
STROKES.forEach((stroke, i) => {
  const add = (from: Point, to: Point, pen: boolean) => {
    const start = total;
    total += long(from, to) * (pen ? 1 : 0.3) + (pen ? 0 : 0.05);
    way.push({ from, to, pen, start, end: total });
  };
  if (i) add(STROKES[i - 1][STROKES[i - 1].length - 1], stroke[0], false);
  for (let k = 1; k < stroke.length; k++) add(stroke[k - 1], stroke[k], true);
});

export const DRAWING = {
  /** Where the tip is when this much of the drawing is done, 0..1. */
  at(done: number) {
    const go = done * total;
    const step = way.find(({ end }) => end >= go) ?? way[way.length - 1];
    const k = Math.min(1, Math.max(0, (go - step.start) / (step.end - step.start || 1)));
    return {
      u: step.from[0] + (step.to[0] - step.from[0]) * k,
      v: step.from[1] + (step.to[1] - step.from[1]) * k,
      lifted: step.pen ? 0 : Math.sin(k * Math.PI) * 0.35,
    };
  },
};

const sheet = (wide: number, high: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = wide;
  canvas.height = high;
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  return { pen: canvas.getContext('2d')!, texture };
};

export async function printPages(low: boolean) {
  const hand = fontOf('--font-notes', '"Comic Sans MS", cursive');
  await document.fonts.load(`40px ${hand}`, 'AI').catch(() => []);
  const W = low ? 1024 : 1792, H = Math.round((W * DOWN) / ACROSS);
  const print = sheet(W, H), drawn = sheet(W, H);
  print.texture.colorSpace = SRGBColorSpace;
  drawn.texture.colorSpace = NoColorSpace;
  const { pen } = print;
  const x = (u: number) => u * W, y = (v: number) => v * H, px = H / 1000;
  const INK = '#1b2f63', RED = '#c22a1c', GREEN = '#17684a', YELLOW = 'rgba(255,214,40,0.72)', MINT = 'rgba(96,214,160,0.5)';
  /** The lines of the paper, and the words that stand on them. */
  const ROW = 0.0525, FIRST = 0.153;
  const row = (n: number) => FIRST + n * ROW;

  pen.fillStyle = '#f1e9d6';
  pen.fillRect(0, 0, W, H);
  pen.fillStyle = 'rgba(52,110,170,0.26)';
  for (let n = 0; row(n) < 0.97; n++) pen.fillRect(0, y(row(n) + 0.009), W, 1.8 * px);
  pen.fillStyle = 'rgba(214,60,60,0.45)';
  for (const u of [0.052, 0.55]) pen.fillRect(x(u), 0, 2 * px, H);
  // The paper is darker where it goes down into the fold.
  const fold = pen.createLinearGradient(x(0.44), 0, x(0.56), 0);
  fold.addColorStop(0, 'rgba(90,60,30,0)');
  fold.addColorStop(0.5, 'rgba(60,38,18,0.62)');
  fold.addColorStop(1, 'rgba(90,60,30,0)');
  pen.fillStyle = fold;
  pen.fillRect(x(0.44), 0, x(0.12), H);

  const write = (text: string, u: number, v: number, size = 47, colour = INK) => {
    pen.font = `${size * px}px ${hand}`;
    pen.fillStyle = colour;
    pen.fillText(text, x(u), y(v));
    return pen.measureText(text).width / W;
  };
  /** Over the words, as wide as they are, with a marker that was not held quite straight. */
  const mark = (text: string, u: number, v: number, colour: string, size = 47) => {
    pen.font = `${size * px}px ${hand}`;
    const wide = pen.measureText(text).width;
    pen.fillStyle = colour;
    pen.beginPath();
    pen.moveTo(x(u) - 8 * px, y(v) - 31 * px);
    pen.lineTo(x(u) + wide + 10 * px, y(v) - 35 * px);
    pen.lineTo(x(u) + wide + 6 * px, y(v) + 9 * px);
    pen.lineTo(x(u) - 10 * px, y(v) + 12 * px);
    pen.fill();
    write(text, u, v, size);
  };
  const stroke = (points: readonly Point[], colour = INK, wide = 4) => {
    pen.strokeStyle = colour;
    pen.lineWidth = wide * px;
    pen.lineCap = pen.lineJoin = 'round';
    pen.beginPath();
    points.forEach(([u, v]) => pen.lineTo(x(u), y(v)));
    pen.stroke();
  };
  /** A box by hand: no corner is quite where it should be. */
  const box = (u: number, v: number, wide: number, high: number, colour = INK) =>
    stroke([[u, v + 0.002], [u + wide, v - 0.002], [u + wide - 0.001, v + high], [u + 0.001, v + high + 0.003], [u, v]], colour);
  const arrow = (from: Point, to: Point, colour = INK) => {
    const back = Math.sign(to[0] - from[0]) * 0.009;
    stroke([from, to], colour, 3.6);
    stroke([[to[0] - back, to[1] - 0.012], to, [to[0] - back, to[1] + 0.012]], colour, 3.6);
  };

  // Left: how a page gets to you, what it is made of, and what makes it good.
  const L = 0.066;
  write('Web development', L, 0.108, 88);
  stroke([[L, 0.128], [0.2, 0.125], [0.362, 0.129]], RED, 5);
  ([['Browser', 0.066, 0.1], ['Server', 0.206, 0.086], ['Database', 0.332, 0.114]] as const).forEach(([name, u, wide]) => {
    box(u, 0.186, wide, 0.07);
    pen.textAlign = 'center';
    write(name, u + wide / 2, 0.235, 41);
    pen.textAlign = 'left';
  });
  for (const [a, b] of [[0.17, 0.202], [0.296, 0.328]]) {
    arrow([a, 0.208], [b, 0.207], GREEN);
    arrow([b, 0.236], [a, 0.237], RED);
  }
  ([['HTML', 'what it is'], ['CSS', 'how it looks'], ['JS', 'what it does']] as const).forEach(([name, does], i) => {
    write(name, L, row(4 + i), 50, RED);
    write(does, L + 0.085, row(4 + i));
  });
  // A page as a drawing, and the two lines that lay it out.
  box(0.306, 0.318, 0.138, 0.19);
  stroke([[0.306, 0.362], [0.443, 0.36]]);
  stroke([[0.346, 0.363], [0.347, 0.507]]);
  for (const [u, v, wide] of [[0.316, 0.341, 0.05], [0.36, 0.397, 0.07], [0.36, 0.424, 0.058], [0.36, 0.451, 0.066], [0.314, 0.397, 0.02], [0.314, 0.424, 0.022]]) stroke([[u, v], [u + wide, v - 0.001]], INK, 3);
  write('.page {', L, row(8) + 0.006, 44, GREEN);
  write('display: grid;', L + 0.025, row(9), 44, GREEN);
  write('gap: 1rem;', L + 0.025, row(10), 44, GREEN);
  write('}', L, row(11) - 0.008, 44, GREEN);
  mark('Fast = small images, less JS', L, row(12), YELLOW);
  write('Works with only a keyboard?', L, row(13));
  write('Test it on a real phone!', L, row(14));
  stroke([[L, row(14) + 0.014], [0.16, row(14) + 0.011], [0.293, row(14) + 0.015]], RED, 5);

  // Right: what a model does, how to ask it, and what is left to do after it.
  const R = 0.564;
  write('AI', R, 0.108, 88);
  stroke([[R, 0.128], [0.6, 0.125], [0.622, 0.129]], RED, 5);
  write('guesses the next word,', 0.655, 0.082, 43);
  write('one token at a time', 0.655, 0.082 + ROW, 43);
  write('neural network', R, row(2) - 0.004, 43, GREEN);
  write('in', 0.584, row(9) - 0.018, 42, RED);
  write('out', 0.888, row(9) - 0.018, 42, RED);
  mark('Prompt = goal + context', R, row(10), YELLOW);
  write('+ one good example', R + 0.105, row(11));
  mark('Agent:', R, row(12), MINT);
  write('think, use a tool,', R + 0.095, row(12));
  write('look, and go again', R + 0.095, row(13));
  write('Always check the answer!', R, row(14));
  stroke([[R, row(14) + 0.014], [0.68, row(14) + 0.011], [0.806, row(14) + 0.015]], RED, 5);
  print.texture.needsUpdate = true;

  // The pencil's own sheet: red is graphite, green says when it was put there.
  const lead = drawn.pen;
  lead.fillStyle = '#000';
  lead.fillRect(0, 0, W, H);
  lead.lineCap = lead.lineJoin = 'round';
  const trace = (wide: number, colour: (done: number) => string) => {
    lead.lineWidth = wide * px;
    for (const { from, to, pen: down, end } of way) {
      if (!down) continue;
      lead.strokeStyle = colour(end / total);
      lead.beginPath();
      lead.moveTo(x(from[0]), y(from[1]));
      lead.lineTo(x(to[0]), y(to[1]));
      lead.stroke();
    }
  };
  trace(16, (done) => `rgb(0 ${Math.round(done * 250)} 0)`);
  lead.globalCompositeOperation = 'lighter';
  trace(5.5, () => 'rgb(255 0 0)');
  drawn.texture.needsUpdate = true;

  return {
    print: print.texture,
    drawn: drawn.texture,
    dispose() {
      print.texture.dispose();
      drawn.texture.dispose();
    },
  };
}
export type Sheets = Awaited<ReturnType<typeof printPages>>;
