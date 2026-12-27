// Sound effects made with Web Audio. Works on any BaseAudioContext, also offline.
import type { Sfx } from './index';

type Curve = number | [time: number, value: number][];

interface Tone {
  at?: number; dur: number; f: Curve; type?: OscillatorType; gain: number;
  attack?: number; release?: number;
  vib?: [rate: number, depth: number];      // wobble of the pitch, depth in Hz
  trem?: [rate: number, depth: number];     // wobble of the loudness, depth 0 to 1
  filter?: [type: BiquadFilterType, f: Curve, q?: number];
}
type Noise = Omit<Tone, 'f' | 'type' | 'vib'>;

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 16807) % 2147483647;
      d[i] = (seed / 2147483647) * 2 - 1;
    }
    noiseCache.set(ctx, buf);
  }
  return buf;
}

function curve(p: AudioParam, c: Curve, t0: number): void {
  if (typeof c === 'number') { p.setValueAtTime(c, t0); return; }
  p.setValueAtTime(c[0][1], t0 + c[0][0]);
  for (let i = 1; i < c.length; i++) p.exponentialRampToValueAtTime(c[i][1], t0 + c[i][0]);
}

/** Builds the sounds of one effect and remembers when the last one ends. */
class Kit {
  end = 0;
  constructor(readonly ctx: BaseAudioContext, readonly out: AudioNode, readonly t: number, private level: number) {}

  private shape(src: AudioScheduledSourceNode, o: Noise, t0: number): void {
    const ctx = this.ctx;
    let node: AudioNode = src;
    if (o.filter) {
      const f = ctx.createBiquadFilter();
      f.type = o.filter[0];
      curve(f.frequency, o.filter[1], t0);
      f.Q.value = o.filter[2] ?? 1;
      node.connect(f);
      node = f;
    }
    if (o.trem) {
      const g = ctx.createGain();
      g.gain.value = 1 - o.trem[1] / 2;
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = o.trem[0];
      depth.gain.value = o.trem[1] / 2;
      lfo.connect(depth).connect(g.gain);
      lfo.start(t0);
      lfo.stop(t0 + o.dur + 0.05);
      node.connect(g);
      node = g;
    }
    const env = ctx.createGain();
    const attack = o.attack ?? 0.005;
    const release = o.release ?? Math.min(0.12, o.dur * 0.6);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(o.gain * this.level, t0 + attack);
    env.gain.setValueAtTime(o.gain * this.level, t0 + Math.max(attack, o.dur - release));
    env.gain.linearRampToValueAtTime(0, t0 + o.dur);
    node.connect(env).connect(this.out);
    this.end = Math.max(this.end, t0 + o.dur - this.t);
  }

  tone(o: Tone): void {
    const t0 = this.t + (o.at ?? 0);
    const osc = this.ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    curve(osc.frequency, o.f, t0);
    if (o.vib) {
      const lfo = this.ctx.createOscillator();
      const depth = this.ctx.createGain();
      lfo.frequency.value = o.vib[0];
      depth.gain.value = o.vib[1];
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t0);
      lfo.stop(t0 + o.dur + 0.05);
    }
    this.shape(osc, o, t0);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.02);
  }

  noise(o: Noise): void {
    const t0 = this.t + (o.at ?? 0);
    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuffer(this.ctx);
    src.loop = true;
    this.shape(src, o, t0);
    src.start(t0, ((o.at ?? 0) * 7.3) % 1.5);
    src.stop(t0 + o.dur + 0.02);
  }

  /** A short run of bell-like notes. */
  chime(notes: number[], step: number, dur: number, gain: number, at = 0, type: OscillatorType = 'triangle'): void {
    notes.forEach((f, i) => {
      this.tone({ at: at + i * step, dur, f, type, gain, release: dur * 0.85 });
      this.tone({ at: at + i * step, dur: dur * 0.6, f: f * 2.01, gain: gain * 0.25, release: dur * 0.5 });
    });
  }
}

