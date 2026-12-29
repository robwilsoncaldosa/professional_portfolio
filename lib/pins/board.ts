import { LOGO_SHEET, type LogoCell } from '@/config/experience-data.config';
import { approach, createLoop, createStage, prefersStill, token } from './gl';

// The wall beside the work history. Flat, its pins cannot be told from the
// page. For the job being read, the company's logo and the year it began rise
// out of it; at the next job they sink back and the next ones come up. Pins
// that both pictures need, like the first digits of a year, stay where they are.
// Everything is measured in CSS pixels from the canvas's top left corner.

const COMMON = /* glsl */ `
uniform sampler2D tFrom;
uniform sampler2D tTo;
uniform vec2 uSize;
`;

const VERTEX = /* glsl */ `
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 cell;
layout(location = 3) in vec4 more;   // seed
uniform vec2 uEye;
uniform vec3 uTouch;                 // x, y, strength
uniform vec3 uWave;                  // x, y, how far it has travelled
uniform float uChange;               // 0 the old picture, 1 the new one
uniform float uPitch;
uniform float uHeight;
out vec2 vPoint;
flat out vec2 vCentre;
flat out vec3 vNormal;
flat out float vShade;
flat out float vRise;
flat out float vOld;
flat out float vNew;
${COMMON}

/** How far the old and the new picture are out of the wall at this pin. The change sweeps across from the left. */
vec2 turns(vec2 centre) {
  float delay = centre.x / uSize.x * 0.34 + centre.y / uSize.y * 0.12 + more.x * 0.1;
  return vec2(1.0 - smoothstep(delay, delay + 0.2, uChange), smoothstep(delay + 0.2, delay + 0.44, uChange));
}
float heightAt(vec2 centre, vec2 turn) {
  vec2 uv = centre / uSize;
  float old = textureLod(tFrom, uv, 0.0).a;
  float new = textureLod(tTo, uv, 0.0).a;
  return max(min(old, new), max(old * turn.x, new * turn.y));
}

void main() {
  vec2 centre = (cell + 0.5) * uPitch;
  vec2 turn = turns(centre);
  float raised = heightAt(centre, turn);

  float away = distance(centre, uTouch.xy);
  float touch = exp(-away * away / 5200.0) * uTouch.z;
  float ring = exp(-pow((distance(centre, uWave.xy) - uWave.z * 900.0) / 38.0, 2.0)) * max(0.0, 1.0 - uWave.z);
  float height = raised * uHeight * (0.95 + 0.05 * more.x) + (touch * (1.0 + more.x * 0.8) + ring * 2.2) * uPitch;

  // The light stands at the top left, so tall neighbours there leave a shadow here.
  float shade = 0.0;
  for (int i = 1; i <= 3; i++) shade = max(shade, (heightAt(centre - vec2(0.9, 1.0) * uPitch * float(i), turn) - raised) * (1.0 - float(i) * 0.24));

  vRise = clamp(height / uPitch, 0.0, 1.0);
  vec2 point = centre + position.xy * vec2(1.0, -1.0) * uPitch * mix(1.04, 0.95, vRise * position.z);
  float z = position.z * height;
  vec2 seen = uEye + (point - uEye) * 1100.0 / (1100.0 - z);
  vPoint = point;
  vCentre = centre;
  vNormal = normal;
  vShade = shade;
  vOld = turn.x;
  vNew = turn.y;
  gl_Position = vec4(seen.x / uSize.x * 2.0 - 1.0, 1.0 - seen.y / uSize.y * 2.0, -z / 400.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
in vec2 vPoint;
flat in vec2 vCentre;
flat in vec3 vNormal;
flat in float vShade;
flat in float vRise;
flat in float vOld;
flat in float vNew;
uniform vec3 uPaper;
uniform vec3 uInk;
out vec4 color;
${COMMON}

void main() {
  bool cap = vNormal.z > 0.5;
  vec2 uv = (cap ? vPoint : vCentre) / uSize;
  vec4 old = texture(tFrom, uv);
  vec4 new = texture(tTo, uv);
  float coming = smoothstep(0.0, 0.4, vNew);
  float stays = min(old.a, new.a);
  vec4 ink = old * mix(smoothstep(0.0, 0.4, vOld), 1.0 - coming, stays) + new * coming;
  vec3 tone = uPaper * (1.0 - ink.a) + ink.rgb;
  if (cap) {
    tone = mix(tone, uInk, vShade * 0.2 * (1.0 - ink.a));
  } else {
    float lit = dot(vNormal.xy, normalize(vec2(-0.7, 1.0)));
    tone = mix(tone, uInk, (0.42 - lit * 0.24) * vRise);
  }
  color = vec4(tone, 1.0);
}
`;

