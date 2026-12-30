import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, SRGBColorSpace } from 'three';

/**
 * The two open pages of his book. The left one is printed. The right one has an
 * exercise on it, and the pencil draws the answer: how a key that was pressed
 * swings on its spring until it rests.
 */

/** Both pages together, in units. */
const ACROSS = 4.4, DOWN = 2.95;

/** How far a key still is from its place after `t` seconds. */
const settle = (t: number) => {
  const swing = Math.cos(t * 4);
  const calm = Math.exp(-t * 0.8);
  return swing * calm;
};

type Point = readonly [u: number, v: number];
const line = (...points: Point[]) => points;
const many = (count: number, at: (k: number) => Point) => Array.from({ length: count + 1 }, (_, i) => at(i / count));

/** Every stroke of the pencil in order. u runs over both pages, v from the top down. */
const ZERO = 0.665, LEFT = 0.6, SIZE = 0.17;
const STROKES: readonly (readonly Point[])[] = [
  // A key on its spring.
  line([0.815, 0.205], [0.828, 0.155], [0.902, 0.153], [0.916, 0.206], [0.814, 0.207]),
  many(40, (k) => [0.865 + Math.sin(k * Math.PI * 9) * 0.021, 0.209 + k * 0.105]),
  line([0.808, 0.317], [0.923, 0.315]),
  // Two axes with their names.
  line([LEFT, 0.435], [LEFT + 0.001, 0.885]),
  line([LEFT - 0.012, 0.46], [LEFT, 0.433], [LEFT + 0.013, 0.461]),
  line([0.572, ZERO + 0.001], [0.958, ZERO - 0.002]),
  line([0.942, ZERO - 0.02], [0.96, ZERO - 0.002], [0.943, ZERO + 0.018]),
  line([0.553, 0.44], [0.574, 0.478]),
  line([0.573, 0.439], [0.553, 0.479]),
  line([0.938, 0.7], [0.938, 0.742], [0.947, 0.746]),
  line([0.93, 0.714], [0.948, 0.713]),
  // How it swings, and comes to rest.
  many(150, (k) => [LEFT + k * 0.335, ZERO - settle(k * 4.6) * SIZE]),
  many(26, (k) => [0.902 + Math.cos(k * 6.6 - 2) * 0.03, ZERO + Math.sin(k * 6.6 - 2) * 0.034]),
];

