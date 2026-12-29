import { Color, PerspectiveCamera, Scene, Vector2, Vector3, type Material, type WebGLRenderTarget } from 'three';
import type { EpisodeFactory, Frame } from '../types';
import { createRideAudio, type RideSound } from './ride/audio';
import { createBike } from './ride/bike';
import { RoadPath, Spring, clamp, ease, fallBehind, mix, placeCamera } from './ride/motion';
import { createPost } from './ride/post';
import { createRider } from './ride/rider';
import { LAMP_GAP, PARKED, STREET_LIGHTS, createUniforms } from './ride/shared';
import { createSky, paintBrushTexture } from './ride/sky';
import { DIRECT_ONLY, createWorld } from './ride/world';

const FAR_AWAY = 1e5;
/** Cruising speed in m/s: about 48 km/h, which is what this road allows. */
const CRUISE = 13.2;
/** Scroll position where the brake comes off. */
const SET_OFF = 0.135;

const tone = (hex: string, k: number) => new Color(hex).multiplyScalar(k);
const LIGHT = {
  street: { key: tone('#ff8238', 2.4), low: tone('#2a2050', 0.95), mid: tone('#5f4a86', 1.0), top: tone('#b48aa8', 1.15) },
  dusk: { key: tone('#ff8238', 2.7), low: tone('#38265e', 1.0), mid: tone('#7d5a9c', 1.15), top: tone('#e39aa6', 1.35) },
  night: { key: tone('#5e6fc4', 0.45), low: tone('#0b1330', 1.0), mid: tone('#233868', 1.0), top: tone('#46629f', 1.1) },
};

