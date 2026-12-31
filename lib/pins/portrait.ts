import { approach, createLoop, createStage, pause, prefersStill, token } from './gl';

// The portrait: tens of thousands of square pins, each as long and as light
// as that point of the photo (/pins/rob.webp, tone on the left half, height on
// the right, black where there is no pin). It opens the page: whole blocks of
// pins fly in from below, one after the other, and the draft they make sharpens
// from the face outwards. Down in the shirt the blocks never quite agree, until
// a pointer or a finger comes near, and as the page scrolls on they let go
// again. Seen from the front it is ink on paper; the colour is on the sides.

const VERTEX = /* glsl */ `
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 cell;
layout(location = 3) in vec4 form;   // tone, height, rough tone, rough height
layout(location = 4) in vec4 more;   // shade, seed, how loose its block is, distance from the face
layout(location = 5) in vec4 block;  // how far its block stands out, how flat its tone is
uniform vec2 uGrid;
uniform float uBlock;                // pins along one side of a block
uniform vec4 uView;                  // scale x, scale y, offset x, offset y
uniform vec2 uTilt;
uniform float uArrive;
uniform float uLeave;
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

  // The blocks arrive from the lower left to the upper right. Then a wave leaves the face and sharpens them.
  vec2 home = (floor(cell / uBlock) + 0.5) * uBlock / uGrid;
  float delay = (home.x * 0.4 + (1.0 - home.y) * 0.6) * 0.42 + block.x * 0.1;
  float rise = 1.0 - pow(1.0 - clamp((uArrive - delay) / 0.38, 0.0, 1.0), 4.0);
  float sharp = smoothstep(0.52 + more.w * 0.3, 0.74 + more.w * 0.3, uArrive);
  // From the hem of the shirt upwards they let go, and never higher than the collar.
  float gone = clamp((uLeave * 1.25 - (1.0 - home.y) * 1.5 - block.x * 0.4) / 0.5, 0.0, 1.0) * smoothstep(0.58, 0.72, home.y);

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
  float size = mix(1.05, 0.95, position.z);
  vec3 place = vec3(plane + position.xy * pitch * size, position.z * max(0.02, height) * 0.42);
  // A block in the air is whole, only smaller, and nearer to the eye.
  float away1 = 1.0 - rise;
  vec2 middle = (home * 2.0 - 1.0) * vec2(1.0, -1.0);
  float whole = min(1.0, rise * 1.6) * (1.0 - gone * gone);
  place.xy = middle + (place.xy - middle) * whole;
  place.z *= whole;
  place += vec3(-0.34 - block.x * 0.3, -0.62 + block.y * 0.2, 1.1 + block.x) * away1;
  place += vec3((block.x - 0.5) * 0.5, -0.55 * gone, 0.7) * gone;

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

/** One record per pin, and how far to the right they go, 0 to 1. Where the photo ends, at his shoulders, whole blocks are missing instead of a straight line. With `hem`, also at the bottom, for the words that follow there. It works in short turns, so that the page answers meanwhile. */
async function arrange(count: number, blocks: number, source: Awaited<ReturnType<typeof readSource>>, hem: boolean) {
  const data = new ArrayBuffer(count * count * BYTES);
  const cells = new Uint16Array(data);
  const bytes = new Uint8Array(data);
  let random = 7;
  const next = () => ((random = (random * 16807) % 2147483647) / 2147483647);
  let used = 0;
  let last = 0;
  let turn = performance.now();
  for (let row = 0; row < count; row++) {
    if (performance.now() - turn > 6) {
      await pause(0);
      turn = performance.now();
    }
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
      const edge = smooth(0.03, hem ? 0.4 : 0.27, 1 - bx - (by - 0.8) * 0.12) * smooth(0, 0.05, bx - 0.05) * (hem ? smooth(-0.03, 0.16, 1 - by) : 1);
      if (other > edge * 1.7) continue;
      let shade = 0;
      for (let i = 1; i <= 5; i++) shade = Math.max(shade, (source.height(x - 0.006 * i, y - 0.007 * i) - height - 0.02 * i) * 5);
      const roughTone = Math.round((source.tone(bx, by) + (wild - 0.5) * 0.2) * 4) / 4;
      const roughHeight = Math.max(source.height(bx, by), 0.2) + (wild - 0.5) * 0.4;
      const loose = smooth(0.56, 0.86, by + Math.abs(bx - 0.5) * 0.22 + (other - 0.5) * 0.12);
      const values = [source.tone(x, y), height, roughTone, roughHeight, shade, seed, loose, Math.hypot(x - FACE.x, y - FACE.y), wild, other > 0.72 ? 0.85 : 0];
      last = Math.max(last, column);
      cells[(used * BYTES) / 2] = column;
      cells[(used * BYTES) / 2 + 1] = row;
      values.forEach((value, i) => (bytes[used * BYTES + 4 + i] = Math.round(Math.min(1, Math.max(0, value)) * 255)));
      used++;
    }
  }
  return { data: data.slice(0, used * BYTES), right: (last + 1) / count };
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

  const now = { arrive: still ? 1 : 0, leave: 0, tiltX: 0, tiltY: 0, x: 0, y: 0, touch: 0, wave: 1 };
  const goal = { tiltX: 0, tiltY: 0, x: 0, y: 0, touch: 0 };
  const wave = { x: 0, y: 0 };
  const view = { scale: 1, x: 0, y: 0 };
  const REST = { x: -0.17, y: 0.05 };
  /** The rightmost pin on the photo. Blocks are missing there, and which ones depends on their number. */
  let right = 1;
  let pinsAcross = 0;
  let ready = false;
  let gone = false;
  let wasAbove = false;
  const frame = canvas.parentElement!;
  /** How much of its place lies behind the site's header. */
  const headroom = () => Math.max(0, parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header')) * 16 - (frame.getBoundingClientRect().top + window.scrollY));
  /** How far the page has scrolled past him, 0 to 1. */
  const passed = () => (still ? 0 : Math.min(1, Math.max(0, window.scrollY / (frame.offsetTop + frame.clientHeight))));

  const { wake, dispose } = createLoop(canvas, (dt) => {
    if (!ready) return true;
    const ease = (rate: number) => (still ? 1 : 1 - Math.exp(-dt * rate));
    now.arrive = Math.min(1, now.arrive + dt / 2.1);
    now.leave = passed();
    now.wave = Math.min(1, now.wave + dt / 1.4);
    now.tiltX = approach(now.tiltX, goal.tiltX, ease(4), 0.0004);
    now.tiltY = approach(now.tiltY, goal.tiltY, ease(4), 0.0004);
    now.x = approach(now.x, goal.x, ease(12), 0.001);
    now.y = approach(now.y, goal.y, ease(12), 0.001);
    now.touch = approach(now.touch, goal.touch, ease(6), 0.004);
    set('uArrive', now.arrive);
    set('uLeave', now.leave);
    // He turns to rest as he arrives, and looks up as the page moves on.
    const turn = still ? 0 : (1 - now.arrive) ** 3;
    set('uTilt', [REST.x + now.tiltX - turn * 0.5, REST.y + now.tiltY + turn * 0.2 - now.leave * 0.34]);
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
    // On a phone he stands above the words, in the middle. Otherwise beside them, at the right.
    const above = frame.clientWidth === document.documentElement.clientWidth;
    stage.resize(width, height, Math.min(window.devicePixelRatio, above && width < 500 ? 3 : 2));
    // The canvas is larger than his place, so that blocks may fly outside of it. The photo is square. It stands
    // on the bottom edge of the place, is never wider than it, and always leaves air above his hair, also when
    // the pins lean. Beside the words, his last pin ends at the right edge
    // of the place, a little further out than on the flat photo because it stands nearer to the eye.
    const place = { right: frame.getBoundingClientRect().right - canvas.getBoundingClientRect().left, width: frame.clientWidth, height: frame.clientHeight };
    const side = Math.min((place.height - headroom()) * 1.02, place.width);
    view.scale = side;
    view.x = above ? (width - side) / 2 + side * 0.012 : place.right - side * (0.5 + (right - 0.5) * 1.03);
    view.y = place.height - side * 0.985;
    set('uView', [side / width, side / height, ((view.x + side / 2) / width) * 2 - 1, 1 - ((view.y + side / 2) / height) * 2]);
    const across = Math.round(Math.min(310, Math.max(168, side / (above ? 1.85 : 2.45))));
    if (Math.abs(across - pinsAcross) > 12 || above !== wasAbove) {
      pinsAcross = across;
      wasAbove = above;
      void fill(across, above);
    }
    wake();
  };

  const fill = async (across: number, above: boolean) => {
    const block = Math.round(across / 24);
    const pins = await arrange(across, block, source, above);
    // Meanwhile the window may have changed again, or the page may be gone.
    if (gone || across !== pinsAcross || above !== wasAbove) return;
    right = pins.right;
    resize();
    set('uGrid', [across, across]);
    set('uBlock', block);
    stage.pins(pins.data, BYTES, [
      { at: 2, size: 2, type: 'u16', offset: 0 },
      { at: 3, size: 4, type: 'u8', offset: 4 },
      { at: 4, size: 4, type: 'u8', offset: 8 },
      { at: 5, size: 4, type: 'u8', offset: 12 },
    ]);
    ready = true;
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
  let finger = false;
  const onMove = (event: PointerEvent) => {
    // A finger only counts while it is on him and the page is not being scrolled with it.
    if (event.pointerType === 'touch' && !finger) return;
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
    if (event.pointerType === 'touch') {
      finger = true;
      onMove(event);
    }
    wake();
  };
  const onUp = (event: PointerEvent) => {
    if (event.pointerType !== 'touch' || !finger) return;
    finger = false;
    onLeave();
  };

  const sized = new ResizeObserver(resize);
  sized.observe(canvas);
  if (!still) {
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    document.documentElement.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('pointerdown', onDown);
  }
  return () => {
    gone = true;
    dispose();
    sized.disconnect();
    window.removeEventListener('scroll', wake);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    document.documentElement.removeEventListener('pointerleave', onLeave);
    canvas.removeEventListener('pointerdown', onDown);
    stage.dispose();
  };
}
