import {
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';
import { LOGO_SHEET, type LogoCell } from '@/config/experience-data.config';
import { pinGeometry, prefersStill, token } from './shared';

// A wall of paper-coloured pins behind the work history. Flat, it cannot be
// told from the page. Where a logo passes, the pins under it rise and take
// its colours, so the logos scroll through the wall like a hand behind it.
// Everything is measured in CSS pixels from the canvas's top left corner.

const LOGOS = 4;

const COMMON = /* glsl */ `
uniform sampler2D tLogos;
uniform vec4 uBox[${LOGOS}];
uniform vec4 uCell[${LOGOS}];
uniform float uRise[${LOGOS}];

/** The logo colour at a point of the wall, premultiplied. */
vec4 logoAt(vec2 point, out float rise) {
  vec4 found = vec4(0.0);
  rise = 0.0;
  for (int i = 0; i < ${LOGOS}; i++) {
    vec2 q = (point - uBox[i].xy) / uBox[i].zw;
    vec4 t = textureLod(tLogos, uCell[i].xy + clamp(q, 0.0, 1.0) * uCell[i].zw, 0.0);
    vec2 inside = step(vec2(0.0), q) * step(q, vec2(1.0));
    t *= inside.x * inside.y;
    if (t.a > found.a) { found = t; rise = uRise[i]; }
  }
  return found;
}
`;

const VERTEX = /* glsl */ `
attribute vec2 cell;
attribute float seed;
uniform vec2 uSize;
uniform vec2 uEye;
uniform vec2 uPointer;
uniform float uHover;
uniform vec3 uRipple;
uniform float uPitch;
uniform float uHeight;
varying vec2 vPoint;
varying vec2 vCentre;
varying float vShade;
varying vec3 vNormal;
varying float vRise;
${COMMON}

float heightAt(vec2 point) {
  float rise;
  float alpha = logoAt(point, rise).a;
  float turn = smoothstep(seed * 0.45, seed * 0.45 + 0.55, rise);
  return alpha * turn;
}

void main() {
  vec2 centre = (cell + 0.5) * uPitch;
  float raised = heightAt(centre);

  float away = distance(centre, uPointer);
  float touch = exp(-away * away / 9000.0) * uHover;
  float ring = exp(-pow((distance(centre, uRipple.xy) - uRipple.z * 760.0) / 46.0, 2.0)) * max(0.0, 1.0 - uRipple.z);
  float height = raised * uHeight * (0.82 + 0.18 * seed) + touch * uPitch * (1.1 + seed * 0.7) + ring * uPitch * 2.4;

  // The light stands at the top left, so tall neighbours there leave a shadow here.
  float shade = 0.0;
  for (int i = 1; i <= 3; i++) shade = max(shade, (heightAt(centre - vec2(0.9, 1.0) * uPitch * float(i)) - raised) * (1.0 - float(i) * 0.24));
  vShade = shade;

  vec2 point = centre + position.xy * vec2(1.0, -1.0) * uPitch * mix(1.02, 0.9, clamp(height / uPitch, 0.0, 1.0));
  float z = position.z * height;
  const float DISTANCE = 1500.0;
  vec2 seen = uEye + (point - uEye) * DISTANCE / (DISTANCE - z);

  vPoint = point;
  vCentre = centre;
  vNormal = normal;
  vRise = clamp(height / uPitch, 0.0, 1.0);
  gl_Position = vec4(seen.x / uSize.x * 2.0 - 1.0, 1.0 - seen.y / uSize.y * 2.0, -z / 400.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;
uniform vec3 uPaper;
uniform vec3 uInk;
varying vec2 vPoint;
varying vec2 vCentre;
varying float vShade;
varying vec3 vNormal;
varying float vRise;
${COMMON}

void main() {
  float rise;
  bool cap = vNormal.z > 0.5;
  vec4 logo = logoAt(cap ? vPoint : vCentre, rise) * smoothstep(0.0, 0.45, rise);
  vec3 color = uPaper * (1.0 - logo.a) + logo.rgb;
  if (cap) {
    color = mix(color, uInk, vShade * 0.16 * (1.0 - logo.a));
  } else {
    float lit = dot(vNormal.xy, normalize(vec2(-0.7, 1.0)));
    color = mix(color, uInk, (0.3 - lit * 0.18) * vRise);
  }
  gl_FragColor = vec4(color, 1.0);
}
`;

export interface WallLogo {
  /** The empty box the page keeps for this logo. */
  slot: HTMLElement;
  cell: LogoCell;
}

/** Draws the wall into `canvas` and returns its clean-up. Nothing is drawn while nothing changes. */
export async function mountWall(canvas: HTMLCanvasElement, logos: WallLogo[]): Promise<() => void> {
  const still = prefersStill();
  const compact = window.innerWidth < 768;
  const pitch = compact ? 5 : 7;
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  const texture = await new TextureLoader().loadAsync(LOGO_SHEET.src);
  texture.colorSpace = NoColorSpace;
  texture.premultiplyAlpha = true;
  texture.flipY = false;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;

  const uniforms = {
    tLogos: { value: texture },
    uBox: { value: logos.map(() => new Vector4(0, 0, 1, 1)) },
    uCell: {
      value: logos.map(({ cell }) => new Vector4(cell.x / LOGO_SHEET.width, cell.y / LOGO_SHEET.height, cell.w / LOGO_SHEET.width, cell.h / LOGO_SHEET.height)),
    },
    uRise: { value: logos.map((): number => (still ? 1 : 0)) },
    uSize: { value: new Vector2(1, 1) },
    uEye: { value: new Vector2() },
    uPointer: { value: new Vector2(-999, -999) },
    uHover: { value: 0 },
    /** Where the wall was pressed, and how far the wave has travelled, 0 to 1. */
    uRipple: { value: new Vector3(0, 0, 1) },
    uPitch: { value: pitch },
    uHeight: { value: compact ? 12 : 24 },
    uPaper: { value: token('--paper') },
    uInk: { value: token('--ink') },
  };
  const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms });
  const mesh = new Mesh(pinGeometry(1, 1), material);
  mesh.frustumCulled = false;
  const scene = new Scene();
  scene.add(mesh);
  const camera = new OrthographicCamera();

  let frame = 0;
  let last = 0;
  let visible = false;
  let settled = false;
  const pointer = { x: -999, y: -999, over: 0, eyeX: 0, eyeY: 0 };

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    uniforms.uSize.value.set(width, height);
    mesh.geometry.dispose();
    mesh.geometry = pinGeometry(Math.ceil(width / pitch), Math.ceil(height / pitch));
    uniforms.uEye.value.set(width / 2, height / 2);
    wake();
  };

  /** Moves everything towards where it should be. True once it is there. */
  const step = (dt: number) => {
    const wall = canvas.getBoundingClientRect();
    const ease = (rate: number) => (still ? 1 : 1 - Math.exp(-dt * rate));
    let rest = true;
    const towards = (from: number, to: number, rate: number, close: number) => {
      const next = from + (to - from) * ease(rate);
      if (Math.abs(to - next) > close) rest = false;
      else return to;
      return next;
    };
    logos.forEach(({ slot }, i) => {
      const box = slot.getBoundingClientRect();
      const old = uniforms.uBox.value[i];
      const x = box.left - wall.left;
      const y = box.top - wall.top;
      if (old.x !== x || old.y !== y || old.z !== box.width) rest = false;
      old.set(x, y, box.width, box.height);
      const middle = (y + box.height / 2) / wall.height;
      uniforms.uRise.value[i] = towards(uniforms.uRise.value[i], still || (middle > -0.1 && middle < 0.86) ? 1 : 0, 2.6, 0.002);
    });
    const { uEye, uPointer, uHover, uRipple } = uniforms;
    uEye.value.x = towards(uEye.value.x, wall.width * (0.5 + pointer.eyeX * 0.5), 5, 0.5);
    uEye.value.y = towards(uEye.value.y, wall.height * (0.5 + pointer.eyeY * 0.5), 5, 0.5);
    uPointer.value.x = towards(uPointer.value.x, pointer.x, 14, 0.2);
    uPointer.value.y = towards(uPointer.value.y, pointer.y, 14, 0.2);
    uHover.value = towards(uHover.value, pointer.over, 7, 0.004);
    if (uRipple.value.z < 1) {
      uRipple.value.z = Math.min(1, uRipple.value.z + dt / 1.1);
      rest = false;
    }
    return rest;
  };

  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    settled = step(dt);
    renderer.render(scene, camera);
    frame = settled ? 0 : requestAnimationFrame(tick);
  };
  function wake() {
    if (frame || !visible || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  const onMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    const wall = canvas.getBoundingClientRect();
    const x = event.clientX - wall.left;
    const y = event.clientY - wall.top;
    if (!pointer.over) uniforms.uPointer.value.set(x, y);
    pointer.x = x;
    pointer.y = y;
    pointer.over = y > 0 && y < wall.height ? 1 : 0;
    pointer.eyeX = (x / wall.width) * 2 - 1;
    pointer.eyeY = (y / wall.height) * 2 - 1;
    wake();
  };
  const onLeave = () => {
    pointer.over = 0;
    wake();
  };
  const onPress = (event: MouseEvent) => {
    if ((event.target as Element).closest('a, button')) return;
    const wall = canvas.getBoundingClientRect();
    uniforms.uRipple.value.set(event.clientX - wall.left, event.clientY - wall.top, 0);
    wake();
  };

  const area = canvas.closest('section')!;
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const sight = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    wake();
  });
  sight.observe(canvas);
  window.addEventListener('scroll', wake, { passive: true });
  document.addEventListener('visibilitychange', wake);
  if (!still) {
    area.addEventListener('pointermove', onMove, { passive: true });
    area.addEventListener('pointerleave', onLeave);
    area.addEventListener('click', onPress);
  }
  resize();

  return () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    sight.disconnect();
    window.removeEventListener('scroll', wake);
    document.removeEventListener('visibilitychange', wake);
    area.removeEventListener('pointermove', onMove);
    area.removeEventListener('pointerleave', onLeave);
    area.removeEventListener('click', onPress);
    mesh.geometry.dispose();
    material.dispose();
    texture.dispose();
    renderer.dispose();
  };
}
