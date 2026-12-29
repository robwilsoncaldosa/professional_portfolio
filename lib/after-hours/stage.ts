import { LinearFilter, NoColorSpace, WebGLRenderTarget, WebGLRenderer, type Texture } from 'three';
import type { Glyph } from '@/lib/symbol-morph';
import type { Episode, EpisodeAudio, EpisodeFactory, Frame, Quality } from './types';
import { FullscreenPass } from './fullscreen';
import { FIELD_EXTENT, glyphField } from './glyph-field';
import { NOISE } from './glsl';

// One canvas, one renderer, many worlds. The stage works out from the scroll
// position which episode is on, runs only that one, and mixes two while a
// glyph grows across the frame to hand over from one to the next.

const COMPOSITE = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tFrom;
uniform sampler2D tTo;
uniform sampler2D tGlyph;
uniform float uMix;
uniform float uClearance;
uniform float uAspect;
uniform float uTime;
${NOISE}

void main() {
  if (uMix <= 0.0) { outColor = vec4(texture(tFrom, vUv).rgb, 1.0); return; }
  if (uMix >= 1.0) { outColor = vec4(texture(tTo, vUv).rgb, 1.0); return; }

  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) * 2.0;
  float reach = length(vec2(uAspect, 1.0)) / max(uClearance, 0.02) * 1.05;
  float grown = 0.05 * pow(reach / 0.05, uMix);
  float turn = (1.0 - uMix) * -0.9;
  vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p / grown;
  vec2 g = q / (2.0 * ${FIELD_EXTENT.toFixed(1)}) + 0.5;
  // Outside the texture the clamped edge value is already "far outside".
  float d = texture(tGlyph, clamp(g, 0.004, 0.996)).r + max(0.0, max(abs(q.x), abs(q.y)) - ${FIELD_EXTENT.toFixed(1)});
  d *= grown;

  float band = floor(vUv.y * 60.0);
  float jump = (hash21(vec2(band, floor(uTime * 14.0))) - 0.5) * exp(-abs(d) * 9.0) * 0.05;
  vec2 shift = vec2(jump, 0.0);
  float width = 0.012 * exp(-abs(d) * 5.0);
  vec3 from = vec3(texture(tFrom, vUv + shift + vec2(width, 0.0)).r, texture(tFrom, vUv + shift).g, texture(tFrom, vUv + shift - vec2(width, 0.0)).b);
  vec3 to = texture(tTo, vUv - shift * 0.5).rgb;

  float px = 1.5 / 900.0;
  float inside = 1.0 - smoothstep(-px, px, d);
  vec3 color = mix(from, to, inside);
  float rim = exp(-abs(d) * 46.0) + exp(-max(d, 0.0) * 7.0) * 0.22 * (1.0 - inside);
  color = mix(color, vec3(1.0, 0.122, 0.239), clamp(rim, 0.0, 1.0) * (1.0 - smoothstep(0.86, 1.0, uMix)));
  outColor = vec4(color, 1.0);
}
`;

export interface SceneSlot {
  id: string;
  element: HTMLElement;
  /** The shape that carries the previous scene into this one. */
  glyph: Glyph;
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
  audio: { voice: EpisodeAudio; gain: GainNode } | null;
  field: { texture: Texture; clearance: number } | null;
}

export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly slots: Slot[];
  private readonly composite: FullscreenPass;
  private readonly targets: [WebGLRenderTarget, WebGLRenderTarget];
  private readonly quality: Quality;
  private readonly frame: Frame = {
    time: 0, dt: 0, progress: 0, velocity: 0, enter: 1,
    pointer: { x: 0, y: 0, down: false }, width: 1, height: 1, aspect: 1,
  };
  private readonly aim = { x: 0, y: 0, down: false };
  /** A press that has not reached an episode yet, however short it was. */
  private tapped = false;
  private touching = false;
  private rest: ReturnType<typeof setTimeout> | undefined;
  private scale = 1;
  private slow = 0;
  private raf = 0;
  private last = 0;
  private lastScroll = 0;
  private lastReport = 0;
  private sound: { context: AudioContext; master: GainNode } | null = null;
  private readonly listeners = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    slots: SceneSlot[],
    private readonly options: { reducedMotion: boolean; report: (report: StageReport) => void }
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.quality = window.matchMedia('(max-width: 767px), (pointer: coarse)').matches ? 'low' : 'high';
    this.slots = slots.map((slot) => ({ ...slot, episode: null, loading: false, failures: 0, progress: 0, audio: null, field: null }));
    const target = () => new WebGLRenderTarget(1, 1, { minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: NoColorSpace });
    this.targets = [target(), target()];
    this.composite = new FullscreenPass(COMPOSITE, {
      tFrom: { value: this.targets[0].texture },
      tTo: { value: this.targets[1].texture },
      tGlyph: { value: null },
      uMix: { value: 0 },
      uClearance: { value: 1 },
      uAspect: { value: 1 },
      uTime: { value: 0 },
    });

    const { signal } = this.listeners;
    window.addEventListener('resize', () => this.resize(), { signal });
    window.addEventListener('pointermove', (event) => this.point(event), { signal, passive: true });
    window.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || (event.target as Element).closest('a, button, dialog')) return;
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

    this.lastScroll = window.scrollY;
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

  private voice(slot: Slot) {
    if (!this.sound || slot.audio || !slot.episode?.audio) return;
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
      this.sound = { context, master };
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
    const { frame, slots, options } = this;
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    const dt = Math.min(0.05, elapsed);
    const ease = 1 - Math.exp(-dt * 9);
    this.adapt(elapsed);

    const vh = window.innerHeight;
    const boxes = slots.map(({ element }) => element.getBoundingClientRect());
    let index = boxes.findLastIndex((box) => box.top < vh - 1);
    if (index < 0) index = 0;
    const incoming = index > 0 && boxes[index].top > 0;
    const mix = incoming ? 1 - boxes[index].top / vh : 0;
    const main = incoming && mix < 0.5 ? index - 1 : index;

    const scroll = window.scrollY;
    const speed = Math.max(-1, Math.min(1, (scroll - this.lastScroll) / Math.max(1, vh * dt * 2.2)));
    this.lastScroll = scroll;
    frame.velocity += (speed - frame.velocity) * (1 - Math.exp(-dt * 5));
    frame.dt = options.reducedMotion ? 0 : dt;
    frame.time += frame.dt;
    frame.pointer.x += (this.aim.x - frame.pointer.x) * ease;
    frame.pointer.y += (this.aim.y - frame.pointer.y) * ease;

    const onstage = incoming ? [index - 1, index] : [index];
    void this.prepare(slots[index]);
    void this.prepare(slots[index + 1]);

    const down = this.aim.down || this.tapped;
    this.tapped = false;
    const press = down && !frame.pointer.down;
    const release = !down && frame.pointer.down;
    frame.pointer.down = down;

    slots.forEach((slot, i) => {
      const box = boxes[i];
      const goal = Math.min(1, Math.max(0, -box.top / Math.max(1, box.height - vh)));
      const visible = onstage.includes(i);
      // Offscreen scenes jump to where they should be; visible ones glide.
      slot.progress = visible && !options.reducedMotion ? slot.progress + (goal - slot.progress) * ease : goal;
      const level = !visible ? 0 : incoming ? (i === index ? mix : 1 - mix) : 1;
      if (slot.audio && this.sound) {
        slot.audio.gain.gain.setTargetAtTime(level * level, this.sound.context.currentTime, 0.08);
      }
      if (!visible || !slot.episode) return;
      frame.progress = slot.progress;
      frame.enter = i === index && incoming ? mix : 1;
      if (i === main && press) slot.episode.press?.(frame);
      if (i === main && release) slot.episode.release?.(frame);
      slot.episode.update(frame);
      slot.audio?.voice.update(frame, level);
    });

    const { uniforms } = this.composite;
    if (incoming) {
      const slot = slots[index];
      slot.field ??= glyphField(slot.glyph);
      uniforms.tGlyph.value = slot.field.texture;
      uniforms.uClearance.value = slot.field.clearance;
      this.draw(slots[index - 1], this.targets[0]);
      this.draw(slot, this.targets[1]);
    } else {
      this.draw(slots[index], this.targets[0]);
    }
    uniforms.uMix.value = options.reducedMotion ? Math.round(mix) : mix;
    uniforms.uTime.value = frame.time;
    this.composite.render(this.renderer, null);

    if (now - this.lastReport > 90) {
      this.lastReport = now;
      const slot = slots[main];
      options.report({ id: slot.id, index: main, progress: slot.progress, readout: slot.episode?.readout?.() });
    }
  };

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
      slot.field?.texture.dispose();
    });
    this.targets.forEach((target) => target.dispose());
    this.composite.dispose();
    this.renderer.dispose();
  }
}
