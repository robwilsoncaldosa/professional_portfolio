/** Signal red: the show's own colour. */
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
    text: ['I write code at work, then I come home and write more for fun. Games, visuals, small ideas I want to see move.'],
    hint: { fine: 'Move to light the room. Press to run an idea.', touch: 'Tap to run an idea.' },
    action: 'Run an idea',
    length: 4.6,
    leave: 0.5,
  },
  {
    id: 'play',
    number: '2',
    label: 'Play',
    title: 'Three games I am making',
    text: [],
    hint: { fine: '', touch: '' },
    action: '',
    length: 6.6,
    leave: 9, // the words change with each game instead
  },
  {
    id: 'ride',
    number: '3',
    label: 'Ride',
    title: 'The long way home',
    text: ['From Pasil, along the coast road to Talisay. The sea on my left, the mountains on my right, and no reason to hurry.'],
    hint: { fine: 'Steer with the pointer. Hold to go faster.', touch: 'Hold to go faster.' },
    action: 'Go faster',
    length: 4.6,
    leave: 0.32,
  },
  {
    id: 'lift',
    number: '4',
    label: 'Lift',
    title: 'One more rep',
    text: ['I am out of shape and I know it. So I start with one bar, my own weight, and showing up again tomorrow.'],
    hint: { fine: 'Hold to pull yourself up. Scroll to put in the days.', touch: 'Hold to pull yourself up. Scroll to put in the days.' },
    action: 'Pull',
    length: 5.2,
    enter: 0.03,
    leave: 0.42,
  },
];

export type GameId = 'bagani' | 'not-my-trash' | 'balay-balay';

export interface GameCopy {
  id: GameId;
  name: string;
  text: string;
  /** What the visitor can do in the scene, and the button that does the same. */
  hint: { fine: string; touch: string };
  action: string;
  /** Part of the episode's scroll that belongs to this game. The scene uses the same boundaries. */
  from: number;
  to: number;
}

/** All three are Rob's own and still in development. */
export const GAMES: readonly GameCopy[] = [
  {
    id: 'bagani',
    name: 'Bagani',
    text: 'Mactan, 1521. Hold the reef with Lapulapu, one warrior and one lane at a time.',
    hint: { fine: 'Pick a lane and press.', touch: 'Tap a lane.' },
    action: 'Send a warrior',
    from: 0,
    to: 0.34,
  },
  {
    id: 'not-my-trash',
    name: 'Not My Trash',
    text: 'Everybody says it. You pick it up anyway, one boatload at a time, until a Cebu harbour is blue again.',
    hint: { fine: 'Steer with the pointer and press to scoop.', touch: 'Drag to steer, tap to scoop.' },
    action: 'Scoop it up',
    from: 0.34,
    to: 0.67,
  },
  {
    id: 'balay-balay',
    name: 'Balay-Balay',
    text: 'Carcar, 1998, a brownout. Your little brother will not come out of his blanket fort, and someone is knocking.',
    hint: { fine: 'Point the flashlight. Press to knock.', touch: 'Drag the flashlight. Tap to knock.' },
    action: 'Knock',
    from: 0.67,
    to: 1,
  },
];

export const CREDITS: readonly { role: string; name: string; href?: string }[] = [
  { role: 'Coded, played, ridden and lifted by', name: 'Rob Caldosa' },
  { role: 'Raised on', name: 'Battle Realms, Red Alert, Warcraft, Resident Evil and Warlords: Call to Arms' },
  { role: 'On location in', name: 'Pasil, the South Road and Talisay, Cebu' },
  { role: 'Dog and cat', name: 'Not yet. One day.' },
  { role: 'Music and sound', name: 'Real recordings, shared under CC0', href: '/after-hours/audio/CREDITS.md' },
  { role: 'Drawn live with', name: 'three.js and GLSL' },
];

export const INTRO_KEY = 'after-hours-intro-v1';

/** Runs before first paint so the title sequence never flashes for people who have seen it or prefer less motion. */
export const INTRO_INIT_SCRIPT = `(function(){try{if(!/[?&]intro/.test(location.search)&&(sessionStorage.getItem(${JSON.stringify(INTRO_KEY)})==='1'||matchMedia('(prefers-reduced-motion: reduce)').matches))document.documentElement.dataset.intro='seen'}catch(e){}})();`;
