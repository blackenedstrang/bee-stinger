// Eight original looping tracks and the sequencer that plays them.
import type { Track } from './index';
import { noiseBuffer } from './sfx';

interface Voice {
  wave: OscillatorType; gain: number;
  attack?: number; decay?: number; sustain?: number;   // decay = time constant in s, sustain 0 to 1
  cutoff?: number; detune?: number; vib?: number;      // vib = depth in cents
  bell?: number;                                       // loudness of an overtone, for marimba and bells
}

interface Song {
  bpm: number;
  swing?: number;                 // delay of every second eighth, in parts of an eighth
  echo?: [beats: number, mix: number];
  lead: Voice; bass: Voice; chords: Voice;
  harmony: string[];              // one chord name per bar
  melody: string[];               // one bar per entry, 8 eighths: note, "-" hold, "." rest
  bassLine: string[];             // 8 eighths: R root, 3, 5, 8 octave, "-", "."; used in turn
  comp: string[];                 // 8 eighths: x = whole chord, 0 to 3 = one chord note, "-", "."
  drums: string[];                // 16 sixteenths: k kick, s snare, h hat, b kick+hat, t tom, c clave, o open hat
  fill?: string;                  // drums of every 8th bar
}

const SONGS: Record<Track, Song> = {
  // bouncy and proud: "this is your game"
  title: {
    bpm: 116, swing: 0.22,
    lead: { wave: 'square', gain: 0.085, cutoff: 2600, decay: 0.25, sustain: 0.6, vib: 8 },
    bass: { wave: 'triangle', gain: 0.21, decay: 0.2, sustain: 0.4 },
    chords: { wave: 'triangle', gain: 0.055, decay: 0.09, sustain: 0.1 },
    harmony: ['C', 'C', 'F', 'C', 'Am', 'F', 'D7', 'G7', 'F', 'G', 'Em', 'Am', 'F', 'C', 'G7', 'C'],
    melody: [
      'G4 . C5 E5 G5 - E5 .', 'A5 G5 E5 C5 D5 - . .', 'F5 . A5 . C6 A5 F5 .', 'G5 E5 C5 - - . G4 .',
      'A4 . C5 E5 A5 - G5 .', 'F5 E5 F5 A5 C5 - . .', 'D5 . F#5 . A5 C6 A5 F#5', 'G5 - . B4 D5 F5 . .',
      'A5 - A5 G5 F5 - C5 .', 'B5 - B5 A5 G5 - D5 .', 'G5 E5 B4 E5 G5 B5 . .', 'C6 B5 A5 E5 A5 - . .',
      'F5 . A5 C6 . A5 F5 .', 'E5 . G5 C6 . G5 E5 .', 'D5 E5 F5 G5 A5 B5 D6 .', 'C6 - G5 E5 C5 - . .',
    ],
    bassLine: ['R . 5 . R . 5 .', 'R . 5 . 8 . 5 3'],
    comp: ['. . x . . . x .'],
    drums: ['b.h.s.h.b.hks.h.'],
    fill: 'b.h.s.h.k.sks.ss',
  },
  // cosy and warm: home, soft marimba
  hive: {
    bpm: 100, swing: 0.3,
    lead: { wave: 'sine', gain: 0.17, decay: 0.28, sustain: 0.15, bell: 0.3 },
    bass: { wave: 'sine', gain: 0.24, decay: 0.4, sustain: 0.4 },
    chords: { wave: 'triangle', gain: 0.06, decay: 0.18, sustain: 0.1 },
    harmony: ['F', 'Dm', 'Bb', 'C', 'F', 'Am', 'Bb', 'C7', 'Dm', 'Am', 'Bb', 'F', 'Gm', 'C', 'Bb', 'F'],
    melody: [
      'C5 . F5 . A5 G5 F5 .', 'A5 - F5 D5 . . D5 E5', 'F5 . D5 . Bb4 D5 F5 .', 'G5 - - E5 C5 - . .',
      'C5 . F5 . A5 C6 A5 .', 'E5 - C5 E5 A5 - . .', 'Bb5 A5 G5 F5 D5 . F5 .', 'E5 - G5 - Bb5 - . .',
      'A5 - - F5 D5 - F5 .', 'E5 - - C5 A4 - C5 .', 'D5 F5 Bb5 - A5 - F5 .', 'A5 - G5 F5 C5 - . .',
      'Bb4 D5 G5 . Bb5 . G5 .', 'C5 E5 G5 . C6 . G5 .', 'F5 - D5 - Bb4 - D5 E5', 'F5 - - - . . . .',
    ],
    bassLine: ['R - . . 5 - . .', 'R - . . 5 - 8 .'],
    comp: ['0 1 2 1 3 1 2 1'],
    drums: ['k...h...c...h...', 'k...h...c..hh...'],
  },
  // skipping walk through the trees, whistled tune
  forest: {
    bpm: 126, swing: 0.18,
    lead: { wave: 'triangle', gain: 0.14, attack: 0.02, decay: 0.3, sustain: 0.7, vib: 14 },
    bass: { wave: 'triangle', gain: 0.2, decay: 0.15, sustain: 0.3 },
    chords: { wave: 'square', gain: 0.025, cutoff: 1800, decay: 0.07, sustain: 0.05 },
    harmony: ['G', 'G', 'C', 'G', 'Em', 'C', 'A7', 'D', 'C', 'D', 'Bm', 'Em', 'C', 'G', 'D7', 'G'],
    melody: [
      'D5 G5 . B5 . A5 G5 .', 'B5 . D6 . B5 - . .', 'C6 B5 A5 G5 E5 . G5 .', 'D5 . . B4 D5 G5 . .',
      'E5 . G5 B5 . A5 G5 .', 'E5 G5 C6 - B5 A5 . .', 'A5 . C#5 E5 A5 G5 E5 .', 'F#5 - D5 - . A4 B4 C5',
      'E5 - G5 E5 C5 - E5 .', 'F#5 - A5 F#5 D5 - F#5 .', 'B5 A5 F#5 D5 B4 . D5 .', 'G5 F#5 E5 - B4 - . .',
      'C5 E5 G5 C6 . B5 A5 .', 'B5 G5 D5 G5 . B5 . .', 'A5 . F#5 . D5 E5 F#5 A5', 'G5 - . D5 G5 . . .',
    ],
    bassLine: ['R . . 5 R . 5 .', 'R . 3 . 5 . 3 .'],
    comp: ['. x . x . x . x'],
    drums: ['k.h.c.hhk.h.c.h.', 'k.h.c.h.k.khc.hh'],
  },
  // dark and curious, drips and echoes, never scary for long
  cave: {
    bpm: 88,
    echo: [1.5, 0.38],
    lead: { wave: 'sine', gain: 0.18, decay: 0.45, sustain: 0.2, bell: 0.22, vib: 6 },
    bass: { wave: 'triangle', gain: 0.24, decay: 0.7, sustain: 0.3 },
    chords: { wave: 'triangle', gain: 0.055, attack: 0.15, decay: 1.2, sustain: 0.6, detune: 9 },
    harmony: ['Dm', 'Dm', 'Bb', 'A', 'Dm', 'F', 'Gm', 'A', 'Gm', 'Dm', 'Bb', 'F', 'Gm', 'Bb', 'A', 'Dm'],
    melody: [
      'D5 . . A4 . . F5 .', 'E5 . D5 . A4 - . .', 'Bb4 . . D5 . F5 . .', 'E5 - - C#5 A4 . . .',
      'D5 . F5 . A5 - . G5', 'F5 . C5 . A4 - . .', 'G5 . . Bb5 . A5 G5 .', 'E5 - . . C#5 . E5 .',
      'D6 - . Bb5 . G5 . .', 'A5 - . F5 . D5 . .', 'F5 . D5 . Bb4 . D5 F5', 'A5 - - - C5 . . .',
      'Bb4 . D5 . G5 . Bb5 .', 'A5 . F5 . D5 - . .', 'C#5 . E5 . A5 . G5 E5', 'D5 - - - . . . .',
    ],
    bassLine: ['R - - . . . 5 .', 'R - - . . 3 5 .'],
    comp: ['x - - - - - - -'],
    drums: ['k.....c...k.....', 'k.....c.......c.', 'k.....c...k.....', 'k..h..c.....h.c.'],
  },
  // floating in space: slow, shiny, weightless
  moon: {
    bpm: 94,
    echo: [0.75, 0.34],
    lead: { wave: 'sine', gain: 0.12, attack: 0.04, decay: 0.8, sustain: 0.6, vib: 22 },
    bass: { wave: 'sine', gain: 0.19, decay: 0.8, sustain: 0.6 },
    chords: { wave: 'triangle', gain: 0.055, decay: 0.2, sustain: 0.1, bell: 0.2 },
    harmony: ['E', 'F#', 'E', 'F#', 'C#m', 'A', 'B', 'B', 'A', 'B', 'G#m', 'C#m', 'A', 'F#m', 'B', 'E'],
    melody: [
      'B4 - - E5 G#5 - - .', 'A#5 - - G#5 F#5 - - .', 'B5 - - G#5 E5 - F#5 G#5', 'A#5 - - - C#6 - . .',
      'G#5 - E5 - C#5 - E5 .', 'A5 - - E5 C#5 - - .', 'D#5 . F#5 . B5 - - .', 'F#5 - - - . . . .',
      'C#6 - B5 A5 E5 - - .', 'D#6 - C#6 B5 F#5 - - .', 'B5 - G#5 - D#5 - G#5 .', 'E5 - - G#5 C#6 - - .',
      'C#5 E5 A5 - C#6 - B5 .', 'A5 - F#5 - C#5 - F#5 .', 'B4 D#5 F#5 B5 D#6 - - .', 'E6 - - - . . . .',
    ],
    bassLine: ['R - - - - - 5 -', 'R - - - 8 - 5 -'],
    comp: ['0 . 2 . 1 . 3 .', '0 . 1 . 2 . 3 2'],
    drums: ['k.......h.......', 'k.......c...h...'],
  },
  // fast and tense, but still a cartoon fight
  boss: {
    bpm: 146,
    lead: { wave: 'square', gain: 0.085, cutoff: 3000, decay: 0.2, sustain: 0.6, detune: 8 },
    bass: { wave: 'sawtooth', gain: 0.14, cutoff: 800, decay: 0.12, sustain: 0.3 },
    chords: { wave: 'sawtooth', gain: 0.035, cutoff: 1900, decay: 0.08, sustain: 0.1 },
    harmony: ['Am', 'Am', 'F', 'G', 'Am', 'Am', 'F', 'E', 'Dm', 'Am', 'Dm', 'E', 'F', 'G', 'Am', 'E7'],
    melody: [
      'A4 . A4 C5 E5 - D5 C5', 'B4 C5 A4 - . . E4 .', 'F5 . F5 E5 C5 - A4 .', 'G5 . G5 F5 D5 - B4 .',
      'A5 . E5 . A5 G5 E5 C5', 'D5 E5 C5 A4 . . E5 .', 'F5 E5 F5 A5 C6 - A5 .', 'G#5 - E5 - B4 D5 E5 G#5',
      'A5 - F5 D5 . F5 A5 .', 'E5 - C5 A4 . C5 E5 .', 'D5 F5 A5 D6 . C6 A5 .', 'B5 - G#5 - E5 - . .',
      'C6 . A5 . F5 A5 C6 .', 'D6 . B5 . G5 B5 D6 .', 'E6 D6 C6 A5 E5 A5 C6 .', 'B5 G#5 E5 D5 E5 G#5 B5 .',
    ],
    bassLine: ['R R 8 R R R 8 5'],
    comp: ['. . x . . x . x', '. x . . x . x .'],
    drums: ['b.hks.h.b.hks.hh'],
    fill: 'b.hks.h.ttttssss',
  },
  // the Bear King: heavy drums, brassy, the biggest fight
  king: {
    bpm: 154,
    lead: { wave: 'sawtooth', gain: 0.095, cutoff: 2400, attack: 0.015, decay: 0.3, sustain: 0.7, detune: 12 },
    bass: { wave: 'square', gain: 0.12, cutoff: 650, decay: 0.15, sustain: 0.4 },
    chords: { wave: 'sawtooth', gain: 0.036, cutoff: 1500, decay: 0.3, sustain: 0.4, detune: 7 },
    harmony: ['Cm', 'Cm', 'Ab', 'G', 'Cm', 'Eb', 'Fm', 'G', 'Ab', 'Bb', 'Cm', 'Cm', 'Fm', 'Ab', 'G', 'G7'],
    melody: [
      'C5 - . C5 Eb5 - G5 -', 'F#5 G5 Eb5 - C5 - . .', 'Ab5 - . Ab5 G5 - Eb5 .', 'D5 - - B4 G4 - . .',
      'C5 Eb5 G5 C6 - B5 C6 .', 'Bb5 - G5 - Eb5 - G5 .', 'Ab5 G5 F5 Ab5 C6 - Ab5 .', 'B5 - - - D6 - . .',
      'C6 - - Ab5 Eb5 - Ab5 C6', 'D6 - - Bb5 F5 - Bb5 D6', 'Eb6 - D6 C6 G5 - . .', 'C6 B5 C6 G5 Eb5 G5 C5 .',
      'F5 . Ab5 . C6 . F6 .', 'Eb6 - C6 - Ab5 - C6 .', 'D6 - B5 - G5 - B5 D6', 'F6 - D6 - B5 G5 . .',
    ],
    bassLine: ['R . R R 8 . R .', 'R . R R 8 . 5 3'],
    comp: ['x - . x . . x .', 'x - - - x - - -'],
    drums: ['b.t.s.hkb.kts.t.', 'b.t.s.hkb.kts.hh'],
    fill: 'k.ttk.ttssttssss',
  },
  // victory parade: the new king
  ending: {
    bpm: 112, swing: 0.12,
    lead: { wave: 'square', gain: 0.08, cutoff: 2800, attack: 0.012, decay: 0.3, sustain: 0.7, detune: 9, vib: 9 },
    bass: { wave: 'triangle', gain: 0.21, decay: 0.3, sustain: 0.5 },
    chords: { wave: 'triangle', gain: 0.05, decay: 0.2, sustain: 0.3, bell: 0.2 },
    harmony: ['D', 'A', 'Bm', 'G', 'D', 'A', 'G', 'A', 'G', 'D', 'G', 'A', 'Bm', 'G', 'A', 'D'],
    melody: [
      'D5 - F#5 A5 D6 - - .', 'C#6 - A5 E5 A5 - . .', 'B5 - F#5 D5 F#5 - B5 .', 'D6 C#6 B5 - G5 - . .',
      'A5 . D6 . F#6 - D6 .', 'E6 - C#6 A5 E5 - . .', 'G5 A5 B5 D6 . B5 G5 .', 'A5 - - E5 A5 - . .',
      'B5 . B5 C#6 D6 - B5 .', 'A5 - F#5 D5 A5 - . .', 'G5 . B5 . D6 . G6 .', 'E6 - - C#6 A5 - . .',
      'D6 - C#6 B5 F#5 - B5 .', 'D6 - B5 G5 D5 - G5 B5', 'C#6 - E6 - A5 B5 C#6 E6', 'D6 - - - . A5 D5 .',
    ],
    bassLine: ['R . 5 . 8 . 5 .', 'R . 3 . 5 . 3 .'],
    comp: ['x . 1 2 x . 2 1', '0 1 2 3 2 1 0 1'],
    drums: ['b.h.s.hhb.hks.h.'],
    fill: 'k.s.k.s.ssssssoo',
  },
};

