import { DataTexture, NearestFilter, RGFormat, RepeatWrapping, UnsignedByteType } from 'three';

/**
 * The words the world is made of. PAGE is what the cursor light uncovers and
 * what the last corridor is built from; EDITOR and LOG are the two monitors.
 * Plain ASCII only: a glyph index is always charCode - 32.
 */

const PAGE = String.raw`
// money.ts: whole centavos in, whole centavos out
export type Centavos = number & { readonly unit: 'centavos' };

export const php = (pesos: number) =>
  Math.round(pesos * 100) as Centavos;

export function split(total: Centavos, ways: number) {
  if (ways < 1) throw new RangeError('split needs a payer');
  const base = Math.floor(total / ways);
  const rest = total - base * ways;
  // the first few carry the remainder, nobody loses one
  return Array.from({ length: ways }, (_, i) =>
    (base + (i < rest ? 1 : 0)) as Centavos);
}

// once.ts: two taps, one charge
const inFlight = new Map<string, Promise<unknown>>();

export function once<T>(key: string, run: () => Promise<T>) {
  const pending = inFlight.get(key);
  if (pending) return pending as Promise<T>;
  const task = run().finally(() => inFlight.delete(key));
  inFlight.set(key, task);
  return task;
}

// retry.ts: patient, never stubborn
export async function retry<T>(work: () => Promise<T>, max = 4) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (attempt === max || !isTransient(error)) throw error;
      const wait = Math.min(200 * 2 ** attempt, 5_000);
      await sleep(wait / 2 + Math.random() * (wait / 2));
    }
  }
}

const isTransient = (error: unknown) =>
  error instanceof HttpError &&
  (error.status === 429 || error.status >= 500);

// settle.ts: write it down before saying it is done
export async function settle(order: Order) {
  const total = order.lines.reduce(
    (sum, line) => sum + line.price * line.count, 0);
  if (total !== order.quoted) return hold(order, 'mismatch');

  const receipt = await once(order.id, () =>
    retry(() => ledger.post({
      ref: order.id,
      amount: total,
      at: clock.now(),
    })));

  await outbox.add({ kind: 'receipt', to: order.owner, receipt });
  return receipt;
}

// a button that cannot be pressed twice
export function usePay(order: Order) {
  const [state, setState] = useState<State>('idle');
  const pay = async () => {
    if (state !== 'idle') return;
    setState('paying');
    const result = await attempt(() => settle(order));
    setState(result.ok ? 'paid' : 'idle');
  };
  return { pay, busy: state === 'paying' };
}

test('three friends, one bill', () => {
  const shares = split(php(1000), 3);
  expect(shares).toEqual([33334, 33333, 33333]);
  expect(sum(shares)).toBe(php(1000));
});

test('a double tap charges once', async () => {
  const [a, b] = await Promise.all([settle(bill), settle(bill)]);
  expect(a.id).toBe(b.id);
  expect(ledger.rows).toHaveLength(1);
});
`;

export const CARET = { column: 25, row: 7 };

const EDITOR = String.raw`
  export async function settle(order: Order) {
    const total = sum(order.lines);
    if (total !== order.quoted) return hold(order);

    return once(order.id, () =>
      retry(() => ledger.post({
        amount: total as 
        ref: order.id,
      })),
    );
  }

  // two taps, one charge. good night.
`;

const LOG = String.raw`
 $ pnpm test
 ok  split keeps every centavo
 ok  three friends, one bill
 ok  a double tap charges once
 ok  retry gives up politely
 ok  timeouts are retried
 ok  a mismatch is held
 ok  receipts are queued
 8 passed in 1.9 s

 $ git commit -m "settle: once"
 $ pnpm test --watch
 waiting for changes
`;

export interface Text {
  texture: DataTexture;
  columns: number;
  rows: number;
  /** Glyph index and token class of one character (0 = blank). */
  at(column: number, row: number): [glyph: number, tone: number];
}

const TOKENS =
  /(\/\/.*$)|('[^']*'|"[^"]*")|\b(export|type|const|let|return|if|for|try|catch|throw|new|async|await|function|test|expect)\b|(\b\d[\d_]*\b)/gm;

/** 1 plain, 2 bright (keywords, numbers), 3 string, 4 quiet (comments). */
function classify(line: string): number[] {
  const tones = Array.from(line, () => 1);
  for (const match of line.matchAll(TOKENS)) {
    const tone = match[1] ? 4 : match[2] ? 3 : 2;
    tones.fill(tone, match.index, match.index + match[0].length);
  }
  return tones;
}

function layout(source: string, columns: number, rows?: number): Text {
  const lines = source.replace(/^\n/, '').trimEnd().split('\n');
  const height = rows ?? lines.length + 2;
  const data = new Uint8Array(columns * height * 2);
  lines.slice(0, height).forEach((line, row) => {
    const tones = classify(line);
    for (let column = 0; column < Math.min(line.length, columns); column++) {
      const at = (row * columns + column) * 2;
      data[at] = line.charCodeAt(column) - 32;
      data[at + 1] = data[at] ? tones[column] : 0;
    }
  });
  const texture = new DataTexture(data, columns, height, RGFormat, UnsignedByteType);
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return {
    texture,
    columns,
    rows: height,
    at(column, row) {
      const index = (((row % height) + height) % height) * columns + column;
      return [data[index * 2], data[index * 2 + 1]];
    },
  };
}

export const createPage = () => layout(PAGE, 68);

/** The same page woven into full rows, so wherever the light lands there is something to read. */
export function createWoven(): Text {
  const width = 72;
  const statements = PAGE.split('\n').map((line) => line.trim()).filter(Boolean);
  const rows: string[] = [];
  let row = '';
  for (const statement of statements) {
    if (row && row.length + statement.length + 1 > width) {
      rows.push(row);
      row = '';
    }
    row += (row && ' ') + statement;
  }
  rows.push(row);
  return layout(rows.join('\n'), width, rows.length);
}
export const createEditor = () => layout('\n\n' + EDITOR.slice(1), 50, 15);
export const createLog = () => layout('\n' + LOG.slice(1), 36, 15);