const long = (a: Point, b: Point) => Math.hypot((a[0] - b[0]) * ACROSS, (a[1] - b[1]) * DOWN);
/** The way of the tip: on the paper and, between two strokes, above it. */
const way: { from: Point; to: Point; pen: boolean; start: number; end: number }[] = [];
let total = 0;
STROKES.forEach((stroke, i) => {
  const add = (from: Point, to: Point, pen: boolean) => {
    const start = total;
    total += long(from, to) * (pen ? 1 : 0.45) + (pen ? 0 : 0.05);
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

export function printPages(low: boolean) {
  const W = low ? 1024 : 1792, H = Math.round((W * DOWN) / ACROSS);
  const print = sheet(W, H), drawn = sheet(W, H);
  print.texture.colorSpace = SRGBColorSpace;
  drawn.texture.colorSpace = NoColorSpace;
  const { pen } = print;
  const x = (u: number) => u * W, y = (v: number) => v * H, px = H / 1000;
  const serif = 'Georgia, "Times New Roman", serif';
  const INK = '#22201d', BLUE = '#17507e', RED = '#b3261a';

  pen.fillStyle = '#efe5cf';
  pen.fillRect(0, 0, W, H);
  // The paper is darker where it goes down into the fold.
  const fold = pen.createLinearGradient(x(0.44), 0, x(0.56), 0);
  fold.addColorStop(0, 'rgba(90,60,30,0)');
  fold.addColorStop(0.5, 'rgba(60,38,18,0.62)');
  fold.addColorStop(1, 'rgba(90,60,30,0)');
  pen.fillStyle = fold;
  pen.fillRect(x(0.44), 0, x(0.12), H);

  const write = (text: string, u: number, v: number, size: number, colour = INK, style = '') => {
    pen.font = `${style} ${size * px}px ${serif}`;
    pen.fillStyle = colour;
    pen.fillText(text, x(u), y(v));
  };
  const mark = (u: number, v: number, wide: number, high: number) => {
    pen.fillStyle = 'rgba(255,214,40,0.72)';
    pen.fillRect(x(u), y(v), x(wide), y(high));
  };

  // Left: the page he reads.
  write('Springs', 0.045, 0.115, 92, BLUE, 'bold');
  pen.fillStyle = BLUE;
  pen.fillRect(x(0.045), y(0.145), x(0.4), 3 * px);
  mark(0.042, 0.232, 0.405, 0.041);
  mark(0.042, 0.275, 0.15, 0.041);
  [
    'A spring pulls back toward the place',
    'where it rests. The farther it is pulled,',
    'the harder it pulls.',
    'Damping takes a little out of each swing,',
    'until nothing moves.',
  ].forEach((text, i) => write(text, 0.045, 0.22 + i * 0.044 + (i > 2 ? 0.02 : 0), 33));
  write('F = \u2212 k x \u2212 c v', 0.115, 0.533, 58, RED, 'italic bold');
  const formula = pen.measureText('F = \u2212 k x \u2212 c v').width;
  pen.strokeStyle = 'rgba(179,38,26,0.55)';
  pen.lineWidth = 3 * px;
  pen.strokeRect(x(0.115) - 34 * px, y(0.462), formula + 68 * px, y(0.108));

  // A printed figure: the same weight on the same spring, pulled, on its way, at rest.
  pen.strokeStyle = INK;
  pen.lineWidth = 4 * px;
  pen.lineJoin = 'round';
  pen.beginPath();
  pen.moveTo(x(0.06), y(0.64));
  pen.lineTo(x(0.43), y(0.64));
  pen.stroke();
  for (let i = 0; i < 22; i++) {
    pen.beginPath();
    pen.moveTo(x(0.066 + i * 0.017), y(0.64));
    pen.lineTo(x(0.076 + i * 0.017), y(0.622));
    pen.stroke();
  }
  [[0.12, 0.2], [0.245, 0.11], [0.37, 0.15]].forEach(([u, deep], i) => {
    pen.beginPath();
    for (let k = 0; k <= 60; k++) pen.lineTo(x(u + Math.sin((k / 60) * Math.PI * 12) * 0.018), y(0.64 + (k / 60) * deep));
    pen.stroke();
    pen.fillStyle = i === 2 ? BLUE : '#c9b994';
    pen.fillRect(x(u - 0.03), y(0.64 + deep), x(0.06), y(0.068));
    pen.strokeRect(x(u - 0.03), y(0.64 + deep), x(0.06), y(0.068));
  });
  pen.setLineDash([9 * px, 9 * px]);
  pen.beginPath();
  pen.moveTo(x(0.06), y(0.824));
  pen.lineTo(x(0.43), y(0.824));
  pen.stroke();
  pen.setLineDash([]);
  write('214', 0.045, 0.965, 28);

  // Right: the exercise.
  write('Exercise 4', 0.555, 0.105, 58, BLUE, 'bold');
  ['A key is pressed and', 'let go. Draw how far', 'it is from its place.'].forEach((text, i) => write(text, 0.555, 0.17 + i * 0.046, 33));
  // Fine squares to draw on.
  pen.strokeStyle = 'rgba(40,110,150,0.24)';
  pen.lineWidth = 1.6 * px;
  pen.beginPath();
  const step = 0.0125;
  for (let u = 0.55; u <= 0.9626; u += step) { pen.moveTo(x(u), y(0.42)); pen.lineTo(x(u), y(0.42) + Math.round((y(0.48)) / x(step)) * x(step)); }
  for (let k = 0; y(0.42) + k * x(step) <= y(0.905); k++) { pen.moveTo(x(0.55), y(0.42) + k * x(step)); pen.lineTo(x(0.9625), y(0.42) + k * x(step)); }
  pen.stroke();
  write('215', 0.928, 0.965, 28);
  print.texture.needsUpdate = true;

  // The pencil's own sheet: red is graphite, green says when it was put there.
  const hand = drawn.pen;
  hand.fillStyle = '#000';
  hand.fillRect(0, 0, W, H);
  hand.lineCap = hand.lineJoin = 'round';
  const trace = (wide: number, colour: (done: number) => string) => {
    hand.lineWidth = wide * px;
    for (const { from, to, pen: down, end } of way) {
      if (!down) continue;
      hand.strokeStyle = colour(end / total);
      hand.beginPath();
      hand.moveTo(x(from[0]), y(from[1]));
      hand.lineTo(x(to[0]), y(to[1]));
      hand.stroke();
    }
  };
  trace(22, (done) => `rgb(0 ${Math.round(done * 250)} 0)`);
  hand.globalCompositeOperation = 'lighter';
  trace(7, () => 'rgb(255 0 0)');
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
