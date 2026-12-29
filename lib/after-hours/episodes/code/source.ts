import { DataTexture, NearestFilter, RGFormat, UnsignedByteType } from 'three';

/**
 * What Rob types. Every idea is a handful of short, plain lines that read the
 * same to a visitor who has never coded. Plain ASCII only: a glyph index is
 * always charCode - 32, and no line may be longer than the pane.
 */

/** The left half of the monitor, in characters. One stays free on every side. */
export const CODE = { columns: 25, rows: 15 };
/** The right half: a picture made of characters. */
export const PICTURE = { columns: 44, rows: 26 };

export const SNIPPETS = [
  `// a boat for my game

const sea = waves()
const boat = new Boat()

boat.sail = 'up'
boat.outriggers = 2

sea.add(boat)
play(sea)`,
  `// a hero for my game

const hero = person()

hero.sword = 'kampilan'
hero.shield = 'wood'
hero.stance = 'ready'

hero.swing()
play(hero)`,
  `// my ride

const ride = scooter()

ride.color = 'bronze'
ride.wheels = 'spin'
ride.light = 'on'

road.add(ride)
play(road)`,
  `// me, getting stronger

const me = person()

me.grab(bar)
while (me.trying) {
  me.pull()
  me.breathe()
}
play(me)`,
  `// enough for tonight

const ideas = [
  boat,
  hero,
  ride,
  me,
]

save(ideas)`,
] as const;

/** The drawing on the wall: the two he hopes to have one day. */
export const DRAWING = {
  columns: 30,
  rows: 11,
  art: String.raw`
                   /\__/\
    __    __      ( o  o )
   /  \__/  \      \ -- /
   |U| o o|U|      /    \  _
      \ @ /       |      |/ )
      / w \       | || | / /
     /     \~     |_||_|__/
     | | | |
     |_|_|_|    ~  *    *
  ~  *     ~  ~     ~      ~`,
};

export interface Letter {
  column: number;
  row: number;
  glyph: number;
  tone: number;
}

const TOKENS =
  /(\/\/.*$)|('[^']*')|\b(const|new|while)\b|(\b\d+\b)/gm;

/** 1 plain, 2 bright (keywords, numbers), 3 string, 4 comment. */
function classify(line: string): number[] {
  const tones = Array.from(line, () => 1);
  for (const match of line.matchAll(TOKENS)) {
    const tone = match[1] ? 4 : match[2] ? 3 : 2;
    tones.fill(tone, match.index, match.index + match[0].length);
  }
  return tones;
}

/** Every character that has to be typed, in order. Editors indent by themselves. */
function lettersOf(source: string): Letter[] {
  return source.split('\n').flatMap((line, index) => {
    const tones = classify(line);
    const indent = line.length - line.trimStart().length;
    return Array.from(line, (character, column) => ({
      column: column + 1,
      row: index + 1,
      glyph: character.charCodeAt(0) - 32,
      tone: tones[column],
    })).slice(indent);
  });
}

const grid = (columns: number, rows: number) => {
  const data = new Uint8Array(columns * rows * 2);
  const texture = new DataTexture(data, columns, rows, RGFormat, UnsignedByteType);
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  const put = ({ column, row, glyph, tone }: Letter) => data.set([glyph, glyph ? tone : 0], (row * columns + column) * 2);
  return { data, texture, put };
};

export function createDrawing(): DataTexture {
  const { texture, put } = grid(DRAWING.columns, DRAWING.rows);
  DRAWING.art.split('\n').slice(1).forEach((line, row) =>
    Array.from(line, (character, column) => put({ column, row, glyph: character.charCodeAt(0) - 32, tone: 1 }))
  );
  return texture;
}

export interface Pane {
  texture: DataTexture;
  /** Where the next character goes. */
  caret: { column: number; row: number };
  letters: readonly (readonly Letter[])[];
  /** Shows the first `typed` characters of a snippet and returns the last line that is complete. */
  show(snippet: number, typed: number): number;
}

/** Lines complete enough for anything: the whole snippet has been typed. */
export const ALL_LINES = 99;

export function createPane(): Pane {
  const letters = SNIPPETS.map(lettersOf);
  const { data, texture, put } = grid(CODE.columns, CODE.rows);
  const caret = { column: 1, row: 1 };
  let drawn = '';
  return {
    texture,
    caret,
    letters,
    show(snippet, typed) {
      const all = letters[snippet];
      const count = Math.min(all.length, Math.floor(typed));
      const key = `${snippet}:${count}`;
      if (key !== drawn) {
        drawn = key;
        data.fill(0);
        for (let i = 0; i < count; i++) put(all[i]);
        texture.needsUpdate = true;
        const last = all[Math.max(0, count - 1)];
        caret.column = count ? last.column + 1 : 1;
        caret.row = last.row;
      }
      return count === all.length ? ALL_LINES : all[count].row - 2;
    },
  };
}
