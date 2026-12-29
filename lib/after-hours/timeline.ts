/**
 * How the scroll becomes time. Between two scenes lies a stretch of HANDOVER
 * screen heights: the first half belongs to the scene that leaves, the second
 * to the one that enters, with the cut in the middle. A scene's own progress
 * starts only once it has fully entered.
 */
export const HANDOVER = 1.6;
/** How much of the handover lies inside the entering scene's own section. */
const INSIDE = HANDOVER - 1;

/** `top` is the section's distance from the top of the screen. */
export function sceneProgress(top: number, height: number, screen: number, first: boolean) {
  const from = first ? 0 : INSIDE * screen;
  return Math.min(1, Math.max(0, (-top - from) / Math.max(1, height - screen - from)));
}

/** 0 before the handover into the section at `top` begins, 0.5 at the cut, 1 when it is over. */
export function handover(top: number, screen: number) {
  return Math.min(1, Math.max(0, (screen - top) / (HANDOVER * screen)));
}

/** The scroll position, relative to the section's top, that shows `progress`. */
export function offsetFor(progress: number, height: number, screen: number, first: boolean) {
  const from = first ? 0 : INSIDE * screen;
  return from + progress * (height - screen - from);
}
