/**
 * Buzz language. The bees do not speak words: each syllable of a line becomes a short buzz with its own melody,
 * and the words stand in the speech bubble. The sound is computed here, so the game needs no voice files.
 */
const SYLLABLE = 0.115, WORD = 0.055, STOP = 0.17;

interface Buzz { at: number; length: number; vowel: number; step: number; loud: number }

/** Splits a text into buzzes. The end mark of each sentence decides the melody: up for "?", a jump for "!". */
export function buzzes(text: string): { list: Buzz[]; seconds: number } {
  const list: Buzz[] = [];
  let at = 0.02;
  for (const sentence of text.match(/[^.!?]+[.!?]*/g) ?? []) {
    const mark = sentence.trim().slice(-1);
    const words = sentence.toLowerCase().match(/[a-z']+/g) ?? [];
    const first = list.length;
    for (const word of words) {
      for (const v of word.match(/[aeiouy]+/g) ?? ['e']) {
        list.push({ at, length: SYLLABLE * (v.length > 1 ? 1.25 : 1), vowel: 'aeiouy'.indexOf(v[0]!), step: (v.charCodeAt(0) + word.length * 3) % 5 - 2, loud: 1 });
        at += SYLLABLE * (v.length > 1 ? 1.25 : 1);
      }
      at += WORD;
    }
    const n = list.length - first;
    for (let k = 0; k < n; k++) {
      const b = list[first + k]!, t = n > 1 ? k / (n - 1) : 1;
      b.step += mark === '?' ? (t > 0.7 ? 6 : 0) : mark === '!' ? 4 - 3 * t : -3 * t;
      if (k === n - 1) { b.length *= 1.7; at += SYLLABLE * 0.7; }
      if (mark === '!') b.loud = 1.2;
    }
    at += STOP;
  }
  return { list, seconds: at };
}

/** The first and second resonance of a mouth, one pair for each vowel. They make the buzz "talk". */
const MOUTH: [number, number][] = [[820, 1500], [560, 2100], [360, 2700], [520, 1050], [380, 900], [400, 2400]];

/** `pitch` is the speaker: 1 is a small bee, 0.7 a big old one. */
export function buzzSound(text: string, rate: number, pitch = 1): Float32Array<ArrayBuffer> {
  const { list, seconds } = buzzes(text);
  const out = new Float32Array(Math.ceil(seconds * rate));
  const base = 235 * pitch;
  let phase = 0, phase2 = 0, a1 = 0, a2 = 0, b1 = 0, b2 = 0, c1 = 0, c2 = 0;
  for (const b of list) {
    const from = Math.floor(b.at * rate), n = Math.floor(b.length * rate);
    const [f1, f2] = MOUTH[b.vowel] ?? MOUTH[1]!;
    for (let i = 0; i < n && from + i < out.length; i++) {
      const t = i / n, s = i / rate;
      const f = base * 2 ** ((b.step + Math.sin(t * Math.PI) * 1.6) / 12) * (1 + 0.012 * Math.sin(2 * Math.PI * 7 * s));
      phase = (phase + f / rate) % 1;
      phase2 = (phase2 + (f * 1.012) / rate) % 1;
      // Two wings that beat a little out of tune make the "zz".
      const wings = (2 * phase - 1 + (2 * phase2 - 1) * 0.8) * (0.72 + 0.28 * Math.sin(2 * Math.PI * 31 * (from + i) / rate));
      const open = Math.min(1, t * 9) * Math.min(1, (1 - t) * 5);
      const band = (x: number, hz: number, q: number, y1: number, y2: number) => {
        const r = 1 - (Math.PI * hz) / (q * rate);
        return x * (1 - r) + 2 * r * Math.cos((2 * Math.PI * hz) / rate) * y1 - r * r * y2;
      };
      const y = band(wings, f1 * (0.85 + 0.3 * Math.sin(t * Math.PI)), 5, a1, a2); a2 = a1; a1 = y;
      const z = band(wings, f2, 7, b1, b2); b2 = b1; b1 = z;
      const w = band(wings, 5200, 4, c1, c2); c2 = c1; c1 = w;
      out[from + i] += (y * 0.9 + z * 0.8 + w * 0.5 + wings * 0.05) * open * b.loud;
    }
  }
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  if (top > 0) for (let i = 0; i < out.length; i++) out[i] = (out[i]! / top) * 0.7;
  return out;
}