export interface BoardJob {
  logo: LogoCell;
  year: string;
}

/** Where everything stands on the wall, the same for every job so that the years line up. */
function layout(jobs: BoardJob[], family: string, width: number, height: number) {
  const context = document.createElement('canvas').getContext('2d')!;
  const measure = (size: number) => {
    context.font = `800 ${size}px ${family}`;
    if ('letterSpacing' in context) context.letterSpacing = `${-0.04 * size}px`;
    const boxes = jobs.map(({ year }) => context.measureText(year));
    return {
      left: Math.max(...boxes.map((box) => box.actualBoundingBoxLeft)),
      right: Math.max(...boxes.map((box) => box.actualBoundingBoxRight)),
      tall: Math.max(...boxes.map((box) => box.actualBoundingBoxAscent)),
    };
  };
  const margin = Math.max(10, width * 0.02);
  const room = { width: width - margin * 2, height: height - margin * 2 };
  const probe = measure(100);
  const size = Math.min(room.width / (probe.left + probe.right), (room.height * 0.5) / probe.tall) * 100;
  const year = measure(size);
  const gap = Math.max(16, year.tall * 0.17);
  const logo = Math.min(room.height - year.tall - gap, year.tall * 1.45);
  const top = margin + (room.height - logo - gap - year.tall) / 2;
  return { margin, width: room.width, size, left: margin + year.left, top, logo, floor: top + logo + gap + year.tall };
}

/** One job's picture: the logo above, the year below. */
function drawJob(job: BoardJob, sheet: HTMLImageElement, family: string, color: string, plan: ReturnType<typeof layout>, width: number, height: number, ratio: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext('2d')!;
  context.scale(ratio, ratio);
  context.font = `800 ${plan.size}px ${family}`;
  if ('letterSpacing' in context) context.letterSpacing = `${-0.04 * plan.size}px`;
  context.fillStyle = color;
  context.fillText(job.year, plan.left, plan.floor);
  const { x, y, w, h } = job.logo;
  const scale = Math.min(plan.width / w, plan.logo / h);
  // It stands on the year, whatever its shape.
  context.drawImage(sheet, x, y, w, h, plan.margin, plan.top + plan.logo - h * scale, w * scale, h * scale);
  return canvas;
}

export interface Board {
  show: (index: number) => void;
  dispose: () => void;
}

