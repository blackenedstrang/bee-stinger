/** Which endless scores can go into the list. The game and the server share this file. */
import type { DifficultyMode } from '../core/save';

/**
 * What one round can give, from the rules in src/sim (tests/online/score.test.ts checks it):
 * at most 200 points for the things that exist only once (flowers, rings, bears, bats, the lives of the boss).
 * Some things come back while the player stays: the flowers of the arena, the rings, and the helpers of a boss.
 * 400 more points for them are far above normal play, so no honest player is refused.
 */
export const ROUND_ONCE = 200;
export const ROUND_MOST = ROUND_ONCE + 400;
/** More than ten hours of play without a break. */
export const ROUNDS_MOST = 200;

export interface EndlessScore { mode: DifficultyMode; score: number; round: number }

export const isMode = (v: unknown): v is DifficultyMode => v === 'normal' || v === 'hard';
const whole = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

/** A browser game cannot stop all cheating. This only refuses what cannot happen. */
export const isPossible = (score: unknown, round: unknown): boolean => whole(round, 1, ROUNDS_MOST) && whole(score, 1, round * ROUND_MOST);