export const TRACK_NAMES = Object.keys(SONGS) as Track[];

const SEMI: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6,
  Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const freq = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

function noteMidi(n: string): number {
  return 12 * (Number(n.slice(-1)) + 1) + SEMI[n.slice(0, -1)];
}

/** Chord name to its root (0 to 11) and the steps above the root. */
function chord(name: string): { root: number; steps: number[] } {
  const m = /^([A-G][#b]?)(m?)(7?)$/.exec(name)!;
  const steps = [0, m[2] ? 3 : 4, 7, m[3] ? 10 : 12];
  return { root: SEMI[m[1]], steps };
}

interface Note { step: number; len: number; midi: number[] }   // step and len in sixteenths
export interface Compiled {
  song: Song; steps: number; stepDur: number;
  lead: Note[][]; bass: Note[][]; chords: Note[][];             // notes that start at each step
  drums: string;
}

const cache = new Map<Track, Compiled>();

export function compile(track: Track): Compiled {
  let c = cache.get(track);
  if (c) return c;
  const song = SONGS[track];
  const bars = song.melody.length;
  const steps = bars * 16;
  const part = (tokens: (bar: number) => string, pitch: (tok: string, bar: number) => number[]): Note[][] => {
    const out: Note[][] = Array.from({ length: steps }, () => []);
    let last: Note | null = null;
    for (let bar = 0; bar < bars; bar++) {
      tokens(bar).split(' ').forEach((tok, i) => {
        const step = bar * 16 + i * 2;
        if (tok === '-') { if (last) last.len += 2; return; }
        if (tok === '.') { last = null; return; }
        last = { step, len: 2, midi: pitch(tok, bar) };
        out[step].push(last);
      });
    }
    return out;
  };
  const chords = song.harmony.map(chord);
  c = {
    song, steps, stepDur: 60 / song.bpm / 4,
    lead: part((b) => song.melody[b], (t) => [noteMidi(t)]),
    bass: part((b) => song.bassLine[b % song.bassLine.length], (t, b) => {
      const ch = chords[b];
      const root = 36 + ch.root + (ch.root < 4 ? 12 : 0);   // keep the bass between E2 and D#3
      return [root + (t === '3' ? ch.steps[1] : t === '5' ? 7 : t === '8' ? 12 : 0)];
    }),
    chords: part((b) => song.comp[b % song.comp.length], (t, b) => {
      const ch = chords[b];
      const base = 60 + ch.root - (ch.root > 6 ? 12 : 0);   // chords around middle C
      return t === 'x' ? ch.steps.slice(0, 3).map((s) => base + s) : [base + ch.steps[Number(t)]];
    }),
    drums: Array.from({ length: bars }, (_, b) =>
      song.fill && b % 8 === 7 ? song.fill : song.drums[b % song.drums.length]).join(''),
  };
  cache.set(track, c);
  return c;
}

function playNote(ctx: BaseAudioContext, out: AudioNode, v: Voice, midi: number, t: number, dur: number): void {
  const f = freq(midi);
  const attack = v.attack ?? 0.006;
  const sustain = v.sustain ?? 0.6;
  const release = 0.06;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(v.gain, t + attack);
  env.gain.setTargetAtTime(v.gain * sustain, t + attack, v.decay ?? 0.2);
  env.gain.setTargetAtTime(0, t + Math.max(attack, dur - 0.02), release / 3);
  const stop = t + dur + release * 2;
  let input: AudioNode = env;
  if (v.cutoff) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = v.cutoff;
    lp.connect(env);
    input = lp;
  }
  env.connect(out);
  const osc = (hz: number, type: OscillatorType, cents: number, to: AudioNode): void => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    o.detune.value = cents;
    if (v.vib && dur > 0.3) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = 5.5;
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(v.vib, t + 0.3);
      lfo.connect(depth).connect(o.detune);
      lfo.start(t);
      lfo.stop(stop);
    }
    o.connect(to);
    o.start(t);
    o.stop(stop);
  };
  osc(f, v.wave, v.detune ? -v.detune : 0, input);
  if (v.detune) osc(f, v.wave, v.detune, input);
  if (v.bell) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(v.bell, t);
    g.gain.setTargetAtTime(0, t, 0.08);
    g.connect(input);
    osc(f * 4, 'sine', 0, g);
  }
}

