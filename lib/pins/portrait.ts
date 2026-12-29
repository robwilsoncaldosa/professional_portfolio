import { approach, createLoop, createStage, prefersStill, token } from './gl';

// The portrait: tens of thousands of square pins, each as long and as light
// as that point of the photo (/pins/rob.webp, tone on the left half, height on
// the right, black where there is no pin). It arrives as a rough draft in big
// blocks and sharpens from the face outwards. Down in the shirt the blocks
// never quite agree, until the pointer comes near. Seen from the front it is
// ink on paper; the colour is on the sides of the pins.

const VERTEX = /* glsl */ `
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 cell;
layout(location = 3) in vec4 form;   // tone, height, rough tone, rough height
layout(location = 4) in vec4 more;   // shade, seed, how loose its block is, distance from the face
layout(location = 5) in vec4 block;  // how far its block stands out, how flat its tone is
uniform vec2 uGrid;
uniform vec4 uView;                  // scale x, scale y, offset x, offset y
uniform vec2 uTilt;
uniform float uArrive;
uniform vec3 uTouch;                 // x, y, strength
uniform vec3 uWave;                  // x, y, how far it has travelled
uniform vec3 uInk;
uniform vec3 uPale;
uniform vec3 uSide;
uniform vec3 uGlow;
flat out vec3 vColor;

void main() {
  vec2 plane = ((cell + 0.5) / uGrid * 2.0 - 1.0) * vec2(1.0, -1.0);
  float pitch = 2.0 / uGrid.x;
  float seed = more.y;

  // Two waves leave the face: the first raises the draft, the second sharpens it.
  float delay = more.w * 0.42 + seed * 0.1;
  float rise = smoothstep(delay, delay + 0.26, uArrive * 1.5);
  float sharp = smoothstep(delay + 0.42, delay + 0.8, uArrive * 1.5);
  rise = 1.0 - pow(1.0 - rise, 3.0);

  // The visitor's hand settles the loose blocks around it.
  float away = distance(plane, uTouch.xy);
  float calm = 1.0 - smoothstep(0.2, 0.62, away);
  float loose = more.z * (1.0 - calm * uTouch.z);
  float tone = mix(form.z, mix(form.x, form.z, loose * block.y), sharp);
  float height = mix(form.w, form.y + loose * (block.x - 0.5) * 0.62, sharp);

  float touch = exp(-away * away * 42.0) * uTouch.z;
  float ring = exp(-pow((distance(plane, uWave.xy) - uWave.z * 2.3) / 0.085, 2.0)) * max(0.0, 1.0 - uWave.z);
  height += touch * (0.2 + 0.16 * seed) + ring * 0.24;

  // Slightly wider at the foot, so that no light falls between two pins seen from straight above.
  float size = rise * mix(1.05, 0.95, position.z);
  vec3 place = vec3(plane + position.xy * pitch * size, position.z * max(0.02, height) * 0.42 * rise);

  vec2 s = sin(uTilt), c = cos(uTilt);
  vec3 facing = normal;
  place = vec3(place.x * c.x + place.z * s.x, place.y, place.z * c.x - place.x * s.x);
  place = vec3(place.x, place.y * c.y + place.z * s.y, place.z * c.y - place.y * s.y);
  vec2 seen = place.xy * 5.0 / (5.0 - place.z);
  gl_Position = vec4(seen * uView.xy + uView.zw, -place.z * 0.4, 1.0);

  tone *= 1.0 - more.x * 0.55 * sharp;
  vec3 color = mix(uInk, uPale, smoothstep(0.02, 0.9, tone));
  color = mix(color, vec3(1.0), smoothstep(0.84, 1.0, tone) * 0.85);
  color = mix(color, uGlow, clamp(touch * 0.85 + ring * 0.8, 0.0, 1.0) * (0.35 + 0.65 * tone));
  if (facing.z < 0.5) color = mix(color, mix(uInk, uSide, 0.45 + 0.55 * tone) * (facing.x + facing.y > 0.5 ? 0.8 : 1.0), 0.92);
  vColor = color;
}
`;

const FRAGMENT = /* glsl */ `
flat in vec3 vColor;
out vec4 color;
void main() { color = vec4(vColor, 1.0); }
`;

