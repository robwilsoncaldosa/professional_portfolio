import {
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  LinearFilter,
  Mesh,
  NoColorSpace,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  WebGLRenderer,
} from 'three';

// A pin-relief portrait. Tens of thousands of square pins take their length
// and tone from /hero/relief.png (R tone, G height, B coverage). Away from
// the visitor's attention the pins only agree in coarse, restless blocks,
// like a first draft; around the pointer they settle into the real likeness.

const VERTEX = /* glsl */ `
attribute vec2 cell;
attribute float seed;
uniform sampler2D tRelief;
uniform vec2 uGrid;
uniform vec2 uFocus;
uniform float uRadius;
uniform float uTime;
uniform float uReveal;
uniform float uExit;
uniform float uPress;
uniform float uAspect;
varying float vTone;
varying float vSide;
varying float vShade;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

void main() {
  vec2 uv = (cell + 0.5) / uGrid;
  vec2 block = floor(cell / BLOCK);
  vec2 blockUv = clamp((block + 0.5) * BLOCK / uGrid, 0.0, 1.0);

  vec2 away = (uv - uFocus) * vec2(uAspect, 1.0);
  float distanceToFocus = length(away);
  float wobble = (noise(uv * 9.0 + uTime * 0.12) - 0.5) * 0.12;
  float attention = 1.0 - smoothstep(uRadius * 0.55, uRadius, distanceToFocus + wobble);

  vec3 sharp = texture2D(tRelief, uv).rgb;
  vec3 rough = texture2D(tRelief, blockUv).rgb;
  float restless = noise(block * 0.7 + uTime * 0.35) - 0.5;
  rough.r = floor(clamp(rough.r + restless * 0.22, 0.0, 1.0) * 4.0 + 0.5) / 4.0;
  rough.g = clamp(rough.g + restless * 0.42, 0.04, 1.0);

  float tone = mix(rough.r, sharp.r, attention);
  float height = mix(rough.g, sharp.g, attention);
  float coverage = sharp.b;

  // Arrival: pins rise from the centre of the face outwards.
  float delay = length((uv - vec2(0.42, 0.66)) * vec2(uAspect, 1.0)) * 0.75 + seed * 0.18;
  float arrive = smoothstep(delay, delay + 0.34, uReveal * 1.6);
  arrive = 1.0 - pow(1.0 - arrive, 3.0);

  float dent = exp(-distanceToFocus * distanceToFocus * 60.0) * uPress;
  height = max(0.02, height - dent * 0.5);

  // Cheap cast shadow: is something taller standing between us and the light?
  float shade = 0.0;
  for (int i = 1; i <= 4; i++) {
    vec2 toLight = vec2(-0.008, 0.007) * float(i);
    float blocker = texture2D(tRelief, uv + toLight).g;
    shade = max(shade, (blocker - sharp.g - 0.022 * float(i)) * 5.0);
  }
  vShade = clamp(shade, 0.0, 1.0) * mix(0.35, 1.0, attention);

  // The source photo ends at the shoulders, so the bust thins out into loose pins instead of being cut.
  float edge = smoothstep(0.0, 0.2, uv.x) * smoothstep(0.0, 0.12, 1.0 - uv.x) * smoothstep(0.0, FOOT, uv.y);
  float loose = step(noise(cell * 0.23) * 0.75 + seed * 0.25, edge * 1.15);
  float size = step(0.5, coverage) * loose * arrive * mix(0.6, 0.88, edge);
  vec2 plane = (uv - 0.5) * vec2(uAspect, 1.0) * 2.0;
  float pitch = 2.0 / uGrid.y;
  float depth = height * (0.4 + uExit * 1.3) * arrive;
  vec3 place = vec3(plane + position.xy * pitch * size, position.z * depth);

  vTone = tone;
  vSide = 1.0 - normal.z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;
uniform vec3 uField;
uniform vec3 uInk;
uniform vec3 uGlow;
varying float vTone;
varying float vSide;
varying float vShade;

void main() {
  float tone = clamp(vTone * (1.0 - vShade * 0.55), 0.0, 1.0);
  vec3 color = mix(uInk, uField, smoothstep(0.05, 0.62, tone));
  color = mix(color, uGlow, smoothstep(0.62, 1.0, tone));
  color = mix(color, uInk, vSide * 0.72);
  gl_FragColor = vec4(color, 1.0);
}
`;

/** A unit pin: a front cap and four sides. The back is never seen. */
function pinGeometry() {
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
  return geometry;
}

export interface ReliefHandle {
  setTheme(field: string, ink: string): void;
  dispose(): void;
}

const FACE = new Vector2(0.42, 0.66);
const RELIEF_ASPECT = 280 / 362;
/** Same query as the `side` variant in tailwind.config.ts. */
const BESIDE_TEXT = '(orientation: landscape) and (min-width: 700px)';
/** Beside the text the bust runs off the bottom edge; above it, the foot thins out into loose pins. */
const FOOT = { flush: '0.0001', loose: '0.22' };

