import { CODE, DOTS, GAMEPAD, SCOOTER, PLUS, PULL_UP, blendGlyphs, glyph, glyphContours, type Contour, type Glyph } from '@/lib/symbol-morph';

/**
 * The title film: the work day ends, and the two dots of the clock turn into
 * everything that comes after it. It is a pure function of the time, so it
 * runs at whatever rate the screen has and any frame can be drawn on its own.
 *
 * Nothing swaps. Every shape grows out of the one before it, gathers speed
 * into the hit and settles after it. The cues are the hits, in milliseconds,
 * and show-sting.mp3 was written to the same list. Where the music stutters or
 * drops, the picture tears for a moment, like a screen that cannot take it.
 */
export const CUE = {
  flip: 2000,
  sweep: 3000,
  dots: 3500,
  blink: 4000,
  code: 4500,
  keys: [5000, 5250, 5500],
  play: 6000,
  buttons: [6500, 7000],
  ride: 7500,
  away: 8500,
  lift: 9000,
  pulls: [9500, 10500],
  roll: 11500,
  locks: [12500, 12750, 13000, 13500],
  squeeze: 14000,
  wink: 14750,
  after: 15000,
  hours: 15500,
  mark: [16000, 16090],
  /** From here on the first scene shows through, so it has to be running. */
  open: 16950,
  end: 18000,
} as const;

/** The drops of the music, how hard they are, and the moments it stutters. */
const DROPS: [at: number, force: number][] = [
  [CUE.flip, 0.8], [CUE.sweep, 0.4], [CUE.code, 0.8], [CUE.play, 0.8], [CUE.ride, 0.9], [CUE.lift, 1], [CUE.pulls[1], 0.6],
  [CUE.roll, 0.5], [CUE.locks[3], 0.8], [CUE.after, 1], [CUE.hours, 0.9], [CUE.mark[0], 1],
];
const STUTTERS: [from: number, to: number][] = [[4250, 4460], [5750, 5970], [8750, 8970], [13750, 13990]];

const INK = '#090909';
const WHITE = '#f4f1ec';
const RED = '#ff1f3d';
const PAPER = '#f1ebe4';
/** What the picture stands on at the moment. */
let standing: typeof INK | typeof PAPER | typeof RED = INK;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Rest to rest, without a corner anywhere. */
const glide = (t: number, from: number, to: number) => {
  const x = clamp((t - from) / (to - from));
  return x * x * x * (x * (x * 6 - 15) + 10);
};
/** Gathers speed into the hit and settles after it. The speed is the same on both sides of the hit. */
const through = (t: number, hit: number, before: number, after: number) => {
  const reached = before / (before + after);
  if (t < hit) return reached * clamp((t - hit + before) / before) ** 3;
  return reached + (1 - reached) * (1 - (1 - clamp((t - hit) / after)) ** 3);
};
/** A push that swells and dies away: 0 at the hit, 1 at the peak. */
const pulse = (t: number, at: number, peak = 70) => {
  const x = (t - at) / peak;
  return x <= 0 ? 0 : x * Math.exp(1 - x);
};
/** Arrives a little too far and swings in. */
const spring = (t: number, at: number, length = 420) => {
  const x = (t - at) / length;
  return x <= 0 ? 0 : 1 - Math.exp(-5.2 * x) * Math.cos(9 * x);
};
/** How open an eye is during a blink. */
const lid = (t: number, at: number) => 1 - Math.exp(-(((t - at) / 62) ** 2));

const EYES = glyph([DOTS.outers[0].map(([x, y]) => [y, x]), DOTS.outers[1].map(([x, y]) => [y, x])]);
const EYE = { spread: 0.45 * 0.62, size: 0.24 * 0.62 };
/** Where the two lights sit in the dark before the title. */
const LAMP = { spread: 0.17, size: 0.06 };