const SOURCE = '/pins/rob.webp';
/** The middle of his face on the photo, 0 to 1 from the top left. */
const FACE = { x: 0.455, y: 0.33 };
const BYTES = 16;

/** The photo's two halves as plain numbers, 0 to 1. */
async function readSource() {
  const image = new Image();
  image.src = SOURCE;
  await image.decode();
  const side = image.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = side * 2;
  canvas.height = side;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, side * 2, side);
  const at = (half: 0 | 1) => (x: number, y: number) => {
    const px = Math.min(side - 1, Math.max(0, x * side - 0.5));
    const py = Math.min(side - 1, Math.max(0, y * side - 0.5));
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const x1 = Math.min(side - 1, x0 + 1);
    const y1 = Math.min(side - 1, y0 + 1);
    const get = (cx: number, cy: number) => data[(cy * side * 2 + cx + half * side) * 4] / 255;
    const top = get(x0, y0) + (get(x1, y0) - get(x0, y0)) * (px - x0);
    const low = get(x0, y1) + (get(x1, y1) - get(x0, y1)) * (px - x0);
    return top + (low - top) * (py - y0);
  };
  return { tone: at(0), height: at(1) };
}

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** The same random number for the same place, 0 to 1. */
const scatter = (x: number, y: number) => Math.abs(Math.sin(x * 91.7 + y * 57.3) * 43758.5) % 1;

/** One record per pin. Where the photo ends, at his shoulders, whole blocks are missing instead of a straight line. */
function arrange(count: number, blocks: number, source: Awaited<ReturnType<typeof readSource>>) {
  const data = new ArrayBuffer(count * count * BYTES);
  const cells = new Uint16Array(data);
  const bytes = new Uint8Array(data);
  let random = 7;
  const next = () => ((random = (random * 16807) % 2147483647) / 2147483647);
  let used = 0;
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      const seed = next();
      const x = (column + 0.5) / count;
      const y = (row + 0.5) / count;
      const height = source.height(x, y);
      if (height < 0.05) continue;
      const bx = ((Math.floor(column / blocks) + 0.5) * blocks) / count;
      const by = ((Math.floor(row / blocks) + 0.5) * blocks) / count;
      const wild = scatter(bx, by);
      const other = scatter(by + 3.1, bx);
      const edge = smooth(0.03, 0.27, 1 - bx - (by - 0.8) * 0.12) * smooth(0, 0.05, bx - 0.05);
      if (other > edge * 1.7) continue;
      let shade = 0;
      for (let i = 1; i <= 5; i++) shade = Math.max(shade, (source.height(x - 0.006 * i, y - 0.007 * i) - height - 0.02 * i) * 5);
      const roughTone = Math.round((source.tone(bx, by) + (wild - 0.5) * 0.2) * 4) / 4;
      const roughHeight = Math.max(source.height(bx, by), 0.2) + (wild - 0.5) * 0.4;
      const loose = smooth(0.56, 0.86, by + Math.abs(bx - 0.5) * 0.22 + (other - 0.5) * 0.12);
      const values = [source.tone(x, y), height, roughTone, roughHeight, shade, seed, loose, Math.hypot(x - FACE.x, y - FACE.y), wild, other > 0.72 ? 0.85 : 0];
      cells[(used * BYTES) / 2] = column;
      cells[(used * BYTES) / 2 + 1] = row;
      values.forEach((value, i) => (bytes[used * BYTES + 4 + i] = Math.round(Math.min(1, Math.max(0, value)) * 255)));
      used++;
    }
  }
  return data.slice(0, used * BYTES);
}