const RECIPES: Record<Sfx, (k: Kit) => void> = {
  // springy "boing" upwards
  jump(k) {
    k.tone({ dur: 0.18, f: [[0, 260], [0.09, 620], [0.18, 700]], type: 'triangle', gain: 0.32 });
    k.tone({ dur: 0.12, f: [[0, 520], [0.09, 1240]], gain: 0.08 });
  },
  // two detuned saws that flutter: bee wings
  buzz(k) {
    for (const f of [178, 186]) {
      k.tone({ dur: 0.26, f: [[0, f], [0.1, f * 1.18], [0.26, f * 0.95]], type: 'sawtooth', gain: 0.1,
        attack: 0.03, trem: [34, 0.7], filter: ['lowpass', 1500, 2] });
    }
  },
  // zipping buzz that ends in a sharp "tsing"
  sting(k) {
    k.tone({ dur: 0.2, f: [[0, 190], [0.12, 880], [0.2, 620]], type: 'sawtooth', gain: 0.24, trem: [55, 0.6],
      filter: ['bandpass', [[0, 600], [0.14, 2600]], 1.5] });
    k.tone({ at: 0.1, dur: 0.16, f: [[0, 2100], [0.16, 1500]], type: 'triangle', gain: 0.22 });
    k.noise({ at: 0.1, dur: 0.07, gain: 0.3, filter: ['highpass', 3500] });
  },
  shoot(k) {
    k.tone({ dur: 0.17, f: [[0, 1300], [0.17, 240]], type: 'square', gain: 0.14, filter: ['lowpass', 2600] });
    k.noise({ dur: 0.1, gain: 0.3, filter: ['bandpass', [[0, 3000], [0.1, 900]], 2] });
  },
  collect(k) { k.chime([1047, 1319, 1568], 0.045, 0.16, 0.2); },
  // cartoon "ow-ow" falling
  hurt(k) {
    k.tone({ dur: 0.16, f: [[0, 620], [0.16, 300]], type: 'square', gain: 0.18, filter: ['lowpass', 1800] });
    k.tone({ at: 0.15, dur: 0.24, f: [[0, 480], [0.24, 170]], type: 'square', gain: 0.18, vib: [17, 25],
      filter: ['lowpass', 1400] });
  },
  // heavy squash with a rubbery bounce
  stomp(k) {
    k.tone({ dur: 0.22, f: [[0, 210], [0.2, 55]], gain: 0.55, release: 0.14 });
    k.tone({ dur: 0.1, f: [[0, 420], [0.1, 110]], type: 'triangle', gain: 0.35 });
    k.noise({ dur: 0.12, gain: 0.45, filter: ['lowpass', [[0, 2200], [0.12, 300]]] });
    k.tone({ at: 0.1, dur: 0.16, f: [[0, 140], [0.07, 330], [0.16, 180]], type: 'triangle', gain: 0.2 });
  },
  // creaking wind-up before a hop
  crouch(k) {
    k.tone({ dur: 0.3, f: [[0, 330], [0.3, 120]], type: 'sawtooth', gain: 0.16, attack: 0.04, trem: [28, 0.8],
      filter: ['lowpass', 900, 4] });
  },
  // sticky honey lands
  splat(k) {
    k.noise({ dur: 0.2, gain: 0.55, filter: ['lowpass', [[0, 3000], [0.2, 250]], 5] });
    k.tone({ dur: 0.18, f: [[0, 340], [0.18, 80]], gain: 0.36 });
    [0.1, 0.17, 0.26].forEach((at, i) =>
      k.tone({ at, dur: 0.07, f: [[0, 260 + i * 70], [0.07, 620 + i * 90]], gain: 0.2 - i * 0.04 }));
  },
  // two wet slurps and a smack
  lick(k) {
    [0, 0.24].forEach((at) => {
      k.noise({ at, dur: 0.18, gain: 0.5, attack: 0.05, filter: ['bandpass', [[0, 500], [0.18, 2200]], 7] });
      k.tone({ at, dur: 0.16, f: [[0, 180], [0.16, 420]], type: 'triangle', gain: 0.12, vib: [22, 30] });
    });
    k.tone({ at: 0.46, dur: 0.06, f: [[0, 700], [0.06, 260]], gain: 0.22 });
  },
  // pop and a falling whistle
  enemyDown(k) {
    k.tone({ dur: 0.08, f: [[0, 260], [0.08, 900]], type: 'square', gain: 0.18, filter: ['lowpass', 3000] });
    k.tone({ at: 0.08, dur: 0.36, f: [[0, 1500], [0.36, 320]], type: 'triangle', gain: 0.22, vib: [11, 40] });
    k.chime([784, 1175], 0.07, 0.18, 0.14, 0.36);
  },
  // hand siren: winds up, wails three times, winds down
  siren(k) {
    const f: [number, number][] = [[0, 280], [0.45, 880], [0.75, 560], [1.15, 920], [1.45, 580], [1.85, 940], [2.5, 300]];
    k.tone({ dur: 2.5, f, type: 'sawtooth', gain: 0.17, attack: 0.08, release: 0.45, vib: [7, 22],
      filter: ['lowpass', 2400, 2] });
    k.tone({ dur: 2.5, f: f.map(([t, v]): [number, number] => [t, v * 1.5]), type: 'square', gain: 0.055,
      attack: 0.08, release: 0.45, vib: [7, 33], filter: ['lowpass', 2800] });
  },
  // nose snore in, whistle out
  snore(k) {
    k.tone({ dur: 0.85, f: [[0, 72], [0.85, 105]], type: 'sawtooth', gain: 0.3, attack: 0.35, trem: [24, 0.95],
      filter: ['lowpass', [[0, 350], [0.85, 800]], 3] });
    k.noise({ dur: 0.85, gain: 0.12, attack: 0.4, trem: [24, 0.9], filter: ['bandpass', 500, 1.5] });
    k.tone({ at: 1.0, dur: 0.7, f: [[0, 900], [0.7, 520]], gain: 0.07, attack: 0.15, release: 0.3, vib: [6, 18] });
  },
  // deep earthquake; the mid noise and clacks make it audible on small speakers
  quake(k) {
    k.tone({ dur: 1.2, f: [[0, 90], [1.2, 32]], gain: 0.5, release: 0.6 });
    k.tone({ dur: 1.0, f: [[0, 150], [1.0, 60]], type: 'triangle', gain: 0.3, trem: [17, 0.8], release: 0.5 });
    k.noise({ dur: 1.3, gain: 0.8, release: 0.8, trem: [13, 0.7], filter: ['lowpass', [[0, 900], [1.3, 150]], 2] });
    [0.02, 0.19, 0.31, 0.5, 0.74].forEach((at, i) =>
      k.noise({ at, dur: 0.11, gain: 0.8 - i * 0.1, filter: ['bandpass', 700 - i * 80, 3] }));
  },
  warn(k) {
    [0, 0.14].forEach((at) =>
      k.tone({ at, dur: 0.1, f: 988, type: 'square', gain: 0.15, filter: ['lowpass', 3000] }));
  },
  screech(k) {
    for (const [f, g] of [[1250, 0.13], [1330, 0.1]] as const) {
      k.tone({ dur: 0.6, f: [[0, f * 0.7], [0.12, f * 1.5], [0.6, f * 0.8]], type: 'sawtooth', gain: g,
        attack: 0.03, vib: [31, 140], filter: ['bandpass', 2200, 1] });
    }
    k.noise({ dur: 0.45, gain: 0.16, filter: ['bandpass', [[0, 2500], [0.45, 4500]], 4] });
  },
  // black goo
  blob(k) {
    k.tone({ dur: 0.45, f: [[0, 420], [0.45, 70]], type: 'triangle', gain: 0.34, vib: [13, 60] });
    k.noise({ dur: 0.35, gain: 0.4, filter: ['lowpass', [[0, 1800], [0.35, 200]], 6] });
    k.tone({ at: 0.3, dur: 0.12, f: [[0, 120], [0.12, 400]], gain: 0.22 });
  },
  bossHit(k) {
    k.tone({ dur: 0.18, f: [[0, 260], [0.18, 90]], type: 'square', gain: 0.22, filter: ['lowpass', 1500] });
    k.noise({ dur: 0.08, gain: 0.45, filter: ['bandpass', 1800, 1] });
    k.tone({ at: 0.03, dur: 0.22, f: [[0, 700], [0.08, 950], [0.22, 500]], type: 'triangle', gain: 0.2 });
  },
  // long fall, big crash, little fanfare
  bossDown(k) {
    k.tone({ dur: 0.9, f: [[0, 800], [0.9, 80]], type: 'sawtooth', gain: 0.18, vib: [12, 45],
      filter: ['lowpass', 1600] });
    k.noise({ at: 0.85, dur: 0.6, gain: 0.7, release: 0.5, filter: ['lowpass', [[0, 2500], [0.6, 150]]] });
    k.tone({ at: 0.85, dur: 0.5, f: [[0, 160], [0.5, 45]], gain: 0.5 });
    k.chime([523, 659, 784, 1047], 0.1, 0.35, 0.2, 1.2);
  },
  // rising magic call
  summon(k) {
    k.tone({ dur: 0.8, f: [[0, 110], [0.8, 440]], type: 'sawtooth', gain: 0.18, attack: 0.2, trem: [19, 0.7],
      filter: ['lowpass', [[0, 400], [0.8, 2400]], 6] });
    k.chime([311, 370, 440, 523, 622], 0.1, 0.25, 0.13, 0.15);
  },
  door(k) {
    k.tone({ dur: 0.4, f: [[0, 95], [0.4, 140]], type: 'sawtooth', gain: 0.22, trem: [21, 0.9],
      filter: ['bandpass', 600, 2] });
    k.tone({ at: 0.38, dur: 0.16, f: [[0, 150], [0.16, 60]], gain: 0.45 });
    k.noise({ at: 0.38, dur: 0.1, gain: 0.35, filter: ['lowpass', 1200] });
  },
  button(k) {
    k.tone({ dur: 0.05, f: 320, type: 'square', gain: 0.18, filter: ['lowpass', 2000] });
    k.tone({ at: 0.06, dur: 0.11, f: 640, type: 'triangle', gain: 0.26 });
  },
  // ratchet and clunk
  lever(k) {
    [0, 0.05, 0.1].forEach((at, i) => k.noise({ at, dur: 0.03, gain: 0.3, filter: ['bandpass', 1500 + i * 500, 5] }));
    k.tone({ at: 0.15, dur: 0.18, f: [[0, 230], [0.18, 110]], type: 'triangle', gain: 0.36 });
  },
  bell(k) {
    [[880, 0.24, 1.1], [1763, 0.1, 0.7], [2374, 0.07, 0.5], [3520, 0.04, 0.3]].forEach(([f, gain, dur]) =>
      k.tone({ dur, f, gain, release: dur * 0.95 }));
  },
  checkpoint(k) {
    k.chime([659, 831, 988, 1319], 0.08, 0.34, 0.2);
    k.noise({ at: 0.24, dur: 0.4, gain: 0.05, attack: 0.1, filter: ['highpass', 6000] });
  },
  exitOpen(k) {
    k.tone({ dur: 0.5, f: [[0, 200], [0.5, 500]], type: 'triangle', gain: 0.2, trem: [15, 0.6] });
    k.chime([523, 784, 1047, 1319, 1568], 0.09, 0.4, 0.17, 0.25);
  },
  // "ta-ta-ta-taaa"
  win(k) {
    const notes = [[0, 523, 0.13], [0.14, 659, 0.13], [0.28, 784, 0.13], [0.42, 1047, 0.3], [0.74, 880, 0.14],
      [0.9, 1047, 0.7]];
    for (const [at, f, dur] of notes) {
      k.tone({ at, dur, f, type: 'square', gain: 0.11, filter: ['lowpass', 3200] });
      k.tone({ at, dur, f: f / 2, type: 'triangle', gain: 0.18 });
      k.tone({ at, dur, f: f * 1.26, type: 'triangle', gain: 0.07 });
    }
    k.noise({ at: 0.9, dur: 0.6, gain: 0.12, release: 0.55, filter: ['highpass', 5000] });
  },
  // sad trombone
  lose(k) {
    [[0, 392, 0.24], [0.27, 370, 0.24], [0.54, 349, 0.24], [0.81, 330, 0.7]].forEach(([at, f, dur], i) =>
      k.tone({ at, dur, f: [[0, f], [dur, f * (i === 3 ? 0.85 : 0.97)]], type: 'sawtooth', gain: 0.19,
        attack: 0.03, vib: i === 3 ? [6, 12] : [5, 4], filter: ['lowpass', [[0, 600], [0.1, 1500], [dur, 700]], 2] }));
  },
  tap(k) { k.tone({ dur: 0.07, f: [[0, 600], [0.05, 900]], type: 'triangle', gain: 0.25 }); },
  // no honey left: dry double "nope"
  empty(k) {
    [[0, 240], [0.11, 180]].forEach(([at, f]) =>
      k.tone({ at, dur: 0.09, f, type: 'square', gain: 0.14, filter: ['lowpass', 1200] }));
  },
  dash(k) {
    k.noise({ dur: 0.32, gain: 0.55, attack: 0.08, filter: ['bandpass', [[0, 400], [0.16, 3200], [0.32, 900]], 2] });
    k.tone({ dur: 0.28, f: [[0, 200], [0.28, 520]], type: 'sawtooth', gain: 0.08, trem: [40, 0.7],
      filter: ['lowpass', 1800] });
  },
  // the bee takes an item: a quick sparkle upwards
  item(k) { k.chime([784, 988, 1319, 1760], 0.04, 0.2, 0.17); k.noise({ at: 0.06, dur: 0.25, gain: 0.06, attack: 0.05, filter: ['highpass', 6000] }); },
  // two soft heart beats and a warm chord
  heart(k) {
    [0, 0.17].forEach((at, i) => k.tone({ at, dur: 0.14, f: [[0, 120 + i * 20], [0.14, 62]], gain: 0.5 }));
    k.chime([523, 659, 784], 0.05, 0.4, 0.15, 0.3);
  },
  // it charges up and crackles
  power(k) {
    k.tone({ dur: 0.5, f: [[0, 160], [0.5, 1300]], type: 'sawtooth', gain: 0.15, trem: [44, 0.7], filter: ['lowpass', [[0, 700], [0.5, 4200]], 5] });
    [0.12, 0.23, 0.31, 0.38].forEach((at) => k.noise({ at, dur: 0.04, gain: 0.32, filter: ['highpass', 3200] }));
    k.chime([1047, 1568], 0.07, 0.35, 0.16, 0.45);
  },
  // blub, blub, blub
  bubble(k) { [[0, 210], [0.12, 270], [0.23, 350], [0.33, 460]].forEach(([at, f]) => k.tone({ at, dur: 0.12, f: [[0, f], [0.12, f * 2.3]], gain: 0.27, release: 0.05 })); },
  pop(k) { k.tone({ dur: 0.06, f: [[0, 420], [0.06, 1500]], gain: 0.36 }); k.noise({ at: 0.02, dur: 0.05, gain: 0.35, filter: ['bandpass', 2600, 2] }); },
  // small metal bells
  key(k) { [2093, 2637, 2349, 3136].forEach((f, i) => { k.tone({ at: i * 0.075, dur: 0.32, f, type: 'triangle', gain: 0.13, release: 0.28 }); k.tone({ at: i * 0.075, dur: 0.2, f: f * 1.51, gain: 0.05, release: 0.18 }); }); },
  // a whistle with a pea in it: short, and then long
  whistle(k) {
    for (const [at, dur] of [[0, 0.13], [0.19, 0.48]] as const) {
      k.tone({ at, dur, f: [[0, 1900], [0.03, 2350], [dur, 2250]], type: 'triangle', gain: 0.21, trem: [36, 0.8], vib: [36, 120] });
      k.noise({ at, dur, gain: 0.1, trem: [36, 0.8], filter: ['bandpass', 2400, 6] });
    }
  },
  // the hit bounces off, and the wax breaks
  shield(k) {
    k.tone({ dur: 0.3, f: [[0, 520], [0.05, 1100], [0.3, 380]], type: 'triangle', gain: 0.34, vib: [26, 60] });
    [0.05, 0.1, 0.16, 0.2].forEach((at, i) => k.noise({ at, dur: 0.06, gain: 0.34 - i * 0.05, filter: ['bandpass', 3400 - i * 500, 4] }));
    k.tone({ at: 0.06, dur: 0.18, f: [[0, 220], [0.18, 90]], gain: 0.36 });
  },
  locked(k) { [0, 0.1, 0.24].forEach((at) => { k.noise({ at, dur: 0.05, gain: 0.35, filter: ['bandpass', 1300, 4] }); k.tone({ at, dur: 0.07, f: [[0, 260], [0.07, 170]], type: 'square', gain: 0.12, filter: ['lowpass', 1300] }); }); },
  // the lock, the old lid, and a small fanfare
  chest(k) {
    k.noise({ dur: 0.05, gain: 0.45, filter: ['bandpass', 1800, 4] });
    k.tone({ at: 0.06, dur: 0.4, f: [[0, 110], [0.4, 230]], type: 'sawtooth', gain: 0.16, trem: [18, 0.9], filter: ['bandpass', 800, 3] });
    for (const [at, f, dur] of [[0.42, 659, 0.12], [0.55, 784, 0.12], [0.68, 988, 0.12], [0.82, 1319, 0.6]] as const) { k.tone({ at, dur, f, type: 'square', gain: 0.09, filter: ['lowpass', 3400] }); k.tone({ at, dur, f: f / 2, type: 'triangle', gain: 0.16 }); }
    k.noise({ at: 0.82, dur: 0.55, gain: 0.09, release: 0.5, filter: ['highpass', 6000] });
  },
  // thick honey comes up out of the ground
  sculpt(k) {
    k.noise({ dur: 0.3, gain: 0.4, attack: 0.06, filter: ['lowpass', [[0, 300], [0.3, 2400]], 6] });
    k.tone({ dur: 0.28, f: [[0, 95], [0.28, 420]], type: 'triangle', gain: 0.34, vib: [15, 30] });
    k.tone({ at: 0.27, dur: 0.16, f: [[0, 620], [0.05, 880], [0.16, 660]], gain: 0.24 });
  },
  melt(k) {
    k.tone({ dur: 0.5, f: [[0, 460], [0.5, 75]], type: 'triangle', gain: 0.28, vib: [9, 40] });
    k.noise({ dur: 0.45, gain: 0.3, filter: ['lowpass', [[0, 1500], [0.45, 200]], 6] });
    [0.24, 0.36, 0.46].forEach((at, i) => k.tone({ at, dur: 0.07, f: [[0, 300 + i * 60], [0.07, 640 + i * 90]], gain: 0.16 }));
  },
  // the shape gets soft: three drops, faster and faster
  drip(k) { [[0, 520], [0.22, 590], [0.38, 680], [0.49, 780]].forEach(([at, f]) => k.tone({ at, dur: 0.09, f: [[0, f], [0.03, f * 0.72], [0.09, f * 1.9]], gain: 0.24 })); },
};

