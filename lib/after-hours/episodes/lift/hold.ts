import type { Frame } from '../../types';
import { clamp01, smooth } from './math';
import { CLEARED, limitAt, onBarAt, pullAt, type Hold } from './story';

/** Where the chin is over the bar. */
const OVER = 0.94;

/**
 * Press and hold to pull. He gets exactly as far as he is able at this point
 * of the story, shakes there, tires, and lets himself down when released.
 */
export function createHold() {
  const hold: Hold = { grab: 0, pull: 0, strain: 0 };
  let tired = 0;
  let early = 0;
  let extra = 0;
  let over = false;
  let drop = 0;

  const count = (p: number) => {
    if (p < CLEARED) early = 1;
    else extra++;
  };

  return {
    hold,
    get drop() {
      return drop;
    },
    /** Honest count: his own on the day it works, and every one the visitor helps with. */
    reps: (p: number) => Math.max(early, p >= CLEARED ? 1 : 0) + extra,
    /** True once he has been over the bar, by scroll or by hand. */
    cleared: (p: number) => p >= CLEARED || early > 0,

    /** Without motion: straight to his highest point for the day, and straight back. */
    still({ progress: p, pointer }: Frame) {
      if (p < 0.66) early = extra = 0;
      const { down } = pointer;
      hold.grab = down ? 1 : 0;
      hold.pull = down ? Math.max(limitAt(p), pullAt(p)) : 0;
      const isOver = hold.pull > OVER && p > 0.66;
      hold.strain = down ? (isOver ? 0.55 : 1) : 0;
      if (isOver && !over) count(p);
      over = isOver;
    },

    update({ progress: p, dt, pointer }: Frame) {
      if (p < 0.66) early = extra = 0;
      const onBar = onBarAt(p);
      // After three he has nothing left for today.
      const limit = limitAt(p) * (1 - 0.3 * smooth(tired, 2.2, 5)) * (extra > 1 ? 0.8 : 1);
      if (pointer.down) {
        if (hold.grab <= 0) hold.pull = pullAt(p);
        hold.grab = clamp01(hold.grab + dt * (onBar ? 5 : 1.9));
        if (hold.grab >= 1 || onBar) {
          const near = hold.pull / limit;
          const stuck = 1 - 0.5 * smooth(hold.pull, 0.4, 0.55) * (1 - smooth(hold.pull, 0.6, 0.75));
          const rate = near > 1 ? -0.25 : 0.4 * stuck * Math.sqrt(Math.max(0, 1.02 - near)) + 0.01;
          hold.pull = clamp01(hold.pull + rate * dt * (limit < 0.3 ? 0.5 : 1.35));
          tired = near > 0.9 && limit < 0.99 ? tired + dt : tired;
        }
      } else {
        tired = Math.max(0, tired - dt * 1.5);
        const floor = pullAt(p);
        const before = hold.grab;
        hold.pull = Math.max(0, hold.pull - dt * 0.6);
        if (hold.pull <= Math.max(0.04, floor)) hold.grab = clamp01(hold.grab - dt * (onBar ? 4 : 2.6));
        if (!onBar && before > 0.12 && hold.grab <= 0.12) drop = 0.001;
      }
      if (drop > 0) drop = drop >= 1 ? 0 : Math.min(1, drop + dt * 1.6);
      hold.strain = pointer.down ? smooth(hold.pull / limitAt(p), 0.35, 1) * (hold.pull > OVER ? 0.55 : 1) * smooth(hold.grab, 0.6, 1) : Math.max(0, hold.strain - dt * 2);

      const isOver = hold.pull > OVER && p > 0.66;
      if (isOver && !over) count(p);
      over = isOver || (over && hold.pull > 0.5);
    },
  };
}
