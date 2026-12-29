import type { Frame } from '../../types';
import { clamp01, smooth } from './math';
import { FREEZE, limitAt, onBarAt, pullAt, repsAt, type Hold } from './story';
import { AWAKE, holdsAt } from './truth';

/** Speeds build up and die down; nobody starts or stops within one frame. */
const follow = (now: number, wanted: number, dt: number, quick: number) => now + (wanted - now) * (1 - Math.exp(-dt * quick));

/** Where the chin is over the bar. */
const OVER = 0.94;

/**
 * Press and hold to pull. In the dream he gets as far as he believes he can.
 * Awake there is nothing to pull yet: holding on is what gets him off the bed.
 */
export function createHold() {
  const hold: Hold = { grab: 0, pull: 0, strain: 0, rise: 0 };
  let tired = 0;
  let extra = 0;
  let over = false;
  let drop = 0;
  /** How fast he is moving up the bar, and off the bed, per second. */
  let pulling = 0;
  let rising = 0;

  const letGo = () => {
    hold.grab = hold.pull = hold.strain = hold.rise = 0;
    pulling = rising = 0;
  };

  return {
    hold,
    get drop() {
      return drop;
    },
    /** Best set, and every one the visitor helps with. Awake it is back to none. */
    reps: (p: number) => (p < AWAKE ? repsAt(p) + extra : 0),

    /** Without motion: straight to where the hold would end, and straight back. */
    still({ progress: p, pointer }: Frame) {
      letGo();
      if (p < 0.3 || p >= AWAKE) extra = 0;
      const { down } = pointer;
      if (p >= AWAKE) {
        hold.rise = down ? 1 : 0;
        hold.grab = down && holdsAt(p) ? 1 : 0;
        return;
      }
      if (down) {
        hold.grab = hold.strain = 1;
        hold.pull = Math.max(limitAt(p), pullAt(p));
      }
      const isOver = hold.pull > OVER;
      if (isOver && !over) extra++;
      over = isOver;
    },

    update({ progress: p, dt, pointer: { down } }: Frame) {
      if (p < 0.3 || p >= AWAKE) extra = 0;
      if (p >= FREEZE) {
        drop = 0;
        hold.pull = pulling = 0;
        if (p < AWAKE) letGo();
        // The first bit is the hardest: that is where his shadow has him.
        const heavy = 1 - 0.72 * smooth(hold.rise, 0.12, 0.22) * (1 - smooth(hold.rise, 0.42, 0.56));
        rising = follow(rising, down ? 0.56 * heavy : -0.5, dt, 5);
        hold.rise = clamp01(hold.rise + rising * dt);
        if (hold.rise <= 0 || hold.rise >= 1) rising = 0;
        hold.grab = clamp01(hold.grab + dt * (down && holdsAt(p) ? 1.3 : -1.6));
        hold.strain = follow(hold.strain, down ? Math.sin(Math.PI * hold.rise) : 0, dt, 5);
        return;
      }
      hold.rise = rising = 0;
      const onBar = onBarAt(p);
      const limit = limitAt(p) * (1 - 0.3 * smooth(tired, 2.2, 5));
      if (down) {
        if (hold.grab <= 0) hold.pull = pullAt(p);
        hold.grab = clamp01(hold.grab + dt * (onBar ? 3.2 : 1.3));
        if (hold.grab >= 1 || onBar) {
          const close = hold.pull / limit;
          const stuck = 1 - 0.5 * smooth(hold.pull, 0.4, 0.55) * (1 - smooth(hold.pull, 0.6, 0.75)) * (1 - smooth(p, 0.45, 0.52));
          const rate = close > 1 ? -0.25 : (0.4 * stuck * Math.sqrt(Math.max(0, 1.02 - close)) + 0.01) * (1 + 1.4 * smooth(p, 0.45, 0.55));
          pulling = follow(pulling, rate * (limit < 0.3 ? 0.5 : 1.35), dt, 7);
          tired = close > 0.9 && limit < 0.99 ? tired + dt : tired;
        }
      } else {
        tired = Math.max(0, tired - dt * 1.5);
        const before = hold.grab;
        // Down slowly, and slower still when his arms are nearly straight.
        pulling = follow(pulling, -0.62 * smooth(hold.pull, -0.04, 0.22), dt, 7);
        if (hold.pull <= Math.max(0.04, pullAt(p))) hold.grab = clamp01(hold.grab - dt * (onBar ? 2.2 : 2.4));
        if (!onBar && before > 0.12 && hold.grab <= 0.12) drop = 0.001;
      }
      hold.pull = clamp01(hold.pull + pulling * dt);
      if (hold.pull <= 0 || hold.pull >= 1) pulling = 0;
      if (drop > 0) drop = drop >= 1 ? 0 : Math.min(1, drop + dt * 1.6);
      hold.strain = follow(hold.strain, down ? smooth(hold.pull / limitAt(p), 0.35, 1) * (hold.pull > OVER ? 0.55 : 1) * smooth(hold.grab, 0.6, 1) : 0, dt, 6);

      const isOver = hold.pull > OVER;
      if (isOver && !over) extra++;
      over = isOver || (over && hold.pull > 0.5);
    },
  };
}