const ICONS = [CODE, GAMEPAD, SCOOTER, PULL_UP];
const POOL = [PLUS, CODE, DOTS, PULL_UP, GAMEPAD, EYES, SCOOTER];
/** Each reel turns at almost the same speed and comes to rest exactly on its lock. */
const SPIN = { from: 11150, ramp: 500, brake: 520, item: 250 };
const REELS = CUE.locks.map((lock, i) => {
  const cruise = lock - SPIN.from - SPIN.ramp / 2 - SPIN.brake / 2;
  const count = Math.round(cruise / SPIN.item);
  const strip = Array.from({ length: count + 1 }, (_, n) => (n === count ? ICONS[i] : n === 0 ? null : POOL[(n * 3 + i * 2) % POOL.length]));
  // Never the same picture twice in a row.
  for (let n = count - 1; n > 0; n--) if (strip[n] === strip[n + 1]) strip[n] = POOL[(POOL.indexOf(strip[n]!) + 2) % POOL.length];
  const at = (t: number) => {
    if (t >= lock) return count;
    const speed = count / cruise;
    const x = clamp((t - SPIN.from) / SPIN.ramp);
    const started = SPIN.ramp * (x * x * x - (x * x * x * x) / 2) + Math.max(0, t - SPIN.from - SPIN.ramp);
    const left = lock - t;
    return speed * started - (left < SPIN.brake ? (speed * (SPIN.brake - left) ** 2) / (2 * SPIN.brake) : 0);
  };
  return { lock, strip, at };
});

export interface Film {
  ctx: CanvasRenderingContext2D;
  /** CSS pixels. */
  width: number;
  height: number;
  /** The show's typeface, as the browser knows it. */
  family: string;
  /** What the clock says before and after it moves on, four digits each. */
  time: [from: string, to: string];
}

/** A sheet of paper under one lamp. Painted once per size, because it fills the screen. */
let sheet: HTMLCanvasElement | null = null;
function paper(width: number, height: number) {
  if (sheet?.width === width && sheet.height === height) return sheet;
  sheet = document.createElement('canvas');
  Object.assign(sheet, { width, height });
  const ctx = sheet.getContext('2d')!;
  const light = ctx.createRadialGradient(width / 2, height / 2, height * 0.16, width / 2, height / 2, Math.hypot(width, height) * 0.56);
  light.addColorStop(0, PAPER);
  light.addColorStop(0.45, '#dcd8d0');
  light.addColorStop(1, '#7f807d');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);
  return sheet;
}

const widths = new Map<string, number>();

/** How hard the picture is hit right now, 0..1. */
const jolt = (t: number) => DROPS.reduce((most, [at, force]) => Math.max(most, force * pulse(t, at, 45)), 0);
/** How torn it is. */
const tornAt = (t: number) => {
  const dropped = DROPS.reduce((most, [at, force]) => (t < at || t > at + 260 ? most : Math.max(most, force * (1 - (t - at) / 260) ** 1.5)), 0);
  return STUTTERS.reduce((most, [from, to]) => (t < from || t > to ? most : Math.max(most, 0.35 + (0.4 * (t - from)) / (to - from))), dropped);
};
const random = (n: number) => Math.abs(Math.sin(n * 127.1 + 311.7) * 43758.5453) % 1;

