import { BufferGeometry, Color, Mesh, PerspectiveCamera, Scene, Vector3, type WebGLRenderTarget } from 'three';
import { now } from '../now';
import type { EpisodeFactory, Frame } from '../types';
import { createRideAudio, type RideSound } from './ride/audio';
import { createBike, type Bike } from './ride/bike';
import { SET_OFF, Spring, clamp, climb, ease, lampInView, mix, mouthInView, pastHelmet, placeCamera, wayAt } from './ride/motion';
import { createPost } from './ride/post';
import { createRider, type Rider } from './ride/rider';
import { COAST, CROSSING, EXIT, FINISH, MARKET, MAST_GAP, PARKED, LANDFILL, TUNNEL, district } from './ride/route';
import { createUniforms, heroUniforms } from './ride/shared';
import { createSky, paintBrushTexture } from './ride/sky';
import { DIRECT_ONLY, createWorld, type World } from './ride/world';

/** Riding speed in m/s: about 36 km/h, which is plenty between houses and water. */
const CRUISE = 10;
/** What holding adds. */
const MORE = 5.5;
/** How much of the story he may ride ahead of the scroll. */
const AHEAD = 0.022;
/** Everything after this point in the entrance belongs to the engine. */
const IGNITION = 0.30;

const tone = (hex: string, k: number) => new Color(hex).multiplyScalar(k);
const LIGHT = {
  dusk: { key: tone('#ff9428', 2.4), low: tone('#1f1c56', 1.0), mid: tone('#434a96', 1.05), top: tone('#8790cc', 1.15) },
  night: { key: tone('#5e6fc4', 0.45), low: tone('#0b1038', 1.0), mid: tone('#22327e', 1.05), top: tone('#4860b8', 1.1) },
  /** Under the lamps of the tunnel. There is no sun in there, only what reaches in from the mouth. */
  tunnel: { key: tone('#ff9428', 0), low: tone('#04141c', 1.0), mid: tone('#184650', 1), top: tone('#4a8f8a', 1) },
};
/** Lamps along the road, and those in the tunnel. */
const SODIUM = tone('#ffa63c', 1);
const COLD = tone('#cffff0', 0.9);

