/** Pure rules of the HTML layer. No DOM here, so Vitest can test them in Node. */
import { LEVEL_COUNT, isLevelOpen, type SaveData } from '../core/save';

/** Stick position from the thumb offset. Full at `radius`, zero inside the dead zone. y points down, like on screen. */
export function stickValue(dx: number, dy: number, radius: number, dead: number): { x: number; y: number } {
  const len = Math.hypot(dx, dy);
  const m = len / radius;
  if (m <= dead) return { x: 0, y: 0 };
  const s = (Math.min(1, m) - dead) / (1 - dead) / len;
  return { x: dx * s, y: dy * s };
}

/** The floating stick follows a thumb that slides past the rim. Returns the new centre. */
export function followThumb(cx: number, cy: number, px: number, py: number, radius: number): { x: number; y: number } {
  const len = Math.hypot(px - cx, py - cy);
  if (len <= radius) return { x: cx, y: cy };
  const k = (len - radius) / len;
  return { x: cx + (px - cx) * k, y: cy + (py - cy) * k };
}

export interface ButtonSpot<K> { key: K; x: number; y: number; r: number }

/**
 * Which button a held thumb presses now. It moves to another button when it reaches that circle,
 * and it keeps the current one while it stays near, so a small slide changes nothing.
 */
export function slideTarget<K>(px: number, py: number, current: K | null, home: K, spots: ButtonSpot<K>[]): K | null {
  const dist = (s: ButtonSpot<K>) => Math.hypot(px - s.x, py - s.y);
  const cur = spots.find((s) => s.key === (current ?? home));
  const over = spots.filter((s) => dist(s) <= s.r).sort((a, b) => dist(a) - dist(b))[0];
  if (over) return over.key;
  return cur && dist(cur) <= cur.r * 1.9 ? cur.key : null;
}

export type NodeState = 'done' | 'next' | 'open' | 'locked';

export function nodeState(s: SaveData, n: number): NodeState {
  if (n <= s.finished) return 'done';
  if (n === s.finished + 1 && n <= LEVEL_COUNT) return 'next';
  return isLevelOpen(s, n) ? 'open' : 'locked';
}

export type HeartState = 'full' | 'half' | 'empty';

export function heartState(hearts: number, i: number): HeartState {
  const v = hearts - i;
  return v >= 1 ? 'full' : v >= 0.5 ? 'half' : 'empty';
}

export const STORY_MAX_MS = 20000;
export const STORY_AFTER_VOICE_MS = 900;

/**
 * How long a text needs to be read. The bees only buzz, so the player must have the time to read every text.
 */
export const readMs = (text: string): number => 1800 + text.length * 55;

/**
 * How long a story page stays: until the buzz is over and the text can be read.
 * The time that is left is shared with the pages that follow, so a story never takes more than 20 seconds.
 */
export function pageMs(voiceMs: number, text: string, leftMs: number, pagesLeft: number): number {
  const want = Math.max(voiceMs > 0 ? voiceMs + STORY_AFTER_VOICE_MS : 0, readMs(text));
  const spare = leftMs - (pagesLeft - 1) * 3000;
  return Math.max(0, Math.min(want, Math.max(spare, leftMs / Math.max(1, pagesLeft))));
}
