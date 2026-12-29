import {
  DepthTexture,
  Group,
  HalfFloatType,
  Matrix4,
  Mesh,
  NearestFilter,
  NoColorSpace,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Euler,
  Scene,
  UnsignedIntType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type BufferGeometry,
  type IUniform,
} from 'three';
import type { Episode, EpisodeFactory, Frame } from '../types';
import { FullscreenPass } from '../fullscreen';
import { MEET } from '../meet';
import { createEndingSound } from './ending/audio';
import { Dog, REST, type Pose } from './ending/dog';
import { letterFacets } from './ending/letter';
import { Mood } from './ending/mood';
import { EYE_FRAGMENT, EYE_VERTEX, FACET_FRAGMENT, FACET_VERTEX, FINISH, FLOOR_FRAGMENT } from './ending/shaders';
import { COVER_VERTEX, PLAIN_DEPTH_FRAGMENT, PLAIN_DEPTH_VERTEX, paperMaterial } from './opening/shaders';
import { rehearse } from './opening/rehearse';

// The end: two eyes in the dark, somebody finds the switch, and there he sits.
// Folded paper under one lamp, like the opening.

const FOV = 24;
const HALF = Math.tan((FOV * Math.PI) / 360);
const SHADOWS = 1;
/** He sits turned toward the words. */
const TURN = 0.44;
const LAMP = new Vector3(-0.46, 1, 0.50).normalize();
const POOL = { x: 0.02, z: 0.02, radius: 1.34 };
/** When the lamp goes on, in `enter`. */
const SWITCH = 0.4;
/** The lower edge of the page's top bar on phones, in half screen heights. */
const ROOF = 0.85;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const blink = (a: number, b: number, x: number) => (x <= a || x >= b ? 0 : 0.5 - 0.5 * Math.cos(((x - a) / (b - a)) * Math.PI * 2));