let copy: HTMLCanvasElement | null = null;
/** Strips of the picture slip sideways, and its shapes leave a red shadow behind. */
function tear(ctx: CanvasRenderingContext2D, amount: number, t: number) {
  const { width, height } = ctx.canvas;
  copy ??= document.createElement('canvas');
  if (copy.width !== width || copy.height !== height) Object.assign(copy, { width, height });
  const second = copy.getContext('2d')!;
  second.globalCompositeOperation = 'copy';
  second.drawImage(ctx.canvas, 0, 0);
  // Red on red would not be seen, and neither would it in the light of the last hit.
  const shadow = standing !== RED && (t < CUE.after || t > CUE.after + 240);
  if (shadow) {
    if (standing === PAPER) {
      // Everything but the shapes becomes pure white, which leaves the paper as it is.
      second.globalCompositeOperation = 'color-dodge';
      second.fillStyle = '#b3b3b3';
      second.fillRect(0, 0, width, height);
    }
    second.globalCompositeOperation = standing === PAPER ? 'screen' : 'multiply';
    second.fillStyle = RED;
    second.fillRect(0, 0, width, height);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  // A new tear every 50 ms, and none of them lasts longer.
  const step = Math.floor(t / 50) * 13;
  const strips = Array.from({ length: 8 }, (_, i) => {
    const y = Math.floor(random(step + i) * height);
    const tall = Math.ceil((0.015 + 0.1 * random(step + i + 40) ** 2) * height);
    return { y, tall: Math.min(tall, height - y), off: Math.round((random(step + i + 80) - 0.5) * 0.2 * amount * width) };
  });
  for (const { y, tall, off } of strips) if (tall > 0) ctx.drawImage(ctx.canvas, 0, y, width, tall, off, y, width, tall);
  if (!shadow) return;
  ctx.globalCompositeOperation = standing === PAPER ? 'multiply' : 'lighten';
  const ghost = Math.round(0.014 * amount * width);
  ctx.drawImage(copy, ghost, 0);
  for (const { y, tall, off } of strips) if (tall > 0) ctx.drawImage(copy, 0, y, width, tall, -off, y, width, tall);
  ctx.globalCompositeOperation = 'source-over';
}

let grid: { ratio: number; tile: HTMLCanvasElement } | null = null;
/** The screen it all runs on has pixels of its own. */
function pixels(ctx: CanvasRenderingContext2D, ratio: number) {
  if (grid?.ratio !== ratio) {
    const size = Math.max(3, Math.round(4 * ratio));
    const line = Math.max(1, Math.round(ratio));
    const tile = document.createElement('canvas');
    Object.assign(tile, { width: size, height: size });
    const paint = tile.getContext('2d')!;
    paint.fillStyle = 'rgb(0 0 0 / 0.13)';
    paint.fillRect(0, 0, size, line);
    paint.fillRect(0, line, line, size - line);
    grid = { ratio, tile };
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  // Only on what is there: the hole at the end stays a hole.
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = ctx.createPattern(grid.tile, 'repeat')!;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.globalCompositeOperation = 'source-over';
}

export function drawFilm(film: Film, t: number) {
  const { ctx, width, height } = film;
  // Someone who has seen the film gets a canvas without a size.
  if (!width || !height) return;
  drawPicture(film, t);
  const amount = t < CUE.open ? tornAt(t) : 0;
  if (amount > 0.04) tear(ctx, amount, t);
  pixels(ctx, ctx.canvas.width / width);
}

function drawPicture({ ctx, width, height, family, time }: Film, t: number) {
  // Half a screen height is 1, less on narrow screens so that everything fits.
  const u = Math.min(height / 2, width / 1.7);
  const halfWidth = width / 2 / u;
  const halfHeight = height / 2 / u;
  const tallScreen = width < height;

  const ground = (on: typeof standing) => {
    standing = on;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    if (on === PAPER) ctx.drawImage(paper(ctx.canvas.width, ctx.canvas.height), 0, 0);
    else {
      ctx.fillStyle = on;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
    ctx.setTransform(ctx.canvas.width / width, 0, 0, ctx.canvas.height / height, 0, 0);
    ctx.translate(width / 2, height / 2);
    ctx.scale(u, u);
    const push = jolt(t);
    ctx.translate(Math.sin(t / 17) * 0.02 * push, Math.cos(t / 21) * 0.02 * push);
    ctx.scale(1 + 0.03 * push, 1 + 0.03 * push);
    ctx.fillStyle = ctx.strokeStyle = on === INK ? WHITE : INK;
  };
  const shape = (contours: Contour[]) => {
    ctx.beginPath();
    for (const contour of contours) {
      contour.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
    }
    ctx.fill();
  };
  const dot = (x: number, y: number, r: number, squash = 1, stretch = 1) => {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.0005, r * stretch), Math.max(0.0005, r * squash), 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const face = (size: number, tracking = -4.5) => {
    ctx.font = `900 expanded ${size * 100}px ${family}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${size * tracking}px`;
  };
  const measure = (text: string, size: number, tracking?: number) => {
    const key = `${text}|${family}|${tracking}`;
    let wide = widths.get(key);
    if (wide === undefined) {
      ctx.save();
      face(1, tracking);
      wide = ctx.measureText(text).width / 100;
      ctx.restore();
      // Until the typeface has arrived the answer is about another one.
      if (document.fonts.check(`900 100px ${family}`)) widths.set(key, wide);
    }
    return wide * size;
  };
  const type = (text: string, x: number, y: number, size: number, align: CanvasTextAlign, tracking?: number) => {
    // Text is set at a real pixel size: tiny type scaled up would be hinted badly.
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 / 100, 1 / 100);
    face(size, tracking);
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  const held = (scale: number, run: () => void, turn = 0, x = 0, y = 0) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.scale(scale, scale);
    run();
    ctx.restore();
  };
  const morph = (from: Glyph, to: Glyph, amount: number) => shape(amount >= 1 ? glyphContours(to) : amount <= 0 ? glyphContours(from) : blendGlyphs(from, to, amount));

  // ── The clock, on wheels ──
  const fit = Math.min(1, (width / u) * 0.41);
  const SIZE = 0.55;
  const LINE = 0.52;
  /** One wheel of the clock, turned `amount` of the way from one digit to the next. */
  const wheel = (from: string, to: string, amount: number, x: number) => {
    if (amount < 1) type(from, x, 0.2 - amount * LINE, SIZE, 'left', 0);
    if (amount > 0) type(to, x, 0.2 + (1 - amount) * LINE, SIZE, 'left', 0);
  };
  const clock = (colon: number) => {
    const turn = (from: number) => glide(t, from, CUE.flip) + 0.035 * pulse(t, CUE.flip, 60) * Math.cos((t - CUE.flip) / 70);
    const wide = (a: string, b: string, k: number) => mix(measure(a, SIZE, 0), measure(b, SIZE, 0), clamp(k));
    // Only the wheels that show something new turn, the last one first.
    const [from, to] = time;
    const turned = [1650, 1560, 1470, 1380].map((start, i) => (from[i] === to[i] ? 0 : turn(start)));
    const across = turned.map((k, i) => wide(from[i], to[i], k));
    ctx.save();
    ctx.beginPath();
    // The window the wheels are seen through.
    ctx.rect(-3, -0.225, 6, 0.45);
    ctx.clip();
    const left = -0.115 - across[1];
    [left - across[0], left, 0.115, 0.115 + across[2]].forEach((x, i) => wheel(from[i], to[i], turned[i], x));
    ctx.restore();
    ctx.globalAlpha = colon;
    dot(0, -0.11, 0.05);
    dot(0, 0.11, 0.05);
    ctx.globalAlpha = 1;
  };

  if (t < CUE.dots) {
    const lit = t >= CUE.flip;
    ground(lit ? PAPER : INK);
    const near = fit * (1 + 0.07 * glide(t, -600, CUE.sweep) + 0.05 * pulse(t, CUE.flip, 80));
    if (t < CUE.sweep - 350) {
      // The dots breathe once a second, as on a real clock.
      held(near, () => clock(lit ? 1 : 0.16 + 0.84 * (0.5 + 0.5 * Math.cos((t / 500) * Math.PI * 2)) ** 0.7));
      return;
    }
    // A bar runs over the digits and takes them along. The dots stay.
    const reach = halfWidth + 0.4;
    const edge = mix(-reach, reach, through(t, CUE.sweep, 350, 330));
    const speed = (mix(-reach, reach, through(t + 8, CUE.sweep, 350, 330)) - edge) / 8;
    ctx.save();
    ctx.beginPath();
    ctx.rect(edge, -1, reach * 2 + 1, 2);
    ctx.clip();
    held(near, () => clock(0));
    ctx.restore();
    const trail = 0.05 + speed * 62;
    ctx.fillRect(edge - trail, -0.29 * near, trail, 0.58 * near);
    // Meanwhile they turn on their side and become a pair of eyes.
    const turned = glide(t, CUE.sweep - 60, CUE.dots + 160);
    const spread = mix(0.11 * near, EYE.spread, turned);
    const size = mix(0.05 * near, EYE.size, turned);
    const eyes = () => {
      dot(0, -spread, size);
      dot(0, spread, size);
    };
    held(1, eyes, (Math.PI / 2) * turned);
    // While the bar passes behind them, they are light on dark.
    ctx.save();
    ctx.beginPath();
    ctx.rect(edge - trail, -0.29 * near, trail, 0.58 * near);
    ctx.clip();
    ctx.fillStyle = '#efe9e2';
    held(1, eyes, (Math.PI / 2) * turned);
    ctx.restore();
    return;
  }

  // ── Eyes, then code ──
  if (t < CUE.play) {
    ground(t < CUE.code ? PAPER : INK);
    if (t < CUE.code - 330) {
      const turned = glide(t, CUE.sweep - 60, CUE.dots + 160);
      const spread = mix(0.11 * fit * 1.07, EYE.spread, turned);
      const size = mix(0.05 * fit * 1.07, EYE.size, turned) * (1 + 0.06 * pulse(t, CUE.dots, 90));
      const look = 0.07 * (glide(t, 3680, 3900) - glide(t, 4060, 4230));
      const open = lid(t, CUE.blink);
      held(1, () => {
        for (const side of [-1, 1]) {
          const [x, y] = [Math.sin((Math.PI / 2) * turned) * spread * side, Math.cos((Math.PI / 2) * turned) * spread * side];
          dot(x, y, size, Math.max(0.06, open), 1 + 0.12 * (1 - open));
        }
      }, 0, look, 0);
      return;
    }
    const typed = CUE.keys.reduce((sum, at) => sum + glide(t, at - 40, at + 170), 0) / CUE.keys.length;
    const press = CUE.keys.reduce((sum, at) => sum + pulse(t, at, 55), 0);
    const leaving = through(t, CUE.play, 320, 380);
    held(0.62 * (1 + 0.05 * pulse(t, CUE.code, 90) - 0.018 * press + 0.03 * glide(t, CUE.code, CUE.play)), () => {
      if (leaving > 0) morph(CODE, GAMEPAD, leaving);
      else morph(EYES, CODE, through(t, CUE.code, 330, 460));
    });
    // What was typed, one key at a time, and wiped away again.
    const gone = glide(t, CUE.play - 380, CUE.play - 20);
    if (typed > gone) ctx.fillRect(mix(-0.42, 0.42, gone), 0.64, 0.84 * (typed - gone), 0.06);
    return;
  }

  // ── Play ──
  if (t < CUE.ride) {
    ground(PAPER);
    const [first, second] = CUE.buttons;
    const tilt = 0.13 * (glide(t, first - 170, first + 120) - 2 * glide(t, second - 230, second + 120) + glide(t, second + 160, second + 460));
    const swell = 1 + 0.05 * pulse(t, CUE.play, 90) - 0.03 * (pulse(t, first, 70) + pulse(t, second, 70));
    // Each press sends a ring out.
    CUE.buttons.forEach((at) => {
      const grown = 1 - (1 - clamp((t - at) / 780)) ** 3;
      if (t < at || grown >= 1) return;
      ctx.lineWidth = 0.09 * (1 - grown);
      ctx.beginPath();
      ctx.arc(0, 0, mix(0.55, Math.hypot(halfWidth, halfHeight) * 0.9, grown), 0, Math.PI * 2);
      ctx.stroke();
    });
    held(mix(0.64, 0.68, glide(t, CUE.play, CUE.ride)) * swell, () => {
      const leaving = through(t, CUE.ride, 320, 380);
      if (leaving > 0) morph(GAMEPAD, SCOOTER, leaving);
      else morph(CODE, GAMEPAD, through(t, CUE.play, 320, 380));
      ctx.fillStyle = RED;
      const lamp = (at: number) => glide(t, at - 40, at + 70) * (1 - glide(t, at + 240, at + 420));
      dot(0.42, -0.16, 0.098 * lamp(first));
      dot(0.62, 0.04, 0.098 * lamp(second));
    }, tilt);
    return;
  }

  // ── Ride ──
  const barAt = -0.47;
  if (t < CUE.lift) {
    ground(RED);
    const x = clamp((t - CUE.ride + 60) / 900);
    const away = clamp((t - CUE.away) / (CUE.lift - CUE.away));
    // Distance covered: rolls off gently, cruises, then opens up.
    const road = 5.4 * (0.9 * (x ** 3 - x ** 4 / 2) + Math.max(0, t - CUE.ride + 60 - 900) / 1000) + 2.6 * away ** 3;
    const pace = 0.25 + 0.75 * x + 1.6 * away ** 2;
    const span = halfWidth + 1.4;
    const wrap = (value: number, length: number) => ((value % length) + length) % length;
    const shown = glide(t, CUE.ride - 40, CUE.ride + 420);
    for (let i = 0; i < 7; i++) {
      const dash = 0.3 + 0.24 * pace;
      ctx.fillRect(wrap(i * ((span * 2) / 7) - road, span * 2) - span, 0.64, dash * shown, 0.045);
    }
    for (let i = 0; i < 6; i++) {
      const long = (0.3 + 0.8 * pace) * shown;
      ctx.globalAlpha = 0.75 * shown;
      ctx.fillRect(wrap(i * 1.37 - road * (1.5 + (i % 3) * 0.35), span * 2 + 1.6) - span - 0.8, -0.72 + ((i * 0.37) % 1) * 1.05, long, 0.014);
    }
    ctx.globalAlpha = 1;
    // One of the lines stays. It is the bar.
    const bar = glide(t, CUE.away + 130, CUE.lift);
    if (bar > 0) ctx.fillRect(mix(halfWidth, -halfWidth - 0.1, bar), barAt - 0.05, halfWidth * 2 + 0.2, mix(0.012, 0.1, bar));
    const pulling = away ** 2;
    held(0.68 * (1 + 0.04 * pulse(t, CUE.ride, 90)), () => morph(GAMEPAD, SCOOTER, through(t, CUE.ride, 320, 380)),
      -0.05 * pulse(t, CUE.ride + 60, 170) - 0.2 * glide(t, CUE.away - 40, CUE.away + 360),
      -0.1 * glide(t, CUE.away - 360, CUE.away - 20) * (1 - away) + (halfWidth + 1.1) * pulling * away,
      0.105 + 0.007 * Math.sin(t / 21) * x);
    return;
  }

  // ── Lift ──
  const cell = (i: number) => (tallScreen ? { x: i % 2 ? 0.44 : -0.44, y: i > 1 ? 0.44 : -0.44 } : { x: (i - 1.5) * 0.76, y: 0 });
  const iconSize = tallScreen ? 0.36 : 0.32;
  /** The man on the bar; `zoom` takes him from the whole screen into the last window of the reels. */
  const hang = () => {
    const [first, second] = CUE.pulls;
    const up = through(t, first, 330, 170) * (1 - 0.86 * glide(t, first + 190, second - 390)) + 0.96 * through(t, second, 390, 200) * (1 - 0.55 * glide(t, second + 420, second + 900));
    // The bar gives when he arrives, and once more with every pull.
    const give = 0.05 * pulse(t, CUE.lift, 80) + 0.014 * (pulse(t, first, 80) + pulse(t, second, 80));
    ctx.fillRect(-halfWidth * 4, barAt - 0.05 + give, halfWidth * 8, 0.1);
    man(ctx, Math.min(1.1, up), give, dot);
  };
  const zoom = glide(t, 10950, 11600);
  if (t < SPIN.from) {
    ground(PAPER);
    const home = cell(3);
    held(mix(1, iconSize * 1.15, zoom), hang, 0, home.x * zoom, home.y * zoom);
    return;
  }

  // ── The reels ──
  if (t < CUE.squeeze + 500) {
    const last = CUE.locks[3];
    const lit = t < CUE.roll || t >= last;
    const close = clamp((t - CUE.squeeze) / 500);
    if (t < CUE.squeeze) ground(lit ? PAPER : INK);
    else {
      // The light narrows to two lamps, and the pictures go out with it.
      ground(INK);
      const narrow = 1 - (1 - glide(t, CUE.squeeze - 60, CUE.squeeze + 500)) ** 1.6;
      const wide = Math.hypot(halfWidth, halfHeight) + 0.3;
      ctx.beginPath();
      for (const side of [-1, 1]) {
        const x = side * LAMP.spread * Math.min(1, narrow * 1.4);
        const r = Math.exp(mix(Math.log(wide), Math.log(LAMP.size), narrow));
        ctx.moveTo(x + r, 0);
        ctx.arc(x, 0, r, 0, Math.PI * 2);
      }
      ctx.save();
      ctx.clip();
      ground(PAPER);
    }
    const shrink = 1 - 0.9 * close ** 2;
    REELS.forEach((reel, i) => {
      const { x, y } = cell(i);
      const at = reel.at(t);
      const speed = Math.min(1, (reel.at(t + 8) - at) / 8 * SPIN.item);
      const n = Math.floor(at);
      const way = i % 2 ? -1 : 1;
      const hit = t - reel.lock;
      ctx.save();
      ctx.scale(shrink, shrink);
      // Before the first turn the last window still is the whole picture.
      const room = i === 3 ? 1 - glide(t, SPIN.from, CUE.roll + 60) : 0;
      ctx.beginPath();
      ctx.rect(x - 0.36 - room * 4, y - 0.42 - room * 4, 0.72 + room * 8, 0.84 + room * 8);
      ctx.clip();
      const draw = () => {
        for (const step of [n, n + 1]) {
          const icon = reel.strip[step];
          const off = way * (at - step) * 0.92;
          if (step === 0 && i === 3) held(mix(1, iconSize * 1.15, zoom), hang, 0, x * mix(zoom, 1, zoom), y * zoom + off);
          else if (icon) {
            ctx.save();
            // Speed pulls the picture long.
            ctx.translate(x, y + off);
            ctx.scale(iconSize * (1 - 0.06 * speed) * (1 + 0.08 * pulse(t, reel.lock, 70)), iconSize * (1 + 0.16 * speed) * (1 + 0.08 * pulse(t, reel.lock, 70)));
            shape(glyphContours(icon));
            ctx.restore();
          }
        }
      };
      draw();
      // The window lights up on its lock, and the light runs out of it downwards.
      const light = hit < 0 || i === 3 || t >= last ? 0 : 1 - glide(hit, 60, 470);
      if (light > 0) {
        ctx.beginPath();
        ctx.rect(x - 0.36, y + 0.42 - 0.84 * light, 0.72, 0.84 * light);
        ctx.clip();
        ctx.fillStyle = i === 2 ? RED : WHITE;
        ctx.fillRect(x - 0.36, y - 0.42, 0.72, 0.84);
        ctx.fillStyle = INK;
        draw();
      }
      ctx.restore();
    });
    if (t >= CUE.squeeze) ctx.restore();
    return;
  }

  // ── The title ──
  const size = 0.56 * Math.min(1, ((width / u) * 0.86) / measure('HOURS', 0.56));
  if (t < CUE.after - 130) {
    // Silence. Something looks at you, and blinks.
    ground(INK);
    const open = lid(t, CUE.wink);
    dot(-LAMP.spread, 0, LAMP.size, Math.max(0.05, open), 1 + 0.2 * (1 - open));
    dot(LAMP.spread, 0, LAMP.size, Math.max(0.05, open), 1 + 0.2 * (1 - open));
    return;
  }
  ground(INK);
  const left = -measure('HOURS', size) / 2;
  const part = glide(t, CUE.open, CUE.open + 620);
  /** A word in three slabs that slide shut like a shutter, and open again at the end. */
  const word = (text: string, y: number, at: number, lead: number) => {
    const shut = through(t, at, lead, 620);
    if (shut <= 0) return;
    const wide = halfWidth + 1.2;
    for (let i = 0; i < 3; i++) {
      const top = y - size * 0.78 + (size * 0.86 * i) / 3;
      const way = [1, -1, 1][i];
      const off = way * wide * ([1.1, 1.35, 1.6][i] * (1 - shut) - 1.25 * part ** 2);
      ctx.save();
      ctx.beginPath();
      ctx.rect(-8, top, 16, (size * 0.86) / 3 + 0.002);
      ctx.clip();
      type(text, left + off, y, size, 'left');
      // The rail each slab came in on.
      const rail = 2.2 * (1 - shut) ** 0.8;
      if (rail > 0.004) ctx.fillRect(way > 0 ? left + off - rail - 0.06 : left + off + measure(text, size) + 0.06, top + size * 0.09, rail, size * 0.11);
      ctx.restore();
    }
  };
  const push = 1 + 0.045 * glide(t, CUE.after - 400, CUE.end + 1200);
  held(push, () => {
    // The two lamps are pulled into the first line.
    const pulled = clamp((t - CUE.after + 130) / 130);
    if (pulled < 1) for (const side of [-1, 1]) dot(side * mix(LAMP.spread, 0.5, pulled ** 3), 0, LAMP.size, 1 - 0.55 * pulled, 1 + 9 * pulled ** 3);
    word('AFTER', -size * 0.06, CUE.after, 130);
    word('HOURS', size * 0.78, CUE.hours, 220);
  });
  // The light of the hit.
  const flash = t >= CUE.after ? 0.85 * (1 - glide(t, CUE.after - 60, CUE.after + 300)) : 0;
  if (flash > 0) {
    ctx.globalAlpha = flash;
    ctx.fillRect(-halfWidth - 0.1, -halfHeight - 0.1, halfWidth * 2 + 0.2, halfHeight * 2 + 0.2);
    ctx.globalAlpha = 1;
  }
  // Register marks, as on a printer's sheet, drawn in from the corners.
  const inset = 0.12 + 0.7 * (1 - through(t, CUE.after, 60, 900));
  ctx.globalAlpha = glide(t, CUE.after, CUE.after + 300) * (1 - part);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const [cx, cy] = [sx * (halfWidth - inset), sy * (halfHeight - inset)];
      ctx.fillRect(cx - 0.035, cy - 0.004, 0.07, 0.008);
      ctx.fillRect(cx - 0.004, cy - 0.035, 0.008, 0.07);
    }
  }
  ctx.globalAlpha = 1;

  // The dots of the clock are back. At the end they open, and the show is behind them.
  const x = (left + measure('AFTER', size) + size * 0.2) * push;
  const [top, bottom] = [-size * 0.56 * push, -size * 0.17 * push];
  const home = glide(t, CUE.open - 30, CUE.open + 520);
  const iris = clamp((t - CUE.open - 330) / (CUE.end - CUE.open - 330));
  const middle = (top + bottom) / 2;
  const turn = (Math.PI / 2) * home;
  const apart = mix((bottom - top) / 2, 0.3, home);
  const radius = mix(size * 0.105, 0.13, home);
  const [cx, cy] = [mix(x, 0, home), mix(middle, 0, home)];
  const eyes = CUE.mark.map((at, i) => {
    const side = i ? 1 : -1;
    return { x: cx - Math.sin(turn) * apart * side, y: cy + Math.cos(turn) * apart * side, r: radius * spring(t, at) };
  });
  ctx.fillStyle = RED;
  eyes.forEach((eye) => dot(eye.x, eye.y, eye.r));
  if (iris > 0) {
    // The hole starts inside the dot and outgrows it.
    const wide = Math.hypot(halfWidth, halfHeight) + 0.6;
    const grown = Math.exp(mix(Math.log(0.02), Math.log(wide), iris * iris * (3 - 2 * iris)));
    eyes.forEach((eye) => dot(eye.x, eye.y, Math.max(eye.r, grown * 1.12)));
    ctx.globalCompositeOperation = 'destination-out';
    eyes.forEach((eye) => dot(eye.x, eye.y, grown));
    ctx.globalCompositeOperation = 'source-over';
  }
}

