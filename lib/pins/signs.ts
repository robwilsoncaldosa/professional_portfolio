import { LOGO_SHEET, type ExperienceConfig } from '@/config/experience-data.config';
import { approach, createStage, prefersStill, token } from './gl';
import { WORD, signOf } from './sign';

// The wall behind the work history. Flat, its pins cannot be told from the
// page. As a company scrolls into view, the pins under its sign rise from left
// to right and take its colours, and because the visitor's eye stays in the
// middle of the window, the letters show their sides as they pass by.
// One hidden stage draws all the signs, each of them only while it moves.
// Everything is measured in CSS pixels from the canvas's top left corner.

const COMMON = /* glsl */ `
uniform sampler2D tSign;
uniform vec4 uBox;                   // where the sign stands: left, top, width, height
vec4 signAt(vec2 point) {
  vec2 q = (point - uBox.xy) / uBox.zw;
  vec2 inside = step(vec2(0.0), q) * step(q, vec2(1.0));
  return textureLod(tSign, clamp(q, 0.0, 1.0), 0.0) * inside.x * inside.y;
}
/** A pin belongs to the sign or it does not. */
float partAt(vec2 centre) { return step(0.45, signAt(centre).a); }
`;

const VERTEX = /* glsl */ `
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 cell;
layout(location = 3) in vec4 more;   // seed
uniform vec2 uSize;
uniform vec2 uEye;
uniform vec3 uTouch;                 // x, y, strength
uniform vec3 uWave;                  // x, y, how far it has travelled
uniform float uRise;
uniform float uPitch;
uniform float uHeight;
out vec2 vPoint;
flat out vec2 vCentre;
flat out vec3 vNormal;
flat out float vShade;
flat out float vRise;
flat out float vPart;
${COMMON}

float turnAt(vec2 centre) {
  float delay = centre.x / uSize.x * 0.5 + more.x * 0.14;
  float turn = clamp((uRise - delay) / 0.36, 0.0, 1.0);
  return 1.0 - pow(1.0 - turn, 3.0);
}

void main() {
  vec2 centre = (cell + 0.5) * uPitch;
  float turn = turnAt(centre);
  float part = partAt(centre);
  float raised = part * turn;

  float away = distance(centre, uTouch.xy);
  float touch = exp(-away * away / 5200.0) * uTouch.z;
  float ring = exp(-pow((distance(centre, uWave.xy) - uWave.z * 900.0) / 38.0, 2.0)) * max(0.0, 1.0 - uWave.z);
  float height = raised * uHeight * (0.93 + 0.07 * more.x) + (touch * (1.0 + more.x * 0.8) + ring * 2.4) * uPitch;

  // The light stands at the top left, so tall neighbours there leave a shadow here.
  float shade = 0.0;
  for (int i = 1; i <= 5; i++) shade = max(shade, (partAt(centre - vec2(0.8, 0.9) * uPitch * float(i)) * turn - raised) * (1.0 - float(i) * 0.15));

  vRise = clamp(height / uPitch, 0.0, 1.0);
  vec2 point = centre + position.xy * vec2(1.0, -1.0) * uPitch * mix(1.04, 0.93, vRise * position.z);
  float z = position.z * height;
  // The fronts of the letters stand exactly on the page's own columns; everything behind them recedes.
  vec2 seen = uEye + (point - uEye) * (1000.0 - uHeight) / (1000.0 - z);
  vPoint = point;
  vCentre = centre;
  vNormal = normal;
  vShade = shade;
  vPart = part * smoothstep(0.0, 0.3, turn);
  gl_Position = vec4(seen.x / uSize.x * 2.0 - 1.0, 1.0 - seen.y / uSize.y * 2.0, -z / 400.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
in vec2 vPoint;
flat in vec2 vCentre;
flat in vec3 vNormal;
flat in float vShade;
flat in float vRise;
flat in float vPart;
uniform vec3 uPaper;
uniform vec3 uInk;
uniform vec3 uSide;
out vec4 color;
${COMMON}

void main() {
  bool cap = vNormal.z > 0.5;
  // The picture is only printed on the pins that belong to it, and always covers them whole.
  vec4 middle = signAt(vCentre);
  vec4 here = cap ? signAt(vPoint) : middle;
  if (here.a < 0.6) here = middle;
  vec3 print = here.rgb / max(here.a, 0.01);
  vec3 tone = mix(uPaper, print, vPart);
  if (cap) {
    tone = mix(tone, uInk, vShade * 0.19 * (1.0 - vPart));
  } else {
    // As on the portrait, what is dark from the front shows the page's colour on its sides.
    float lit = dot(vNormal.xy, normalize(vec2(-0.7, 1.0)));
    float dark = 1.0 - smoothstep(0.1, 0.24, dot(print, vec3(0.3, 0.59, 0.11)));
    vec3 side = mix(mix(tone, uInk, (0.42 - lit * 0.24) * vRise), uSide * (0.86 + lit * 0.24), dark * vPart);
    tone = side;
  }
  color = vec4(tone, 1.0);
}
`;

