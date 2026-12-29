/** Signal red: the show's own colour, whatever theme the professional side is wearing. */
export const SIGNAL = '#ff1f3d';

export type EpisodeKey = 'code' | 'play' | 'ride' | 'lift';

export interface EpisodeCopy {
  id: EpisodeKey;
  number: string;
  label: string;
  title: string;
  text: string[];
  hint: { fine: string; touch: string };
  /** Label of the button that does the same from the keyboard. */
  action: string;
  /** Scroll length in viewport heights. */
  length: number;
  /** Progress at which the words arrive, and at which they step aside for the picture. */
  enter?: number;
  leave: number;
}

export const EPISODES: readonly EpisodeCopy[] = [
  {
    id: 'code',
    number: '1',
    label: 'Code',
    title: 'One more fix',
    text: ['The house is asleep. The dog gave up waiting, the cat owns half the desk, and the bug is almost, almost gone.'],
    hint: { fine: 'Move to shine a light. Press to run it.', touch: 'Tap to run it.' },
    action: 'Run it',
    length: 3.6,
    leave: 0.5,
  },
  {
    id: 'play',
    number: '2',
    label: 'Play',
    title: 'Hold the beach',
    text: [
      'I grew up giving orders in Battle Realms, Red Alert and Warcraft. Now I make my own: a lane battle on the reef at Mactan, 1521, and a horror game that speaks Cebuano.',
    ],
    hint: { fine: 'Pick a lane, press to send a squad.', touch: 'Tap a lane to send a squad.' },
    action: 'Send a squad',
    length: 4.6,
    leave: 0.5,
  },
  {
    id: 'ride',
    number: '3',
    label: 'Ride',
    title: 'The long way home',
    text: ['A grey Burgman Street EX, a wet coast road and no reason to hurry. Some problems only get solved at forty kilometres an hour.'],
    hint: { fine: 'Steer with the pointer. Hold to open it up.', touch: 'Hold to open it up.' },
    action: 'Open it up',
    length: 4.4,
    leave: 0.32,
  },
  {
    id: 'lift',
    number: '4',
    label: 'Lift',
    title: 'One more rep',
    text: ['No prompt, no shortcut, no autocomplete. The bar only moves if you do.'],
    hint: { fine: 'Scroll to pull. Hold to push harder.', touch: 'Scroll to pull. Hold to push harder.' },
    action: 'Push harder',
    length: 4.4,
    enter: 0.085, // after the plates have flown past
    leave: 0.42,
  },
];

export const ON_ROTATION = [
  'Sekiro',
  'Shadow of War',
  'Battle Realms',
  'Command & Conquer: Red Alert',
  'Warcraft',
  'Resident Evil',
  'Devil May Cry',
  'Warlords: Call to Arms',
  'Siegius',
  'Mobile Legends',
  'Dota 2',
  'The Last Stand',
  'Left 4 Dead',
  'Prototype 1 and 2',
];

export const CREDITS: readonly { role: string; name: string }[] = [
  { role: 'Written, coded, played, ridden and lifted by', name: 'Rob Caldosa' },
  { role: 'Night shift', name: 'The dog and the cat' },
  { role: 'Stunts', name: 'One grey Burgman Street EX' },
  { role: 'Drawn live with', name: 'three.js and GLSL' },
  { role: 'In the spirit of', name: 'Anthologies where no two episodes match' },
];

export const INTRO_KEY = 'after-hours-intro-v1';

/** Runs before first paint so the title sequence never flashes for people who have seen it or prefer less motion. */
export const INTRO_INIT_SCRIPT = `(function(){try{if(!/[?&]intro/.test(location.search)&&(sessionStorage.getItem(${JSON.stringify(INTRO_KEY)})==='1'||matchMedia('(prefers-reduced-motion: reduce)').matches))document.documentElement.dataset.intro='seen'}catch(e){}})();`;