export const createRideEpisode: EpisodeFactory = ({ renderer, quality, reducedMotion }) => {
  const low = quality === 'low';
  const shared = createUniforms();
  const hero = heroUniforms(shared);
  const post = createPost(shared, low);
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.05, 12000);
  const black = new Color(0);
  const clear = new Color();
  // Built piece by piece in `load`; nothing below runs before that is done.
  let bike!: Bike;
  let rider!: Rider;
  let world!: World;
  const rubbish: { dispose(): void }[] = [post, shared.tRamp.value];

  const lateral = new Spring(8.85);
  const lean = new Spring(0);
  const pitch = new Spring(0);
  const throttle = new Spring(0);
  const steering = new Spring(0);
  /** Metres along the road. A spring, so speed never has a corner in it. */
  const way = new Spring(PARKED);
  /** The scroll position everything is drawn from: it follows the page, but never jerks. */
  const place = new Spring(0);
  let asked = 0;
  /** How far he has ridden ahead of the scroll, and how fast on his own. */
  let lead = 0;
  let own = 0;
  /** Speed over the ground as shown, always positive. */
  let speed = 0;
  let spin = 0;
  let first = true;
  let sprayClock = 0;
  let gust = 0;
  /** Oncoming: metres along the road, own speed. */
  const traffic = [{ s: 150, v: 6, size: 1 }, { s: 236, v: 8, size: 1 }, { s: 318, v: 7, size: 1 }, { s: 430, v: 6.5, size: 1 }];
  const forward = new Vector3();
  const horizon = new Vector3();
  const sound: RideSound = { speed: 0, gas: 0, running: 0, port: 0, tunnel: 1, water: 0, gone: 0, visor: 0, under: 0, passes: 0, passGain: 0 };

  /** The scroll says where on the road he is; between scrolls he rides on by himself, up to a limit. */
  function ride(p: number, gas: number, dt: number) {
    const go = ease(SET_OFF, SET_OFF + 0.05, p);
    const room = Math.min(wayAt(p + AHEAD * go) - wayAt(p), 24 - 15 * ease(0.78, 0.86, p));
    const goal = (CRUISE + gas * MORE) * go * clamp((room - lead) / 16);
    own += (goal - own) * (1 - Math.exp(-dt * (goal < own ? 2.2 : 1.3)));
    lead = clamp(lead + own * dt, 0, room);
    if (first || reducedMotion) {
      own = lead = 0;
      way.settle(wayAt(p));
      return 0;
    }
    const before = way.value;
    way.step(wayAt(p) + lead, 6.5, 1, dt);
    return way.value - before;
  }

  function drive(dt: number) {
    const s = way.value;
    for (let i = 0; i < traffic.length; i++) {
      const t = traffic[i];
      const before = t.s - s;
      t.s -= t.v * dt;
      if (t.s < s - 34 || t.s < 6 || t.s > s + 270) {
        t.s = s + 112 + 31 * i;
        t.size = 0;
      }
      if (reducedMotion) t.s = s + 26 + i * 44;
      if (before > 0 && t.s <= s && s > EXIT && !first) {
        sound.passes += 1;
        sound.passGain = 0.42;
      }
      // Bring distant traffic in gradually and clear it before the last bend.
      t.size = Math.min(1, t.size + dt * 1.6);
      const size = t.size * ease(0, 15, t.s) * (1 - ease(FINISH + 90, FINISH + 130, t.s));
      const mesh = world.others[i];
      mesh.visible = size > 0.01;
      if (!mesh.visible) continue;
      mesh.scale.setScalar(size);
      mesh.rotation.y = Math.PI - COAST.at(t.s, i % 2 ? -1.9 : -4.9, 0, mesh.position);
    }
  }

  function light(p: number, enter: number, leave: number, s: number) {
    const night = ease(0.34, 0.92, p);
    shared.uNight.value = night;
    shared.uKey.value.copy(LIGHT.dusk.key).lerp(LIGHT.night.key, night);
    shared.uShadeLow.value.copy(LIGHT.dusk.low).lerp(LIGHT.night.low, night);
    shared.uShadeMid.value.copy(LIGHT.dusk.mid).lerp(LIGHT.night.mid, night);
    shared.uShadeTop.value.copy(LIGHT.dusk.top).lerp(LIGHT.night.top, night);
    shared.uSun.value.set(-0.57, mix(0.17, 0.05, night), 0.82).normalize();
    shared.uLine.value = mix(-4, 12, ease(0, 0.3, night)) + 70 * ease(0.25, 0.85, night);
    shared.uLamps.value = 0.30 + 0.70 * ease(0.08, 0.36, p);
    // Out of the black behind the headlight, and back into black round the crossbar.
    const dusk = ease(IGNITION + 0.08, 0.86, enter);
    shared.uDim.value = Math.min(dusk * dusk, Math.pow(1 - ease(0.10, 0.88, leave), 1.6)) * mix(1, 0.8, climb(p));
    shared.uHead.value = ease(0.13, 0.18, enter);
    // The screens go out early on the way to the bar, so that nothing outshines it.
    shared.uDash.value = ease(IGNITION, IGNITION + 0.08, enter) * (1 - ease(0.16, 0.46, leave));
    shared.uTail.value = ease(IGNITION, IGNITION + 0.12, enter);
    shared.uBar.value = ease(0.30, 0.90, leave);
    // Once the engine runs the lamps of the tunnel come on, pair after pair, away from him in both directions.
    shared.uWake.value = reducedMotion ? 400 : 190 * ease(IGNITION + 0.06, 1.0, enter) ** 1.5;
    const inside = 1 - ease(EXIT - 5, EXIT + 4, s);
    hero.uInside.value = inside;
    const glimpse = mix(0.07, 0.55, ease(EXIT - 60, EXIT - 2, s));
    hero.uKey.value.copy(shared.uKey.value).multiplyScalar(mix(1, glimpse, inside));
    hero.uShadeLow.value.copy(shared.uShadeLow.value).lerp(LIGHT.tunnel.low, inside);
    hero.uShadeMid.value.copy(shared.uShadeMid.value).lerp(LIGHT.tunnel.mid, inside);
    hero.uShadeTop.value.copy(shared.uShadeTop.value).lerp(LIGHT.tunnel.top, inside);
    hero.uLampTone.value.copy(SODIUM).lerp(COLD, inside);
  }

  function update(frame: Frame) {
    const dt = reducedMotion ? 0 : frame.dt;
    // Somebody took a short cut through the page: start from there, do not fly there.
    if (Math.abs(frame.progress - asked) > 0.2) first = true;
    asked = frame.progress;
    if (first || reducedMotion) place.settle(asked);
    else place.step(asked, 6.5, 1, dt);
    const p = clamp(place.value);
    const { enter, leave } = frame;
    throttle.step(frame.pointer.down && !reducedMotion ? 1 : 0, frame.pointer.down ? 3.2 : 4.4, 1, dt);
    const go = ease(SET_OFF, SET_OFF + 0.05, p);
    const gas = clamp(throttle.value) * go;
    // He is still rolling while the picture closes in on the bar.
    const moved = ride(p + 0.04 * leave, gas, dt);
    light(p, enter, leave, way.value);

    const previous = speed;
    // Fast scrolling carries him along faster than anyone should ride; the machine behaves as if it were 65.
    const pace = 18 * Math.tanh(Math.abs(way.speed) / 18);
    speed += (pace - speed) * (1 - Math.exp(-dt * 6));
    if (reducedMotion) speed = go * CRUISE;
    const accel = dt > 0 ? (speed - previous) / dt : 0;

    // Pull off the shoulder into the outer lane.
    const goalX = mix(8.85, 7.85, go) + frame.pointer.x * 0.85 * go;
    let sideways = 0;
    if (reducedMotion || first) lateral.settle(goalX);
    else sideways = lateral.step(goalX, 2.6, 0.82, dt);
    const s = way.value;
    const head = COAST.at(s, lateral.value, 0, bike.root.position);
    const bend = COAST.bend(s);
    const corner = Math.min(speed, 13) ** 2 * bend;
    const goalLean = clamp(Math.atan((corner * 1.3 + sideways * 0.85) / 9.81) + frame.pointer.x * 0.10 * go, -0.5, 0.5);
    if (reducedMotion || first) lean.settle(goalLean);
    else lean.step(goalLean, 7, 0.75, dt);
    const parked = 1 - clamp(speed / 2.5);
    const goalSteer = clamp(bend * 5 * (1 - parked), -0.3, 0.3) - lean.speed * 0.05 + (frame.pointer.x * 0.26 - 0.14) * parked;
    if (reducedMotion || first) steering.settle(goalSteer);
    else steering.step(goalSteer, 9, 0.9, dt);
    // Weight goes back under power and dives forward when the throttle shuts.
    pitch.step(clamp(accel * 0.0065, -0.045, 0.04), 8.5, 0.42, dt);
    const bump = reducedMotion ? 0 : (Math.sin(s * 1.9) * 0.0035 + Math.sin(s * 0.63 + 1) * 0.005) * clamp(speed / 12);
    // The engine shakes the parked machine when it catches.
    const cough = reducedMotion ? 0 : Math.sin(enter * 190) * 0.010 * ease(IGNITION, IGNITION + 0.03, enter) * (1 - ease(IGNITION + 0.05, IGNITION + 0.20, enter));

    const slip = clamp(Math.atan2(lateral.speed, Math.max(speed, 6)), -0.3, 0.3) * (1 - parked);
    const face = head + slip;
    bike.root.rotation.set(0, -face, 0.055 * parked - lean.value + cough, 'YXZ');
    bike.chassis.rotation.x = pitch.value;
    bike.chassis.position.y = bump - Math.abs(pitch.value) * 0.12;
    bike.steer.rotation.y = -steering.value;
    // Above walking pace the spokes would strobe; past that they turn at a rate the eye can read.
    spin += Math.sign(moved) * Math.min(Math.abs(moved) / 0.235, 14 * dt);
    bike.frontWheel.rotation.x = -spin;
    bike.rearWheel.rotation.x = -spin;
    bike.clear(ease(0.12, 0.80, leave), frame.aspect);

    // A hand to the chin, the bar snaps shut, the hand goes back to the grip.
    const visor = ease(0.062, 0.076, p);
    rider.pose({
      lean: lean.value,
      tuck: 0.06 + gas * 0.14 - pitch.value * 0.9 + (reducedMotion ? 0 : Math.sin(frame.time * 1.3) * 0.006),
      look: clamp(steering.value * 0.9 + bend * 10 * go + frame.pointer.x * 0.25 + 0.42 * (1 - ease(0.08, 0.13, p)), -0.6, 0.6),
      footDown: reducedMotion ? 1 - go : Math.min(parked, 1 - ease(0.4, 2.0, own)),
      visor,
      reach: ease(0.030, 0.050, p) * (1 - ease(0.080, 0.105, p)),
    });
    bike.root.updateMatrixWorld(true);
    rider.body.visible = !pastHelmet(p);
    bike.material.uniforms.uSignal.value = p > 0.085 && p < 0.17 && (reducedMotion || frame.time % 0.8 < 0.42) ? 1 : 0;

    shared.uTime.value = reducedMotion ? 4 : frame.time;
    shared.uSpeed.value = speed / CRUISE;
    shared.uPlace.value.set(s, lateral.value);
    shared.uBike.value.set(bike.root.position.x, bike.root.position.z, Math.sin(face), Math.cos(face));

    // The nearest lamp swings its light over him.
    const inside = hero.uInside.value;
    const gap = inside > 0.5 ? TUNNEL.gap : MAST_GAP;
    const along = (Math.floor(s / gap) + 0.5) * gap - s;
    const lampX = (inside > 0.5 ? 5 : 2.2) - lateral.value;
    const lampY = (inside > 0.5 ? TUNNEL.lampY : 8) - 0.9;
    const reach = Math.hypot(lampX, lampY, along);
    const awake = clamp((shared.uWake.value - Math.abs(s - PARKED)) / 5);
    shared.uLamp.value.set(
      (Math.cos(head) * lampX + Math.sin(head) * along) / reach,
      lampY / reach,
      (Math.sin(head) * lampX - Math.cos(head) * along) / reach,
      inside > 0.5 ? awake * (0.22 + 1.0 * Math.exp(-((along / 2.4) ** 2))) : (1 - inside * 2) * shared.uLamps.value * 62 / (22 + reach * reach)
    );

    const rush = clamp((speed - 11) / 6) * 0.5 + gas * 0.5 * clamp(speed / 8);
    shared.uRush.value = rush;
    gust += Math.max(0, moved);
    const calm = 1 - ease(0.02, 0.2, climb(p));
    world.beads.uniforms.uStretch.value = rush * 1.6 * calm;
    world.wind.uniforms.uWind.value = (clamp((speed - 9) / 14) + rush * 0.4) * calm * go;
    world.wind.uniforms.uGust.value = gust;
    world.spray.uniforms.uSpray.value = clamp((speed - 3) / 12) * 0.7 + rush * 0.5;
    sprayClock += dt * (1.1 + speed * 0.05);
    world.spray.uniforms.uSprayClock.value = sprayClock;
    drive(dt);
    world.show(s);

    placeCamera(camera, frame, { p, s, lateral: lateral.value, rush, sway: go, still: reducedMotion, bike });
    world.lights(shared.uTime.value, camera.position.x, camera.position.z);
    shared.uEye.value.copy(camera.position);
    post.words(0.62 * (1 - ease(0.27, 0.34, p)) * ease(0.6, 1, enter), frame.aspect < 1);

    // The lamp looks straight into the lens at first; it lets go as the camera leaves its beam.
    const lamp = lampInView(camera, bike.root);
    const settle = ease(0.06, 0.28, enter);
    post.flare(lamp.x, lamp.y, mix(0.30 + 0.05 * ease(0, 0.14, enter), 0.05, settle), enter < 1 || p < 0.2 ? mix(1, 0.7 * lamp.straight ** 26, settle) : 0);

    // Inside, the eye has opened up for the dark, so the evening beyond the mouth blinds until he is out in it.
    const mouth = mouthInView(camera);
    const toMouth = EXIT - s;
    const dark = 1 - ease(EXIT - 4, EXIT + 24, s);
    post.mouth(mouth.x, mouth.y, mouth.radius * 1.25, (frame.aspect < 1 ? 0.6 : 1) * ease(0.35, 0.8, mouth.facing) * dark * mix(0.5, 1.05, ease(90, 30, toMouth)) * mix(1, 0.28, ease(0.35, 1.6, mouth.radius)) * ease(-8, 2, toMouth), 1 + 0.75 * dark);

    shared.uClock.value = Number(now().digits);

    sound.speed = speed;
    sound.gas = gas;
    sound.running = enter > IGNITION ? 1 : 0;
    sound.port = 1 - ease(25, 120, Math.abs(s - MARKET));
    sound.tunnel = 1 - ease(EXIT - 6, EXIT + 2, s);
    sound.water = ease(EXIT - 8, EXIT + 10, s) * (1 - ease(LANDFILL - 105, LANDFILL + 30, s));
    sound.gone = ease(0.1, 0.9, leave);
    sound.visor = visor;
    sound.under = Math.max(1 - ease(EXIT - 6, EXIT + 8, s), 1 - ease(12, 34, Math.abs(s - CROSSING)));
    first = false;
  }

  /** The first picture: parked on the shoulder, the lamp not yet found. */
  const START: Frame = { time: 0, dt: 0, progress: 0, velocity: 0, enter: 0, leave: 0, next: null, spread: [1, 1], pointer: { x: 0, y: 0, down: false }, width: 16, height: 10, aspect: 1.6 };

  let gone = false;
  /** Remembers what has to be thrown away; if the page has moved on already, that is now. */
  const keep = <T extends { dispose(): void }>(thing: T) => {
    if (gone) thing.dispose();
    else rubbish.push(thing);
    return thing;
  };
  /** Gives the page its next frame before going on. */
  const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 6));
  /** Waits until the graphics card has done what it was given, so slow first draws never pile up. */
  async function settled() {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    for (let i = 0; i < 60 && fence && !gone; i++) {
      await breathe();
      if (gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED) break;
    }
    gl.deleteSync(fence);
    await new Promise<void>((resolve) => setTimeout(resolve, 40));
  }

  /** Draws into a corner of one pixel: shaders and buffers reach the graphics card without costing a frame. */
  function touch(draw: () => void) {
    const previous = renderer.getRenderTarget();
    const automatic = renderer.autoClear;
    renderer.getClearColor(clear);
    const alpha = renderer.getClearAlpha();
    draw();
    renderer.autoClear = automatic;
    renderer.setClearColor(clear, alpha);
    renderer.setRenderTarget(previous);
  }

  function draw(target: WebGLRenderTarget | null) {
    renderer.autoClear = true;
    renderer.setClearColor(black, 0);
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
  }

  return {
    /** Builds, compiles and uploads in slices of a few milliseconds, so the scene before this one never stutters. */
    async load() {
      const brush = keep(await paintBrushTexture(renderer, low, breathe));
      shared.tBrush.value = brush.texture;
      bike = keep(await createBike(hero, breathe));
      await breathe();
      rider = keep(createRider(bike, bike.material));
      const sky = keep(createSky(shared));
      await breathe();
      world = keep(await createWorld(shared, hero, low, post.crisp, post.smeared, breathe));
      scene.add(world.group, bike.root, sky.mesh);
      if (gone) return;

      update(START);
      const meshes: Mesh[] = [];
      scene.traverse((node) => {
        if (node instanceof Mesh) meshes.push(node);
      });
      camera.layers.enable(DIRECT_ONLY);
      // One material at a time; the driver links them in the background.
      const seen = new Set<unknown>();
      const linking: Promise<unknown>[] = [];
      const spare = new BufferGeometry();
      for (const mesh of [...meshes, ...post.materials.map((material) => new Mesh(spare, material))]) {
        if (gone) return;
        if (seen.has(mesh.material)) continue;
        seen.add(mesh.material);
        touch(() => {
          renderer.setRenderTarget(post.scene);
          linking.push(renderer.compileAsync(mesh, camera, scene));
        });
        await breathe();
      }
      await Promise.all(linking);
      // Then every model once, alone. The first of each material makes the card build a pipeline: those get time.
      const built = new Set<unknown>();
      const shown = meshes.map((mesh) => mesh.visible);
      meshes.forEach((mesh) => (mesh.visible = false));
      for (let i = 0; i < meshes.length; i++) {
        if (gone) return;
        meshes[i].visible = true;
        touch(() => {
          renderer.setRenderTarget(post.scene);
          renderer.render(scene, camera);
        });
        meshes[i].visible = false;
        if (!built.has(meshes[i].material)) await settled();
        else if (i % 3 === 2) await breathe();
        built.add(meshes[i].material);
      }
      meshes.forEach((mesh, i) => (mesh.visible = shown[i]));
      if (gone) return;
      touch(() => draw(post.smearTarget));
      await settled();
      first = true;
    },
    resize(width, height) {
      post.resize(width, height);
    },
    update,
    render(target: WebGLRenderTarget | null) {
      const automatic = renderer.autoClear;
      renderer.getClearColor(clear);
      const alpha = renderer.getClearAlpha();
      draw(target);
      renderer.autoClear = automatic;
      renderer.setClearColor(clear, alpha);
    },
    audio: (context, out) => createRideAudio(context, out, () => sound),
    readout: () => ({ speed: `${Math.round(speed * 3.6)} km/h`, district: district(way.value) }),
    dispose() {
      gone = true;
      rubbish.forEach((thing) => thing.dispose());
    },
  };
};
