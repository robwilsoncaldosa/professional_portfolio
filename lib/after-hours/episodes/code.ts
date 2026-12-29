import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  GLSL3,
  Group,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix3,
  Matrix4,
  Mesh,
  NearestFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  PlaneGeometry,
  RawShaderMaterial,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Texture,
} from 'three';
import type { EpisodeFactory, Frame } from '../types';
import { FullscreenPass } from '../fullscreen';
import { createAtlas, createMaster, type Atlas } from './code/atlas';
import { createIdeas, scatter } from './code/ideas';
import { random } from './code/kit';
import { Rob, buildFan, buildRoom } from './code/models';
import {
  CELL_FRAGMENT,
  DRAWING_FRAGMENT,
  EDGE_FRAGMENT,
  GROUND_FRAGMENT,
  GROUND_VERTEX,
  IDEA_FRAGMENT,
  LETTER_FRAGMENT,
  LETTER_VERTEX,
  PAGE_FRAGMENT,
  PLANE_VERTEX,
  ROOM,
  SCREEN_FRAGMENT,
  SURFACE_FRAGMENT,
  SURFACE_VERTEX,
  WINDOW_FRAGMENT,
} from './code/shaders';
import { createSound, type Heard } from './code/sound';
import { ALL_LINES, PICTURE, SNIPPETS, createDrawing, createPane } from './code/source';
import { follow, type Key } from './code/track';
import { beatAt, handDip, hash, keyOn } from './code/typing';

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ramp = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Glyph heights in CSS pixels, coarse to fine, and the scroll range over which each finer grid takes over. */
const SIZES = { wide: [14, 12, 10, 8.5], tall: [10.6, 9.6, 8.8, 7.8] };
const REFINE: [number, number][] = [[0.16, 0.28], [0.34, 0.46], [0.87, 0.95]];

/** The ideas run by themselves between these two points of the scroll. */
const SHOW = { from: 0.5, to: 0.85 };
/** The snippet on the monitor once he leans back. */
const FINALE = SNIPPETS.length - 1;
/** Seconds an idea stays out after a press, and how long it takes to come and go. */
const HOLD = 4.6, RISE = 1.25, FALL = 0.95;
/** A moment worth stopping at, for people who prefer no motion. */
const STILL = 1.86;

const WIDE: Key[] = [
  [0, 1.26, 1.56, 2.52, -0.12, 1.12, 0.0, 36, 0.18, -0.05],
  [0.25, 1.14, 1.52, 2.2, -0.1, 1.12, -0.04, 36, 0.19, -0.05],
  [0.5, 0.86, 1.46, 1.66, -0.04, 1.13, -0.2, 37, 0.13, -0.03],
  [0.62, 0.72, 1.42, 1.38, -0.03, 1.13, -0.25, 38, 0.05, 0],
  [0.85, 0.58, 1.38, 1.16, -0.03, 1.12, -0.3, 38, 0.02, 0],
  [1, 1.04, 1.56, 2.38, -0.5, 1.14, -0.3, 41, -0.1, -0.04],
];
const TALL: Key[] = [
  [0, 0.36, 2.76, 2.98, -0.03, 1.09, -0.42, 45, 0, 0.05],
  [0.12, 0.33, 2.74, 2.92, -0.03, 1.09, -0.42, 45, 0, 0.05],
  [0.28, 0.27, 2.58, 2.46, -0.16, 1.09, -0.42, 45, 0, 0.04],
  [0.4, 0.28, 2.52, 2.4, -0.16, 1.09, -0.42, 45, 0, 0.03],
  [0.45, 0.4, 2.27, 2.22, -0.12, 1.08, -0.37, 45.2, 0, -0.05],
  [0.5, 0.66, 1.66, 1.84, -0.03, 1.07, -0.26, 45.8, 0, -0.24],
  [0.54, 0.71, 1.45, 1.66, 0.0, 1.07, -0.24, 46.3, 0, -0.26],
  [0.62, 0.62, 1.42, 1.5, 0.02, 1.08, -0.3, 47, 0, -0.14],
  [0.85, 0.5, 1.38, 1.3, 0.02, 1.08, -0.3, 47, 0, -0.1],
  [1, 1.36, 1.62, 2.95, -0.1, 1.08, -0.3, 47, 0, -0.1],
];

interface Grid {
  /** Ping-pong pair: this frame's characters and last frame's. */
  cells: [WebGLRenderTarget, WebGLRenderTarget];
  cell: Vector2;
  drawn: number;
}

interface Level extends Grid {
  atlas: Atlas;
}

interface Wave {
  x: number;
  y: number;
  age: number;
  reach: number;
}

