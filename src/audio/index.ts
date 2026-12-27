// The sound of the game. All effects and music are made in code; only the bee voices are files.
import { Player } from './music';
import { renderSfx, SFX_LIMIT, SFX_NO_RESTART } from './sfx';
import voiceLengths from './voice-lengths.json';

export type Sfx = 'jump'|'buzz'|'sting'|'shoot'|'collect'|'hurt'|'stomp'|'crouch'|'splat'|'lick'|'enemyDown'|'siren'|'snore'|'quake'|'warn'|'screech'|'blob'|'bossHit'|'bossDown'|'summon'|'door'|'button'|'lever'|'bell'|'checkpoint'|'exitOpen'|'win'|'lose'|'tap'|'empty'|'dash';
export type Track = 'title'|'hive'|'forest'|'cave'|'moon'|'boss'|'king'|'ending';
export interface Audio {
  unlock(): void;                       // call on a tap; also sets navigator.audioSession.type = 'playback'
  sfx(name: Sfx): void;
  music(track: Track | null): void;     // cross-fades, keeps playing if the track is the same
  voice(lineId: string): number;        // plays the line, lowers the music, returns the length in ms (0 if off)
  stopVoice(): void;
  setMusic(on: boolean): void;
  setSound(on: boolean): void;          // effects and voices
  pause(): void;                        // game paused or page hidden
  resume(): void;
}

export const MIX = { music: 0.6, sfx: 0.8, voice: 1, duck: 0.3, fade: 0.8 };

const LENGTHS = voiceLengths as Record<string, number>;
const LOOK_AHEAD = 0.2;
const TICK_MS = 25;

/** Output stage: unchanged up to 0.75, then a soft bend that never reaches 1. */
export function createLimiter(ctx: BaseAudioContext): WaveShaperNode {
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 1024) - 1;
    const a = Math.abs(x);
    curve[i] = a <= 0.75 ? x : Math.sign(x) * (0.75 + 0.22 * Math.tanh((a - 0.75) / 0.22));
  }
  const shaper = ctx.createWaveShaper();
  shaper.curve = curve;
  return shaper;
}

interface Playing { name: Sfx; gain: GainNode; end: number }

let ctx: AudioContext | null = null;
let musicBus: GainNode, duck: GainNode, sfxBus: GainNode, voiceBus: GainNode;

let musicOn = true;
let soundOn = true;
let paused = false;
let resumeAsked = 0;

let wanted: Track | null = null;
let player: Player | null = null;
let playerTrack: Track | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

const playing: Playing[] = [];

const buffers = new Map<string, Promise<AudioBuffer | null>>();
let voiceSource: AudioBufferSourceNode | null = null;
let voiceTicket = 0;

function wake(): void {
  if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;   // also 'interrupted' on iOS
  resumeAsked = performance.now();
  ctx.resume().catch(() => { /* the next tap tries again */ });
}

function ramp(p: AudioParam, value: number, seconds: number): void {
  const now = ctx!.currentTime;
  const from = p.value;
  p.cancelScheduledValues(now);
  p.setValueAtTime(from, now);
  p.linearRampToValueAtTime(value, now + seconds);
}

function fadeOutPlayer(seconds: number): void {
  const old = player;
  if (!old) return;
  player = null;
  playerTrack = null;
  ramp(old.out.gain, 0, seconds);
  old.schedule(ctx!.currentTime + Math.min(seconds, LOOK_AHEAD));
  setTimeout(() => old.out.disconnect(), seconds * 1000 + 1500);
}

function tick(): void {
  if (ctx && player && ctx.state === 'running') player.schedule(ctx.currentTime + LOOK_AHEAD);
}