function drum(ctx: BaseAudioContext, out: AudioNode, kind: string, t: number): void {
  const hit = (src: AudioScheduledSourceNode, gain: number, len: number, via?: BiquadFilterNode): void => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    if (via) src.connect(via).connect(g); else src.connect(g);
    g.connect(out);
    src.start(t);
    src.stop(t + len);
  };
  const sweep = (from: number, to: number, type: OscillatorType = 'sine'): OscillatorNode => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + 0.1);
    return o;
  };
  const noise = (type: BiquadFilterType, hz: number, gain: number, len: number): void => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    hit(src, gain, len, f);
  };
  if (kind === 'k' || kind === 'b') hit(sweep(160, 48), 0.3, 0.16);
  if (kind === 'h' || kind === 'b') noise('highpass', 7500, 0.07, 0.04);
  if (kind === 'o') noise('highpass', 6000, 0.08, 0.2);
  if (kind === 's') { noise('bandpass', 2000, 0.17, 0.12); hit(sweep(230, 160, 'triangle'), 0.09, 0.09); }
  if (kind === 't') hit(sweep(190, 90, 'triangle'), 0.19, 0.18);
  if (kind === 'c') hit(sweep(1250, 1100), 0.09, 0.06);
}

/** One playing copy of a track: its own volume for cross-fades, and its own echo. */
export class Player {
  readonly out: GainNode;
  private readonly bus: GainNode;
  private readonly data: Compiled;
  private step = 0;
  private next = 0;