const grid = (columns: number, rows: number, cell: Vector2): Grid => {
  const options = { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false } as const;
  return { cells: [new WebGLRenderTarget(columns, rows, options), new WebGLRenderTarget(columns, rows, options)], cell, drawn: -1 };
};

export const createCodeEpisode: EpisodeFactory = ({ renderer, quality, reducedMotion }) => {
  const high = quality === 'high';
  const { atlas: master, shapes } = createMaster();
  const pane = createPane();
  const drawing = createDrawing();

  // The room, drawn as an ordinary scene into colour + shape buffers.
  const scene = new Scene();
  const camera = new PerspectiveCamera(36, 1, 0.03, 14);
  const flicker = { value: 1 }, time = { value: 0 }, dim = { value: 1 }, shown_ = { value: 1 };
  const glow = { value: new Vector4() }, glowColour = { value: new Vector3() }, hand = { value: new Vector4() };
  const nobody = { value: 0 }, person = { value: 0 };
  const surface = (breath = { value: 0 }, backlight = nobody) =>
    new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: SURFACE_VERTEX,
      fragmentShader: SURFACE_FRAGMENT,
      uniforms: { uBreath: breath, uFlicker: flicker, uDim: dim, uGlow: glow, uGlowColour: glowColour, uHand: hand, uPerson: backlight },
      side: DoubleSide,
    });
  const breath = { value: 0 };
  const still = surface();
  const rob = new Rob(surface(breath, person), surface(undefined, person));
  const fan = buildFan(still);
  fan.head.position.set(...ROOM.fan);
  scene.add(new Mesh(buildRoom(), still), rob.root, fan.head);

  const flat = (width: number, height: number, fragmentShader: string, uniforms: RawShaderMaterial['uniforms']) =>
    new Mesh(new PlaneGeometry(width, height), new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: PLANE_VERTEX, fragmentShader, uniforms }));
  const picture = { value: null as Texture | null };
  const screen = flat(ROOM.screen.width, ROOM.screen.height, SCREEN_FRAGMENT, {
    tCode: { value: pane.texture },
    tPicture: picture,
    uFlicker: flicker,
    uShown: shown_,
  });
  screen.position.set(ROOM.screen.x, ROOM.screen.y, ROOM.screen.z);
  const paper = flat(ROOM.drawing.width, ROOM.drawing.height, DRAWING_FRAGMENT, {});
  paper.position.set(ROOM.drawing.x, ROOM.drawing.y, ROOM.drawing.z);
  const view = flat(ROOM.window.right - ROOM.window.left, ROOM.window.top - ROOM.window.bottom, WINDOW_FRAGMENT, { uTime: time });
  view.position.set((ROOM.window.left + ROOM.window.right) / 2, (ROOM.window.top + ROOM.window.bottom) / 2, -0.95);
  scene.add(screen, paper, view);

  // What the code draws: once small for the monitor, once large in the room.
  const made = { value: ALL_LINES }, heat = { value: 0 };
  const ideas = createIdeas(
    new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: SURFACE_VERTEX,
      fragmentShader: IDEA_FRAGMENT,
      uniforms: { uBreath: { value: 0 }, uMade: made, uHeat: heat },
      side: DoubleSide,
    })
  );
  const ground = new Mesh(
    buildStrip(high ? 72 : 40, high ? 110 : 64),
    new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: GROUND_VERTEX,
      fragmentShader: GROUND_FRAGMENT,
      uniforms: {
        uFrom: { value: new Vector3() },
        uTo: { value: new Vector3() },
        uWide: { value: new Vector2() },
        uScale: { value: 1 },
        uSea: { value: 0 },
        uSince: { value: 0 },
        uRun: { value: 1 },
        uMade: made,
      },
      side: DoubleSide,
    })
  );
  ground.frustumCulled = false;
  const stage = new Group();
  stage.add(ground, ...ideas.map(({ root }) => root));
  scene.add(stage);
  scene.updateMatrixWorld(true);

  const next = random(9);
  const flights = ideas.map((idea, i) => {
    idea.pose(STILL, ALL_LINES, 0);
    return buildLetters(pane.letters[i], scatter(idea.root, high ? 720 : 300, next), next);
  });
  const letterMaterial = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: LETTER_VERTEX,
    fragmentShader: LETTER_FRAGMENT,
    uniforms: { tMaster: { value: master.texture }, uIdea: { value: new Matrix4() }, uFly: { value: 0 }, uSize: { value: 1 } },
    transparent: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthTest: false,
    depthWrite: false,
  });
  const letters = new Mesh<BufferGeometry, RawShaderMaterial>(flights[0], letterMaterial);
  letters.frustumCulled = false;
  const front = new Scene();
  front.add(letters);

  const buffer = new WebGLRenderTarget(1, 1, { count: 2, type: HalfFloatType, samples: high ? 4 : 0 });
  const [colourMap, shapeMap] = buffer.textures;
  colourMap.minFilter = LinearMipmapLinearFilter;
  colourMap.generateMipmaps = true;
  shapeMap.minFilter = shapeMap.magFilter = LinearFilter;
  const edges = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });

  // The picture on the monitor goes through the same process at its own small size.
  const small = {
    camera: new PerspectiveCamera(28, ROOM.screen.width / 2 / ROOM.screen.height, 0.1, 30),
    buffer: new WebGLRenderTarget(PICTURE.columns * 6, PICTURE.rows * 12, { count: 2, type: HalfFloatType }),
    edges: new WebGLRenderTarget(PICTURE.columns * 6, PICTURE.rows * 12, { type: HalfFloatType, depthBuffer: false }),
    grid: grid(PICTURE.columns, PICTURE.rows, new Vector2(8, 16)),
    size: new Vector2(PICTURE.columns * 8, PICTURE.rows * 16),
  };

  const edgePass = new FullscreenPass(EDGE_FRAGMENT, { tShape: { value: null }, uTexel: { value: new Vector2() } });
  const resolution = { value: new Vector2(1, 1) };
  const cellPass = new FullscreenPass(CELL_FRAGMENT, {
    tColor: { value: null },
    tEdge: { value: null },
    tPrevious: { value: null },
    tShapes: { value: shapes },
    uResolution: { value: new Vector2() },
    uCell: { value: new Vector2() },
    uKeep: { value: 0 },
  });
  const light = { value: new Vector4(0, 0, 1, 0) };
  const waveUniform = { value: [new Vector4(), new Vector4(), new Vector4()] };
  const calm = { value: new Vector4() };
  const caret = { value: new Vector3() };
  const pixelSize = { value: 1 };
  const screenPlane = new Matrix3(), drawingPlane = new Matrix3();
  const pagePass = new FullscreenPass(PAGE_FRAGMENT, {
    tCoarse: { value: null },
    tFine: { value: null },
    tLens: { value: null },
    tCoarseAtlas: { value: null },
    tFineAtlas: { value: null },
    tLensAtlas: { value: null },
    tColor: { value: colourMap },
    tCode: { value: pane.texture },
    tPicture: picture,
    tDrawing: { value: drawing },
    tMaster: { value: master.texture },
    uScreenPlane: { value: screenPlane },
    uDrawingPlane: { value: drawingPlane },
    uResolution: resolution,
    uCoarse: { value: new Vector2() },
    uFine: { value: new Vector2() },
    uLensCell: { value: new Vector2() },
    uFront: { value: new Vector3() },
    uLight: light,
    uWaves: waveUniform,
    uReveal: { value: 1 },
    uTime: time,
    uPixel: pixelSize,
    uCalm: calm,
    uCaret: caret,
    uShown: shown_,
    uDim: dim,
  });

  let levels: Level[] = [];
  let width = 1, height = 1;
  let tick = 0, lastDt = 0;
  let coarse = 0, fine = 0;
  let clock = '';

  // The story: which snippet is on the monitor, how much of it is typed, how far its idea is out.
  let shown = 0, typed = 0, amount = 0, since = 0, rested = 0, beat = -1;
  let run: { idea: number; age: number; at: number } | null = null;
  let pressed = false;
  const heard: Heard = { key: 0, enter: false, done: false, out: 0 };

  let presence = 0, squeeze = 0, idle = 0, touched = false;
  let home: [number, number] | null = null;
  const waves: Wave[] = [];
  const keyed: number[] = new Array(9).fill(0);
  const eye = new Vector3(), aim = new Vector3(), point = new Vector3(), origin = new Vector3();
  const clip = new Matrix4();
  const hero = { position: new Vector3(), yaw: 0, scale: 1, ground: new Vector3(), wide: 1 };
  const black = new Color(0);
  const clearColour = new Color();
  const SOURCE = new Vector3(ROOM.screen.x + ROOM.screen.width / 4, ROOM.screen.y - 0.08, ROOM.screen.z + 0.02);
  const SILL = new Vector3(SOURCE.x, ROOM.screen.y - ROOM.screen.height / 2 + 0.03, ROOM.screen.z + 0.012);

  const freeLevels = () => {
    levels.forEach(({ atlas, cells }) => {
      atlas.texture.dispose();
      cells.forEach((target) => target.dispose());
    });
    levels = [];
  };

  /** Clip-space x, y, w of a flat mesh's corners, inverted: takes a pixel back to a place on it. */
  const planeOf = (mesh: Mesh, { width: w, height: h }: { width: number; height: number }, out: Matrix3) => {
    const m = clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld).elements;
    const u = [m[0] * w, m[1] * w, m[3] * w];
    const v = [m[4] * h, m[5] * h, m[7] * h];
    const o = [0, 1, 3].map((i, c) => m[12 + i] - u[c] / 2 - v[c] / 2);
    out.set(u[0], v[0], o[0], u[1], v[1], o[1], u[2], v[2], o[2]).invert();
  };

  const resize = (w: number, h: number) => {
    width = w;
    height = h;
    const dpr = w / (renderer.domElement.clientWidth || w);
    pixelSize.value = dpr;
    resolution.value.set(w, h);
    const scale = high ? 0.55 : 0.5;
    buffer.setSize(Math.round(w * scale), Math.round(h * scale));
    edges.setSize(buffer.width, buffer.height);
    freeLevels();
    for (const css of w < h ? SIZES.tall : SIZES.wide) {
      const cellHeight = Math.max(9, Math.round(css * dpr));
      const cell = new Vector2(Math.max(5, Math.round(cellHeight * 0.56)), cellHeight);
      levels.push({ ...grid(Math.ceil(w / cell.x), Math.ceil(h / cell.y), cell), atlas: createAtlas(cell.x, cell.y) });
    }
  };

  const drawEdges = (source: WebGLRenderTarget, target: WebGLRenderTarget) => {
    edgePass.uniforms.tShape.value = source.textures[1];
    (edgePass.uniforms.uTexel.value as Vector2).set(1 / source.width, 1 / source.height);
    edgePass.render(renderer, target);
  };

  const drawCells = (to: Grid, colour: Texture, edge: Texture, size: Vector2) => {
    if (to.drawn === tick) return;
    const [now, before] = [to.cells[1], to.cells[0]];
    to.cells = [now, before];
    const u = cellPass.uniforms;
    u.tColor.value = colour;
    u.tEdge.value = edge;
    u.tPrevious.value = before.texture;
    (u.uResolution.value as Vector2).copy(size);
    (u.uCell.value as Vector2).copy(to.cell);
    u.uKeep.value = to.drawn === tick - 1 && lastDt > 0 ? Math.exp(-lastDt * 17) : 0;
    to.drawn = tick;
    cellPass.render(renderer, now);
  };

  const ripple = (at: Vector3, reach: number) => {
    point.copy(at).project(camera);
    waves.unshift({ x: (point.x * 0.5 + 0.5) * width, y: (0.5 - point.y * 0.5) * height, age: 0, reach });
    waves.length = Math.min(waves.length, 3);
  };

  /** Which snippet belongs on the monitor and how far its idea should be out. */
  const wanted = (p: number): [snippet: number, out: number] => {
    if (run) return [run.idea, reducedMotion || run.age < HOLD ? 1 : 0];
    if (p >= SHOW.to) return [FINALE, 0];
    if (p < SHOW.from) return [shown === FINALE ? 0 : shown, 0];
    const at = ((p - SHOW.from) / (SHOW.to - SHOW.from)) * ideas.length;
    const index = Math.min(ideas.length - 1, Math.floor(at)), q = at - index;
    return [index, ramp(0.04, 0.34, q) * (1 - ramp(0.8, 0.98, q))];
  };

  const tell = (p: number, t: number, dt: number) => {
    heard.key = 0;
    heard.enter = pressed;
    heard.done = false;
    if (pressed && !reducedMotion) ripple(SOURCE, 1);
    if (run && !reducedMotion) {
      run.age += dt;
      if (run.age < 0.6) run.at = p; // the page may still be gliding from the last scroll
      if (Math.abs(p - run.at) > 0.06) run = null; // they moved on
      else if (run.age > HOLD + FALL + 0.3) {
        // Back at the desk, he starts on the next one.
        shown = (run.idea + 1) % ideas.length;
        typed = rested = since = 0;
        run = null;
      }
    }
    const [snippet, out] = wanted(p);
    const before = amount;
    if (reducedMotion) {
      if (snippet !== shown) typed = 0;
      shown = snippet;
      amount = out > 0.5 ? 1 : 0;
      since = STILL;
    } else {
      if (snippet !== shown && amount <= 0) {
        shown = snippet;
        typed = since = rested = 0;
      }
      const goal = snippet === shown ? out : 0;
      amount = goal > amount ? Math.min(goal, amount + dt / RISE) : Math.max(goal, amount - dt / (snippet === shown ? FALL : 0.4));
      since += dt;
      if (before <= 0 && amount > 0) {
        since = 0;
        // A press has already been answered at once.
        if (!run) {
          heard.enter = true;
          ripple(SOURCE, 1);
        }
      }
      heard.done = before < 0.97 && amount >= 0.97;
    }
    pressed = false;
    heard.out = amount;

    const length = pane.letters[shown].length;
    const now = beatAt(t);
    if (shown === FINALE) typed = length * ramp(SHOW.to, SHOW.to + 0.05, p);
    else if (reducedMotion) typed = p < 0.1 ? length * 0.45 : length;
    else if (run || amount > 0 || p >= SHOW.from) typed += dt * 110;
    else if (now !== beat && typed < length) {
      const stroke = keyOn(now);
      if (stroke) typed += hash(now * 5.1) > 0.35 ? 2 : 1;
      heard.key = stroke;
    }
    if (shown === 0 && !run && p < SHOW.from) typed = Math.max(typed, length * ramp(0.03, 0.42, p));
    typed = Math.min(typed, length);
    beat = now;
    // Nobody pressed: after a while he moves on to the next idea by himself.
    rested = typed >= length && amount <= 0 ? rested + dt : 0;
    if (rested > 8 && p < 0.38 && !run) {
      shown = (shown + 1) % ideas.length;
      typed = rested = since = 0;
    }
  };

  const aimCamera = (k: number[], x: number, y: number, z: number) => {
    camera.position.set(k[0] + x, k[1] + y, k[2] + z);
    camera.lookAt(aim.set(k[3], k[4], k[5]));
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = -k[7];
    camera.projectionMatrix.elements[9] = -k[8];
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
  };

  /** Where an idea stands when it is out: a fixed place in the frame, upright in the room. */
  const placeHero = (p: number, tall: boolean) => {
    const idea = ideas[Math.min(shown, ideas.length - 1)];
    const free = ramp(0.5, 0.58, p);
    const distance = Math.max(0.75, camera.position.distanceTo(screen.position) * 0.56);
    const reach = 2 * Math.tan((camera.fov * Math.PI) / 360) * distance;
    const tallest = tall ? mix(0.5, 0.62, free) : 0.8;
    hero.scale = Math.min((tallest * reach) / idea.size[1], ((tall ? 0.96 : 0.56) * reach * camera.aspect) / idea.size[0]);
    const low = tall ? mix(-0.82, -0.7, free) : idea.ground ? -0.7 : -0.86;
    point.set(tall ? 0.02 : mix(0.4, 0.06, free), low, 0.5).unproject(camera).sub(camera.position);
    camera.getWorldDirection(origin);
    hero.position.copy(point).multiplyScalar(distance / point.dot(origin)).add(camera.position);
    hero.position.y += idea.base * hero.scale;
    hero.yaw = Math.atan2(camera.position.x - hero.position.x, camera.position.z - hero.position.z);
    hero.ground.copy(hero.position);
    hero.wide = idea.ground === 'sea' ? reach * Math.max(1, camera.aspect) * 0.95 : hero.scale * 0.8;
  };

  const showIdea = (index: number) => {
    ideas.forEach(({ root }, i) => (root.visible = i === index));
    const kind = ideas[index].ground;
    ground.visible = kind !== null;
    ground.material.uniforms.uSea.value = kind === 'sea' ? 1 : 0;
  };

  const update = (frame: Frame) => {
    const p = clamp(frame.progress);
    const tall = frame.aspect < 1;
    const t = frame.time;
    const { pointer, dt } = frame;
    tick++;
    lastDt = reducedMotion ? 0 : dt;
    time.value = t;
    tell(p, t, dt);
    const out = amount * amount * (3 - 2 * amount);

    // Camera. The idea takes its place before the visitor's hand moves the view, so the two part a little.
    const k = follow(tall ? TALL : WIDE, p, keyed);
    // The page's words keep their size, so on a short phone the picture starts lower.
    if (tall) k[8] -= 0.13 * clamp((800 - height / pixelSize.value) / 160) * (1 - ramp(0.43, 0.52, p));
    camera.aspect = frame.aspect;
    camera.fov = k[6] + (reducedMotion ? 0 : out * 1.5);
    aimCamera(k, 0, 0, 0);
    if (shown < ideas.length) placeHero(p, tall);
    const sway = reducedMotion ? 0 : 1;
    const near = clamp(camera.position.distanceTo(screen.position) / 3);
    aimCamera(
      k,
      (pointer.x * 0.12 * near + Math.sin(t * 0.21) * 0.012) * sway,
      (pointer.y * 0.06 * near + Math.sin(t * 0.17 + 1) * 0.008) * sway,
      0
    );
    eye.copy(camera.position);

    // Which grids are on screen, and how far the finer one has spread from the monitor.
    coarse = REFINE.filter(([, end]) => p >= end).length;
    const step = REFINE[coarse];
    const spread = step ? ramp(step[0], step[1], p) : 0;
    fine = spread > 0 ? coarse + 1 : coarse;
    point.copy(screen.position).project(camera);
    const centreX = (point.x * 0.5 + 0.5) * width, centreY = (0.5 - point.y * 0.5) * height;
    const corner = Math.hypot(Math.max(centreX, width - centreX), Math.max(centreY, height - centreY));
    const page = pagePass.uniforms;
    (page.uFront.value as Vector3).set(centreX, centreY, spread > 0 ? spread * (corner + 110 * pixelSize.value) : 0);
    page.uReveal.value = (0.4 + 0.6 * ramp(0, 0.14, p)) * frame.enter;
    // Room for the page's own words: left third, or the top of a phone.
    const free = ramp(0.49, 0.58, p);
    if (tall) calm.value.set(1, 0.33, 0.42, mix(0.15, 1, free));
    else calm.value.set(0, 0.29, 0.46, mix(0.17, 1, free));

    // Light in the visitor's hand. It appears with the first movement and rests when they do.
    home ??= [pointer.x, pointer.y];
    if (Math.hypot(pointer.x - home[0], pointer.y - home[1]) > 0.02 || pointer.down) {
      home = [pointer.x, pointer.y];
      touched = true;
      idle = 0;
    }
    idle += dt;
    const lit = !touched || reducedMotion ? 0 : idle < 2.5 ? 1 : high ? 0.8 : 0;
    presence += (lit - presence) * (1 - Math.exp(-dt * 4));
    squeeze += ((pointer.down ? 1 : 0) - squeeze) * (1 - Math.exp(-dt * 6));
    const radius = (tall ? 0.2 : 0.17) * Math.min(width, height * 1.4) * (0.75 + 0.25 * presence) * (1 + squeeze * 0.35);
    light.value.set((pointer.x * 0.5 + 0.5) * width, (0.5 - pointer.y * 0.5) * height, radius, presence);
    point.set(pointer.x, pointer.y, 0.5).unproject(camera).sub(eye).normalize();
    const far = point.z < -0.05 ? Math.min(4.5, (eye.z + 0.5) / -point.z) : 3;
    point.multiplyScalar(Math.max(0.5, far - 0.55)).add(eye);
    hand.value.set(point.x, Math.max(0.25, point.y), point.z, presence * 0.2);

    // The idea on its way between the monitor and the room.
    const idea = ideas[Math.min(shown, ideas.length - 1)];
    const struck = shown < ideas.length && idea.pose(since, pane.show(shown, typed), amount);
    if (shown === FINALE) pane.show(shown, typed);
    if (struck && amount > 0.8 && !reducedMotion) ripple(origin.copy(hero.position).setY(hero.position.y + 1.1 * hero.scale), 0.55);
    shown_.value = 1 - ramp(0.02, 0.2, amount);
    dim.value = 1 - 0.86 * out;
    heat.value = reducedMotion ? 0 : amount > 0 ? 0.9 * (1 - ramp(0.6, 1, amount)) : 0;
    glowColour.value.set(...idea.glow.colour);
    glow.value.set(hero.position.x, hero.position.y + 0.55 * idea.size[1] * hero.scale, hero.position.z, idea.glow.strength * out);

    // Enter-key waves: the front runs ahead, the text settles behind it.
    for (let i = waves.length - 1; i >= 0; i--) {
      waves[i].age += dt;
      if (waves[i].age > 2.6) waves.splice(i, 1);
    }
    const reach = Math.hypot(width, height) * 1.15;
    const ringAt = (wave: Wave, age: number) => (age <= 0 ? 0 : reach * wave.reach * (1 - Math.pow(1 - Math.min(1, age / 1.9), 2.2)));
    waveUniform.value.forEach((slot, i) => {
      const wave = waves[i];
      // A short wave ends in the middle of the page: let the inside catch up with it.
      if (wave) slot.set(wave.x, wave.y, ringAt(wave, wave.age), ringAt(wave, wave.age - 0.06 - 0.24 * wave.reach) * (1 + 0.1 * wave.age));
      else slot.set(0, 0, 0, 0);
    });

    // Life in the room.
    const typing = typed < pane.letters[shown].length && amount <= 0 && shown !== FINALE;
    const rest = ramp(0.87, 0.97, p);
    // On a phone he is seen from above and small, so his back gets a light of its own.
    person.value = tall ? 0.16 * (1 - ramp(0.44, 0.51, p)) : 0;
    flicker.value = 1 + (reducedMotion ? 0 : Math.sin(t * 1.7) * 0.012 + Math.sin(t * 4.3) * 0.006);
    breath.value = Math.sin(t * 1.35) * 0.0045;
    const nod = Math.sin(t * 0.43) * 0.018 + breath.value * 2;
    rob.pose(
      t,
      typing ? [handDip(t, -1), handDip(t, 1)] : [0, 0],
      rest,
      out * 0.12,
      [mix(0.3 + Math.sin(t * 0.19) * 0.09 * Math.sin(t * 0.11), 0.75, out) * (1 - rest * 0.4), nod + out * 0.12 + rest * 0.1]
    );
    fan.head.rotation.y = -0.1 + Math.sin(t * 0.36) * 0.5;
    fan.blades.rotation.z = -t * 2.6;

    const { column, row } = pane.caret;
    caret.value.set(column, row, reducedMotion || typing || (t * 0.92) % 1 < 0.56 ? Math.min(1, frame.enter * 1.5) : 0);
    // An evening after work: it gets late faster than he notices.
    const minutes = Math.round(21 * 60 + 40 + p * 140 + ramp(0.86, 1, p) * 55) % 1440;
    clock = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  };

  /** Draws the idea (or, at the end, all four) for the right half of the monitor. */
  const drawPicture = () => {
    const all = shown === FINALE;
    const u = ground.material.uniforms;
    (u.uFrom.value as Vector3).set(0, 0, -2.4);
    (u.uTo.value as Vector3).set(0, 0, 0);
    u.uScale.value = 1;
    u.uRun.value = 1;
    u.uSince.value = all ? time.value : since;
    const { value: hot } = heat;
    heat.value = 0;
    const { viewport } = small.buffer;
    const w = small.buffer.width, h = small.buffer.height;
    renderer.autoClear = true;
    ideas.forEach((idea, i) => {
      if (!all && i !== shown) return;
      if (all && typed < pane.letters[FINALE].length * (0.2 + i * 0.15)) return;
      showIdea(i);
      idea.pose(all ? (reducedMotion ? STILL : time.value + i) : since, all ? ALL_LINES : made.value, 0);
      idea.root.position.set(0, 0, 0);
      idea.root.rotation.y = idea.yaw;
      idea.root.scale.setScalar(1);
      (u.uWide.value as Vector2).setScalar(idea.ground === 'sea' ? 2.6 : 0.8);
      small.camera.fov = idea.small.fov * (all ? 0.86 : 1);
      small.camera.position.set(...idea.small.eye);
      small.camera.lookAt(aim.set(...idea.small.look));
      small.camera.updateProjectionMatrix();
      if (all) viewport.set((i % 2) * (w / 2), i < 2 ? h / 2 : 0, w / 2, h / 2);
      else viewport.set(0, 0, w, h);
      stage.visible = true;
      renderer.setRenderTarget(small.buffer);
      renderer.render(stage, small.camera);
      renderer.autoClear = false;
    });
    if (renderer.autoClear) {
      viewport.set(0, 0, w, h);
      renderer.setRenderTarget(small.buffer);
      renderer.clear();
    }
    heat.value = hot;
    renderer.autoClear = true;
    drawEdges(small.buffer, small.edges);
    drawCells(small.grid, small.buffer.textures[0], small.edges.texture, small.size);
    picture.value = small.grid.cells[0].texture;
  };

  /** Puts the running idea on its way from the glass to its place in the room. */
  const placeIdea = () => {
    stage.visible = letters.visible = amount > 0 && shown < ideas.length;
    if (!stage.visible) return;
    const idea = ideas[shown];
    const out = ramp(0.08, 1, amount);
    showIdea(shown);
    const { root } = idea;
    root.position.lerpVectors(SOURCE, hero.position, out);
    root.position.y += Math.sin(out * Math.PI) * 0.22 * hero.scale;
    root.scale.setScalar(mix(0.12, hero.scale, Math.pow(out, 1.35)));
    root.rotation.y = idea.yaw + hero.yaw + (1 - out) * 1.6;
    if (idea.ground) {
      // Afloat or on wheels, it stays on the ground that carries it.
      root.position.y = mix(SILL.y, hero.ground.y, out);
      const u = ground.material.uniforms;
      (u.uFrom.value as Vector3).copy(SILL);
      (u.uTo.value as Vector3).copy(hero.ground);
      (u.uWide.value as Vector2).set(ROOM.screen.width * 0.23, hero.wide);
      u.uScale.value = hero.scale;
      u.uRun.value = ramp(0.0, 0.95, amount);
      u.uSince.value = since;
    }
    root.updateMatrixWorld(true);
    letters.geometry = flights[shown];
    const u = letterMaterial.uniforms;
    (u.uIdea.value as Matrix4).copy(root.matrixWorld);
    u.uFly.value = amount;
    u.uSize.value = hero.scale;
  };

  const render = (target: WebGLRenderTarget | null) => {
    const { autoClear } = renderer;
    renderer.getClearColor(clearColour);
    const clearAlpha = renderer.getClearAlpha();
    renderer.setClearColor(black, 0);
    made.value = shown === FINALE ? ALL_LINES : pane.show(shown, typed);
    if (shown_.value > 0 || !picture.value) drawPicture();
    made.value = ALL_LINES;
    placeIdea();
    scene.updateMatrixWorld();
    planeOf(screen, ROOM.screen, screenPlane);
    planeOf(paper, ROOM.drawing, drawingPlane);

    renderer.autoClear = true;
    const from = levels[coarse], to = levels[fine], lens = levels[levels.length - 1];
    renderer.setRenderTarget(buffer);
    renderer.render(scene, camera);
    drawEdges(buffer, edges);
    for (const level of light.value.w > 0.01 ? [from, to, lens] : [from, to]) drawCells(level, colourMap, edges.texture, resolution.value);

    const u = pagePass.uniforms;
    u.tCoarse.value = from.cells[0].texture;
    u.tFine.value = to.cells[0].texture;
    u.tLens.value = lens.cells[0].texture;
    u.tCoarseAtlas.value = from.atlas.texture;
    u.tFineAtlas.value = to.atlas.texture;
    u.tLensAtlas.value = lens.atlas.texture;
    (u.uCoarse.value as Vector2).copy(from.cell);
    (u.uFine.value as Vector2).copy(to.cell);
    (u.uLensCell.value as Vector2).copy(lens.cell);
    pagePass.render(renderer, target);
    if (letters.visible) {
      renderer.autoClear = false;
      renderer.setRenderTarget(target);
      renderer.render(front, camera);
    }
    renderer.autoClear = autoClear;
    renderer.setClearColor(clearColour, clearAlpha);
  };

  return {
    resize,
    update,
    render,
    press({ progress }) {
      pressed = true;
      const running = run?.idea ?? (progress >= SHOW.from && progress < SHOW.to ? shown : null);
      if (reducedMotion && running === ideas.length - 1) run = null;
      else run = { idea: running === null ? (shown === FINALE ? 0 : shown) : (running + 1) % ideas.length, age: 0, at: progress };
    },
    audio: (context, out) => createSound(context, out, heard),
    readout: () => ({ time: clock, idea: amount > 0.08 && shown < ideas.length ? ideas[shown].name : '' }),
    dispose() {
      freeLevels();
      const geometries = new Set<BufferGeometry>(flights), materials = new Set<RawShaderMaterial>([letterMaterial]);
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        geometries.add(object.geometry);
        materials.add(object.material);
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      for (const texture of [master.texture, shapes, pane.texture, drawing]) texture.dispose();
      for (const target of [buffer, edges, small.buffer, small.edges, ...small.grid.cells]) target.dispose();
      [edgePass, cellPass, pagePass].forEach((pass) => pass.dispose());
    },
  };
};

