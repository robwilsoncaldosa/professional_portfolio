import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  GLSL3,
  Group,
  HalfFloatType,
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
} from 'three';
import type { EpisodeFactory, Frame } from '../types';
import { FullscreenPass } from '../fullscreen';
import { createAtlas, createMaster, type Atlas } from './code/atlas';
import { buildBody, buildCat, buildDog, buildHand, buildHead, buildRoom } from './code/models';
import {
  CARET_FRAGMENT,
  CARET_VERTEX,
  CELL_FRAGMENT,
  EDGE_FRAGMENT,
  PAGE_FRAGMENT,
  PLANE_VERTEX,
  ROOM,
  SCREEN_FRAGMENT,
  SHEET_FRAGMENT,
  SHEET_VERTEX,
  SURFACE_FRAGMENT,
  SURFACE_VERTEX,
  WINDOW_FRAGMENT,
} from './code/shaders';
import { createSound } from './code/sound';
import { CARET, createEditor, createLog, createPage, createWoven } from './code/source';
import { follow, type Key } from './code/track';
import { handDip } from './code/typing';

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const ramp = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Glyph heights in CSS pixels, coarse to fine, and the scroll range over which each finer grid takes over. */
const SIZES = { wide: [14, 12, 10, 8.5, 7.4], tall: [10.6, 9.6, 8.8, 8, 7.2] };
const REFINE: [number, number][] = [[0.24, 0.33], [0.35, 0.44], [0.46, 0.54], [0.56, 0.63]];

const LETTER = new Vector2(ROOM.screen.width / 50, ROOM.screen.height / 15);
const CARET_AT = new Vector3(
  ROOM.screen.x + (CARET.column + 0.5) * LETTER.x - ROOM.screen.width / 2,
  ROOM.screen.y + ROOM.screen.height / 2 - (CARET.row + 0.5) * LETTER.y,
  ROOM.screen.z
);
const SIDE_SIZE = new Vector3(ROOM.side.width, ROOM.side.height, 1);
/** How far the last flight goes, in metres of source code. */
const FLIGHT = 3.3;

const WIDE: Key[] = [
  [0, 1.28, 1.56, 2.62, -0.2, 1.1, 0.05, 36, 0.27, -0.03],
  [0.25, 1.18, 1.52, 2.32, -0.2, 1.1, 0.02, 36, 0.27, -0.03],
  [0.45, 0.78, 1.43, 1.42, -0.1, 1.11, -0.25, 36, 0.16, 0],
  [0.6, 0.24, 1.23, 0.62, -0.05, 1.1, -0.42, 36, 0.04, 0],
  [0.7, CARET_AT.x, CARET_AT.y, 0.2, CARET_AT.x, CARET_AT.y, -0.42, 36, 0, 0],
];
const TALL: Key[] = [
  [0, 1.2, 1.62, 3.0, -0.16, 1.06, 0, 45, 0.06, -0.4],
  [0.25, 1.12, 1.56, 2.6, -0.16, 1.06, 0, 45, 0.06, -0.4],
  [0.45, 0.78, 1.46, 1.6, -0.1, 1.08, -0.25, 45, 0, -0.32],
  [0.6, 0.22, 1.24, 0.72, -0.05, 1.1, -0.42, 46, 0, -0.12],
  [0.7, CARET_AT.x, CARET_AT.y, 0.05, CARET_AT.x, CARET_AT.y, -0.42, 46, 0, 0],
];

interface Level {
  cell: Vector2;
  css: number;
  atlas: Atlas;
  /** Ping-pong pair: this frame's characters and last frame's. */
  cells: [WebGLRenderTarget, WebGLRenderTarget];
  drawn: number;
  /** Cells that hold the caret and the first character of the log. */
  caret: Vector2;
  log: Vector2;
}

interface Wave {
  x: number;
  y: number;
  age: number;
}