type Job = Pick<ExperienceConfig, 'logo' | 'word'>;

/** The sign as a flat picture, for the pins to take their colours from. */
function paint({ logo, word }: Job, sheet: HTMLImageElement, family: string, ink: string, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const context = canvas.getContext('2d')!;
  context.scale(width / 1000, width / 1000);
  const sign = signOf({ logo, word });
  context.imageSmoothingQuality = 'high';
  context.drawImage(sheet, logo.x, logo.y, logo.w, logo.h, sign.logo.x, sign.logo.y, sign.logo.w, sign.logo.h);
  if (sign.word) {
    context.font = `${WORD.weight} ${sign.word.size}px ${family}`;
    if ('letterSpacing' in context) context.letterSpacing = `${WORD.tracking * sign.word.size}px`;
    context.fillStyle = ink;
    context.fillText(sign.word.text, sign.word.x, sign.word.y);
  }
  return canvas;
}

export interface SignPlace {
  /** The box the page keeps for the sign. */
  slot: HTMLElement;
  /** Larger than the slot, so that the letters may lean out of it. */
  canvas: HTMLCanvasElement;
  job: Job;
}

/** Draws every sign into its canvas and returns the clean-up. Nothing is drawn while nothing moves. */
export async function mountSigns(places: SignPlace[]): Promise<() => void> {
  const still = prefersStill();
  const family = getComputedStyle(places[0].canvas).fontFamily;
  const sheet = new Image();
  sheet.src = LOGO_SHEET.src;
  const surface = document.createElement('canvas');
  const [stage] = await Promise.all([createStage(surface, VERTEX, FRAGMENT), sheet.decode(), document.fonts.load(`${WORD.weight} 100px ${family}`)]);
  const { gl, set } = stage;
  set('uPaper', token('--paper'));
  set('uInk', token('--ink'));
  set('uSide', token('--accent'));
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();

  const signs = places.map(({ slot, canvas, job }) => {
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return {
      slot, canvas, job, texture,
      context: canvas.getContext('2d')!,
      /** Of the canvas on the page. */
      top: 0, left: 0, width: 0, height: 0,
      box: [0, 0, 1, 1] as [number, number, number, number],
      rise: still ? 1 : 0, eyeX: 0, eyeY: 0, x: 0, y: 0, touch: 0, wave: 1, waveX: 0, waveY: 0,
      goal: { eyeX: 0, x: 0, y: 0, touch: 0 },
      fresh: true,
    };
  });
  let ratio = 1;
  let pitch = 6;
  let columns = 0;

  /** Moves one sign on and draws it. True once it has come to rest. */
  const move = (sign: (typeof signs)[number], dt: number) => {
    const ease = (rate: number) => (still ? 1 : 1 - Math.exp(-dt * rate));
    const view = window.innerHeight;
    const top = sign.top - window.scrollY;
    const [, boxTop, , boxHeight] = sign.box;
    // It starts when its foot of the page is reached and stands before the middle of it reaches the last quarter.
    const start = view - boxTop;
    const done = view * 0.72 - boxTop - boxHeight / 2;
    const rise = still ? 1 : Math.min(1, Math.max(0, (start - top) / (start - done)));
    const eyeY = still ? sign.height / 2 : view * 0.5 - top;
    const { goal } = sign;
    const before = [sign.rise, sign.eyeX, sign.eyeY, sign.x, sign.y, sign.touch, sign.wave].join();
    sign.rise = approach(sign.rise, rise, ease(7), 0.001);
    sign.eyeX = approach(sign.eyeX, goal.eyeX, ease(5), 0.5);
    sign.eyeY = sign.fresh ? eyeY : approach(sign.eyeY, eyeY, ease(16), 0.5);
    sign.x = approach(sign.x, goal.x, ease(14), 0.2);
    sign.y = approach(sign.y, goal.y, ease(14), 0.2);
    sign.touch = approach(sign.touch, goal.touch, ease(7), 0.004);
    sign.wave = Math.min(1, sign.wave + dt / 1.2);
    if (!sign.fresh && before === [sign.rise, sign.eyeX, sign.eyeY, sign.x, sign.y, sign.touch, sign.wave].join()) return true;
    sign.fresh = false;
    gl.bindTexture(gl.TEXTURE_2D, sign.texture);
    gl.viewport(0, 0, sign.canvas.width, sign.canvas.height);
    set('uSize', [sign.width, sign.height]);
    set('uBox', sign.box);
    set('uRise', sign.rise);
    set('uEye', [sign.eyeX, sign.eyeY]);
    set('uTouch', [sign.x, sign.y, sign.touch]);
    set('uWave', [sign.waveX, sign.waveY, sign.wave]);
    stage.draw(columns * Math.ceil(sign.height / pitch));
    const { width, height } = sign.canvas;
    sign.context.clearRect(0, 0, width, height);
    sign.context.drawImage(surface, 0, surface.height - height, width, height, 0, 0, width, height);
    return false;
  };

  let frame = 0;
  let last = 0;
  const tick = (time: number) => {
    const dt = Math.min(0.05, (time - last) / 1000);
    last = time;
    frame = 0;
    let resting = true;
    for (const sign of signs) {
      const top = sign.top - window.scrollY;
      if (top > window.innerHeight || top + sign.height < 0) continue;
      if (!move(sign, dt)) resting = false;
    }
    if (!resting && !document.hidden) frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (frame || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const measure = () => {
    let changed = false;
    for (const sign of signs) {
      const outer = sign.canvas.getBoundingClientRect();
      const inner = sign.slot.getBoundingClientRect();
      const box = [inner.left - outer.left, inner.top - outer.top, inner.width, inner.height] as typeof sign.box;
      if (outer.width !== sign.width || outer.height !== sign.height || box.some((value, i) => Math.abs(value - sign.box[i]) > 0.5)) changed = true;
      Object.assign(sign, { top: outer.top + window.scrollY, left: outer.left, width: outer.width, height: outer.height, box });
    }
    if (!changed || !signs[0].width) return wake();
    ratio = Math.min(window.devicePixelRatio, 2);
    const widest = Math.max(...signs.map(({ width }) => width));
    pitch = widest < 480 ? 2.25 : widest < 900 ? 3.5 : widest < 1700 ? 5 : 6;
    columns = Math.ceil(widest / pitch);
    const rows = Math.ceil(Math.max(...signs.map(({ height }) => height)) / pitch);
    stage.resize(widest, Math.max(...signs.map(({ height }) => height)), ratio);
    const data = new ArrayBuffer(columns * rows * 8);
    const cells = new Uint16Array(data);
    const bytes = new Uint8Array(data);
    for (let i = 0; i < columns * rows; i++) {
      cells[i * 4] = i % columns;
      cells[i * 4 + 1] = Math.floor(i / columns);
      bytes[i * 8 + 4] = Math.random() * 255;
    }
    stage.pins(data, 8, [
      { at: 2, size: 2, type: 'u16', offset: 0 },
      { at: 3, size: 4, type: 'u8', offset: 4 },
    ]);
    set('uPitch', pitch);
    set('uHeight', pitch * (widest < 480 ? 8 : 5));
    for (const sign of signs) {
      sign.canvas.width = Math.round(sign.width * ratio);
      sign.canvas.height = Math.round(sign.height * ratio);
      sign.eyeX = sign.goal.eyeX = sign.width / 2;
      sign.fresh = true;
      gl.bindTexture(gl.TEXTURE_2D, sign.texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      const sharp = Math.min(ratio, 1.5);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paint(sign.job, sheet, family, ink, sign.box[2] * sharp, sign.box[3] * sharp));
    }
    wake();
  };

  let finger = false;
  const onMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch' && !finger) return;
    for (const sign of signs) {
      const x = event.clientX - sign.left;
      const y = event.clientY - sign.top + window.scrollY;
      const over = y > -40 && y < sign.height + 40;
      if (!over && !sign.goal.touch) continue;
      if (!sign.goal.touch && !sign.touch) Object.assign(sign, { x, y });
      Object.assign(sign.goal, { x, y, touch: over ? 1 : 0, eyeX: over ? sign.width * 0.35 + x * 0.3 : sign.width / 2 });
      wake();
    }
  };
  const onDown = (event: PointerEvent) => {
    const sign = signs.find(({ canvas }) => canvas === event.currentTarget);
    if (!sign) return;
    Object.assign(sign, { wave: 0, waveX: event.clientX - sign.left, waveY: event.clientY - sign.top + window.scrollY });
    if (event.pointerType === 'touch') {
      finger = true;
      onMove(event);
    }
    wake();
  };
  const onUp = (event: PointerEvent) => {
    if (event.pointerType !== 'touch' || !finger) return;
    finger = false;
    for (const sign of signs) Object.assign(sign.goal, { touch: 0, eyeX: sign.width / 2 });
    wake();
  };

  // The page above may grow or shrink, which moves the signs without resizing them.
  const sized = new ResizeObserver(measure);
  sized.observe(document.body);
  signs.forEach(({ canvas }) => sized.observe(canvas));
  measure();
  window.addEventListener('scroll', wake, { passive: true });
  document.addEventListener('visibilitychange', wake);
  if (!still) {
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    signs.forEach(({ canvas }) => canvas.addEventListener('pointerdown', onDown));
  }
  return () => {
    cancelAnimationFrame(frame);
    frame = -1;
    sized.disconnect();
    window.removeEventListener('scroll', wake);
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    signs.forEach(({ canvas, texture }) => {
      canvas.removeEventListener('pointerdown', onDown);
      gl.deleteTexture(texture);
    });
    stage.dispose();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
}