/** A flat grid: x across from -1 to 1, y along from 0 to 1. The shader lays it out. */
function buildStrip(across: number, along: number): BufferGeometry {
  const positions: number[] = [], indices: number[] = [];
  for (let j = 0; j <= along; j++) {
    for (let i = 0; i <= across; i++) {
      positions.push((i / across) * 2 - 1, j / along, 0);
      if (i && j) {
        const d = j * (across + 1) + i, c = d - 1, b = d - across - 1, a = b - 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  return geometry;
}

/** One small square per letter in flight: where it starts in the code, where it lands on the idea. */
function buildLetters(code: readonly { column: number; row: number; glyph: number }[], places: Float32Array, next: () => number): InstancedBufferGeometry {
  const inked = code.filter(({ glyph }) => glyph > 0);
  const count = places.length / 3;
  const start = new Float32Array(count * 3), finish = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const { column, row, glyph } = inked[i % inked.length];
    start.set([column, row, glyph], i * 3);
    finish.set([places[i * 3], places[i * 3 + 1], places[i * 3 + 2], next()], i * 4);
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('start', new InstancedBufferAttribute(start, 3));
  geometry.setAttribute('finish', new InstancedBufferAttribute(finish, 4));
  geometry.instanceCount = count;
  return geometry;
}
