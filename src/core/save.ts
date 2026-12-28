/** Progress and settings on the device. No DOM and no game imports, so tests run it in Node. */
import type { Pal } from '../sim/types';
import { addStats, noStats, readStats, type Stats } from './stats';

import { readView, type ViewName } from './views';

/** Version 1 of the game keeps its own save. The old versions at /v1.0/ and /v1.1/ still use it, so it is only read. */
export const OLD_SAVE_KEY = 'bee-stinger-save-v1';
export const SAVE_KEY = 'bee-stinger-save-v2';
/** The counts have a key of their own: version 2.0 at /v2.0/ writes the save again and would drop them from it. */
export const STATS_KEY = 'bee-stinger-stats-v1';
/** The hats have one too, for the same reason. This key is the true one, the save only has a copy. */
export const HATS_KEY = 'bee-stinger-hats-v1';
/** The friends of the open world, and the land where the bee is. Only on this device. */
export const WILD_KEY = 'bee-stinger-wild-v1';
export const LEVEL_COUNT = 10;
/**
 * The first level of the story: the way out of the beehive. It came later than the other ten, so it has the number 11 in the code.
 * In this way all saves, the hats, the server, and the old versions keep their numbers. The player sees it as level 1, see `placeOf`.
 */
export const HOME_LEVEL = 11;
/** The number that the player sees on a level: the beehive is 1, the Flower Meadow is 2, and so on. */
export const placeOf = (n: number): number => (n === HOME_LEVEL ? 1 : n + 1);
/** The level after this one, or null after the last one. */
export const levelAfter = (n: number): number | null => (n === HOME_LEVEL ? 1 : n < LEVEL_COUNT ? n + 1 : null);
/** Hat numbers go up to here. A newer version can have more hats than this one, and they stay in the save. */
export const HAT_MOST = 99;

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
  /** The bee found the way out of the hive (HOME_LEVEL). Only on this device: a player who finished another level has done it too. */
  began: boolean;
  openAll: boolean;
  honey: number;
  mode: DifficultyMode;
  endlessBest: number;
  /** The numbers of the hats that the player found, the lowest first. The hat of level 1 is number 1. */
  hats: number[];
  /** The hat on the head of the bee, or 0. */
  hat: number;
  settings: Settings;
}

export function freshSave(): SaveData {
  return {
    v: 2, finished: 0, began: false, openAll: false, honey: 0, mode: 'normal', endlessBest: 0, hats: [], hat: 0,
    settings: { blood: true, music: true, sound: true, captions: true, look: 1, swapY: false, view: 'eyes' },
  };
}

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);

/** Good hat numbers only, each one time, the lowest first. */
export const readHats = (v: unknown): number[] =>
  [...new Set(Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= HAT_MOST) : [])].sort((a, b) => a - b);

/** Reads saved text. Broken or missing parts fall back to the defaults, so a bad save never stops the game. */
export function readSave(text: string | null): SaveData {
  const d = freshSave();
  if (!text) return d;
  let o: Record<string, unknown>;
  try { o = JSON.parse(text) as Record<string, unknown>; } catch { return d; }
  if (!o || typeof o !== 'object') return d;
  const hats = readHats(o.hats);
  const s = (o.settings && typeof o.settings === 'object' ? o.settings : {}) as Record<string, unknown>;
  return {
    v: 2,
    finished: Math.floor(num(o.finished, 0, LEVEL_COUNT, 0)),
    began: bool(o.began, false) || num(o.finished, 0, LEVEL_COUNT, 0) >= 1,
    openAll: bool(o.openAll, false),
    honey: num(o.honey, 0, 100, 0),
    mode: o.mode === 'hard' ? 'hard' : 'normal',
    endlessBest: Math.floor(num(o.endlessBest, 0, 1e9, 0)),
    hats, hat: hats.includes(o.hat as number) ? (o.hat as number) : 0,
    settings: {
      blood: bool(s.blood, true), music: bool(s.music, true), sound: bool(s.sound, true), captions: bool(s.captions, true),
      look: LOOK_SPEEDS.find((v) => v === s.look) ?? 1,
      swapY: bool(s.swapY, false),
      view: readView(s.view),
    },
  };
}