  constructor(private readonly ctx: BaseAudioContext, dest: AudioNode, track: Track) {
    this.data = compile(track);
    this.out = ctx.createGain();
    this.out.connect(dest);
    this.bus = ctx.createGain();
    this.bus.connect(this.out);
    const echo = this.data.song.echo;
    if (echo) {
      const delay = ctx.createDelay(2);
      delay.delayTime.value = (echo[0] * 60) / this.data.song.bpm;
      const feedback = ctx.createGain();
      feedback.gain.value = echo[1];
      const damp = ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 2200;
      this.bus.connect(delay).connect(damp).connect(feedback).connect(delay);
      feedback.connect(this.out);
    }
  }

  /** Sets the time of the first step. */
  start(t: number): void {
    this.next = t;
  }

  /** Schedules all notes that start before the time `until`. */
  schedule(until: number): void {
    const { data, ctx, bus } = this;
    const { stepDur, song } = data;
    // After a long stall (slow frame, locked screen) go on from now and do not play the missed notes.
    if (this.next < ctx.currentTime - 0.1) this.next = ctx.currentTime + 0.05;
    while (this.next < until) {
      const s = this.step;
      const swung = s % 4 === 2 ? (song.swing ?? 0) * stepDur * 2 : 0;
      const t = this.next + swung;
      const play = (notes: Note[], v: Voice, short: number): void => {
        for (const n of notes) for (const m of n.midi) playNote(ctx, bus, v, m, t, n.len * stepDur * short);
      };
      play(data.lead[s], song.lead, 0.95);
      play(data.bass[s], song.bass, 0.9);
      play(data.chords[s], song.chords, 0.85);
      if (data.drums[s] !== '.') drum(ctx, bus, data.drums[s], t);
      this.step = (s + 1) % data.steps;
      this.next += stepDur;
    }
  }
}