export const createRideEpisode: EpisodeFactory = ({ renderer, quality, reducedMotion }) => {
  const low = quality === 'low';
  const shared = createUniforms();
  const brush = paintBrushTexture(renderer, low);
  shared.tBrush.value = brush.texture;
  const post = createPost(shared, low);
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.08, 12000);
  const bike = createBike(shared);
  const rider = createRider(bike, bike.material);
  const sky = createSky(shared);
  const world = createWorld(shared, low, post.crisp, post.smeared);
  scene.add(world.group, bike.root, sky.mesh);
  scene.matrixWorldAutoUpdate = true;

  const path = new RoadPath(shared.tPath.value.image.data as Float32Array<ArrayBuffer>);
  const lateral = new Spring(0);
  const lean = new Spring(0);
  const pitch = new Spring(0);
  const throttle = new Spring(0);
  const steering = new Spring(0);
  let speed = 0;
  /** Metres ridden since the brake came off, and in all. */
  let ridden = 0;
  let distance = 0;
  let spin = 0;
  let bayStart = FAR_AWAY;
  let bayEnd = FAR_AWAY;
  let before = 0;
  let first = true;
  let place = 'Pasil';
  let sprayClock = 0;
  /** Oncoming cars: metres ahead, lane, own speed. */
  const traffic = [{ s: 150, lane: -5.5, v: 12 }, { s: 330, lane: -5.5, v: 12 }, { s: 480, lane: -5.5, v: 12 }];
  let jeepWas = 1;
  const drift = new Vector2();
  const forward = new Vector3();
  const horizon = new Vector3();
  const sound: RideSound = { speed: 0, gas: 0, running: 0, street: 1, away: 0, passes: 0, passSide: 0, passGain: 0 };

  /** Scroll sets the least he has ridden; from there the scooter rides by itself. */
  const least = (p: number) => 42 * ease(SET_OFF, 0.235, p) + 70 * clamp((p - 0.225) / 0.08) + (reducedMotion ? Math.max(0, p - 0.28) * 900 : 0);

  function ride(p: number, step: number) {
    const from = ridden;
    if (p < 0.32 && p < before) {
      // Scrolling back brings the street back: what is left to undo shrinks with the scroll.
      const back = clamp((p - SET_OFF) / Math.max(before - SET_OFF, 1e-4));
      const extra = Math.min(ridden, 420) - least(before);
      ridden = least(p) + Math.max(0, extra) * back;
      before = p;
      return ridden - Math.min(from, 420);
    }
    before = p;
    ridden = p <= SET_OFF ? 0 : Math.max(ridden + step, least(p));
    return ridden - from;
  }

  /** Talisay waits behind the horizon until the scroll calls it, and ends ahead when the visitor turns back. */
  function layBay(p: number, moved: number) {
    bayStart -= moved;
    bayEnd -= moved;
    if (p > 0.66) {
      if (bayEnd < FAR_AWAY / 2 && bayEnd < 60) bayStart = FAR_AWAY;
      bayEnd = FAR_AWAY;
      bayStart = Math.min(bayStart, mix(620, -40, clamp((p - 0.66) / 0.10)), p > 0.78 ? -160 : FAR_AWAY);
    } else if (bayStart > 0) {
      bayStart = bayEnd = FAR_AWAY;
    } else {
      bayEnd = Math.min(bayEnd, mix(620, -60, clamp((0.66 - p) / 0.10)));
      if (bayEnd < -200) bayStart = bayEnd = FAR_AWAY;
    }
    if (bayStart < -4000 && bayStart > -FAR_AWAY) bayStart = -4000;
    shared.uBay.value.set(bayStart, bayEnd);
  }

  /** Oncoming cars keep their own pace and come round again far ahead. */
  function drive(p: number, dt: number) {
    const flowing = p > 0.27 && p < 0.93;
    traffic.forEach((t, i) => {
      const was = t.s;
      t.s -= (speed + t.v) * dt;
      if (was > 0 && t.s <= 0 && flowing && t.s > -30) {
        sound.passes += 1;
        sound.passSide = -1;
        sound.passGain = 0.42;
      }
      if (t.s < -110) t.s = 420 + 70 * i + 60 * Math.sin(distance * 0.37);
      const mesh = world.cars[i];
      const s = reducedMotion ? 46 + i * 120 : t.s;
      mesh.visible = flowing && s > ridden * -1 + PARKED + 24 && s < 600;
      if (mesh.visible) mesh.rotation.y = Math.PI - path.at(s, t.lane, 0, mesh.position);
    });
    // The jeepney keeps its own slower pace in the outer lane while the scroll passes it.
    const jeepS = mix(46, -30, clamp((p - 0.47) / 0.19)) + (reducedMotion ? 0 : Math.sin(shared.uTime.value * 0.5) * 0.5);
    world.jeep.visible = p > 0.44 && p < 0.68;
    if (jeepS <= 0 && jeepWas > 0 && !first) {
      sound.passes += 1;
      sound.passSide = 1;
      sound.passGain = 0.34;
    }
    jeepWas = jeepS;
    world.jeep.rotation.y = -path.at(jeepS, 5.5, 0, world.jeep.position);
  }

  function light(p: number) {
    const inside = 1 - ease(PARKED - 16, PARKED + 6, ridden);
    const night = ease(0.63, 0.86, p);
    shared.uInside.value = inside;
    shared.uNight.value = night;
    const blend = (key: keyof typeof LIGHT.dusk, target: Color) =>
      target.copy(LIGHT.dusk[key]).lerp(LIGHT.night[key], night).lerp(LIGHT.street[key], inside);
    blend('key', shared.uKey.value);
    blend('low', shared.uShadeLow.value);
    blend('mid', shared.uShadeMid.value);
    blend('top', shared.uShadeTop.value);
    shared.uSun.value.set(0.84, mix(0.16, 0.05, night), -0.54).normalize();
    shared.uDim.value = Math.pow(1 - 0.86 * ease(0.90, 0.995, p), 1.7);
    // Ignition: two quick blinks, then steady.
    const on = p < 0.030 ? 0 : p < 0.036 ? 0.7 : p < 0.042 ? 0.08 : ease(0.042, 0.056, p);
    shared.uHead.value = on;
    shared.uDash.value = ease(0.018, 0.030, p);
    shared.uTail.value = ease(0.024, 0.034, p) * mix(1, 1.5, ease(0.9, 1, p));
  }

  function update(frame: Frame) {
    const p = clamp(frame.progress);
    const dt = reducedMotion ? 0 : frame.dt;
    const go = ease(SET_OFF, 0.24, p);
    throttle.step(frame.pointer.down && !reducedMotion ? 1 : 0, frame.pointer.down ? 3.2 : 4.4, 1, dt);
    const gas = clamp(throttle.value) * go;
    const push = reducedMotion ? 0 : clamp(frame.velocity * 2, -1.4, 1.4) + Math.sin(frame.time * 0.23) * 0.7;
    const goal = go * (CRUISE + push + gas * 6.2);
    const previous = speed;
    speed += (goal - speed) * (1 - Math.exp(-dt * (goal < speed ? 1.5 : 1.15)));
    if (reducedMotion || first) speed = go * CRUISE;
    // Scrolled back to the store: brakes on.
    if (go < 0.02) speed *= Math.exp(-dt * 9);
    const accel = dt > 0 ? (speed - previous) / dt : 0;

    if (first) before = p;
    const moved = ride(p, first ? 0 : speed * dt * 1.15);
    distance += moved;
    shared.uPasil.value = Math.max(PARKED - ridden, -FAR_AWAY);
    layBay(p, first ? 0 : moved);
    path.update(distance, { pasil: shared.uPasil.value, bayStart, bayEnd });
    shared.tPath.value.needsUpdate = true;
    light(p);

    // Lane: the middle of the street, then the inner lane past the jeepney, then right; the pointer nudges it.
    const open = 1 - ease(-40, -4, shared.uPasil.value);
    const lane = mix(0.95 - 0.45 * go, mix(1.9, 5.0, ease(0.625, 0.69, p) * (frame.aspect < 1 ? 1 - ease(0.72, 0.80, p) : 1)), open);
    const goalX = lane + frame.pointer.x * mix(0.55 * go, 1.7, open);
    let sideways = 0;
    if (reducedMotion || first) lateral.settle(goalX);
    else sideways = lateral.step(goalX, 2.5, 0.82, dt);
    const head = path.at(0, lateral.value, 0, bike.root.position);
    const curve = path.curvature();
    const corner = speed * speed * curve;
    const goalLean = clamp(Math.atan((corner * 1.25 + sideways * 0.85) / 9.81) + frame.pointer.x * 0.13 * go, -0.55, 0.55);
    if (reducedMotion || first) lean.settle(goalLean);
    else lean.step(goalLean, 7.5, 0.72, dt);
    const parked = 1 - go;
    const goalSteer = curve * 5 * go - lean.speed * 0.05 + frame.pointer.x * 0.30 * parked - 0.16 * parked;
    if (reducedMotion || first) steering.settle(goalSteer);
    else steering.step(goalSteer, 9, 0.9, dt);
    // Weight goes back under power and dives forward when the throttle shuts.
    pitch.step(clamp(accel * 0.0075, -0.045, 0.04), 8.5, 0.42, dt);
    const bump = reducedMotion ? 0 : (Math.sin(distance * 1.9) * 0.0035 + Math.sin(distance * 0.63 + 1) * 0.005) * clamp(speed / 16);

    const slip = Math.atan2(lateral.speed, Math.max(speed, 6)) * go;
    const face = head + slip;
    bike.root.rotation.set(0, -face, 0.055 * parked - lean.value, 'YXZ');
    bike.chassis.rotation.x = pitch.value;
    bike.chassis.position.y = bump - Math.abs(pitch.value) * 0.12;
    bike.steer.rotation.y = -steering.value;
    // Above walking pace the spokes would strobe; past that they turn at a rate the eye can read.
    spin += Math.min(speed / 0.235, 14) * dt;
    bike.frontWheel.rotation.x = -spin;
    bike.rearWheel.rotation.x = -spin;
    rider.pose({
      lean: lean.value,
      tuck: 0.07 + gas * 0.16 - pitch.value * 0.9 + (reducedMotion ? 0 : Math.sin(frame.time * 1.3) * 0.006),
      look: clamp(steering.value * 0.9 + curve * 14 * go + frame.pointer.x * 0.25, -0.6, 0.6),
      footDown: 1 - ease(SET_OFF + 0.005, 0.180, p),
    });
    bike.material.uniforms.uSignal.value = p > 0.075 && p < 0.16 && (reducedMotion || frame.time % 0.8 < 0.42) ? 1 : 0;

    drift.x = (drift.x + Math.sin(head) * moved) % 40000;
    drift.y = (drift.y - Math.cos(head) * moved) % 40000;
    shared.uDrift.value.copy(drift);
    shared.uS.value = distance;
    shared.uTime.value = reducedMotion ? 4 : frame.time;
    shared.uSpeed.value = speed / CRUISE;
    shared.uBike.value.set(bike.root.position.x, bike.root.position.z, Math.sin(face), Math.cos(face));

    // Lamps alternate sides and swing their light over the bike; in the street the nearest warm bulb does it.
    const inside = shared.uInside.value;
    let lampX: number;
    let lampY = 8;
    let along: number;
    let near: number;
    if (inside > 0.5) {
      const u = ridden - PARKED;
      // Parked, it is the bulb across the street that finds his face; the store lights him from behind.
      const [x, y, at, power] = u < -PARKED + 4 ? ([-2.4, 2.9, -32.6, 0.95] as const) : STREET_LIGHTS.reduce((best, l) => (l[3] / (4 + (l[2] - u) ** 2) > best[3] / (4 + (best[2] - u) ** 2) ? l : best));
      lampX = x - lateral.value;
      lampY = y - 0.8;
      along = at - u;
      near = ((power * 1.5) / (1 + (lampX * lampX + along * along) * 0.1)) * ease(0.5, 0.8, inside);
    } else {
      const id = Math.round(distance / LAMP_GAP);
      const right = Math.abs(id % 2) === 0;
      along = LAMP_GAP * id - distance;
      lampX = (right ? 5.9 : -5.9) - lateral.value;
      near = Math.exp(-(along * along) / 52) * go * mix(0.55, 1.25, shared.uNight.value) * (1 - ease(0.2, 0.5, inside)) * (right ? 1 : 0.65);
    }
    const lampLength = Math.hypot(lampX, lampY, along);
    shared.uLamp.value.set(
      (Math.cos(head) * lampX + Math.sin(head) * along) / lampLength,
      lampY / lampLength,
      (Math.sin(head) * lampX - Math.cos(head) * along) / lampLength,
      near
    );

    const rush = clamp((speed - 14.5) / 6) * 0.55 + gas * 0.45;
    shared.uRush.value = rush;
    world.streaks.uniforms.uStretch.value = 0.25 + speed * 0.035 + rush * 4.2;
    world.wind.uniforms.uWind.value = (clamp((speed - 11) / 18) + rush * 0.40) * (1 - ease(0.84, 0.92, p));
    world.beacon.uniforms.uBeacon.value = ease(0.88, 0.96, p);
    world.wind.uniforms.uGust.value = distance;
    world.spray.uniforms.uSpray.value = clamp((speed - 3) / 13) * 0.75 + rush * 0.5;
    sprayClock += dt * (1.1 + speed * 0.05);
    world.spray.uniforms.uSprayClock.value = sprayClock;

    drive(p, dt);
    const streetHead = path.at(shared.uPasil.value, 0, 0, world.street.position);
    world.street.visible = shared.uPasil.value > -260;
    world.street.rotation.y = -streetHead;
    for (const mesh of world.coast) mesh.visible = ridden > 1 && p < 0.86;
    for (const mesh of world.bay) mesh.visible = bayStart < 700;
    // The bridge stays with the start of the ride and sinks slowly into the haze.
    world.span.visible = p < 0.80;
    world.span.position.set(-430, 62, 760 + Math.min(ridden * 0.35, 900));
    world.span.rotation.y = 0.16;

    const cameraS = placeCamera(camera, path, frame, { p, lateral: lateral.value, rush, sway: go, still: reducedMotion, pasil: shared.uPasil.value });
    post.words(0.62 * (1 - ease(0.27, 0.34, p)), frame.aspect < 1);
    shared.uCamS.value = cameraS;
    shared.uEye.value.copy(camera.position);

    sound.speed = speed;
    sound.gas = gas;
    sound.running = p > 0.030 ? 1 : 0;
    sound.street = clamp((shared.uPasil.value + 30) / 60);
    sound.away = clamp(fallBehind(p) / 80);
    place = shared.uPasil.value > -12 ? 'Pasil' : bayStart < 0 && bayEnd > 0 ? 'Talisay' : 'SRP';
    first = false;
  }

  let gone = false;
  return {
    /** Lets the driver build the shaders in the background instead of stalling the first frame. */
    async load() {
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(post.scene);
      const materials = [...renderer.compile(scene, camera)];
      renderer.setRenderTarget(previous);
      const building = (m: Material) => {
        const { currentProgram } = renderer.properties.get(m) as { currentProgram?: { isReady(): boolean } };
        return currentProgram !== undefined && !currentProgram.isReady();
      };
      while (!gone && materials.some(building)) await new Promise((resolve) => setTimeout(resolve, 20));
    },
    resize(width, height) {
      post.resize(width, height);
    },
    update,
    render(target: WebGLRenderTarget | null) {
      const previousClear = renderer.getClearColor(new Color());
      const previousAlpha = renderer.getClearAlpha();
      const previousAuto = renderer.autoClear;
      renderer.autoClear = true;
      renderer.setClearColor(0x000000, 0);
      camera.getWorldDirection(forward);

      shared.uFlip.value = -1;
      shared.uResolution.value.set(post.mirror.width, post.mirror.height);
      camera.layers.set(0);
      horizon.set(camera.position.x + forward.x * 1e4, 0, camera.position.z + forward.z * 1e4).project(camera);
      post.limitMirror(horizon.y * 0.5 + 0.5);
      renderer.setRenderTarget(post.mirror);
      renderer.render(scene, camera);
      post.smear(renderer);

      shared.uFlip.value = 1;
      shared.uResolution.value.set(post.scene.width, post.scene.height);
      camera.layers.enable(DIRECT_ONLY);
      renderer.setRenderTarget(post.scene);
      renderer.render(scene, camera);

      renderer.autoClear = false;
      post.finish(renderer, target);
      renderer.autoClear = previousAuto;
      renderer.setClearColor(previousClear, previousAlpha);
    },
    audio: (context, out) => createRideAudio(context, out, () => sound),
    readout() {
      return {
        speed: `${Math.round(Math.min(70, speed * 3.6))} km/h`,
        place,
      };
    },
    dispose() {
      gone = true;
      brush.dispose();
      shared.tRamp.value.dispose();
      shared.tPath.value.dispose();
      post.dispose();
      rider.dispose();
      bike.dispose();
      sky.dispose();
      world.dispose();
    },
  };
};
