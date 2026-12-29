import { Color, PerspectiveCamera, Scene, Vector2, Vector3, type WebGLRenderTarget } from 'three';
import type { EpisodeFactory, Frame } from '../types';
import { createRideAudio, type RideSound } from './ride/audio';
import { createBike } from './ride/bike';
import { RoadPath, Spring, clamp, ease, fallBehind, mix, placeCamera } from './ride/motion';
import { createPost } from './ride/post';
import { createRider } from './ride/rider';
import { LAMP_GAP, createUniforms } from './ride/shared';
import { createSky, paintBrushTexture } from './ride/sky';
import { DIRECT_ONLY, createWorld } from './ride/world';

const FAR_AWAY = 1e5;
/** How far ahead the bridge is when it first comes out of the haze. */
const APPROACH = 640;

const tone = (hex: string, k: number) => new Color(hex).multiplyScalar(k);
const LIGHT = {
  room: { key: tone('#000000', 1), low: tone('#0a0810', 0.8), mid: tone('#17131f', 1), top: tone('#262030', 1) },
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
  let ridden = 0;
  let distance = 0;
  let spin = 0;
  let bridgeStart = FAR_AWAY;
  let bridgeEnd = FAR_AWAY;
  let first = true;
  let place = 'Garage';
  let sprayClock = 0;
  const drift = new Vector2();
  const forward = new Vector3();
  const horizon = new Vector3();
  const sound: RideSound = { speed: 0, gas: 0, distance: 0, running: 0, inside: 1, away: 0 };

  /** The road under the wheels: scroll pulls the bike out of the garage, then it rides by itself. */
  const travelled = (p: number) => ridden + 15 * ease(0.145, 0.225, p) + (reducedMotion ? p * 620 : 0);

  function layBridge(p: number, moved: number) {
    bridgeStart -= moved;
    bridgeEnd -= moved;
    // Scroll decides where the bridge may be; between the limits it simply rolls by.
    const startLimit = mix(APPROACH, -60, clamp((p - 0.46) / 0.24));
    const endLimit = mix(APPROACH, -60, clamp((p - 0.45) / -0.12));
    if (p > 0.46) {
      if (bridgeEnd < FAR_AWAY / 2 && bridgeEnd < 40) bridgeStart = FAR_AWAY;
      bridgeEnd = FAR_AWAY;
      bridgeStart = Math.min(bridgeStart, p > 0.7 ? Math.min(startLimit, -260) : startLimit);
    } else if (p < 0.45) {
      if (bridgeStart > 0) bridgeStart = bridgeEnd = FAR_AWAY;
      else bridgeEnd = Math.min(bridgeEnd, p < 0.33 ? -FAR_AWAY : endLimit);
      if (bridgeEnd < -400) bridgeStart = bridgeEnd = FAR_AWAY;
    }
    shared.uBridge.value.set(bridgeStart, bridgeEnd);
  }

  function light(p: number) {
    const inside = 1 - ease(0.15, 0.215, p);
    const night = ease(0.52, 0.86, p);
    shared.uInside.value = inside;
    shared.uNight.value = night;
    const blend = (key: keyof typeof LIGHT.dusk, target: Color) =>
      target.copy(LIGHT.dusk[key]).lerp(LIGHT.night[key], night).lerp(LIGHT.room[key], inside);
    blend('key', shared.uKey.value);
    blend('low', shared.uShadeLow.value);
    blend('mid', shared.uShadeMid.value);
    blend('top', shared.uShadeTop.value);
    shared.uSun.value.set(0.84, mix(0.16, 0.05, night), -0.54).normalize();
    shared.uDim.value = Math.pow(1 - 0.86 * ease(0.90, 0.995, p), 1.7);
    shared.uSea.value = mix(-2.3, -27, ease(0.58, 0.76, p));
    // Ignition: two quick blinks, then steady.
    const on = p < 0.018 ? 0 : p < 0.024 ? 0.7 : p < 0.030 ? 0.08 : ease(0.030, 0.044, p);
    shared.uHead.value = on;
    shared.uDash.value = ease(0.010, 0.022, p);
    shared.uTail.value = ease(0.012, 0.022, p) * mix(1, 1.5, ease(0.9, 1, p));
    shared.uDoor.value.set(mix(-0.06, 3.4, ease(0.040, 0.150, p)), ease(0.036, 0.055, p) * inside, 1.75 - 17 * ease(0.145, 0.225, p));
  }

  function update(frame: Frame) {
    const p = clamp(frame.progress);
    const dt = reducedMotion ? 0 : frame.dt;
    const go = ease(0.16, 0.27, p);
    throttle.step(frame.pointer.down && !reducedMotion ? 1 : 0, frame.pointer.down ? 3.2 : 4.4, 1, dt);
    const gas = clamp(throttle.value) * go;
    const push = reducedMotion ? 0 : Math.max(frame.velocity, 0) * 3 - Math.max(-frame.velocity, 0) * 3;
    const goal = go * (16.2 + push + gas * 8.6);
    const before = speed;
    speed += (goal - speed) * (1 - Math.exp(-dt * (goal < speed ? 1.5 : 1.15)));
    if (reducedMotion || first) speed = go * 16.2;
    // Scrolled back into the garage: brakes on, no coasting indoors.
    if (go < 0.02) speed *= Math.exp(-dt * 9);
    const accel = dt > 0 ? (speed - before) / dt : 0;

    ridden += speed * dt * 1.12;
    const now = travelled(p);
    const moved = first ? 0 : now - distance;
    distance = now;
    const bends = 1 - 0.78 * ease(0.52, 0.70, p);
    path.update(distance, bends);
    shared.tPath.value.needsUpdate = true;
    layBridge(p, moved);
    light(p);

    // Lane: keeps right, swings left once to pass the jeepney, and goes where the pointer asks.
    const pass = ease(0.365, 0.42, p) * (1 - ease(0.52, 0.57, p));
    const lane = (mix(1.55, -1.15, pass)) * go;
    const goalX = clamp(lane + frame.pointer.x * 1.55 * go, -3.0, 3.0);
    let sideways = 0;
    if (reducedMotion || first) lateral.settle(goalX);
    else sideways = lateral.step(goalX, 2.5, 0.82, dt);
    const head = path.at(0, lateral.value, 0, bike.root.position);
    const curve = path.curvature(distance, bends);
    const corner = speed * speed * curve;
    const goalLean = clamp(Math.atan((corner * 1.25 + sideways * 0.85) / 9.81) + frame.pointer.x * 0.13 * go, -0.60, 0.60);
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
      footDown: 1 - ease(0.150, 0.195, p),
    });
    bike.material.uniforms.uSignal.value = p > 0.06 && p < 0.16 && (reducedMotion || frame.time % 0.8 < 0.42) ? 1 : 0;

    drift.x = (drift.x + Math.sin(head) * moved) % 40000;
    drift.y = (drift.y - Math.cos(head) * moved) % 40000;
    shared.uDrift.value.copy(drift);
    shared.uS.value = distance;
    shared.uTime.value = reducedMotion ? 4 : frame.time;
    shared.uSpeed.value = speed / 16;
    shared.uBike.value.set(bike.root.position.x, bike.root.position.z, Math.sin(face), Math.cos(face));

    // The nearest street lamp swings its light over the bike once per span.
    const along = LAMP_GAP * (Math.round(distance / LAMP_GAP) - distance / LAMP_GAP);
    const lampX = 2.9 - lateral.value;
    const near = Math.exp(-(along * along) / 46);
    const lampLength = Math.hypot(lampX, 8, along);
    shared.uLamp.value.set(
      (Math.cos(head) * lampX + Math.sin(head) * along) / lampLength,
      8 / lampLength,
      (Math.sin(head) * lampX - Math.cos(head) * along) / lampLength,
      near * go * mix(0.55, 1.25, shared.uNight.value)
    );

    const rush = clamp((speed - 17) / 9) * 0.55 + gas * 0.45;
    shared.uRush.value = rush;
    world.streaks.uniforms.uStretch.value = 0.25 + speed * 0.035 + rush * 4.2;
    world.wind.uniforms.uWind.value = (clamp((speed - 11) / 20) + rush * 0.35) * (1 - ease(0.84, 0.92, p));
    world.beacon.uniforms.uBeacon.value = ease(0.88, 0.96, p);
    world.wind.uniforms.uGust.value = distance;
    world.spray.uniforms.uSpray.value = clamp((speed - 4) / 16) * 0.75 + rush * 0.5;
    sprayClock += dt * (1.1 + speed * 0.05);
    world.spray.uniforms.uSprayClock.value = sprayClock;

    // The jeepney keeps its own slower pace in the right lane while the scroll passes it.
    const jeepS = mix(46, -30, clamp((p - 0.36) / 0.2)) + (reducedMotion ? 0 : Math.sin(frame.time * 0.5) * 0.5);
    world.jeep.visible = p > 0.3 && p < 0.6;
    const jeepHead = path.at(jeepS, 2.05, 0, world.jeep.position);
    world.jeep.rotation.y = -jeepHead;
    world.room.visible = p < 0.27;
    const roomHead = path.at(shared.uDoor.value.z, 0, 0, world.room.position);
    world.room.rotation.y = -roomHead;

    const cameraS = placeCamera(camera, path, frame, { p, lateral: lateral.value, rush, sway: go, still: reducedMotion });
    shared.uCamS.value = cameraS;
    shared.uEye.value.copy(camera.position);

    Object.assign(sound, {
      speed, gas, distance, running: p > 0.024 ? 1 : 0, inside: shared.uInside.value, away: clamp(fallBehind(p) / 80),
    } satisfies RideSound);
    place = p < 0.17 ? 'Garage' : bridgeStart < 0 && bridgeEnd > 0 ? 'The bridge' : 'Coastal road';
    first = false;
  }

  return {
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
        speed: `${Math.round(Math.min(95, speed * 3.6))} km/h`,
        place,
        light: shared.uNight.value > 0.5 ? 'Night' : 'Dusk',
      };
    },
    dispose() {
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
