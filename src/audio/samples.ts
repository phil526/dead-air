// Recorded sounds and music: assets/audio/*.mp3.
// File names say what a recording is for: "rifle.mp3" replaces the synthesised rifle shot,
// "pop_2.mp3" is a second take of "pop" (one is picked at random each time), "crowd_cheer.mp3" is
// an audience reaction and "music_show.mp3" a piece of music (menu, show, boss, break).
// The build inlines each file as base64 text. They are decoded from memory here, never fetched:
// a published page is not allowed to fetch data: URLs.
import book from './recordings.json';

const found = import.meta.glob('../../assets/audio/*.mp3', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>;

/** Sound name to the inlined takes of it. */
export const SAMPLES: Record<string, string[]> = {};
/** Sound name to the file names of its takes, in the same order ("pop", "pop_2"). */
export const TAKES: Record<string, string[]> = {};
for (const path of Object.keys(found).sort()) {
  const file = path.slice(path.lastIndexOf('/') + 1, -4), name = file.replace(/_\d+$/, '');
  (SAMPLES[name] ||= []).push(found[path]);
  (TAKES[name] ||= []).push(file);
}

/**
 * What tools/audio/process.py measured for each recording: how loud to play it against the others,
 * and for music the seconds from one start of the loop to the next (a whole number of bars).
 */
interface Recording { seconds: number; level: number; loop?: number }
const BOOK = book as Record<string, Recording>;
/** How loud each recording plays (1 where not listed). A take ("pop_2") can have its own. */
export const LEVEL: Record<string, number> = {};
/** Music: seconds from one start of the loop to the next. */
export const LOOP: Record<string, number> = {};
for (const name in BOOK) { LEVEL[name] = BOOK[name].level; if (BOOK[name].loop) LOOP[name] = BOOK[name].loop!; }

/** Seconds of silence at the front of a decoded sound (mp3 decoders leave a different amount each). */
export function leadIn(buffer: AudioBuffer): number {
  const d = buffer.getChannelData(0), max = Math.min(d.length, Math.floor(buffer.sampleRate * 0.08));
  for (let i = 0; i < max; i++) if (d[i] > 0.004 || d[i] < -0.004) return Math.max(0, i - 32) / buffer.sampleRate;
  return 0;
}

export function decodeSample(ctx: AudioContext, dataUrl: string): Promise<AudioBuffer> {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  // the callback form as well as the promise: older Safari only has the callbacks
  return new Promise((resolve, reject) => {
    const p = ctx.decodeAudioData(bytes.buffer, resolve, reject);
    if (p && typeof p.then === 'function') p.then(resolve, reject);
  });
}