export const createEndingEpisode: EpisodeFactory = ({ renderer, quality, reducedMotion }): Episode => {
  const high = quality === 'high';
  const scene = new Scene();
  const stand = new Group();
  stand.rotation.y = TURN;
  scene.add(stand);
  const camera = new PerspectiveCamera(FOV, 1, 0.5, 40);
  const lamp = new OrthographicCamera(-2.1, 2.1, 2.6, -2.1, 0.1, 14);
  lamp.layers.set(SHADOWS);
  lamp.position.copy(LAMP).multiplyScalar(7);
  lamp.position.y += 0.8;
  lamp.lookAt(0, 0.8, 0);
  lamp.updateMatrixWorld();

  const target = new WebGLRenderTarget(1, 1, { samples: high ? 4 : 2, type: HalfFloatType, colorSpace: NoColorSpace });
  const size = high ? 2048 : 1024;
  const shadow = new WebGLRenderTarget(size, size, { minFilter: NearestFilter, magFilter: NearestFilter, colorSpace: NoColorSpace });
  shadow.depthTexture = new DepthTexture(size, size, UnsignedIntType);

  const shared: Record<string, IUniform> = {
    tShadow: { value: shadow.depthTexture },
    uShadow: { value: new Matrix4().multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse) },
    uLamp: { value: LAMP },
    uPool: { value: new Vector3() },
    uTexel: { value: 1 / size },
    uOn: { value: 0 },
    uCircle: { value: new Vector4(POOL.x, POOL.z, POOL.radius, 0) },
    uGaze: { value: new Vector2() },
    uLid: { value: 0 },
    uSmile: { value: 0 },
  };
  const material = (vertexShader: string, fragmentShader: string) =>
    paperMaterial(vertexShader, fragmentShader, shared, high ? 14 : 8);
  const materials = {
    paper: material(FACET_VERTEX, FACET_FRAGMENT),
    eye: material(EYE_VERTEX, EYE_FRAGMENT),
    floor: material(COVER_VERTEX, FLOOR_FRAGMENT),
    shade: material(PLAIN_DEPTH_VERTEX, PLAIN_DEPTH_FRAGMENT),
  };
  const put = (parent: Group, geometry: BufferGeometry, eye = false) => {
    const seen = new Mesh(geometry, eye ? materials.eye : materials.paper);
    const thrown = new Mesh(geometry, materials.shade);
    thrown.layers.set(SHADOWS);
    seen.add(thrown);
    parent.add(seen);
    return seen;
  };

  const dog = new Dog(put);
  stand.add(dog.root);
  const floor = new Mesh(new PlaneGeometry(40, 24).rotateX(-Math.PI / 2), materials.floor);
  scene.add(floor);

  const paper = letterFacets();
  const letter = new Group();
  put(letter, paper.geometry);
  scene.add(letter);
  const onFloor = { at: new Vector3(0.66, 0.03, 0.88), turn: new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, -0.42, 'YXZ')) };
  const inMouth = { at: new Vector3(), turn: new Quaternion() };
  const grip = new Vector3(0, -0.235, 0.55);
  const hang = new Quaternion().setFromEuler(new Euler(0.10, 0, 0.05));

  const finish = new FullscreenPass(FINISH, {
    tScene: { value: target.texture },
    uEyes: { value: new Vector4() },
    uSize: { value: new Vector2() },
    uBeam: { value: new Vector4() },
    uBeamFoot: { value: 0 },
    uAspect: { value: 1 },
    uDark: { value: 1 },
    uOn: { value: 0 },
    uTime: { value: 0 },
  });

  let sound: ReturnType<typeof createEndingSound> | null = null;
  const mood = new Mood(reducedMotion, (noise, strength) => sound?.make(noise, strength));
  let aspect = 1;
  let lit = false;
  const eyes = [new Vector3(), new Vector3()];
  const spot = new Vector3();
  const face = new Vector3();
  const from = { at: new Vector3(), half: 1 };

  /** From his eyes, exactly as large as two dots in the dark, back to where all of him fits. */
  const film = (enter: number, progress: number) => {
    const phone = aspect < 1;
    const back = smooth(SWITCH + 0.03, 1, enter);
    from.at.addVectors(eyes[0], eyes[1]).multiplyScalar(0.5);
    from.half = eyes[0].distanceTo(eyes[1]) / 2 / MEET.eyes.gap;
    // On phones he has the room between the top bar and the words, which start higher on short ones.
    const words = aspect < 0.62 ? 0.18 + smooth(0.46, 0.53, aspect) * 0.28 : 0.1;
    const wide = phone ? 2.66 / (ROOF - words) : 1.84 * Math.max(1, 1.5 / aspect);
    const half = mix(from.half, wide - progress * 0.06, back);
    const x = mix(from.at.x, 0, back);
    const y = mix(from.at.y, 1.06, back);
    const z = mix(from.at.z, 0, back);
    const down = back * 0.16;
    const distance = half / HALF;
    camera.position.set(x, y + Math.sin(down) * distance, z + Math.cos(down) * distance);
    camera.lookAt(x, y, z);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    // The picture is shifted, not the view: he keeps facing the visitor.
    const shiftX = phone ? 0 : -Math.min(aspect * 0.45, aspect - 0.72) / aspect;
    const shiftY = phone ? ROOF - (2.4 - 1.06) / wide : 0;
    camera.projectionMatrix.elements[8] = -shiftX * back;
    camera.projectionMatrix.elements[9] = -shiftY * back;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
  };

  const seat: Pose = { ...REST };
  /** His body is turned, his face is not. */
  const sit = (pitch: number) => {
    Object.assign(seat, mood.pose);
    seat.yaw -= TURN;
    seat.pitch += pitch;
    dog.apply(seat);
    stand.updateMatrixWorld(true);
    dog.eye(0, eyes[0]);
    dog.eye(1, eyes[1]);
  };

  /** Onto the screen, in half screen heights. */
  const project = (point: Vector3) => {
    point.project(camera);
    point.x *= aspect;
    return point;
  };

  const update = (frame: Frame) => {
    const { enter, progress, pointer, dt } = frame;
    const on = smooth(SWITCH, SWITCH + 0.06, enter);
    const flash = 1 + 0.35 * (1 - smooth(SWITCH + 0.03, SWITCH + 0.22, enter));

    // In the dark he looks straight at you.
    const awake = smooth(SWITCH + 0.05, SWITCH + 0.35, enter);
    face.setFromMatrixPosition(dog.head.matrixWorld);
    project(face);
    mood.update(dt, (pointer.x * aspect - face.x) * awake, (pointer.y - face.y - 0.1) * awake, awake);
    sit(0.06 * awake);
    film(enter, progress);

    const hold = mood.letter;
    dog.head.localToWorld(inMouth.at.copy(grip));
    dog.head.getWorldQuaternion(inMouth.turn).multiply(hang);
    letter.position.lerpVectors(onFloor.at, inMouth.at, hold);
    letter.position.y += hold * (1 - hold) * 0.45;
    letter.quaternion.slerpQuaternions(onFloor.turn, inMouth.turn, hold);

    shared.uOn.value = on * flash;
    (shared.uGaze.value as Vector2).set(mood.gaze.x, mood.gaze.y);
    shared.uLid.value = mood.lid;
    shared.uSmile.value = mood.smile;

    const { uniforms } = finish;
    const a = project(eyes[0]);
    const b = project(eyes[1]);
    (uniforms.uEyes.value as Vector4).set(a.x, a.y, b.x, b.y);
    // Two blinks before the light.
    const shut = Math.max(blink(0.11, 0.20, enter), blink(0.24, 0.34, enter));
    (uniforms.uSize.value as Vector2).set((Math.abs(b.x - a.x) / 2) * (MEET.eyes.radius / MEET.eyes.gap), 1.02 * (1 - shut));
    uniforms.uDark.value = 1 - on;
    uniforms.uOn.value = on * flash;
    uniforms.uTime.value = frame.time;

    const foot = project(spot.set(POOL.x, 0, POOL.z)).y;
    const left = project(spot.set(POOL.x - POOL.radius * 1.12, 0, POOL.z)).x;
    const right = project(spot.set(POOL.x + POOL.radius * 1.12, 0, POOL.z)).x;
    const middle = (left + right) / 2;
    (uniforms.uBeam.value as Vector4).set(middle - 0.62 * (right - left), foot + (right - left) * 1.9, left, right);
    uniforms.uBeamFoot.value = foot;

    if (on > 0.5 !== lit) {
      lit = on > 0.5;
      sound?.make('lamp', 1);
    }
  };

  const draw = (out: WebGLRenderTarget | null) => {
    const { autoClear } = renderer;
    renderer.autoClear = true;
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(shadow);
    renderer.render(scene, lamp);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    finish.render(renderer, out);
    renderer.autoClear = autoClear;
  };

  return {
    async load() {
      await rehearse(renderer, [...Object.values(materials), finish.material], draw);
    },

    resize(width, height) {
      aspect = width / height;
      target.setSize(width, height);
      finish.uniforms.uAspect.value = aspect;
      sit(0);
      film(1, 0);
    },

    update,

    render: draw,

    press() {
      if (lit) mood.press();
    },

    cue(name) {
      mood.hold(name === 'email');
    },

    audio(context, out) {
      const voice = createEndingSound(context, out, mood);
      sound = voice;
      return {
        update: voice.update,
        dispose() {
          sound = null;
          voice.dispose();
        },
      };
    },

    readout: () => ({ dog: mood.letter > 0.5 ? 'has mail' : mood.smile > 0.5 ? 'happy' : 'waiting' }),

    dispose() {
      dog.dispose();
      paper.geometry.dispose();
      floor.geometry.dispose();
      Object.values(materials).forEach((entry) => entry.dispose());
      shadow.depthTexture?.dispose();
      shadow.dispose();
      target.dispose();
      finish.dispose();
    },
  };
};

