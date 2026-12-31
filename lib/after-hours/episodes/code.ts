import {
  AddEquation, BackSide, BoxGeometry, CustomBlending, DoubleSide, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, NoColorSpace, Object3D,
  OneFactor, PerspectiveCamera, PlaneGeometry, Quaternion, RawShaderMaterial, RedFormat, Scene, Vector3, Vector4, WebGLRenderTarget, ZeroFactor,
  TextureLoader, type IUniform, type Texture,
} from 'three';
import { now } from '../now';
import type { Episode, EpisodeFactory, Frame } from '../types';
import { Blocks, put4 } from './code/blocks';
import { aim, lastHalf, viewAt, type Door, type View } from './code/camera';
import { createKeys, type Ground, type Hand, type Shape } from './code/keys';
import { Lens, type Look } from './code/lens';
import {
  blockFragment, blockVertex, paperFragment, paperVertex, solidFragment, solidVertex, carFragment, carVertex, figureFragment, figureVertex, heightFragment, monitorFragment, plainVertex, roomFragment,
  splatFragment, splatVertex, streetFragment,
} from './code/light.glsl';
import { createPages, printLegends, strokesOf, type Pages, type Snippet, type Stroke } from './code/pages';
import { CAP, HERO, MAP, SCREEN, clamp, hash, layCity, legendFor, mix, ramp, screenWidth } from './code/plan';
import { Rob } from './code/rob';
import { printPages, type Sheets } from './code/sheets';
import { createSound, type Heard } from './code/sound';
import { SCREEN_SIZE } from './code/game';
import type { Toy } from './code/toy';
import { buildToys } from './code/toys';
import { Traffic } from './code/traffic';
import { SITE } from './code/website';

// Rob's keyboard at night, so large that it is a city. The monitor is its moon,
// the light of what he types is its traffic, and when he presses Enter the keys
// push up and become the thing he had in mind. The last one is a console, and
// the next scene already plays on it when the camera flies into its screen.

/** Seconds between two strokes: a quarter of a beat of the music. */
const STROKE = 0.15;
/** What he writes while no idea is out. */
const ROUTINE: readonly Snippet[] = ['press', 'spring'];

/** Which part of the scroll belongs to which idea, where it rises, and the moment that makes the best still. The notebook is gone before the camera flies over it. */
const IDEAS = [
  { from: 0.19, to: 0.505, x: 3.95, tallX: 3.05, z: -5.5, snippet: 'website', still: 4.6 },
  { from: 0.505, to: 0.7, x: 0.2, tallX: 0.25, z: -10, snippet: 'study', still: 8.6 },
  { from: 0.725, to: 1.01, x: 0.45, tallX: 0.3, z: -14.8, snippet: 'game', still: 3.4 },
] as const;
/** The idea with a screen, and the part of the scroll in which the next scene comes on there. */
const CONSOLE = 2, ON = { from: 0.84, to: 0.96 };
/** What is left of the monitor's light then. */
const DUSK = 0.035;
/** Units from the camera within which a cap is modelled with all its curves. */
const ROUND = 8.5;
/** Seconds an idea stays after a press, and how long it takes to rise and to fall. */
const HOLD = 6, RISE = 1.7, FALL = 0.8;
/** Blocks that are not needed wait here, far below the city. */
const AWAY = -90;
/** How much later the last block sets off than the first. */
const SPREAD = 1.4;

interface Idea {
  toy: Toy;
  x: number;
  z: number;
  /** The part of the scroll it rose in, -1 before the first one. */
  at: number;
  /** 0 not there, 1 complete. */
  out: number;
  time: number;
  /** For each block: when it leaves, where it comes from, how it lies there. */
  start: { order: number; x: number; z: number; turn: Quaternion }[];
  wave(force: number): void;
}

/** How much stronger the monitor lights the city than it looks. */
const POWER = 11;

/** What the monitor looks like. */
const GLOW = [0.8, 0.98, 1.2] as const;

const UP = new Vector3(0, 1, 0), NOWHERE = new Vector3(), STRAIGHT = new Quaternion();

