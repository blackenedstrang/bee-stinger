import type { DifficultyMode } from './tuning';
import type { Settings } from './types';

export const SAVE_KEY = 'bee-stinger-save-v1';
export const LEVEL_COUNT = 9;

export interface SaveData {
  v: 1;
  /** Highest finished story level, 0 to 9. */
  finished: number;
  openAll: boolean;
  honey: number;
  mode: DifficultyMode;
  endlessBest: number;
  settings: Settings;
}

export function freshSave(): SaveData {
  return { v: 1, finished: 0, openAll: false, honey: 0, mode: 'normal', endlessBest: 0, settings: { blood: true, music: true, sound: true, captions: true } };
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
    v: 1,
    finished: Math.floor(num(o.finished, 0, LEVEL_COUNT, 0)),
    openAll: bool(o.openAll, false),
    honey: num(o.honey, 0, 100, 0),
    mode: o.mode === 'hard' ? 'hard' : 'normal',
    endlessBest: Math.floor(num(o.endlessBest, 0, 1e9, 0)),
    settings: { blood: bool(s.blood, true), music: bool(s.music, true), sound: bool(s.sound, true), captions: bool(s.captions, true) },
  };
}

export const isLevelOpen = (s: SaveData, n: number): boolean => s.openAll || n <= s.finished + 1;
export const isEndlessOpen = (s: SaveData): boolean => s.openAll || s.finished >= LEVEL_COUNT;

/** The storage can be full or blocked, for example in a private tab. The game then goes on without saving. */
export class SaveStore {
  data: SaveData;
  constructor(private storage: Pick<Storage, 'getItem' | 'setItem'> | null) {
    let text: string | null = null;
    try { text = storage?.getItem(SAVE_KEY) ?? null; } catch { /* no storage */ }
    this.data = readSave(text);
  }
  write(): boolean {
    try { this.storage?.setItem(SAVE_KEY, JSON.stringify(this.data)); return !!this.storage; } catch { return false; }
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
    this.write();
  }
}
