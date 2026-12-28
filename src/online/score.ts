/** Which scores of the open world can go into the list. The game and the server share this file. A "round" is a visit to a land. Older versions had rounds of levels here, and the same rules. */
import type { DifficultyMode } from '../core/save';

/**
 * What one round can give. In the old rounds the things that exist only once gave at most 200 points, and 400 more points for
 * the others were far above normal play. A bee can stay in a land as long as it wants, so there the game itself stops at this number.
 */
export const ROUND_ONCE = 200;
export const ROUND_MOST = ROUND_ONCE + 400;
/** More than ten hours of play without a break. */
export const ROUNDS_MOST = 200;

export interface EndlessScore { mode: DifficultyMode; score: number; round: number }

/** The points of a visit to the open world that count for the list. */
export const countable = (score: number, round: number): number => Math.min(Math.floor(score), Math.min(round, ROUNDS_MOST) * ROUND_MOST);
export const isMode = (v: unknown): v is DifficultyMode => v === 'normal' || v === 'hard';
const whole = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

/** A browser game cannot stop all cheating. This only refuses what cannot happen. */
export const isPossible = (score: unknown, round: unknown): boolean => whole(round, 1, ROUNDS_MOST) && whole(score, 1, round * ROUND_MOST);
