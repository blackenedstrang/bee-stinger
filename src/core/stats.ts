/**
 * What a player did so far. Each device counts only its own play, and the counts of all devices are added up.
 * No DOM and no game imports: the game, the server, and the tests share this file.
 */
export interface Stats {
  /** Story levels won. A level that is played again counts again. */
  won: number;
  bosses: number;
  /** Bears and bats that went down. */
  bears: number;
  seconds: number;
  /** Best endless score in Normal and in Hard, and the highest round. */
  normal: number;
  hard: number;
  round: number;
}

/** The highest value of each number. The first four are added up over all devices, of the last three the best one counts. */
const MOST: Stats = { won: 1e6, bosses: 1e6, bears: 1e7, seconds: 1e9, normal: 120_000, hard: 120_000, round: 200 };
export const SUMS = ['won', 'bosses', 'bears', 'seconds'] as const;
export const BESTS = ['normal', 'hard', 'round'] as const;
export const STAT_KEYS = [...SUMS, ...BESTS] as const;

const make = (f: (k: keyof Stats) => number): Stats =>
  ({ won: f('won'), bosses: f('bosses'), bears: f('bears'), seconds: f('seconds'), normal: f('normal'), hard: f('hard'), round: f('round') });
const object = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : null);

export const noStats = (): Stats => make(() => 0);
/** Reads stored counts. A broken or missing number is 0. */
export function readStats(v: unknown): Stats {
  const o = object(v) ?? {};
  return make((k) => { const n = o[k]; return typeof n === 'number' && Number.isFinite(n) ? Math.floor(Math.min(MOST[k], Math.max(0, n))) : 0; });
}
/** For counts that came over the network: one wrong number refuses all of them. */
export function checkStats(v: unknown): Stats | null {
  const o = object(v);
  if (!o || STAT_KEYS.some((k) => !Number.isInteger(o[k]) || (o[k] as number) < 0 || (o[k] as number) > MOST[k])) return null;
  return readStats(o);
}
/** Two parts of the play together: the counts add up, and the better record stays. */
export const addStats = (a: Stats, b: Stats): Stats =>
  readStats(make((k) => ((SUMS as readonly string[]).includes(k) ? a[k] + b[k] : Math.max(a[k], b[k]))));
export const sameStats = (a: Stats, b: Stats): boolean => STAT_KEYS.every((k) => a[k] === b[k]);
/** True if a number went down. That only happens when the player deleted the progress. */
export const statsFell = (from: Stats, to: Stats): boolean => STAT_KEYS.some((k) => to[k] < from[k]);
export const anyStats = (s: Stats): boolean => STAT_KEYS.some((k) => s[k] > 0);
