/**
 * The professional side is two-tone: one saturated field and one near-black
 * ink tinted towards it. Everything (type, pin relief, favicon) is built
 * from those two, so a theme is just a pair.
 *
 * Fields stay bright enough for ink text at WCAG AA or better.
 */
export interface Theme {
  id: string;
  name: string;
  field: string;
  ink: string;
}

export const THEMES = [
  { id: 'flame', name: 'Flame', field: '#ff5c1a', ink: '#140a05' },
  { id: 'brass', name: 'Brass', field: '#f0b323', ink: '#130e04' },
  { id: 'volt', name: 'Volt', field: '#c4f42c', ink: '#0c1004' },
  { id: 'ice', name: 'Ice', field: '#a9e1ff', ink: '#060d12' },
  { id: 'ultraviolet', name: 'Ultraviolet', field: '#a98bff', ink: '#0c0716' },
  { id: 'ember', name: 'Ember', field: '#ff4b3e', ink: '#160605' },
  { id: 'platinum', name: 'Platinum', field: '#dfe2e6', ink: '#0b0c0e' },
] as const satisfies readonly Theme[];

export const DEFAULT_THEME: Theme = THEMES[0];
export const THEME_STORAGE_KEY = 'portfolio-field-v1';
/** Read by the favicon, which is rendered on the server. */
export const THEME_COOKIE = 'portfolio-field';
/** Fired on window after the field or ink changes. */
export const THEME_EVENT = 'portfolio:theme';

export const findTheme = (id: string | null | undefined): Theme =>
  THEMES.find((theme) => theme.id === id) ?? DEFAULT_THEME;

export function applyTheme(theme: Theme) {
  const { style } = document.documentElement;
  style.setProperty('--field', theme.field);
  style.setProperty('--ink', theme.ink);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.field);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme.id);
  } catch {}
  document.cookie = `${THEME_COOKIE}=${theme.id}; path=/; max-age=31536000; samesite=lax`;
  window.dispatchEvent(new CustomEvent(THEME_EVENT));
}

/** Runs before first paint so a saved theme never flashes the default. */
export const THEME_INIT_SCRIPT = `(function(){try{var t=${JSON.stringify(
  Object.fromEntries(THEMES.map(({ id, field, ink }) => [id, [field, ink]]))
)}[localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})];if(t){var s=document.documentElement.style;s.setProperty('--field',t[0]);s.setProperty('--ink',t[1]);var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t[0]);}}catch(e){}})();`;
