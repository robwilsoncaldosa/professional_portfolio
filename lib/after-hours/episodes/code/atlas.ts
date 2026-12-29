import {
  DataTexture,
  FloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  NearestFilter,
  RGBAFormat,
  RedFormat,
  UnsignedByteType,
} from 'three';

const FONT = 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "DejaVu Sans Mono", monospace';
const ATLAS_COLUMNS = 16;
const ATLAS_ROWS = 6;
const COUNT = ATLAS_COLUMNS * ATLAS_ROWS;

/** What may stand in for a tone or a shape: symbols a programmer's hands know, no letters. */
const TONES = ' .\'`,:;-_~^"!|/\\()[]{}<>+=*?7L&$#%08@';

/** These draw contours, so flat areas should avoid them. */
const LINES = '-_|/\\~';

const glyphIndex = (character: string) => character.charCodeAt(0) - 32;

export interface Atlas {
  texture: DataTexture;
  width: number;
  height: number;
}

let advance = 0;

/** Every printable character drawn once at exactly `width` x `height` pixels per cell. */
function draw(width: number, height: number, weight: number): Uint8Array<ArrayBuffer> {
  const canvas = document.createElement('canvas');
  canvas.width = width * ATLAS_COLUMNS;
  canvas.height = height * ATLAS_ROWS;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  if (!advance) {
    context.font = `500 100px ${FONT}`;
    advance = context.measureText('M').width / 100;
  }
  context.fillStyle = '#000';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#fff';
  context.font = `${weight} ${width / advance}px ${FONT}`;
  context.textBaseline = 'alphabetic';
  for (let index = 1; index < COUNT - 1; index++) {
    const x = (index % ATLAS_COLUMNS) * width;
    const y = Math.floor(index / ATLAS_COLUMNS) * height;
    context.save();
    context.beginPath();
    context.rect(x, y, width, height);
    context.clip();
    context.fillText(String.fromCharCode(index + 32), x, y + Math.round(height * 0.77));
    context.restore();
  }
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const ink = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < ink.length; i++) ink[i] = pixels[i * 4 + 1];
  return ink;
}

/** Pixel-exact atlas for one cell size: read with texelFetch, so it is never resampled. */
export function createAtlas(width: number, height: number): Atlas {
  const texture = new DataTexture(
    draw(width, height, height < 14 ? 600 : 500),
    width * ATLAS_COLUMNS,
    height * ATLAS_ROWS,
    RedFormat,
    UnsignedByteType
  );
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return { texture, width, height };
}

const MASTER = { width: 54, height: 96 };

/**
 * A large mipmapped atlas for text that lives in perspective, plus the
 * measured shape of every tone glyph: average ink in 2 x 4 zones, sorted by
 * total coverage so the first row really is the lightest character.
 */
export function createMaster(): { atlas: Atlas; shapes: DataTexture } {
  const { width, height } = MASTER;
  const ink = draw(width, height, 500);
  const texture = new DataTexture(ink, width * ATLAS_COLUMNS, height * ATLAS_ROWS, RedFormat, UnsignedByteType);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;

  const stride = width * ATLAS_COLUMNS;
  const measured = Array.from(TONES, (character) => {
    const index = glyphIndex(character);
    const left = (index % ATLAS_COLUMNS) * width;
    const top = Math.floor(index / ATLAS_COLUMNS) * height;
    const zones = new Float32Array(8);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        zones[Math.floor((y * 4) / height) * 2 + Math.floor((x * 2) / width)] += ink[(top + y) * stride + left + x];
      }
    }
    for (let i = 0; i < 8; i++) zones[i] /= (255 * width * height) / 8;
    return { index, zones, line: LINES.includes(character) ? 1 : 0, coverage: zones.reduce((sum, zone) => sum + zone, 0) / 8 };
  }).sort((a, b) => a.coverage - b.coverage);

  const heaviest = measured[measured.length - 1].coverage;
  const data = new Float32Array(measured.length * 3 * 4);
  measured.forEach(({ index, zones, line, coverage }, i) => {
    for (let zone = 0; zone < 8; zone++) {
      data[((zone >> 2) * measured.length + i) * 4 + (zone & 3)] = zones[zone] / heaviest;
    }
    data.set([index, coverage / heaviest, line, 0], (2 * measured.length + i) * 4);
  });
  const shapes = new DataTexture(data, measured.length, 3, RGBAFormat, FloatType);
  shapes.minFilter = shapes.magFilter = NearestFilter;
  shapes.needsUpdate = true;
  return { atlas: { texture, width, height }, shapes };
}