export async function mountBoard(canvas: HTMLCanvasElement, jobs: BoardJob[], first: number): Promise<Board> {
  const still = prefersStill();
  const family = getComputedStyle(canvas).fontFamily;
  const sheet = new Image();
  sheet.src = LOGO_SHEET.src;
  const [stage] = await Promise.all([createStage(canvas, VERTEX, FRAGMENT), sheet.decode(), document.fonts.load(`800 100px ${family}`, '0123456789')]);
  const { gl, set } = stage;
  set('uPaper', token('--paper'));
  set('uInk', token('--ink'));
  const yearColor = getComputedStyle(document.documentElement).getPropertyValue('--glow').trim();

  const textures = jobs.map(() => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  });
  const sampler = (name: string, unit: number) => gl.uniform1i(gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM), name), unit);
  sampler('tFrom', 0);
  sampler('tTo', 1);

  let shown = first;
  let wanted = first;
  const bind = (from: number, to: number) => {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[from]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textures[to]);
  };
  bind(first, first);

  const size = { width: 0, height: 0 };
  // The first picture rises when the wall is first seen.
  const now = { change: still ? 1 : 0.2, eyeX: 0, eyeY: 0, x: 0, y: 0, touch: 0, wave: 1 };
  const goal = { eyeX: 0, eyeY: 0, x: 0, y: 0, touch: 0 };
  const wave = { x: 0, y: 0 };

  const { wake, dispose } = createLoop(canvas, (dt) => {
    const ease = (rate: number) => (still ? 1 : 1 - Math.exp(-dt * rate));
    // Whoever scrolls fast does not wait for every change in between.
    now.change = still ? 1 : Math.min(1, now.change + dt / (wanted === shown ? 1.15 : 0.35));
    if (now.change === 1 && wanted !== shown) {
      bind(shown, wanted);
      shown = wanted;
      now.change = still ? 1 : 0;
    }
    now.wave = Math.min(1, now.wave + dt / 1.1);
    now.eyeX = approach(now.eyeX, goal.eyeX, ease(5), 0.5);
    now.eyeY = approach(now.eyeY, goal.eyeY, ease(5), 0.5);
    now.x = approach(now.x, goal.x, ease(14), 0.2);
    now.y = approach(now.y, goal.y, ease(14), 0.2);
    now.touch = approach(now.touch, goal.touch, ease(7), 0.004);
    set('uChange', now.change);
    set('uEye', [now.eyeX, now.eyeY]);
    set('uTouch', [now.x, now.y, now.touch]);
    set('uWave', [wave.x, wave.y, now.wave]);
    stage.draw();
    return (
      now.change === 1 && wanted === shown && now.wave === 1 && now.eyeX === goal.eyeX && now.eyeY === goal.eyeY && now.x === goal.x && now.y === goal.y && now.touch === goal.touch
    );
  });

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height || (width === size.width && height === size.height)) return;
    Object.assign(size, { width, height });
    const ratio = Math.min(window.devicePixelRatio, 2);
    stage.resize(width, height, ratio);
    const pitch = width < 480 ? 4 : width < 640 ? 5 : 6;
    const columns = Math.ceil(width / pitch);
    const rows = Math.ceil(height / pitch);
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
    set('uSize', [width, height]);
    set('uPitch', pitch);
    set('uHeight', pitch * 3.4);
    const plan = layout(jobs, family, width, height);
    jobs.forEach((job, i) => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textures[i]);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawJob(job, sheet, family, yearColor, plan, width, height, Math.min(ratio, 1.5)));
    });
    bind(shown, shown);
    now.eyeX = goal.eyeX = width / 2;
    now.eyeY = goal.eyeY = height * 0.3;
    wake();
  };

  const onMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const over = x > -40 && y > -40 && x < rect.width + 40 && y < rect.height + 40;
    if (!over && !goal.touch) return;
    if (!goal.touch && !now.touch) Object.assign(now, { x, y });
    Object.assign(goal, { x, y, touch: over ? 1 : 0 });
    goal.eyeX = over ? size.width * 0.3 + x * 0.4 : size.width / 2;
    goal.eyeY = over ? size.height * 0.1 + y * 0.5 : size.height * 0.3;
    wake();
  };
  const onDown = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    Object.assign(wave, { x: event.clientX - rect.left, y: event.clientY - rect.top });
    now.wave = 0;
    wake();
  };

  const sized = new ResizeObserver(resize);
  sized.observe(canvas);
  if (!still) {
    window.addEventListener('pointermove', onMove, { passive: true });
    canvas.addEventListener('pointerdown', onDown);
  }
  return {
    show(index) {
      wanted = index;
      wake();
    },
    dispose() {
      dispose();
      sized.disconnect();
      window.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      textures.forEach((texture) => gl.deleteTexture(texture));
      stage.dispose();
    },
  };
}