/** Draws the portrait into `canvas` and returns its clean-up. */
export async function mountPortrait(canvas: HTMLCanvasElement): Promise<() => void> {
  const still = prefersStill();
  const [stage, source] = await Promise.all([createStage(canvas, VERTEX, FRAGMENT), readSource()]);
  const { set } = stage;
  set('uInk', token('--ink'));
  set('uSide', token('--accent'));
  set('uPale', token('--paper'));
  set('uGlow', token('--glow'));

  const now = { arrive: still ? 1 : 0, tiltX: 0, tiltY: 0, x: 0, y: 0, touch: 0, wave: 1 };
  const goal = { tiltX: 0, tiltY: 0, x: 0, y: 0, touch: 0 };
  const wave = { x: 0, y: 0 };
  const view = { scale: 1, x: 0, y: 0 };
  const REST = { x: -0.17, y: 0.05 };
  let pinsAcross = 0;
  /** How much of the canvas lies behind the site's header. */
  const headroom = () => Math.max(0, parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header')) * 16 - (canvas.getBoundingClientRect().top + window.scrollY));

  const { wake, dispose } = createLoop(canvas, (dt) => {
    const ease = (rate: number) => (still ? 1 : 1 - Math.exp(-dt * rate));
    now.arrive = Math.min(1, now.arrive + dt / 2.6);
    now.wave = Math.min(1, now.wave + dt / 1.4);
    now.tiltX = approach(now.tiltX, goal.tiltX, ease(4), 0.0004);
    now.tiltY = approach(now.tiltY, goal.tiltY, ease(4), 0.0004);
    now.x = approach(now.x, goal.x, ease(12), 0.001);
    now.y = approach(now.y, goal.y, ease(12), 0.001);
    now.touch = approach(now.touch, goal.touch, ease(6), 0.004);
    set('uArrive', now.arrive);
    set('uTilt', [REST.x + now.tiltX, REST.y + now.tiltY]);
    set('uTouch', [now.x, now.y, now.touch]);
    set('uWave', [wave.x, wave.y, now.wave]);
    stage.draw();
    return (
      now.arrive === 1 && now.wave === 1 && now.tiltX === goal.tiltX && now.tiltY === goal.tiltY && now.x === goal.x && now.y === goal.y && now.touch === goal.touch
    );
  });

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    stage.resize(width, height, Math.min(window.devicePixelRatio, 2));
    // The photo is square. It stands on the bottom edge, is never wider than its place, and always
    // leaves air above his hair, also when the pins lean.
    const side = Math.min((height - headroom()) * 1.02, width * 1.1);
    view.scale = side;
    view.x = width - side * 0.985 + Math.max(0, (width - side) * 0.35);
    view.y = height - side * 0.985;
    set('uView', [side / width, side / height, ((view.x + side / 2) / width) * 2 - 1, 1 - ((view.y + side / 2) / height) * 2]);
    const across = Math.round(Math.min(310, Math.max(150, side / 2.45)));
    if (Math.abs(across - pinsAcross) > 12) {
      pinsAcross = across;
      set('uGrid', [across, across]);
      stage.pins(arrange(across, Math.round(across / 24), source), BYTES, [
        { at: 2, size: 2, type: 'u16', offset: 0 },
        { at: 3, size: 4, type: 'u8', offset: 4 },
        { at: 4, size: 4, type: 'u8', offset: 8 },
        { at: 5, size: 4, type: 'u8', offset: 12 },
      ]);
    }
    wake();
  };

  /** From the pointer to the photo's own space, -1 to 1. */
  const locate = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left - view.x) / view.scale) * 2 - 1,
      y: 1 - ((event.clientY - rect.top - view.y) / view.scale) * 2,
      inside: event.clientY < rect.bottom,
    };
  };
  const onMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    const { x, y, inside } = locate(event);
    if (!inside) return onLeave();
    if (!goal.touch && !now.touch) Object.assign(now, { x, y });
    goal.x = x;
    goal.y = y;
    goal.touch = Math.abs(x) < 1.2 && Math.abs(y) < 1.2 ? 1 : 0;
    goal.tiltX = ((event.clientX / window.innerWidth) * 2 - 1) * 0.13;
    goal.tiltY = ((event.clientY / window.innerHeight) * 2 - 1) * 0.08;
    wake();
  };
  const onLeave = () => {
    goal.touch = 0;
    goal.tiltX = 0;
    goal.tiltY = 0;
    wake();
  };
  const onDown = (event: PointerEvent) => {
    const { x, y } = locate(event);
    if (Math.abs(x) > 1 || Math.abs(y) > 1) return;
    Object.assign(wave, { x, y });
    now.wave = 0;
    wake();
  };

  const sized = new ResizeObserver(resize);
  sized.observe(canvas);
  if (!still) {
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('pointerdown', onDown);
  }
  return () => {
    dispose();
    sized.disconnect();
    window.removeEventListener('pointermove', onMove);
    document.documentElement.removeEventListener('pointerleave', onLeave);
    canvas.removeEventListener('pointerdown', onDown);
    stage.dispose();
  };
}