/** A man on the bar. `up` is 0 hanging and 1 with his chin over it. */
function man(ctx: CanvasRenderingContext2D, up: number, drop: number, dot: (x: number, y: number, r: number) => void) {
  const bar = -0.47 + drop;
  const shoulder = mix(0.02, -0.4, up) + drop;
  const reach = shoulder - bar;
  const line = (points: [number, number][], thick: number) => {
    ctx.lineWidth = thick;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  for (const side of [-1, 1]) {
    // Two bones of equal length between the hand and the shoulder.
    const hand: [number, number] = [side * 0.32, bar];
    const joint: [number, number] = [side * 0.17, shoulder + 0.03];
    const dx = joint[0] - hand[0];
    const dy = joint[1] - hand[1];
    const span = Math.hypot(dx, dy) || 0.001;
    const bone = 0.265;
    const out = Math.sqrt(Math.max(0, bone * bone - (span * span) / 4));
    const elbow: [number, number] = [(hand[0] + joint[0]) / 2 + (side * out * Math.abs(dy)) / span, (hand[1] + joint[1]) / 2 + out * 0.55 * Math.min(1, reach < 0 ? 1 : 1 - reach)];
    line([hand, elbow, joint], 0.095);
    dot(hand[0], hand[1], 0.07);
    line([[side * 0.075, shoulder + 0.46], [side * mix(0.09, 0.12, up), shoulder + 0.76], [side * mix(0.09, 0.05, up), shoulder + mix(1.06, 0.98, up)]], 0.125);
  }
  dot(0, shoulder - 0.17, 0.115);
  ctx.beginPath();
  ctx.moveTo(-0.235, shoulder - 0.02);
  ctx.quadraticCurveTo(0, shoulder - 0.07, 0.235, shoulder - 0.02);
  ctx.lineTo(0.15, shoulder + 0.5);
  ctx.lineTo(-0.15, shoulder + 0.5);
  ctx.closePath();
  ctx.fill();
}
