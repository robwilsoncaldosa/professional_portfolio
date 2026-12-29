import { handover, offsetFor } from './timeline';

/** Quiet time after the last scroll before the page moves by itself. */
const PATIENCE = 260;

/**
 * Nobody should be left standing between two scenes. When a visitor stops
 * scrolling inside a handover, the page finishes the move in the direction they
 * were going. Any new input takes over at once. Only the visitor's own
 * scrolling counts, never a jump made by the page or a script.
 */
export function settleBetweenScenes(scenes: HTMLElement[]) {
  const listeners = new AbortController();
  const { signal } = listeners;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let theirs = false;
  let touching = false;
  let last = window.scrollY;
  let down = true;

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const settle = () => {
    if (touching || !theirs) return;
    theirs = false;
    const screen = window.innerHeight;
    const at = window.scrollY;
    const index = scenes.findIndex((scene, i) => {
      const through = i ? handover(scene.getBoundingClientRect().top, screen) : 0;
      return through > 0.03 && through < 1;
    });
    if (index < 0) return;
    const goal = scenes[down ? index : index - 1];
    const { top, height } = goal.getBoundingClientRect();
    const first = goal === scenes[0];
    const to = at + top + offsetFor(down ? 0.05 : 0.97, height, screen, first);
    const distance = to - at;
    const time = 650 + 450 * Math.min(1, Math.abs(distance) / screen);
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / time);
      const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      window.scrollTo({ top: at + distance * eased, behavior: 'instant' });
      frame = t < 1 ? requestAnimationFrame(step) : 0;
    };
    frame = requestAnimationFrame(step);
  };

  const wait = () => {
    clearTimeout(timer);
    timer = setTimeout(settle, PATIENCE);
  };
  const input = () => {
    stop();
    theirs = true;
    wait();
  };

  window.addEventListener('wheel', input, { signal, passive: true });
  window.addEventListener('keydown', input, { signal });
  window.addEventListener('pointerdown', stop, { signal, passive: true });
  window.addEventListener('touchstart', () => { stop(); touching = true; }, { signal, passive: true });
  window.addEventListener('touchmove', () => { theirs = true; }, { signal, passive: true });
  const lift = () => { touching = false; wait(); };
  window.addEventListener('touchend', lift, { signal, passive: true });
  window.addEventListener('touchcancel', lift, { signal, passive: true });
  window.addEventListener('scroll', () => {
    if (!frame && Math.abs(window.scrollY - last) > 0.5) down = window.scrollY > last;
    last = window.scrollY;
    if (frame) return;
    if (theirs) wait();
  }, { signal, passive: true });

  return () => {
    listeners.abort();
    clearTimeout(timer);
    stop();
  };
}
