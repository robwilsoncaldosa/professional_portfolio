// The title film in sound. One recording, cut so that every hit lands on a cue
// in film.ts. Sources are in public/after-hours/audio/CREDITS.md.

const FILE = '/after-hours/audio/show-sting.mp3';

let file: Promise<ArrayBuffer> | undefined;

/** Fetches the recording once. Called early, when someone reaches for the button. */
export function loadSting() {
  file ??= fetch(FILE).then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))));
  file.catch(() => (file = undefined));
  return file;
}

/** Plays it from the start and returns a way to stop. */
export function playSting(ctx: AudioContext) {
  const began = ctx.currentTime;
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  let stopped = false;

  void loadSting()
    .then((data) => ctx.decodeAudioData(data.slice(0))) // decoding empties the original
    .then((buffer) => {
      // The picture does not wait for the download, so join it where it is now.
      const late = Math.max(0, ctx.currentTime - began);
      if (stopped || late >= buffer.duration) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.85, ctx.currentTime + 0.006);
      source.connect(gain);
      source.onended = () => gain.disconnect();
      source.start(0, late);
    })
    .catch(() => {}); // no sound is fine, the picture carries on

  return () => {
    stopped = true;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  };
}