export const createCodeEpisode: EpisodeFactory = ({ renderer, quality, reducedMotion }) => {
  const low = quality === 'low';
  const wide = !low || window.innerWidth > window.innerHeight;
  const city = layCity(wide);
  const keys = createKeys(city);
  const count = city.keys.length;
  const traffic = new Traffic(low ? 90 : 190, wide);
  const lens = new Lens(low);
  const camera = new PerspectiveCamera(30, 1, 0.04, 140);
  const view: View = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, angle: 30, shiftX: 0, shiftY: 0, focus: 5, blur: 1, dots: 0.5 };

  const map = (size: number, red: boolean) =>
    new WebGLRenderTarget(size, Math.round((size * MAP.depth) / MAP.width), {
      type: HalfFloatType, minFilter: red ? LinearFilter : LinearMipmapLinearFilter, magFilter: LinearFilter, colorSpace: NoColorSpace,
      generateMipmaps: !red, depthBuffer: red, ...(red && { format: RedFormat }),
    });
  const heights = map(low ? 768 : 1408, true);
  const lights = map(512, false);

  const shared = {
    tHeight: { value: heights.texture },
    tLight: { value: lights.texture },
    uMap: { value: [MAP.x, MAP.z, 1 / MAP.width, 1 / MAP.depth] },
    uScreen: { value: new Vector3(SCREEN.x, SCREEN.y, SCREEN.z) },
    uScreenHalf: { value: [11.2, SCREEN.height / 2] },
    uGlow: { value: [...GLOW] as number[] },
    uPower: { value: POWER },
    uHand: { value: new Vector4() },
    uLamp: { value: new Vector4() },
    uLampAim: { value: new Vector3(1, 0, 0) },
    uEye: { value: camera.position },
    uResolution: { value: [1, 1] },
  } satisfies Record<string, IUniform>;
  const print = { tLegends: { value: null as Texture | null }, uPaper: { value: 0 }, uDots: { value: 0.5 } };
  const play = { tPlay: { value: null as Texture | null }, uPlay: { value: new Vector4(1, 0, 0, -1) }, uPlayScale: { value: [1 / SCREEN_SIZE.wide, 1 / SCREEN_SIZE.high] }, uSharp: { value: 10 } };
  const art = { tArt: { value: null as Texture | null }, uArtScale: { value: SITE.scale }, uDone: { value: 0 } };
  const book = { tPrint: { value: null as Texture | null }, tDrawn: { value: null as Texture | null }, uDrawn: { value: 0 } };
  let sheets: Sheets | null = null;
  const page = {
    tPage: { value: null as Texture | null },
    tGuest: { value: null as Texture | null },
    uCaret: { value: new Vector4(0, 0, 1, 0) },
    uGrid: { value: [1, 1] },
    uSharp: { value: 10 },
  };

  const materials: RawShaderMaterial[] = [];
  const material = (vertexShader: string, fragmentShader: string, extra: Partial<RawShaderMaterial> & { own?: Record<string, IUniform> } = {}) => {
    const { own, ...rest } = extra;
    const made = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader, fragmentShader, uniforms: { ...shared, ...own } });
    Object.assign(made, rest);
    materials.push(made);
    return made;
  };
  const glowing = { transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const;

  // The world: caps, the shafts they ride on, the loose blocks of the ideas, and what stands around.
  // Caps near the camera are really round; the ones far away only look it.
  const near = new Blocks(count, [low ? 3 : 4, true], [1, false]);
  const distant = new Blocks(count, [2, false], [1, false]);
  const shafts = new Blocks(count, [1, false]);
  const toys = buildToys();
  const furniture = 3;
  const loose = new Blocks(toys.reduce((sum, { pieces }) => sum + pieces.length, furniture), [low ? 2 : 3, true], [1, false]);
  const block = material(blockVertex(false), blockFragment(low), { own: { ...print, ...art, ...play } });
  const altitude = material(blockVertex(true), heightFragment, { side: DoubleSide, own: { ...art, ...play } });
  const smooth = material(solidVertex, solidFragment(low), { side: DoubleSide });
  const paper = material(paperVertex, paperFragment(low), { side: DoubleSide, own: book });
  const world = new Scene(), above = new Scene(), paint = new Scene();
  const meshes: Mesh[] = [];
  const put = (scene: Scene, mesh: Mesh) => {
    mesh.frustumCulled = false;
    meshes.push(mesh);
    scene.add(mesh);
    return mesh;
  };
  for (const each of [near, distant, shafts, loose]) put(world, new Mesh(each.shells[0], block));
  for (const each of [near, distant, loose]) put(above, new Mesh(each.shells[1], altitude));
  const flat = new PlaneGeometry(1, 1), box = new BoxGeometry(1, 1, 1);
  const street = put(world, new Mesh(flat, material(plainVertex, streetFragment(low))));
  street.rotation.x = -Math.PI / 2;
  street.scale.set(130, 110, 1);
  street.position.z = -12;
  const room = put(world, new Mesh(box, material(plainVertex, roomFragment, { side: BackSide })));
  room.scale.set(126, 90, 110);
  room.position.set(0, 40, -8);
  const monitor = put(world, new Mesh(flat, material(plainVertex, monitorFragment, { own: page })));
  monitor.position.set(SCREEN.x, SCREEN.y, SCREEN.z);
  put(world, new Mesh(traffic.geometry, material(carVertex, carFragment, glowing))).renderOrder = 5;
  put(paint, new Mesh(traffic.geometry, material(splatVertex, splatFragment, { ...glowing, depthTest: false })));
  const solids = toys.map(({ solids: parts = [] }) => parts.map(({ geometry, paper: printed }) => {
    const mesh = put(world, new Mesh(geometry, printed ? paper : smooth));
    mesh.matrixAutoUpdate = false;
    return mesh;
  }));
  const rob = new Rob(material(figureVertex, figureFragment(low)));
  rob.root.scale.setScalar(0.5);
  rob.root.rotation.y = 1.02;
  world.add(rob.root);

  const jitter = Float32Array.from({ length: count * 2 }, (_, i) => (hash(i * 4.15) - 0.5) * 0.014);
  const ideas: Idea[] = toys.map((toy, index) => {
    const tallest = Math.max(...toy.pieces.map(({ at }) => at.y + 1));
    return {
      toy, x: 0, z: 0, at: -1, out: 0, time: 0,
      wave: (force) => keys.wave(ideas[index].x, ideas[index].z, force),
      start: [...toy.pieces, ...(toy.solids ?? [])].map((part, i) => ({
        order: part.order ?? clamp((('at' in part ? part.at.y + 1 : 1) / tallest) * 0.7 + hash(i * 3.1) * 0.3),
        x: (hash(i * 1.9) - 0.5) * 5,
        z: (hash(i * 2.7) - 0.5) * 4,
        turn: new Quaternion().setFromAxisAngle(new Vector3(hash(i) - 0.5, hash(i * 5.3) - 0.5, hash(i * 7.7) - 0.5).normalize(), 2.4),
      })),
    };
  });

  let pages: Pages | null = null, pagesFor = 0;
  const look: Look = { focus: 5, blur: 1, film: 1, calm: 0, bloom: 1, time: 0 };
  const heard: Heard = { key: 0, enter: false, done: false, rise: false, out: 0 };
  const hand: Hand = { x: 0, z: 0, weight: 0 };
  let pointerX = 0, pointerY = 0, moved = 0;
  /** How far the focus is drawn toward an idea. */
  let pull = 0;
  /** Whether the next scene can be shown: 0..1, so that one that loads late does not jump onto the screen. */
  let tuned = 0;
  const door: Door = { x: 0, y: 0, z: 0, wide: 1, high: 1 };
  /** How many frames wide and high the console's screen is at the end, and how much of that the next picture has to cover now. */
  const whole: [number, number] = [1, 1], spread: [number, number] = [1, 1];
  /** How far the scene has been entered. */
  let entered = 1;
  let tall = false;
  let clock = 0, lastStroke = 0;
  let snippet: Snippet = 'press', strokes: Stroke[] = strokesOf('press'), typed = 20, rest = 0, routine = 0;
  let pressed: { idea: number; left: number; at: number } | null = null, nextIdea = 0, told = -1;
  let guest = '', guestLeft = 0, lastUpdate = 0;

  const point = new Vector3(), direction = new Vector3(), scale = new Vector3();
  const turn = new Quaternion(), joint = new Quaternion();

  /** The look of every cap: colour and gloss, then legend and dish. */
  const inks = new Float32Array(count * 4), prints = new Float32Array(count * 4);

  const furnish = (cellOf: (legend: string) => number) => {
    city.keys.forEach(({ legend, tone, width: w }, i) => {
      const shade = 0.021 + hash(i * 4.7) * 0.016;
      if (tone === 'red') put4(inks, i, 1, 0.0137, 0.0467, 0.62);
      else if (tone === 'paper') put4(inks, i, 0.78, 0.755, 0.7, 0.42);
      else put4(inks, i, shade, shade * 0.985, shade * 0.96, 0.5 + hash(i) * 0.2);
      put4(prints, i, i === city.hero ? -2 : cellOf(legend), 0, w > 2.4 ? 0.02 : CAP.dish, 0);
      put4(shafts.ink, i, 0.03, 0.029, 0.028, 0.35);
      put4(shafts.print, i, -1, 0, 0, 0);
    });
    let slot = furniture;
    for (const { pieces } of toys) {
      for (const { colour, gloss, thin, size, art: cut } of pieces) {
        put4(loose.ink, slot, colour.r, colour.g, colour.b, gloss);
        if (cut) put4(loose.print, slot++, -10 - Math.round(cut.u * 4095) * 4096 - Math.round(cut.v * 4095), cut.down, 0, 1);
        else put4(loose.print, slot++, -1, 0, Math.min(0.022, size.y * 0.12), thin);
      }
    }
    // The Mac mini is a hill in the skyline, with its small white light; the monitor has a thin black case.
    put4(loose.ink, 0, 0.075, 0.077, 0.08, 0.7);
    put4(loose.place, 0, -17.2, 0, -31, 0.02);
    put4(loose.size, 0, 6.6, 2.7, 6.6, 0.42);
    put4(loose.ink, 1, 0.012, 0.012, 0.013, 0.5);
    put4(loose.ink, 2, 3, 3, 3, -1);
    put4(loose.place, 2, -14.6, 0.9, -27.68, 0);
    put4(loose.size, 2, 0.09, 0.09, 0.04, 0.03);
    for (let i = 0; i < furniture; i++) put4(loose.print, i, -1, 0, 0, 0);
  };

  const begin = (name: Snippet) => {
    snippet = name;
    strokes = strokesOf(name);
    typed = strokes.findIndex(({ character }) => character === '\n'); // the comment is there at once
    rest = 2;
    if (pages) page.tPage.value = pages.pages[name];
  };

  /** Of all keys with this legend, the one the camera sees best. */
  const nearest = (legend: string) => {
    let best = -1, least = Infinity;
    for (let i = 0; i < count; i++) {
      if (city.keys[i].legend !== legend) continue;
      point.set(city.keys[i].x, keys.y[i] + CAP.height, city.keys[i].z).project(camera);
      const outside = Math.max(0, Math.abs(point.x) - 0.9) + Math.max(0, Math.abs(point.y) - 0.92) + (point.z > 1 ? 20 : 0);
      const cost = outside * 6 + Math.abs(point.x - 0.15) * 0.5 + Math.abs(point.y + 0.5) + hash(i + typed) * 0.3;
      if (cost < least) [best, least] = [i, cost];
    }
    return best;
  };

  const strike = (key: number, force: number, loud: number) => {
    if (key < 0) return;
    keys.press(key, force);
    traffic.send(city.keys[key]);
    heard.key = Math.max(heard.key, loud);
  };

  /** One quarter of a beat has passed. He does not hit a key on every one of them. */
  const stroke = (step: number, busy: boolean) => {
    if (rest > 0) {
      rest--;
      return;
    }
    if (typed >= strokes.length) {
      begin(ROUTINE[routine++ % ROUTINE.length]);
      return;
    }
    if (step % 4 !== 0 && hash(step * 3.3) < 0.2) return;
    for (let i = 0; i < (busy ? 2 : 1) && typed < strokes.length; i++) {
      const { character } = strokes[typed++];
      if (character === '\n') {
        strike(city.enter, 3, 0);
        // He types in silence. Only the visitor's own keys can be heard.
      } else strike(nearest(legendFor(character)), 2.6, 0);
    }
    if (typed === strokes.length) {
      heard.done = !ROUTINE.includes(snippet);
      rest = 22;
    }
  };

  const wake = (index: number, x: number, z: number) => {
    const idea = ideas[index];
    // It stands on a key, not between two. The wide ones raise a table of keys and can stand anywhere.
    const at = idea.toy.level ? { x, z } : city.keys.reduce((best, key) => (Math.hypot(key.x - x, key.z - z) < Math.hypot(best.x - x, best.z - z) ? key : best));
    Object.assign(idea, { x: at.x, z: at.z, time: reducedMotion ? IDEAS[index].still : 0 });
    begin(IDEAS[(told = index)].snippet);
    keys.press(city.enter, 7);
    keys.wave(at.x, at.z, 1.1);
    heard.enter = heard.rise = true;
  };

  const ray = (x: number, y: number, level: number, farthest: number) => {
    point.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    const t = point.y < -0.01 ? Math.min(farthest, (level - camera.position.y) / point.y) : farthest;
    return point.multiplyScalar(t).add(camera.position);
  };

  /** Lets the ideas come and go. Only one stands in the city at a time. */
  const dream = (p: number, dt: number, back: boolean) => {
    let scrolled = -1, others = 0;
    const haste = 1 + 3 * ramp(ON.from, 1, p); // the camera is about to fly in, whoever scrolls that fast
    for (let i = 0; i < IDEAS.length; i++) if (p >= IDEAS[i].from && p < IDEAS[i].to) scrolled = i;
    if (p > ON.from) pressed = null; // nothing takes the console away while the next scene is on it
    if (pressed && ((pressed.left -= dt) <= 0 || (scrolled >= 0 && scrolled !== pressed.at))) pressed = null; // its time is up, or the scroll went on
    const wanted = pressed ? pressed.idea : scrolled;
    for (let i = 0; i < ideas.length; i++) if (i !== wanted) others = Math.max(others, ideas[i].out);
    heard.out = 0;
    for (let i = 0; i < ideas.length; i++) {
      const idea = ideas[i];
      // One that rose where somebody pressed has to go down again before it can stand in its own place.
      const astray = !pressed && idea.at !== scrolled;
      // Whoever comes back out of the next scene comes out of the console, so it has to be there at once.
      if (back) idea.out = i === scrolled && !astray ? 1 : 0;
      if (i !== wanted || astray) idea.out = dt === 0 ? 0 : Math.max(0, idea.out - (dt / FALL) * haste);
      if (i === wanted && (idea.out === 0 ? others <= 0.3 : !astray)) {
        if (idea.out === 0) {
          idea.at = scrolled;
          const place = IDEAS[scrolled] ?? ray(tall ? 0 : 0.35, -0.42, 0.8, tall ? 15 : 13);
          wake(i, tall && 'tallX' in place ? place.tallX : place.x, place.z);
        } else if (told !== i) begin(IDEAS[(told = i)].snippet); // called back before it was gone
        idea.out = dt === 0 || back ? 1 : Math.min(1, idea.out + (dt / RISE) * haste);
      }
      idea.time += dt;
      heard.out = Math.max(heard.out, idea.out);
    }
  };

  const shapes: Shape[] = ideas.map((idea) => (x: number, z: number, out: Ground) => {
    if (idea.out === 0) return;
    const size = idea.toy.root.scale.x;
    idea.toy.ground((x - idea.x) / size, (z - idea.z) / size, idea.time, out);
    out.hold *= idea.out * idea.out * (3 - 2 * idea.out);
  });
  // The city ducks where the camera flies.
  shapes.push((x, z, out) => {
    const dx = x - view.x, dz = z - view.z;
    const sin = Math.sin(view.yaw), cos = Math.cos(view.yaw);
    const ahead = -sin * dx - cos * dz, aside = Math.abs(cos * dx - sin * dz);
    out.height = Math.max(0, view.y - CAP.height - 0.75);
    const his = Math.abs(x - HERO.x) + Math.abs(z - HERO.z) < 0.2;
    out.hold = his && entered < 1 ? 0 : ramp(2.4, 1.2, out.height) * ramp(4.6, 2.6, ahead) * ramp(-1.6, -0.6, ahead) * ramp(2.4, 1.2, aside);
  });

  /** One part on its way from a key to its place: leaves where it is in `point` and `turn` and returns its size, 0 before it sets off. */
  const fly = ({ x, z, start, out }: Idea, index: number, on: Object3D, at: Vector3, lies: Quaternion) => {
    const from = start[index];
    const t = clamp(out * (1 + SPREAD) - from.order * SPREAD);
    if (t <= 0) return 0;
    on.matrixWorld.decompose(point, joint, scale);
    point.copy(at).applyMatrix4(on.matrixWorld);
    joint.multiply(lies);
    const there = ramp(0.08, 0.82, t), back = t - 1;
    point.x = mix(x + from.x, point.x, there);
    point.z = mix(z + from.z, point.z, there);
    // Up out of the street, a little too high, then down into its place.
    point.y = mix(-0.4, point.y, 1 + 2.3 * back * back * back + 1.3 * back * back) + Math.sin(Math.PI * t) * 0.5;
    turn.copy(from.turn).slerp(joint, ramp(0.2, 0.9, t));
    return ramp(0, 0.2, t) * scale.x;
  };

  /** Puts every block of every idea where it is on its way from a key to its place. */
  const assemble = () => {
    let slot = furniture;
    let lamp = 0;
    for (let n = 0; n < ideas.length; n++) {
      const idea = ideas[n];
      const { toy, out } = idea;
      if (out === 0) {
        for (let i = 0; i < toy.pieces.length; i++) put4(loose.place, slot++, 0, AWAY, 0, 0);
        for (const mesh of solids[n]) mesh.visible = false;
        continue;
      }
      const size = tall ? toy.tall ?? 1 : 1;
      toy.root.scale.setScalar(size);
      toy.root.position.set(idea.x, (toy.level ?? 0) * (1 - size), idea.z);
      toy.pose(idea.time, idea.wave, tall);
      if (toy.name === 'Website') art.uDone.value = toy.done ?? 1;
      if (toy.name === 'Studying') book.uDrawn.value = toy.done ?? 1;
      toy.root.updateMatrixWorld(true);
      if (toy.lamp) {
        toy.lamp.matrixWorld.decompose(point, joint, scale);
        lamp = scale.x * ramp(0.7, 1, out);
        shared.uLamp.value.set(point.x, point.y, point.z, lamp);
        shared.uLampAim.value.set(1, -0.16, 0).normalize().applyQuaternion(joint);
      }
      for (let i = 0; i < toy.pieces.length; i++, slot++) {
        const piece = toy.pieces[i];
        const grown = fly(idea, i, piece.joint, piece.at, piece.turn);
        if (grown < 0.01) {
          put4(loose.place, slot, 0, AWAY, 0, 0);
          continue;
        }
        direction.copy(UP).applyQuaternion(turn).multiplyScalar(-piece.size.y * 0.5 * grown);
        point.add(direction);
        put4(loose.place, slot, point.x, point.y, point.z, Math.min(0.012, piece.size.x * 0.08));
        put4(loose.size, slot, piece.size.x * grown, piece.size.y * grown, piece.size.z * grown, piece.radius);
        put4(loose.turn, slot, turn.x, turn.y, turn.z, turn.w);
        if (piece.art) loose.print[slot * 4 + 3] = grown;
        if (piece.tile) {
          const { u, v, on } = piece.tile;
          put4(loose.print, slot, on ? -10 - Math.round(u * 4095) * 4096 - Math.round(v * 4095) : -1, on ? -1 : 0, 0, on ? grown : 0);
        }
      }
      solids[n].forEach((mesh, i) => {
        const grown = fly(idea, toy.pieces.length + i, toy.solids![i].joint, NOWHERE, STRAIGHT);
        mesh.visible = grown > 0.01;
        mesh.matrix.compose(point, turn, scale.setScalar(grown));
        mesh.matrixWorldNeedsUpdate = true;
      });
    }
    if (lamp === 0) shared.uLamp.value.w = 0;
    loose.commit(loose.capacity, false);
  };

  const layCaps = () => {
    let close = 0, far = 0;
    for (let i = 0; i < count; i++) {
      const { x, z, width: w } = city.keys[i];
      const y = keys.y[i];
      const dx = x - view.x, dy = y - view.y, dz = z - view.z;
      const round = dx * dx + dy * dy + dz * dz < ROUND * ROUND;
      const into = round ? near : distant, at = round ? close++ : far++;
      const still = i === city.hero ? 0 : 1;
      put4(into.place, at, x, y, z, CAP.taper);
      put4(into.size, at, w - CAP.gap, CAP.height, 1 - CAP.gap, CAP.fillet);
      put4(into.turn, at, still * (keys.tiltX[i] * 0.5 + jitter[i * 2]), 0, still * (keys.tiltZ[i] * 0.5 + jitter[i * 2 + 1]), 1);
      put4(into.ink, at, inks[i * 4], inks[i * 4 + 1], inks[i * 4 + 2], inks[i * 4 + 3]);
      put4(into.print, at, prints[i * 4], keys.glow[i], prints[i * 4 + 2], 0);
      put4(shafts.place, i, x, -0.05, z, 0);
      put4(shafts.size, i, w - 0.3, y + 0.12, 0.7, 0.03);
    }
    near.commit(close, true);
    distant.commit(far, true);
    shafts.commit(count, false);
  };

  const typeAlong = (event: KeyboardEvent) => {
    const { key, target } = event;
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || !/^[a-z]$/i.test(key)) return;
    if (target instanceof HTMLElement && (target.isContentEditable || target.matches('input, textarea, select'))) return;
    if (performance.now() - lastUpdate > 250) return;
    strike(nearest(key.toUpperCase()), 6, 1);
    guest += key.toLowerCase();
    guestLeft = 7;
    pages?.greet(guest);
  };
  const listening = new AbortController();
  window.addEventListener('keydown', typeAlong, { signal: listening.signal });

  const write = async (aspect: number) => {
    pagesFor = aspect;
    const fresh = await createPages(aspect);
    if (listening.signal.aborted || pagesFor !== aspect) {
      fresh.dispose();
      return;
    }
    [fresh.guest, ...Object.values(fresh.pages)].forEach((texture) => renderer.initTexture(texture));
    pages?.dispose();
    pages = fresh;
    page.tPage.value = fresh.pages[snippet];
    page.tGuest.value = fresh.guest;
    page.uGrid.value = [fresh.columns, fresh.rows];
    fresh.greet(guest);
  };

  const draw = (into: WebGLRenderTarget | null) => {
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(heights);
    renderer.render(above, camera);
    renderer.setRenderTarget(lights);
    renderer.render(paint, camera);
    renderer.setRenderTarget(lens.scene);
    renderer.render(world, camera);
    lens.render(renderer, into, look);
  };

  /** Everything the graphics card needs is there before the first picture is asked for. */
  const warmUp = async () => {
    const compile = (scene: Scene, into: WebGLRenderTarget) => {
      renderer.setRenderTarget(into);
      return renderer.compileAsync(scene, camera);
    };
    const ready = [compile(above, heights), compile(paint, lights), compile(world, lens.scene), compile(lens.passes, heights)];
    renderer.setRenderTarget(null);
    await Promise.all(ready);
    if (listening.signal.aborted) return;
    const nowhere = new WebGLRenderTarget(2, 2);
    draw(nowhere);
    renderer.setRenderTarget(null);
    nowhere.dispose();
  };

  const episode: Episode = {
    async load() {
      const [legends, site, notes] = await Promise.all([
        printLegends(city.keys), new TextureLoader().loadAsync(SITE.file), printPages(low), write(screenWidth(window.innerWidth / window.innerHeight) / SCREEN.height),
      ]);
      site.colorSpace = NoColorSpace; // the shader takes it apart itself
      site.anisotropy = low ? 4 : 8;
      art.tArt.value = site;
      sheets = notes;
      book.tPrint.value = notes.print;
      book.tDrawn.value = notes.drawn;
      [legends.texture, site, notes.print, notes.drawn].forEach((texture) => renderer.initTexture(texture));
      print.tLegends.value = legends.texture;
      furnish(legends.cellOf);
      viewAt(0, 1, 0, window.innerWidth / window.innerHeight, view, door);
      layCaps();
      assemble();
      loose.commit(loose.capacity, true);
      shafts.commit(count, true);
      traffic.update(0, 0);
      await warmUp();
    },

    resize(w, h) {
      tall = w < h;
      lens.resize(w, h, tall ? [0.7, 0.26, 0.5, 0.82] : [0.27, 0.34, 0.17, 0.76]);
      shared.uResolution.value = [w, h];
      const across = screenWidth(w / h);
      monitor.scale.set(across, SCREEN.height, 1);
      shared.uScreenHalf.value = [across / 2, SCREEN.height / 2];
      put4(loose.place, 1, 0, SCREEN.y - SCREEN.height / 2 - 0.3, SCREEN.z - 0.42, 0);
      put4(loose.size, 1, across + 0.6, SCREEN.height + 0.6, 0.7, 0.25);
      const { toy } = ideas[CONSOLE], { x, tallX, z } = IDEAS[CONSOLE], size = tall ? toy.tall ?? 1 : 1;
      const screen = toy.door!(tall);
      Object.assign(door, { x: tall ? tallX : x, y: (toy.level ?? 0) * (1 - size) + screen.y * size, z: z + screen.z * size, wide: screen.wide * size, high: screen.high * size });
      const half = lastHalf(door, w / h);
      whole[0] = door.wide / (2 * half * (w / h));
      whole[1] = door.high / (2 * half);
      const aspect = across / SCREEN.height;
      if (pages && Math.abs(aspect / pagesFor - 1) > 0.06) void write(aspect);
    },

    press({ progress }: Frame) {
      const key = city.keys.reduce((best, { x, z }, i) => {
        const far = Math.hypot(x - hand.x, z - hand.z), least = Math.hypot(city.keys[best].x - hand.x, city.keys[best].z - hand.z);
        return far < least ? i : best;
      }, 0);
      strike(key, 11, 1);
      keys.wave(city.keys[key].x, city.keys[key].z, 1);
      if (progress > ON.from) return;
      const current = IDEAS.findIndex(({ from, to }) => progress >= from && progress < to);
      if (pressed || current >= 0) nextIdea = ((pressed?.idea ?? current) + 1) % IDEAS.length;
      pressed = { idea: nextIdea, left: HOLD, at: current };
      nextIdea = (nextIdea + 1) % IDEAS.length;
    },

    update(frame) {
      const { progress: p, enter, leave, dt, pointer, next, aspect, time } = frame;
      const away = performance.now() - lastUpdate > 250;
      lastUpdate = performance.now();
      const settle = (speed: number) => (dt > 0 ? 1 - Math.exp(-dt * speed) : 1);

      entered = enter;
      viewAt(p, enter, leave, aspect, view, door);
      const free = reducedMotion ? 0 : ramp(0.7, 1, enter) * (1 - ramp(0, 0.3, leave));
      aim(camera, view, aspect, (pointer.x * 0.16 + Math.sin(time * 0.23) * 0.03) * free, (pointer.y * 0.08 + Math.sin(time * 0.19 + 1) * 0.02) * free);

      clock += dt;
      const step = Math.floor(clock / STROKE);
      if (step !== lastStroke && dt > 0 && enter > 0.8) stroke(step, heard.out > 0 && snippet !== 'press' && snippet !== 'spring');
      lastStroke = step;
      if (guestLeft > 0 && (guestLeft -= dt) <= 0) {
        guest = '';
        pages?.greet('');
      }

      // The visitor's hand passes over the keys and rests when they do.
      if (Math.abs(pointer.x - pointerX) + Math.abs(pointer.y - pointerY) > 0.0015) moved = 1.6;
      pointerX = pointer.x;
      pointerY = pointer.y;
      moved -= dt;
      hand.weight += ((moved > 0 || pointer.down ? free : 0) - hand.weight) * settle(4);
      ray(pointer.x, pointer.y, 0.9, 26);
      hand.x = point.x;
      hand.z = point.z;
      shared.uHand.value.set(hand.x, 1.75, hand.z, hand.weight * 1.5);

      const back = away && leave > 0;
      dream(p, dt, back);
      tuned = next ? (back ? 1 : Math.min(1, tuned + dt / 0.9)) : 0;
      const over = Math.min(ramp(ON.from, ON.to, p) * 0.35 + clamp((p - ON.from) / (ON.to - ON.from)) * 0.65, tuned);
      ideas[CONSOLE].toy.over = over;
      if (next) {
        // The picture was drawn for the spread of the last frame. The console may have turned upright since.
        const [right, up] = [whole[0] / frame.spread[0], whole[1] / frame.spread[1]];
        if (tall) play.uPlay.value.set(0, right, up, 0);
        else play.uPlay.value.set(right, 0, 0, -up);
        play.tPlay.value = next;
      }
      const seen = 1 + ((view.z - door.z) * Math.tan((view.angle * Math.PI) / 360) / lastHalf(door, aspect) - 1) * 1.2;
      whole.forEach((most, i) => (spread[i] = leave > 0 ? Math.max(1, Math.min(most, seen)) : most));
      if (reducedMotion) typed = strokes.length;
      keys.update(dt, hand, shapes);
      traffic.update(time + 40, dt);
      layCaps();
      assemble();
      rob.root.position.set(HERO.x - 0.2, keys.top(city.hero) + 0.03, HERO.z - 0.19);
      rob.update(time);

      // The lens follows whatever stands in the city.
      let standing = -1;
      for (let i = 0; i < ideas.length; i++) if (ideas[i].out > (standing < 0 ? 0 : ideas[standing].out)) standing = i;
      const idea = ideas[standing];
      const wish = idea ? (Math.hypot(idea.x - view.x, view.y - 2, idea.z - view.z) - view.focus) * idea.out : 0;
      pull += (wish - pull) * settle(4);
      look.focus = Math.max(0.05, view.focus + pull * ramp(0.8, 1, enter) * (1 - ramp(0, 0.3, leave)));
      look.blur = view.blur;
      look.film = ramp(0, 0.4, enter) * (1 - ramp(0.7, 1, leave));
      look.calm = 0.6 * ramp(0.45, 1, enter) * (1 - ramp(0.45, 0.54, p));
      look.bloom = 1 - ramp(0.6, 1, leave);
      look.time = time;

      const caret = strokes[typed - 1];
      page.uCaret.value.set(caret?.column ?? 2, caret?.row ?? 2, typed < strokes.length || Math.floor(clock * 1.7) % 2 === 0 ? 1 : 0, (pages?.rows ?? 4) - 2);
      page.uSharp.value = look.focus * 1.06;
      play.uSharp.value = look.focus;
      // The room goes dark for the next scene, like a cinema.
      const light = mix(1, DUSK, ramp(0.1, 1, over));
      GLOW.forEach((value, i) => (shared.uGlow.value[i] = value * light));
      print.uPaper.value = 1 - ramp(0.03, 0.32, enter);
      print.uDots.value = view.dots;
    },

    spread,
    render: draw,

    audio: (context, out) => createSound(context, out, heard),
    readout: () => ({ time: now().text, idea: ideas.find(({ out }) => out > 0.5)?.toy.name ?? '' }),

    dispose() {
      listening.abort();
      pages?.dispose();
      print.tLegends.value?.dispose();
      art.tArt.value?.dispose();
      sheets?.dispose();
      toys.forEach(({ solids: parts }) => parts?.forEach(({ geometry }) => geometry.dispose()));
      [near, distant, shafts, loose, traffic, lens, rob, heights, lights, flat, box].forEach((each) => each.dispose());
      materials.forEach((each) => each.dispose());
    },
  };
  return episode;
};
