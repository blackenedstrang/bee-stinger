/** Progress and settings on the device. No DOM and no game imports, so tests run it in Node. */
import { addStats, noStats, readStats, type Stats } from './stats';

import { readView, type ViewName } from './views';

/** Version 1 of the game keeps its own save. The old versions at /v1.0/ and /v1.1/ still use it, so it is only read. */
export const OLD_SAVE_KEY = 'bee-stinger-save-v1';
export const SAVE_KEY = 'bee-stinger-save-v2';
/** The counts have a key of their own: version 2.0 at /v2.0/ writes the save again and would drop them from it. */
export const STATS_KEY = 'bee-stinger-stats-v1';
export const LEVEL_COUNT = 10;

export type DifficultyMode = 'normal' | 'hard';
/** How fast the view turns: slow, normal, fast. */
export type LookSpeed = 0.6 | 1 | 1.5;
export const LOOK_SPEEDS: readonly LookSpeed[] = [0.6, 1, 1.5];

export interface Settings {
  blood: boolean;
  music: boolean;
  sound: boolean;
  captions: boolean;
  look: LookSpeed;
  /** Look up and down is swapped. */
  swapY: boolean;
  /** How the player sees the game. */
  view: ViewName;
}

export interface SaveData {
  v: 2;
  /** Highest finished story level, 0 to 10. */
  finished: number;
  openAll: boolean;
  honey: number;
  mode: DifficultyMode;
  endlessBest: number;
  settings: Settings;
}

export function freshSave(): SaveData {
  return {
    v: 2, finished: 0, openAll: false, honey: 0, mode: 'normal', endlessBest: 0,
    settings: { blood: true, music: true, sound: true, captions: true, look: 1, swapY: false, view: 'eyes' },
  };
}

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);

/** Reads saved text. Broken or missing parts fall back to the defaults, so a bad save never stops the game. */
export function readSave(text: string | null): SaveData {
  const d = freshSave();
  if (!text) return d;
  let o: Record<string, unknown>;
  try { o = JSON.parse(text) as Record<string, unknown>; } catch { return d; }
  if (!o || typeof o !== 'object') return d;
  const s = (o.settings && typeof o.settings === 'object' ? o.settings : {}) as Record<string, unknown>;
  return {
    v: 2,
    finished: Math.floor(num(o.finished, 0, LEVEL_COUNT, 0)),
    openAll: bool(o.openAll, false),
    honey: num(o.honey, 0, 100, 0),
    mode: o.mode === 'hard' ? 'hard' : 'normal',
    endlessBest: Math.floor(num(o.endlessBest, 0, 1e9, 0)),
    settings: {
      blood: bool(s.blood, true), music: bool(s.music, true), sound: bool(s.sound, true), captions: bool(s.captions, true),
      look: LOOK_SPEEDS.find((v) => v === s.look) ?? 1,
      swapY: bool(s.swapY, false),
      view: readView(s.view),
    },
  };
}

/** The first start of version 2 takes over the settings and the difficulty of version 1. The levels are new. */
export function takeOver(oldText: string | null): SaveData {
  const old = readSave(oldText);
  return { ...freshSave(), mode: old.mode, settings: old.settings };
}

export const isLevelOpen = (s: SaveData, n: number): boolean => s.openAll || n <= s.finished + 1;
export const isEndlessOpen = (s: SaveData): boolean => s.openAll || s.finished >= LEVEL_COUNT;

/** The storage can be full or blocked, for example in a private tab. The game then goes on without saving. */
export class SaveStore {
  data: SaveData;
  /** Called after each change. src/online/sync.ts listens here. It must not throw. */
  onWrite: (() => void) | null = null;
  /** True if the save was missing or unreadable at the start. That is not the same as a player who deleted the progress. */
  readonly lost: boolean;
  /** The same for the counts. An iPad that played only version 2.0 has none. */
  readonly statsLost: boolean;
  private counts: Stats;
  constructor(private storage: Pick<Storage, 'getItem' | 'setItem'> | null) {
    const read = (key: string): string | null => {
      try { return storage?.getItem(key) ?? null; } catch { return null; }
    };
    const text = read(SAVE_KEY);
    let whole: unknown = null;
    try { whole = JSON.parse(text ?? 'null'); } catch { /* unreadable */ }
    this.lost = typeof whole !== 'object' || whole === null;
    this.data = text === null ? takeOver(read(OLD_SAVE_KEY)) : readSave(text);
    this.counts = noStats();
    this.statsLost = this.storedStats() === null;
  }
  private storedStats(): Stats | null {
    try {
      const v = JSON.parse(this.storage?.getItem(STATS_KEY) ?? 'null') as unknown;
      return typeof v === 'object' && v !== null ? readStats(v) : null;
    } catch { return null; }
  }
  /** What this device counted. Another tab can count too, so the storage is asked each time. */
  get stats(): Stats {
    this.counts = this.storedStats() ?? this.counts;
    return this.counts;
  }
  set stats(s: Stats) {
    this.counts = s;
    try { this.storage?.setItem(STATS_KEY, JSON.stringify(s)); } catch { /* counts only until the page closes */ }
  }
  /** Adds what just happened. It does not call onWrite, so counting the time never starts a call to the server. */
  count(more: Partial<Stats>): void { this.stats = addStats(this.stats, readStats(more)); }
  write(): boolean {
    let done = !!this.storage;
    try { this.storage?.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch { done = false; }
    this.onWrite?.();
    return done;
  }
  finishLevel(n: number, honey: number): void {
    this.data.finished = Math.max(this.data.finished, n);
    this.data.honey = honey;
    this.write();
  }
  endlessScore(score: number): boolean {
    if (score <= this.data.endlessBest) return false;
    this.data.endlessBest = score;
    this.write();
    return true;
  }
  /** Deletes the progress and keeps the settings. */
  reset(): void {
    this.data = { ...freshSave(), settings: this.data.settings, mode: this.data.mode };
    this.stats = noStats();
    this.write();
  }
}
