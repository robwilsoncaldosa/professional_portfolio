import type { Texture, WebGLRenderTarget, WebGLRenderer } from 'three';

/**
 * The After Hours page is one fixed canvas and one WebGLRenderer. Each
 * episode is a self-contained world with its own art style that renders
 * into whatever target the stage hands it. One episode hands over to the next
 * on a frame that both of them know how to draw: see meet.ts.
 */

export type EpisodeId = 'portrait' | 'code' | 'play' | 'ride' | 'lift';

export type Quality = 'high' | 'low';

export interface EpisodeContext {
  renderer: WebGLRenderer;
  /** 'low' on phones and small GPUs: fewer instances, cheaper passes. */
  quality: Quality;
  /** When true nothing may move by itself; one still frame is rendered. */
  reducedMotion: boolean;
}

export interface Pointer {
  /** -1..1, left to right, already smoothed. */
  x: number;
  /** -1..1, bottom to top, already smoothed. */
  y: number;
  /** Primary button or finger held on empty canvas (not on a link). */
  down: boolean;
}

export interface Frame {
  /** Seconds since the stage started. Frozen under reduced motion. */
  time: number;
  /** Seconds since the last frame, clamped to 1/20. */
  dt: number;
  /** 0..1 through the episode itself, smoothed. Stays 0 while it enters and 1 while it leaves. */
  progress: number;
  /** Smoothed scroll speed, roughly -1..1. */
  velocity: number;
  /** 0 on the frame shared with the episode before (meet.ts), 1 once this one stands on its own. */
  enter: number;
  /** 0 until this episode starts to leave, 1 on the frame shared with the next one. */
  leave: number;
  /** The next episode's live picture (display-encoded) while this one flies into it, otherwise null. */
  next: Texture | null;
  /**
   * How many frames wide and high the picture of `next` is, drawn around the same middle. More than 1 only while
   * it plays on a screen of another shape in the scene before.
   */
  spread: readonly [number, number];
  pointer: Pointer;
  /** Drawing-buffer pixels. */
  width: number;
  height: number;
  aspect: number;
}

export interface EpisodeAudio {
  /** Called every frame while audible. `level` is 0..1 (how present the episode is). */
  update(frame: Frame, level: number): void;
  dispose(): void;
}

export interface Episode {
  /** Optional async set-up (textures). The stage shows the episode only after it resolves. */
  load?(): Promise<void>;
  resize(width: number, height: number): void;
  update(frame: Frame): void;
  /**
   * Draw the finished image into `target`. Values must be display-encoded
   * (sRGB, 0..1): the stage copies them to the screen untouched. Use the
   * `FullscreenPass` helper with `linearToSRGB` for the last pass.
   */
  render(target: WebGLRenderTarget | null): void;
  /** What `frame.spread` has to be for the next picture this episode shows. */
  readonly spread?: readonly [number, number];
  /** Press and release on empty canvas. Coordinates are in `frame.pointer`. */
  press?(frame: Frame): void;
  release?(frame: Frame): void;
  /** The page tells the scene something, e.g. 'email' while someone reaches for the contact button. */
  cue?(name: string): void;
  /** Recordings through `createSampler` (sampler.ts), connected to `out`. */
  audio?(context: AudioContext, out: AudioNode): EpisodeAudio;
  /** Small live numbers or words the page may print next to the canvas. */
  readout?(): Record<string, string>;
  dispose(): void;
}

export type EpisodeFactory = (context: EpisodeContext) => Episode;
