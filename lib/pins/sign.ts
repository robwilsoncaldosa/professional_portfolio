import type { ExperienceConfig } from '@/config/experience-data.config';

/** A company's sign: its logo across the whole width, or its symbol with the name beside it. Measured on a width of 1000. */
export function signOf({ logo, word }: Pick<ExperienceConfig, 'logo' | 'word'>) {
  if (!word) {
    const height = (1000 * logo.h) / logo.w;
    return { height, logo: { x: 0, y: 0, w: 1000, h: height } };
  }
  const wide = (word.symbol * logo.w) / logo.h + 0.2;
  const size = 1000 / (wide + word.width);
  const height = Math.max(word.symbol, 0.745) * size;
  const tall = word.symbol * size;
  return {
    height,
    logo: { x: 0, y: (height - tall) / 2, w: (tall * logo.w) / logo.h, h: tall },
    // The capitals are 0.73 of the letter size high and stand in the middle.
    word: { text: word.text, size, x: (wide - word.left) * size, y: height / 2 + 0.365 * size },
  };
}

/** How the names are set, on the page and on the pins. */
export const WORD = { weight: 800, tracking: -0.045 } as const;
