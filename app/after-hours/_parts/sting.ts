// The title sequence in sound: fingers on a table, a guitar, a drum and a light
// switch. One recording, cut so that every hit lands on a cue below.
// Sources are in public/after-hours/audio/CREDITS.md.

/** ms after the first glyph, shared with the picture in TitleSequence. */
export const CUE = { first: 80, step: 360, morph: 260, name: 1580, plus: 2000, second: 2300, close: 4000, done: 4320 } as const;

const FILE = '/after-hours/audio/show-sting.mp3';

let file: Promise<ArrayBuffer> | undefined;

/** Fetches the recording once. Called early, when someone reaches for the button. */
export function loadSting() {
  file ??= fetch(FILE).then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))));
  file.catch(() => (file = undefined));
  return file;
}

export function playSting(ctx: AudioContext) {
  const began = ctx.currentTime;

  void loadSting()
    .then((data) => ctx.decodeAudioData(data.slice(0))) // decoding empties the original
    .then((buffer) => {
      // The picture does not wait for the download, so join it where it is now.
      const late = Math.max(0, ctx.currentTime - began);
      if (late >= buffer.duration) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.8, ctx.currentTime + 0.008);
      source.connect(gain).connect(ctx.destination);
      source.onended = () => gain.disconnect();
      source.start(0, late);
    })
    .catch(() => {}); // no sound is fine, the picture carries on
}
