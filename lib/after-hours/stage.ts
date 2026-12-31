import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, Texture, WebGLRenderTarget, WebGLRenderer } from 'three';
import type { Glyph } from '@/lib/symbol-morph';
import type { Episode, EpisodeAudio, EpisodeFactory, Frame, Quality } from './types';
import { FullscreenPass } from './fullscreen';
import { FIELD_EXTENT, glyphField } from './glyph-field';
import { MEET_GLSL, meetingNumber, type Meeting } from './meet';
import { createSampler, type Sampler, type SoundName } from './sampler';
import { HANDOVER, handover, offsetFor, sceneProgress } from './timeline';

// One canvas, one renderer, many worlds. The stage turns the scroll into time,
// runs the scene that is on, and cuts from one to the next on a frame that both
// of them share (meet.ts).

const COMPOSITE = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tMain, tNext, tGlyph;
uniform float uAspect, uNear, uKick;
uniform int uMeet, uCard;
${MEET_GLSL}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) * 2.0;

  // A title card: the next scene's sign, cut out of paper or ink. It covers a
  // jump, and the time a scene needs to load.
  if (uCard > 0) {
    vec2 q = p / (0.34 * min(1.0, uAspect * 1.2) * (1.0 + 0.10 * uKick));
    vec2 g = q / (2.0 * ${FIELD_EXTENT.toFixed(1)}) + 0.5;
    float d = texture(tGlyph, clamp(g, 0.004, 0.996)).r + max(0.0, max(abs(q.x), abs(q.y)) - ${FIELD_EXTENT.toFixed(1)});
    float sign = 1.0 - smoothstep(-0.008, 0.008, d);
    outColor = vec4(uCard == 1 ? mix(litPaper(p), vec3(0.035), sign) : mix(vec3(0.035), vec3(0.96), sign), 1.0);
    return;
  }

  vec2 uv = (vUv - 0.5) * (1.0 - 0.025 * uKick) + 0.5;
  vec3 color = texture(tMain, uv).rgb;
  if (uNear > 0.0) color = mix(color, uMeet == 0 ? texture(tNext, uv).rgb : meetFrame(uMeet, p), uNear);
  outColor = vec4(color, 1.0);
}
`;

/** How close to the cut the shared frame takes over from the scenes. */
const NEAR = 0.1;
/** A screen shows the next scene's own picture, so the exact frame is needed for hardly a moment. */
const NEAR_SCREEN = 0.03;
/** From here on in a scene, the next one already plays on the screen in it. Small at first, so half the size is enough. */
const PREVIEW = { from: 0.8, until: 0.25 };
const WHOLE: readonly [number, number] = [1, 1];
/** Milliseconds of paper, then ink, when the visitor jumps to a scene. */
const CARD = { paper: 150, ink: 340 };

export interface SceneSlot {
  id: string;
  element: HTMLElement;
  /** This scene's sign on the title card. */
  glyph: Glyph;
  /** The frame shared with the scene before. The first scene has none. */
  meeting?: Meeting;
  load: () => Promise<EpisodeFactory>;
}

export interface StageReport {
  id: string;
  index: number;
  progress: number;
  readout: Record<string, string> | undefined;
}

interface Slot extends SceneSlot {
  episode: Episode | null;
  loading: boolean;
  failures: number;
  progress: number;
  shown: string;
  audio: { voice: EpisodeAudio; gain: GainNode } | null;
  field: Texture | null;
}

/** After this long without a touch, a scroll or a key the show runs at half speed. */
const IDLE_MS = 45_000;

export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly slots: Slot[];
  /** The scenes in the order they get ready before the film. */
  private readonly ahead: Slot[];
  private readonly composite: FullscreenPass;
  /** The picture of the scene that is on, and of the next one while this one flies into it. */
  private readonly targets: [WebGLRenderTarget, WebGLRenderTarget];
  /** The next scene while it is still small. */
  private readonly preview: WebGLRenderTarget;
  private readonly blank = new Texture();
  private readonly quality: Quality;
  private readonly frame: Frame = {
    time: 0, dt: 0, progress: 0, velocity: 0, enter: 1, leave: 0, next: null, spread: WHOLE,
    pointer: { x: 0, y: 0, down: false }, width: 1, height: 1, aspect: 1,
  };
  private readonly aim = { x: 0, y: 0, down: false };
  /** A press that has not reached an episode yet, however short it was. */
  private tapped = false;
  private touching = false;
  private rest: ReturnType<typeof setTimeout> | undefined;
  private scale = 1;
  private slow = 0;
  /** Before the title film the stage gets scenes ready; while it plays the stage keeps still. */
  backstage: 'loading' | 'asleep' | null = null;
  /** Whether a whole picture has been drawn yet. */
  private drawn = false;
  private raf = 0;
  private last = 0;
  /** The scroll position the picture is at. It glides after the page. */
  private scroll = 0;
  private lastReport = 0;
  private main = 0;
  /** When somebody last did something. */
  private awake = performance.now();
  private kick = 0;
  /** When the title card came up, and whether it stands for a jump or for loading. */
  private card = -Infinity;
  /** The cut that has been heard already. */
  private heard = -1;
  private sound: { context: AudioContext; master: GainNode; cuts: Sampler } | null = null;
  private readonly listeners = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    slots: SceneSlot[],
    private readonly options: { reducedMotion: boolean; ahead: string[]; report: (report: StageReport) => void }
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.quality = window.matchMedia('(max-width: 767px), (pointer: coarse)').matches ? 'low' : 'high';
    this.slots = slots.map((slot) => ({ ...slot, episode: null, loading: false, failures: 0, progress: 0, shown: '', audio: null, field: null }));
    this.ahead = options.ahead.flatMap((id) => this.slots.filter((slot) => slot.id === id));
    const target = () => new WebGLRenderTarget(1, 1, { minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: NoColorSpace });
    this.targets = [target(), target()];
    this.preview = target();
    this.preview.texture.generateMipmaps = true;
    this.preview.texture.minFilter = LinearMipmapLinearFilter;
    this.composite = new FullscreenPass(COMPOSITE, {
      tMain: { value: this.targets[0].texture },
      tNext: { value: this.targets[1].texture },
      tGlyph: { value: this.blank },
      uAspect: { value: 1 },
      uNear: { value: 0 },
      uKick: { value: 0 },
      uMeet: { value: 0 },
      uCard: { value: 0 },
    });

    // Asking for the log makes the page wait for the graphics card, so only while developing.
    this.renderer.debug.checkShaderErrors = process.env.NODE_ENV !== 'production';

    const { signal } = this.listeners;
    const wake = () => { this.awake = performance.now(); };
    for (const sign of ['scroll', 'pointermove', 'pointerdown', 'keydown', 'focus']) window.addEventListener(sign, wake, { signal, passive: true });
    window.addEventListener('resize', () => this.resize(), { signal });
    window.addEventListener('pointermove', (event) => this.point(event), { signal, passive: true });
    window.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || (event.target as Element).closest('a, button, select, dialog')) return;
      this.point(event);
      if (event.pointerType !== 'touch') {
        this.press();
        return;
      }
      // A finger may be starting a scroll. It counts as a press once it has
      // rested for a moment, or lifts again without the page scrolling.
      clearTimeout(this.rest);
      this.touching = true;
      this.rest = setTimeout(() => this.press(), 160);
    }, { signal });
    window.addEventListener('pointerup', () => {
      if (this.touching && !this.aim.down) this.tapped = true;
      this.lift();
    }, { signal });
    window.addEventListener('pointercancel', () => this.lift(), { signal });
    window.addEventListener('blur', () => this.lift(), { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(this.raf);
        void this.sound?.context.suspend();
      } else {
        this.start();
        void this.sound?.context.resume();
      }
    }, { signal });

    this.scroll = window.scrollY;
    this.resize();
    this.start();
  }

  private point(event: PointerEvent) {
    this.aim.x = (event.clientX / window.innerWidth) * 2 - 1;
    this.aim.y = 1 - (event.clientY / window.innerHeight) * 2;
  }

  private press() {
    this.aim.down = true;
    this.tapped = true;
  }

  private lift() {
    clearTimeout(this.rest);
    this.touching = false;
    this.aim.down = false;
  }

  private start() {
    cancelAnimationFrame(this.raf);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private resize() {
    const limit = this.quality === 'low' ? 1.25 : 1.5;
    const ratio = Math.min(window.devicePixelRatio, limit) * this.scale;
    const { clientWidth, clientHeight } = this.canvas;
    const width = Math.max(2, Math.round(clientWidth * ratio));
    const height = Math.max(2, Math.round(clientHeight * ratio));
    if (width === this.frame.width && height === this.frame.height) return;
    Object.assign(this.frame, { width, height, aspect: width / height });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.targets.forEach((target) => target.setSize(width, height));
    this.preview.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    this.composite.uniforms.uAspect.value = width / height;
    this.slots.forEach(({ episode }) => episode?.resize(width, height));
  }

  private async prepare(slot: Slot | undefined) {
    if (!slot || slot.episode || slot.loading || slot.failures > 2) return;
    slot.loading = true;
    try {
      const create = await slot.load();
      const episode = create({ renderer: this.renderer, quality: this.quality, reducedMotion: this.options.reducedMotion });
      await episode.load?.();
      if (this.listeners.signal.aborted) {
        episode.dispose();
        return;
      }
      episode.resize(this.frame.width, this.frame.height);
      slot.episode = episode;
      this.voice(slot);
    } catch (error) {
      slot.failures++;
      console.error(`After Hours: "${slot.id}" could not start`, error);
    } finally {
      slot.loading = false;
    }
  }

  /** Only the scene that is on and the ones beside it have a voice: together the recordings would fill over 100 MB of memory. */
  private voice(slot: Slot) {
    if (!this.sound) return;
    if (Math.abs(this.slots.indexOf(slot) - this.main) > 1) {
      // Not before it has faded out.
      if (slot.audio && slot.audio.gain.gain.value < 0.001) {
        slot.audio.voice.dispose();
        slot.audio.gain.disconnect();
        slot.audio = null;
      }
      return;
    }
    if (slot.audio || !slot.episode?.audio) return;
    const gain = this.sound.context.createGain();
    gain.gain.value = 0;
    gain.connect(this.sound.master);
    slot.audio = { voice: slot.episode.audio(this.sound.context, gain), gain };
  }

  /** `context` belongs to the page, which has to create it inside a click. */
  setSound(on: boolean, context: AudioContext) {
    if (on && !this.sound) {
      const master = context.createGain();
      const limiter = context.createDynamicsCompressor();
      master.connect(limiter).connect(context.destination);
      this.sound = { context, master, cuts: createSampler(context, master) };
      const hits = this.slots.flatMap(({ meeting }) => (meeting ? [`meet-${meeting}` as SoundName] : []));
      void this.sound.cuts.preload('show-cut', ...hits);
      this.slots.forEach((slot) => this.voice(slot));
    }
    if (!this.sound) return;
    void context.resume();
    this.sound.master.gain.setTargetAtTime(on ? 0.9 : 0, context.currentTime, 0.12);
  }

  /** The keyboard's way to press on whatever is playing. */
  hold(on: boolean) {
    if (on) this.press();
    else this.lift();
  }

  /** Goes straight to a scene, behind its title card. */
  jump(id: string, progress: number) {
    const index = this.slots.findIndex((slot) => slot.id === id);
    if (index < 0) return;
    const box = this.slots[index].element.getBoundingClientRect();
    const top = box.top + window.scrollY + offsetFor(progress, box.height, window.innerHeight, index === 0);
    window.scrollTo({ top, behavior: 'instant' });
    this.scroll = window.scrollY;
    this.cutTo();
  }

  /** Something on the page wants the scene that is on to react. */
  cue(name: string) {
    this.slots[this.main].episode?.cue?.(name);
  }

  private cutTo() {
    if (this.options.reducedMotion) return;
    this.card = performance.now();
    this.sound?.cuts.shot('show-cut', { gain: 0.7 });
  }

  private draw(slot: Slot | undefined, target: WebGLRenderTarget) {
    if (slot?.episode) {
      slot.episode.render(target);
      return;
    }
    this.renderer.setRenderTarget(target);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear();
  }

  private readonly tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    // Kind to the visitor's computer: a screen that shows over 100 pictures a second gets every
    // other one, and a page nobody has touched for a while runs at half speed.
    const idle = now - this.awake > IDLE_MS;
    if (now - this.last < (idle ? 30 : 9.4)) return;
    const { frame, slots, options } = this;
    const still = options.reducedMotion;
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    if (this.backstage) {
      if (this.backstage === 'asleep') void this.prepare(slots[0]);
      // Building a big shader holds up the whole page, so all of it that fits happens while nothing moves.
      else if (!slots.some((slot) => slot.loading)) void this.prepare(this.ahead.find((slot) => !slot.episode && slot.failures <= 2));
      // One whole picture behind the card or the film, because the first one takes longest.
      if (this.drawn || !slots[0].episode) return;
    }
    this.drawn = true;
    const dt = Math.min(0.05, elapsed);
    const ease = 1 - Math.exp(-dt * 9);
    if (!idle) this.adapt(elapsed);

    // The page scrolls as the browser likes; the picture glides after it.
    const vh = window.innerHeight;
    const behind = window.scrollY - this.scroll;
    const far = Math.abs(behind) > vh * 3;
    const before = this.scroll;
    this.scroll = still || far || Math.abs(behind) < 0.25 ? window.scrollY : this.scroll + behind * (1 - Math.exp(-dt * 7.5));
    const speed = far ? 0 : Math.max(-1, Math.min(1, (this.scroll - before) / Math.max(1, vh * dt * 2.2)));
    frame.velocity += (speed - frame.velocity) * (1 - Math.exp(-dt * 8));
    frame.dt = still ? 0 : dt;
    frame.time += frame.dt;
    frame.pointer.x += (this.aim.x - frame.pointer.x) * ease;
    frame.pointer.y += (this.aim.y - frame.pointer.y) * ease;

    const lag = window.scrollY - this.scroll;
    const boxes = slots.map(({ element }) => {
      const { top, height } = element.getBoundingClientRect();
      return { top: top + lag, height };
    });
    let index = boxes.findLastIndex((box) => handover(box.top, vh) > 0);
    if (index < 0) index = 0;
    const cut = index === 0 ? 1 : handover(boxes[index].top, vh);
    const main = cut < 0.5 ? index - 1 : index;
    const meeting = cut < 1 ? slots[index].meeting : undefined;
    if (main !== this.main) {
      if (far) this.cutTo();
      else if (!still) this.kick = 1;
      this.main = main;
    }
    this.kick *= Math.exp(-dt * 11);

    void this.prepare(slots[main]);
    void this.prepare(slots[main + 1]);

    const down = this.aim.down || this.tapped;
    this.tapped = false;
    const press = down && !frame.pointer.down;
    const release = !down && frame.pointer.down;
    frame.pointer.down = down;

    slots.forEach((slot, i) => {
      this.voice(slot);
      const { top, height } = boxes[i];
      const progress = sceneProgress(top, height, vh, i === 0);
      const gone = i < main ? 1 : i === main && cut < 0.5 ? cut * 2 : 0;
      this.style(slot, progress, gone);
      slot.progress = progress;
    });

    // A scene that is flown into plays before the cut, on a screen in the scene before.
    const slot = slots[main];
    const leaving = meeting !== undefined && cut < 0.5;
    const ahead = !still && slots[main + 1]?.meeting === 'screen' && slot.progress > PREVIEW.from ? slots[main + 1] : undefined;
    const shown = ahead?.episode;
    // It can be heard as well, from far away at first.
    const close = leaving ? cut * 2 : 0;
    const heard = shown ? (0.25 * (slot.progress - PREVIEW.from)) / (1 - PREVIEW.from) + 0.45 * close : 0;
    if (this.sound) {
      for (const each of slots) {
        each.audio?.gain.gain.setTargetAtTime(each === slot ? 1 - (shown ? 0.6 * close : 0) : each === ahead ? heard : 0, this.sound.context.currentTime, 0.11);
      }
    }
    frame.next = null;
    frame.spread = WHOLE;
    if (shown) {
      const into = leaving && cut * 2 > PREVIEW.until ? this.targets[1] : this.preview;
      Object.assign(frame, { progress: 0, enter: 0, leave: 0, spread: slot.episode?.spread ?? WHOLE });
      shown.update(frame);
      ahead?.audio?.voice.update(frame, heard);
      shown.render(into);
      frame.next = into.texture;
    }

    frame.progress = slot.progress;
    frame.enter = still || cut < 0.5 ? 1 : Math.min(1, cut * 2 - 1);
    frame.leave = still || cut >= 0.5 ? 0 : cut * 2;
    // Holding the throttle advances the actual page so a release, swipe or
    // keyboard scroll always resumes at the same stretch of road.
    if (slot.id === 'ride' && slot.episode && down && !still && frame.enter === 1 && frame.leave === 0) {
      const box = boxes[main];
      const end = this.scroll + box.top + offsetFor(0.995, box.height, vh, false);
      const step = (box.height - HANDOVER * vh) * dt / 38;
      if (end > window.scrollY) window.scrollTo({ top: Math.min(end, window.scrollY + step), behavior: 'instant' });
    }
    if (slot.episode) {
      if (press) slot.episode.press?.(frame);
      if (release) slot.episode.release?.(frame);
      slot.episode.update(frame);
      slot.audio?.voice.update(frame, 1);
    }
    this.draw(slot, this.targets[0]);
    this.hear(meeting, index, cut);

    const { uniforms } = this.composite;
    const reach = meeting === 'screen' ? NEAR_SCREEN : NEAR;
    const near = Math.max(1 - (1 - frame.leave) / reach, 1 - frame.enter / reach);
    uniforms.uNear.value = still || !meeting || (meeting === 'screen' && !(shown && leaving)) ? 0 : Math.min(1, Math.max(0, near));
    uniforms.uMeet.value = meeting ? meetingNumber(meeting) : 0;
    uniforms.uKick.value = meeting === 'screen' ? 0 : this.kick;
    this.title(slot, now);
    this.composite.render(this.renderer, null);

    if (now - this.lastReport > 90) {
      this.lastReport = now;
      options.report({ id: slot.id, index: main, progress: slot.progress, readout: slot.episode?.readout?.() });
    }
  };

  /** The words on the page follow the same clock as the picture. */
  private style(slot: Slot, progress: number, gone: number) {
    const p = progress.toFixed(4);
    const g = gone.toFixed(3);
    if (slot.shown !== p + g) {
      slot.shown = p + g;
      slot.element.style.setProperty('--p', p);
      slot.element.style.setProperty('--gone', g);
    }
  }

  /** Each cut has its own hit. It starts a little early, because the hit itself sits a quarter second in. */
  private hear(meeting: Meeting | undefined, index: number, cut: number) {
    if (!meeting || cut < 0.25 || cut > 0.75) {
      this.heard = -1;
      return;
    }
    const lead = Math.min(0.2, Math.abs(this.frame.velocity) * 0.35);
    const close = this.frame.velocity > 0 ? cut > 0.5 - lead && cut < 0.5 : cut < 0.5 + lead && cut > 0.5;
    if (this.heard === index || !close) return;
    this.heard = index;
    this.sound?.cuts.shot(`meet-${meeting}`, { gain: 0.8 });
  }

  /** Paper, then ink, then the scene; and ink for as long as a scene is still loading. */
  private title(slot: Slot, now: number) {
    const { uniforms } = this.composite;
    const age = now - this.card;
    const waiting = !slot.episode && slot.failures < 3;
    const card = age < CARD.paper ? 1 : age < CARD.ink || waiting ? 2 : 0;
    uniforms.uCard.value = card;
    if (!card) return;
    slot.field ??= glyphField(slot.glyph);
    uniforms.tGlyph.value = slot.field;
    // On the beat while waiting: a small kick every half second.
    uniforms.uKick.value = Math.exp(-(card === 1 ? age : now % 500) / 90);
  }

  /** Drops resolution a step when the machine clearly cannot keep up. */
  private adapt(elapsed: number) {
    if (elapsed > 0.25) return; // a hitch from loading or a hidden tab, not a slow GPU
    this.slow = elapsed > 1 / 40 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    if (this.slow > 45 && this.scale > 0.55) {
      this.scale *= 0.82;
      this.slow = 0;
      this.resize();
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.listeners.abort();
    clearTimeout(this.rest);
    this.slots.forEach((slot) => {
      slot.audio?.voice.dispose();
      slot.episode?.dispose();
      slot.field?.dispose();
    });
    this.sound?.cuts.dispose();
    [...this.targets, this.preview].forEach((target) => target.dispose());
    this.blank.dispose();
    this.composite.dispose();
    this.renderer.dispose();
  }
}