export const createCodeEpisode: EpisodeFactory = ({ renderer, quality, reducedMotion }) => {
  const high = quality === 'high';
  const { atlas: master, shapes } = createMaster();
  const page = createPage();
  const woven = createWoven();
  const editor = createEditor();
  const log = createLog();

  // The room, drawn as an ordinary scene into colour + shape buffers.
  const scene = new Scene();
  const camera = new PerspectiveCamera(36, 1, 0.03, 14);
  const flicker = { value: 1 };
  const time = { value: 0 };
  const logScroll = { value: 0 };
  const surface = (breath = { value: 0 }) =>
    new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: SURFACE_VERTEX,
      fragmentShader: SURFACE_FRAGMENT,
      uniforms: { uBreath: breath, uFlicker: flicker },
      side: DoubleSide,
    });
  const still = surface();
  const breaths = { rob: { value: 0 }, dog: { value: 0 }, cat: { value: 0 } };
  const room = new Mesh(buildRoom(), still);
  const body = new Mesh(buildBody(), surface(breaths.rob));
  const head = new Mesh(buildHead(), still);
  const hands = [-1, 1].map((side) => new Mesh(buildHand(side), still));
  const dog = new Mesh(buildDog(), surface(breaths.dog));
  const cat = new Mesh(buildCat(), surface(breaths.cat));
  const rob = new Group();
  rob.position.x = ROOM.rob.x;
  head.position.set(0, 1.135, 0.272);
  rob.add(body, head, ...hands);
  // Mirrored so the head points away from Rob and stays in view.
  dog.position.set(-0.93, ROOM.desk.y, -0.17);
  dog.scale.set(-1.08, 1.08, 1.08);
  dog.rotation.y = 0.3;
  cat.position.set(0.42, ROOM.desk.y, -0.04);
  scene.add(room, rob, dog, cat);

  const screenMaterial = (text: typeof editor, scroll: { value: number }, gain: number) =>
    new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: PLANE_VERTEX,
      fragmentShader: SCREEN_FRAGMENT,
      uniforms: {
        tText: { value: text.texture },
        tMaster: { value: master.texture },
        uText: { value: new Vector2(text.columns, text.rows) },
        uScroll: scroll,
        uFlicker: flicker,
        uGain: { value: gain },
      },
    });
  const mainScreen = new Mesh(new PlaneGeometry(ROOM.screen.width, ROOM.screen.height), screenMaterial(editor, { value: 0 }, 1));
  mainScreen.position.set(ROOM.screen.x, ROOM.screen.y, ROOM.screen.z);
  const sideScreen = new Mesh(new PlaneGeometry(ROOM.side.width, ROOM.side.height), screenMaterial(log, logScroll, 0.8));
  sideScreen.position.set(ROOM.side.x, ROOM.side.y, ROOM.side.z);
  sideScreen.rotation.y = ROOM.side.turn;
  const pane = new Mesh(
    new PlaneGeometry(ROOM.window.right - ROOM.window.left, ROOM.window.top - ROOM.window.bottom),
    new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: PLANE_VERTEX, fragmentShader: WINDOW_FRAGMENT, uniforms: { uTime: time } })
  );
  pane.position.set((ROOM.window.left + ROOM.window.right) / 2, (ROOM.window.top + ROOM.window.bottom) / 2, -0.95);
  scene.add(mainScreen, sideScreen, pane);
  scene.updateMatrixWorld();

  const buffer = new WebGLRenderTarget(1, 1, { count: 2, type: HalfFloatType, samples: high ? 4 : 0 });
  const [colourMap, shapeMap] = buffer.textures;
  colourMap.minFilter = LinearMipmapLinearFilter;
  colourMap.generateMipmaps = true;
  shapeMap.minFilter = shapeMap.magFilter = LinearFilter;
  const edges = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });

  const edgePass = new FullscreenPass(EDGE_FRAGMENT, { tShape: { value: shapeMap }, uTexel: { value: new Vector2() } });
  const resolution = { value: new Vector2(1, 1) };
  const editorPlane = new Matrix3();
  const logPlane = new Matrix3();
  const textSize = { value: new Vector4(editor.columns, editor.rows, log.columns, log.rows) };
  const cellPass = new FullscreenPass(CELL_FRAGMENT, {
    tColor: { value: colourMap },
    tEdge: { value: edges.texture },
    tPrevious: { value: null },
    tShapes: { value: shapes },
    tEditor: { value: editor.texture },
    tLog: { value: log.texture },
    uResolution: resolution,
    uCell: { value: new Vector2() },
    uKeep: { value: 0 },
    uSide: { value: 0 },
    uEditorPlace: { value: new Vector4() },
    uLogPlace: { value: new Vector4() },
    uLarge: { value: new Vector2() },
    uTextSize: textSize,
  });
  const light = { value: new Vector4(0, 0, 1, 0) };
  const waveUniform = { value: [new Vector4(), new Vector4(), new Vector4()] };
  const calm = { value: new Vector4() };
  const pixelSize = { value: 1 };
  const pagePass = new FullscreenPass(PAGE_FRAGMENT, {
    tCoarse: { value: null },
    tFine: { value: null },
    tLens: { value: null },
    tCoarseAtlas: { value: null },
    tFineAtlas: { value: null },
    tLensAtlas: { value: null },
    tPage: { value: woven.texture },
    tColor: { value: colourMap },
    tEditor: { value: editor.texture },
    tLog: { value: log.texture },
    tMaster: { value: master.texture },
    uEditorPlane: { value: editorPlane },
    uLogPlane: { value: logPlane },
    uTextSize: textSize,
    uLogScroll: logScroll,
    uResolution: resolution,
    uCoarse: { value: new Vector2() },
    uFine: { value: new Vector2() },
    uLensCell: { value: new Vector2() },
    uPage: { value: new Vector2(woven.columns, woven.rows) },
    uFront: { value: new Vector3() },
    uLight: light,
    uWaves: waveUniform,
    uReveal: { value: 1 },
    uTime: time,
    uGlyphs: { value: 1 },
    uPixel: pixelSize,
    uCalm: calm,
  });

  // The page that folds open, drawn far to near so ridges hide what is behind them.
  const sheetMaterial = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: SHEET_VERTEX,
    fragmentShader: SHEET_FRAGMENT,
    uniforms: {
      tEditor: { value: editor.texture },
      tPage: { value: page.texture },
      tMaster: { value: master.texture },
      uOrigin: { value: CARET_AT },
      uLetter: { value: LETTER },
      uEditor: { value: new Vector2(editor.columns, editor.rows) },
      uPage: { value: new Vector2(page.columns, page.rows) },
      uCaretCell: { value: new Vector2(CARET.column, CARET.row) },
      uResolution: resolution,
      uOpen: { value: 0 },
      uHills: { value: 0 },
      uShow: { value: 0 },
      uFade: { value: 1 },
      uTime: time,
      uPixel: pixelSize,
      uLight: light,
      uWaves: waveUniform,
      uCalm: calm,
    },
    side: DoubleSide,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sheet = new Mesh(buildSheet(high ? 84 : 48, high ? 190 : 110), sheetMaterial);
  sheet.frustumCulled = false;
  const caretMaterial = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: CARET_VERTEX,
    fragmentShader: CARET_FRAGMENT,
    uniforms: { uCaret: { value: new Vector4() }, uResolution: resolution, uSpread: { value: 1 }, uOn: { value: 1 } },
    transparent: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthTest: false,
    depthWrite: false,
    side: DoubleSide,
  });
  const caret = new Mesh(new PlaneGeometry(1, 1), caretMaterial);
  caret.frustumCulled = false;
  caret.renderOrder = 1;
  const front = new Scene();
  front.add(sheet, caret);

  let levels: Level[] = [];
  let width = 1;
  let height = 1;
  let tick = 0;
  let coarse = 0;
  let fine = 0;
  let inRoom = true;
  let lastDt = 0;
  let clock = '01:47';
  let cellSize = 14;
  let presence = 0;
  let squeeze = 0;
  let home: [number, number] | null = null;
  let touched = false;
  let idle = 0;
  const waves: Wave[] = [];
  const keyed: number[] = new Array(9).fill(0);
  const eye = new Vector3();
  const aim = new Vector3();
  const point = new Vector3();
  const corner3 = new Vector3();
  const clip = new Matrix4();
  let letterPx = 0;
  let logLetterPx = 0;
  const black = new Color(0);
  const clearColour = new Color();

  /** Snap to the grid, but only let go of a cell once the point has clearly left it. */
  const settle = (held: Vector2, cell: Vector2, x: number, y: number) => {
    const cx = x / cell.x, cy = y / cell.y;
    if (Math.abs(held.x + 0.5 - cx) > 0.8) held.x = Math.floor(cx);
    if (Math.abs(held.y + 0.5 - cy) > 0.8) held.y = Math.floor(cy);
  };

  const freeLevels = () => {
    levels.forEach(({ atlas, cells }) => {
      atlas.texture.dispose();
      cells.forEach((target) => target.dispose());
    });
    levels = [];
  };

  /** Clip-space x, y, w of a monitor's corners, inverted: takes a pixel back to a place on the glass. */
  const planeOf = (mesh: Mesh, w: number, h: number, out: Matrix3) => {
    const m = clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld).elements;
    const u = [m[0] * w, m[1] * w, m[3] * w];
    const v = [m[4] * h, m[5] * h, m[7] * h];
    const o = [0, 1, 3].map((i, c) => m[12 + i] - u[c] / 2 - v[c] / 2);
    out.set(u[0], v[0], o[0], u[1], v[1], o[1], u[2], v[2], o[2]).invert();
  };

  const resize = (w: number, h: number) => {
    width = w;
    height = h;
    const shown = renderer.domElement.clientWidth || w;
    const dpr = w / shown;
    pixelSize.value = dpr;
    resolution.value.set(w, h);
    const scale = high ? 0.55 : 0.5;
    buffer.setSize(Math.round(w * scale), Math.round(h * scale));
    edges.setSize(buffer.width, buffer.height);
    (edgePass.uniforms.uTexel.value as Vector2).set(1 / buffer.width, 1 / buffer.height);
    freeLevels();
    for (const css of w < h ? SIZES.tall : SIZES.wide) {
      const cellHeight = Math.max(9, Math.round(css * dpr));
      const cell = new Vector2(Math.max(5, Math.round(cellHeight * 0.56)), cellHeight);
      const options = { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false } as const;
      const columns = Math.ceil(w / cell.x), rows = Math.ceil(h / cell.y);
      levels.push({
        cell,
        css: cellHeight / dpr,
        atlas: createAtlas(cell.x, cell.y),
        cells: [new WebGLRenderTarget(columns, rows, options), new WebGLRenderTarget(columns, rows, options)],
        drawn: -1,
        caret: new Vector2(-9, -9),
        log: new Vector2(-9, -9),
      });
    }
  };

  const drawCells = (level: Level, dt: number) => {
    if (level.drawn === tick) return;
    const [now, before] = [level.cells[1], level.cells[0]];
    level.cells = [now, before];
    const u = cellPass.uniforms;
    u.tPrevious.value = before.texture;
    (u.uCell.value as Vector2).copy(level.cell);
    (u.uEditorPlace.value as Vector4).set(level.caret.x, level.caret.y, CARET.column, CARET.row);
    (u.uLogPlace.value as Vector4).set(level.log.x, level.log.y, 0, -logScroll.value);
    (u.uLarge.value as Vector2).set(+(letterPx > level.cell.x), +(logLetterPx > level.cell.x));
    u.uKeep.value = level.drawn === tick - 1 && dt > 0 ? Math.exp(-dt * 17) : 0;
    level.drawn = tick;
    cellPass.render(renderer, now);
  };

  const update = (frame: Frame) => {
    const p = clamp(frame.progress);
    const tall = frame.aspect < 1;
    const t = frame.time;
    tick++;
    time.value = t;

    // Camera.
    const k = follow(tall ? TALL : WIDE, Math.min(p, 0.7), keyed);
    const settled = ramp(0.6, 0.7, p);
    const drift = reducedMotion ? 0 : 1 - settled;
    const sway = (1 - settled * 0.7) * (reducedMotion ? 0 : 1);
    eye.set(k[0], k[1], k[2]);
    aim.set(k[3], k[4], k[5]);
    camera.aspect = frame.aspect;
    // The dive starts where the monitor exactly fills the frame, whatever its shape.
    const half = Math.tan((k[6] * Math.PI) / 360);
    const fill = Math.min(ROOM.screen.height / 2 / half, ROOM.screen.width / 2 / (half * frame.aspect)) * 0.985;
    eye.z += (ROOM.screen.z + fill - k[2]) * settled;
    const flight = ramp(0.72, 0.985, p);
    const travel = flight * (FLIGHT + fill);
    eye.z -= travel;
    const open = ramp(0.69, 0.8, p);
    const hills = ramp(0.76, 0.9, p);
    // Dip towards the floor for speed, then climb over the last ridge.
    eye.y += (-0.075 * Math.sin(Math.min(1, flight * 1.5) * Math.PI) + 0.06 * ramp(0.6, 1, flight)) * open;
    eye.x += frame.pointer.x * 0.1 * sway * (0.35 + 0.65 * (1 - settled)) + Math.sin(t * 0.21) * 0.012 * drift;
    eye.y += frame.pointer.y * 0.05 * sway * (0.35 + 0.65 * (1 - settled)) + Math.sin(t * 0.17 + 1) * 0.008 * drift;

    // The caret waits on the monitor, then leads the way in.
    const lead = fill + (tall ? 0.22 : 0.3) * flight;
    point.copy(CARET_AT);
    if (p > 0.7) point.z = Math.min(CARET_AT.z, eye.z - lead);
    if (p > 0.7) aim.set(CARET_AT.x, point.y, point.z);
    camera.position.copy(eye);
    camera.lookAt(aim);
    camera.fov = k[6] + Math.abs(frame.velocity) * 7 * open * (1 - flight);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = -k[7];
    camera.projectionMatrix.elements[9] = -k[8];
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();

    // Which grids are on screen, and how far the finer one has spread.
    coarse = REFINE.filter(([, end]) => p >= end).length;
    const step = REFINE[coarse];
    const spread = step ? ramp(step[0], step[1], p) : 0;
    fine = spread > 0 ? coarse + 1 : coarse;
    inRoom = p < 0.705;
    cellSize = levels[spread > 0.5 ? fine : coarse].css;

    point.project(camera);
    const caretX = (point.x * 0.5 + 0.5) * width, caretY = (0.5 - point.y * 0.5) * height;
    const corner = Math.hypot(Math.max(caretX, width - caretX), Math.max(caretY, height - caretY));
    const page_ = pagePass.uniforms;
    (page_.uFront.value as Vector3).set(caretX, caretY, spread > 0 ? spread * (corner + 110 * pixelSize.value) : 0);
    page_.uReveal.value = (0.26 + 0.74 * ramp(0, 0.2, p)) * frame.enter;
    page_.uGlyphs.value = 1 - ramp(0.692, 0.704, p);
    // Room for the page's own words: left third, or the top of a phone.
    if (tall) calm.value.set(1, 0.26, 0.5, 0.26);
    else calm.value.set(0, 0.16, 0.48, 0.24);

    // Caret: never smaller than one cell, snapped to the grid while the room is made of cells.
    const cell = levels[coarse].cell;
    corner3.set(-0.5 + 1.5 / log.columns, 0.5 - 0.5 / log.rows, 0).multiply(SIDE_SIZE).applyMatrix4(sideScreen.matrixWorld).project(camera);
    const logX = (corner3.x * 0.5 + 0.5) * width, logY = (0.5 - corner3.y * 0.5) * height;
    for (const level of [levels[0], levels[coarse], levels[fine]]) {
      settle(level.caret, level.cell, caretX, caretY);
      settle(level.log, level.cell, logX, logY);
    }
    const distance = eye.distanceTo(p > 0.7 ? aim : CARET_AT);
    const perMetre = height / (2 * Math.tan((camera.fov * Math.PI) / 360) * distance);
    const exactW = LETTER.x * perMetre, exactH = LETTER.y * perMetre * 0.82;
    letterPx = exactW;
    logLetterPx = ((ROOM.side.width / log.columns) * height) / (2 * half * eye.distanceTo(sideScreen.position));
    const snapped = letterPx <= cell.x;
    const u = caretMaterial.uniforms;
    (u.uCaret.value as Vector4).set(
      snapped ? (levels[coarse].caret.x + 0.5) * cell.x : caretX,
      snapped ? (levels[coarse].caret.y + 0.5) * cell.y : caretY,
      Math.max(exactW, cell.x) / 2,
      Math.max(exactH, cell.y) / 2
    );
    u.uSpread.value = Math.max(exactH * 1.6, 26 * pixelSize.value);
    u.uOn.value = (reducedMotion || (t * 0.92) % 1 < 0.56 ? 1 : 0) * Math.min(1, frame.enter * 1.5);
    if (p > 0.7) cellSize = (exactH / pixelSize.value) * ramp(0.7, 0.78, p) + cellSize * (1 - ramp(0.7, 0.78, p));

    // Light in the visitor's hand. It appears with the first movement and rests when they do.
    const { pointer, dt } = frame;
    home ??= [pointer.x, pointer.y];
    if (Math.hypot(pointer.x - home[0], pointer.y - home[1]) > 0.02 || pointer.down) {
      home = [pointer.x, pointer.y];
      touched = true;
      idle = 0;
    }
    idle += dt;
    const wanted = !touched || reducedMotion ? 0 : idle < 2.5 ? 1 : high ? 0.8 : 0;
    presence += (wanted - presence) * (1 - Math.exp(-dt * 4));
    squeeze += ((pointer.down ? 1 : 0) - squeeze) * (1 - Math.exp(-dt * 6));
    const handX = (pointer.x * 0.5 + 0.5) * width, handY = (0.5 - pointer.y * 0.5) * height;
    const radius = (tall ? 0.19 : 0.15) * Math.min(width, height * 1.4) * (0.75 + 0.25 * presence) * (1 + squeeze * 0.45);
    light.value.set(handX, handY, radius, presence * (1 - ramp(0.92, 1, p)));

    // Enter-key waves: the front runs ahead, the text settles behind it.
    for (let i = waves.length - 1; i >= 0; i--) {
      waves[i].age += dt;
      if (waves[i].age > 2.6) waves.splice(i, 1);
    }
    const reach = Math.hypot(width, height) * 1.15;
    const ringAt = (age: number) => (age <= 0 ? 0 : reach * (1 - Math.pow(1 - Math.min(1, age / 1.9), 2.2)));
    waveUniform.value.forEach((slot, i) => {
      const wave = waves[i];
      if (wave) slot.set(wave.x, wave.y, ringAt(wave.age), ringAt(wave.age - 0.34));
      else slot.set(0, 0, 0, 0);
    });

    // Life in the room.
    const drive = 0.2 + p * 0.9;
    flicker.value = 1 + (reducedMotion ? 0 : Math.sin(t * 1.7) * 0.012 + Math.sin(t * 4.3) * 0.006);
    breaths.rob.value = Math.sin(t * 1.35) * 0.0045;
    breaths.dog.value = Math.pow(0.5 + 0.5 * Math.sin(t * 1.15), 1.4) * 0.016;
    breaths.cat.value = Math.pow(0.5 + 0.5 * Math.sin(t * 1.6 + 1), 1.4) * 0.008;
    head.rotation.set(-0.1 + Math.sin(t * 0.43) * 0.018 + breaths.rob.value * 2, -0.36 + Math.sin(t * 0.19) * 0.07 * Math.sin(t * 0.11), 0.02);
    hands.forEach((hand, i) => {
      const side = i ? 1 : -1;
      const dip = handDip(t, side, drive);
      hand.position.set(side * 0.13 + 0.05 + Math.sin(t * 0.7 + i * 2) * 0.012, 0.79 - dip * 0.011, -0.03);
      hand.rotation.set(-0.06 - dip * 0.16, -side * 0.12, 0);
    });
    logScroll.value = Math.floor(t / 2.8);

    const s = sheetMaterial.uniforms;
    s.uOpen.value = open;
    s.uHills.value = hills;
    s.uShow.value = ramp(0.635, 0.692, p) * frame.enter;
    s.uFade.value = 1 - ramp(0.88, 0.985, p) * 0.97;
    sheet.visible = p > 0.635;

    const minutes = Math.round(107 + p * 85);
    clock = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    if (inRoom) {
      planeOf(mainScreen, ROOM.screen.width, ROOM.screen.height, editorPlane);
      planeOf(sideScreen, ROOM.side.width, ROOM.side.height, logPlane);
      const main = corner3.copy(mainScreen.position).setX(ROOM.screen.x + ROOM.screen.width / 2).project(camera);
      const left = point.set(-0.5, 0, 0).multiply(SIDE_SIZE).applyMatrix4(sideScreen.matrixWorld).project(camera);
      cellPass.uniforms.uSide.value = ((left.x + main.x) * 0.25 + 0.5) * width;
    }
    lastDt = reducedMotion ? 0 : dt;
  };

  const render = (target: WebGLRenderTarget | null) => {
    const { autoClear } = renderer;
    renderer.getClearColor(clearColour);
    const clearAlpha = renderer.getClearAlpha();
    renderer.setClearColor(black, 0);
    renderer.autoClear = true;
    const from = levels[coarse], to = levels[fine], lens = levels[0];
    if (inRoom) {
      renderer.setRenderTarget(buffer);
      renderer.render(scene, camera);
      edgePass.render(renderer, edges);
      drawCells(from, lastDt);
      drawCells(to, lastDt);
      if (light.value.w > 0.01) drawCells(lens, lastDt);
    }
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
    renderer.autoClear = false;
    renderer.render(front, camera);
    renderer.autoClear = autoClear;
    renderer.setClearColor(clearColour, clearAlpha);
  };

  return {
    resize,
    update,
    render,
    press(frame) {
      if (reducedMotion) return;
      waves.unshift({ x: (frame.pointer.x * 0.5 + 0.5) * width, y: (0.5 - frame.pointer.y * 0.5) * height, age: 0 });
      waves.length = Math.min(waves.length, 3);
    },
    audio: createSound,
    readout: () => ({ time: clock, cell: `${Math.round(cellSize)}px` }),
    dispose() {
      freeLevels();
      for (const mesh of [room, body, head, ...hands, dog, cat, mainScreen, sideScreen, pane, sheet, caret]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      for (const { texture } of [master, page, woven, editor, log]) texture.dispose();
      shapes.dispose();
      buffer.dispose();
      edges.dispose();
      [edgePass, cellPass, pagePass].forEach((pass) => pass.dispose());
    },
  };
};

/**
 * Two strips (ceiling, floor): across, distance along the strip, which side.
 * Far rows come first. One row sits exactly on the crease where the monitor ends.
 */
function buildSheet(across: number, along: number): BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const reach = 1.9, length = 4.6, flat = 8;
  for (const side of [1, -1]) {
    const crease = (side < 0 ? 7 : 8) * LETTER.y;
    for (let row = along; row >= 0; row--) {
      const n = row <= flat ? (crease * row) / flat : crease + ((length - crease) * (row - flat)) / (along - flat);
      const start = positions.length / 3;
      for (let column = 0; column <= across; column++) {
        const x = (column / across) * 2 - 1;
        positions.push(x * reach * (0.45 + 0.55 * Math.abs(x)), n, side);
        if (row < along && column) {
          const d = start + column, c = d - 1, b = d - across - 1, a = b - 1;
          indices.push(a, c, b, b, c, d);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  return geometry;
}