/** Makes the playing music agree with the wanted track and the switches. */
function syncMusic(): void {
  if (!ctx) return;
  const target = musicOn && !paused ? wanted : null;
  if (target !== playerTrack) {
    fadeOutPlayer(paused || !musicOn ? 0.15 : MIX.fade);
    if (target) {
      player = new Player(ctx, musicBus, target);
      playerTrack = target;
      player.out.gain.setValueAtTime(0, ctx.currentTime);
      player.out.gain.linearRampToValueAtTime(1, ctx.currentTime + MIX.fade);
      player.start(ctx.currentTime + 0.05);
    }
  }
  if (player && timer === null) {
    timer = setInterval(tick, TICK_MS);
    tick();
  } else if (!player && timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

function stopEffect(p: Playing): void {
  ramp(p.gain.gain, 0, 0.03);
  setTimeout(() => p.gain.disconnect(), 60);
}

function stopEffects(): void {
  playing.splice(0).forEach(stopEffect);
}

function loadVoice(id: string): Promise<AudioBuffer | null> {
  let p = buffers.get(id);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}voice/${id}.wav`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`voice ${id}: ${r.status}`))))
      .then((data) => ctx!.decodeAudioData(data))
      .catch(() => {
        buffers.delete(id);        // try again the next time
        return null;
      });
    buffers.set(id, p);
  }
  return p;
}

/** Loads all lines one after the other, so that they start without a wait. */
async function preloadVoices(): Promise<void> {
  for (const id of Object.keys(LENGTHS)) await loadVoice(id);
}

function stopVoice(): void {
  voiceTicket++;
  if (!ctx) return;
  const src = voiceSource;
  voiceSource = null;
  if (src) {
    src.onended = null;
    try { src.stop(); } catch { /* already stopped */ }
    src.disconnect();
  }
  ramp(duck.gain, 1, 0.4);
}

function createGraph(c: AudioContext): void {
  const limiter = createLimiter(c);
  limiter.connect(c.destination);
  const bus = (level: number, to: AudioNode): GainNode => {
    const g = c.createGain();
    g.gain.value = level;
    g.connect(to);
    return g;
  };
  duck = bus(1, limiter);
  musicBus = bus(MIX.music, duck);
  sfxBus = bus(MIX.sfx, limiter);
  voiceBus = bus(MIX.voice, limiter);
}

export const audio: Audio = {
  unlock() {
    try {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback';   // sound also in silent mode
      if (!ctx) {
        const c = new AudioContext();
        createGraph(c);
        ctx = c;
        for (const type of ['pointerdown', 'touchend', 'keydown']) {
          document.addEventListener(type, wake, { capture: true, passive: true });
        }
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) return;
          // After a lock, Safari can say "running" while no sound comes out. A stop and a start repair that.
          if (c.state === 'running') void c.suspend().then(wake, wake); else wake();
        });
        // iOS opens the output only when a source starts inside a tap.
        const silent = c.createBufferSource();
        silent.buffer = c.createBuffer(1, 1, c.sampleRate);
        silent.connect(c.destination);
        silent.start();
        void preloadVoices();
      }
      resumeAsked = performance.now();
      wake();
      syncMusic();
    } catch {
      // A device without sound must still play the game.
    }
  },

  sfx(name) {
    if (!ctx || !soundOn) return;
    // Effects that wait in a stopped context would all play at once later.
    if (ctx.state !== 'running' && performance.now() - resumeAsked > 300) return;
    const now = ctx.currentTime;
    for (let i = playing.length - 1; i >= 0; i--) {
      if (playing[i].end <= now) playing.splice(i, 1)[0].gain.disconnect();
    }
    const same = playing.filter((p) => p.name === name);
    if (same.length >= (SFX_LIMIT[name] ?? 3)) {
      if (SFX_NO_RESTART.has(name)) return;
      playing.splice(playing.indexOf(same[0]), 1);
      stopEffect(same[0]);
    }
    const gain = ctx.createGain();
    gain.connect(sfxBus);
    const length = renderSfx(ctx, gain, name, now + 0.005);
    playing.push({ name, gain, end: now + length + 0.05 });
  },

  music(track) {
    if (track !== wanted) paused = false;   // a new track means that the pause is over
    wanted = track;
    syncMusic();
  },

  voice(lineId) {
    if (!ctx || !soundOn || !Object.hasOwn(LENGTHS, lineId)) return 0;
    stopVoice();
    const ticket = voiceTicket;
    const asked = ctx.currentTime;
    ramp(duck.gain, MIX.duck, 0.15);
    void loadVoice(lineId).then((buffer) => {
      if (ticket !== voiceTicket || !ctx) return;
      // A line that arrives very late does not fit the picture any more.
      if (!buffer || ctx.currentTime - asked > 2) { stopVoice(); return; }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(voiceBus);
      src.onended = () => { if (ticket === voiceTicket) stopVoice(); };
      voiceSource = src;
      src.start();
    });
    return Math.round(LENGTHS[lineId]);
  },

  stopVoice,

  setMusic(on) {
    musicOn = on;
    syncMusic();
  },

  setSound(on) {
    soundOn = on;
    if (!on && ctx) {
      stopVoice();
      stopEffects();
    }
  },

  pause() {
    paused = true;
    if (!ctx) return;
    stopVoice();
    stopEffects();   // menu taps still sound, because the context keeps running
    syncMusic();
  },

  resume() {
    paused = false;
    wake();
    syncMusic();
  },
};