export async function mountRelief(
  canvas: HTMLCanvasElement,
  { field, ink, still }: { field: string; ink: string; still: boolean }
): Promise<ReliefHandle> {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  const texture = await new TextureLoader().loadAsync('/hero/relief.png');
  texture.colorSpace = NoColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;

  const compact = window.innerWidth < 768;
  const columns = compact ? 100 : 168;
  const rows = Math.round(columns / RELIEF_ASPECT);
  const count = columns * rows;

  const geometry = pinGeometry();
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

  const uniforms = {
    tRelief: { value: texture },
    uGrid: { value: new Vector2(columns, rows) },
    uFocus: { value: FACE.clone() },
    uRadius: { value: 0.52 },
    uTime: { value: 0 },
    uReveal: { value: still ? 1 : 0 },
    uExit: { value: 0 },
    uPress: { value: 0 },
    uAspect: { value: RELIEF_ASPECT },
    uField: { value: new Color() },
    uInk: { value: new Color() },
    uGlow: { value: new Color() },
  };
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms,
    defines: { BLOCK: compact ? '5.0' : '7.0', FOOT: FOOT.flush },
    side: DoubleSide,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new Scene();
  scene.add(mesh);
  const camera = new PerspectiveCamera(13, 1, 0.1, 40);

  // Colours are used exactly as CSS shows them, so the field pins vanish into the page.
  const setRaw = (target: Color, hex: string) => {
    const value = parseInt(hex.trim().slice(1), 16);
    target.r = ((value >> 16) & 255) / 255;
    target.g = ((value >> 8) & 255) / 255;
    target.b = (value & 255) / 255;
  };
  const setTheme = (nextField: string, nextInk: string) => {
    setRaw(uniforms.uField.value, nextField);
    setRaw(uniforms.uInk.value, nextInk);
    uniforms.uGlow.value.copy(uniforms.uField.value).lerp(new Color(1, 1, 1), 0.62);
    if (still) draw();
  };

  const goal = { focus: FACE.clone(), yaw: 0, pitch: 0, press: 0 };
  let yaw = 0;
  let pitch = 0;
  let frame = 0;
  let last = 0;
  let visible = true;

  const resize = () => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, compact ? 1.5 : 2));
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    const foot = window.matchMedia(BESIDE_TEXT).matches ? FOOT.flush : FOOT.loose;
    if (material.defines.FOOT !== foot) {
      material.defines.FOOT = foot;
      material.needsUpdate = true;
    }
    if (still) draw();
  };

  function draw() {
    // Fit the bust to the height and let it bleed off the bottom edge.
    // A long lens keeps the likeness: short ones swell whatever is nearest.
    const base = -0.3;
    const distance = Math.max(8.9, 7.1 / camera.aspect);
    camera.position.set(Math.sin(base + yaw) * distance, 0.35 + pitch * 3.2, Math.cos(base + yaw) * distance);
    camera.lookAt(0, distance * 0.1139 - 1, 0.12);
    renderer.render(scene, camera);
  }

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const ease = 1 - Math.exp(-dt * 5);
    uniforms.uTime.value += dt;
    uniforms.uReveal.value = Math.min(1, uniforms.uReveal.value + dt / 1.7);
    uniforms.uFocus.value.lerp(goal.focus, ease);
    uniforms.uPress.value += (goal.press - uniforms.uPress.value) * (1 - Math.exp(-dt * 10));
    const exit = Math.min(1, Math.max(0, window.scrollY / window.innerHeight));
    uniforms.uExit.value += (exit - uniforms.uExit.value) * ease;
    yaw += (goal.yaw - yaw) * ease;
    pitch += (goal.pitch - pitch) * ease;
    draw();
  };
  const run = () => {
    cancelAnimationFrame(frame);
    if (still || !visible || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const onMove = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    goal.yaw = (event.clientX / window.innerWidth - 0.5) * 0.34;
    goal.pitch = (0.5 - event.clientY / window.innerHeight) * 0.3;
    const over = x > -0.05 && x < 1.05 && y > 0 && y < 1;
    if (over) goal.focus.set(Math.min(0.95, Math.max(0.05, 0.5 + (x - 0.5) * 1.1)), Math.min(0.95, Math.max(0.05, 1 - y)));
    else goal.focus.copy(FACE);
  };
  const onLeave = () => goal.focus.copy(FACE);
  const onDown = () => { goal.press = 1; };
  const onUp = () => { goal.press = 0; };

  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const sight = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    run();
  });
  sight.observe(canvas);
  document.addEventListener('visibilitychange', run);
  if (!still) {
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
  }

  setTheme(field, ink);
  resize();
  run();

  return {
    setTheme,
    dispose() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      sight.disconnect();
      document.removeEventListener('visibilitychange', run);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      geometry.dispose();
      material.dispose();
      texture.dispose();
      renderer.dispose();
    },
  };
}