export interface WildSave { land: number; pals: Pal[] }
/** One of each animal can be a friend, and nobody has more than this. */
const PALS_MOST = 600, PAL_KINDS = ['bunny', 'fox', 'hedgehog', 'deer', 'frog', 'turtle', 'penguin', 'bird'];
export function readWild(text: string | null): WildSave {
  let o: { land?: unknown; pals?: unknown } = {};
  try { o = (JSON.parse(text ?? '{}') ?? {}) as typeof o; } catch { /* unreadable */ }
  const seen = new Set<string>(), pals: Pal[] = [];
  for (const p of (Array.isArray(o.pals) ? o.pals : []) as (Partial<Pal> | null)[]) {
    if (!p || typeof p.key !== 'string' || !/^\d{1,4}:\d{1,2}$/.test(p.key) || seen.has(p.key) || !PAL_KINDS.includes(p.kind as string) || typeof p.name !== 'string') continue;
    seen.add(p.key); pals.push({ key: p.key, kind: p.kind!, name: p.name.slice(0, 20) });
  }
  return { land: Math.floor(num(o.land, 0, 999, 0)), pals: pals.slice(-PALS_MOST) };
}

/** The first start of version 2 takes over the settings and the difficulty of version 1. The levels are new. */
export function takeOver(oldText: string | null): SaveData {
  const old = readSave(oldText);
  return { ...freshSave(), mode: old.mode, settings: old.settings };
}

export const isLevelOpen = (s: SaveData, n: number): boolean => s.openAll || n === HOME_LEVEL || n <= s.finished + 1;
/** How many levels of the story are done, with the beehive. */
export const levelsDone = (s: SaveData): number => s.finished + (s.began ? 1 : 0);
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
  /** The same for the hats. An iPad that played only older versions has none. */
  readonly hatsLost: boolean;
  /** How many times the progress was deleted when these hats were stored. src/online/sync.ts sets it. */
  hatsGen = 0;
  /** Where the bee is in the open world, and who its friends are. The newest friend is the last one. */
  wild: WildSave;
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
    let own: Record<string, unknown> = {};
    try { own = (JSON.parse(read(HATS_KEY) ?? '{}') ?? {}) as typeof own; } catch { /* unreadable */ }
    this.hatsLost = !Array.isArray(own.hats);
    if (!this.hatsLost) {
      this.data.hats = readHats(own.hats);
      this.data.hat = this.data.hats.includes(own.hat as number) ? (own.hat as number) : 0;
      this.hatsGen = num(own.gen, 0, 1e6, 0);
    }
    this.wild = readWild(read(WILD_KEY));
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
  /** Stores the hats, without a word to src/online/sync.ts. */
  setHats(hats: number[], hat: number): void {
    this.data.hats = readHats(hats);
    this.data.hat = this.data.hats.includes(hat) ? hat : 0;
    try { this.storage?.setItem(HATS_KEY, JSON.stringify({ hats: this.data.hats, hat: this.data.hat, gen: this.hatsGen })); } catch { /* the hats stay until the page closes */ }
  }
  private keepWild(): void { try { this.storage?.setItem(WILD_KEY, JSON.stringify(this.wild)); } catch { /* the friends stay until the page closes */ } }
  /** A new friend. The game shows the newest ones next to the bee. */
  befriend(p: Pal): void { this.wild.pals = [...this.wild.pals.filter((q) => q.key !== p.key), p].slice(-PALS_MOST); this.keepWild(); }
  visit(land: number): void { this.wild.land = land; this.keepWild(); }
  /** The bee found a hat, and it puts it on. False if it had this hat before. */
  findHat(n: number): boolean {
    const isNew = !this.data.hats.includes(n);
    if (isNew) { this.setHats([...this.data.hats, n], n); this.write(); }
    return isNew;
  }
  /** Puts on a hat that the player has, or none with 0. */
  wear(n: number): void { this.setHats(this.data.hats, n); this.write(); }
  write(): boolean {
    let done = !!this.storage;
    this.setHats(this.data.hats, this.data.hat);
    try { this.storage?.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch { done = false; }
    this.onWrite?.();
    return done;
  }
  finishLevel(n: number, honey: number): void {
    this.data.began = true;
    // In the beehive there is no honey, so the honey of the player stays as it is.
    if (n !== HOME_LEVEL) { this.data.finished = Math.max(this.data.finished, n); this.data.honey = honey; }
    this.write();
  }
  endlessScore(score: number): boolean {
    if (score <= this.data.endlessBest) return false;
    this.data.endlessBest = score;
    this.write();
    return true;
  }
  /** Deletes the progress with the hats, and keeps the settings. */
  reset(): void {
    this.data = { ...freshSave(), settings: this.data.settings, mode: this.data.mode };
    this.stats = noStats();
    this.wild = { land: 0, pals: [] }; this.keepWild();
    this.write();
  }
}