export const SFX_NAMES = Object.keys(RECIPES) as Sfx[];

/** Balance between the effects, so that the important ones are not lost under the music. */
const LEVEL: Partial<Record<Sfx, number>> = {
  buzz: 1.6, siren: 1.6, crouch: 1.7, lick: 1.8, screech: 1.7, snore: 1.3, door: 1.3, hurt: 1.4, lose: 1.3,
  dash: 1.3, empty: 1.2, stomp: 0.9,
};

/** How many effects of one name can play at the same time (default 3). */
export const SFX_LIMIT: Partial<Record<Sfx, number>> = {
  buzz: 1, siren: 1, snore: 1, quake: 1, win: 1, lose: 1, bossDown: 1, exitOpen: 1, summon: 1,
  crouch: 2, lick: 2, warn: 2, screech: 2, hurt: 2, checkpoint: 1, tap: 2, empty: 1,
  item: 2, whistle: 1, power: 1, locked: 1, chest: 1, drip: 1, bubble: 1,
};

/** These are not started again while they still play. All other effects replace the oldest one. */
export const SFX_NO_RESTART: ReadonlySet<Sfx> = new Set<Sfx>(['buzz', 'siren', 'snore', 'empty']);

/** Schedules one effect at time t. Returns its length in seconds. */
export function renderSfx(ctx: BaseAudioContext, out: AudioNode, name: Sfx, t: number): number {
  const kit = new Kit(ctx, out, t, LEVEL[name] ?? 1);
  RECIPES[name]?.(kit);
  return kit.end;
}
