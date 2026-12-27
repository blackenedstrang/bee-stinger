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

/** A drag of 800 points turns the view by 200 degrees at normal look speed. */
export const LOOK_PER_POINT = (200 * Math.PI) / 180 / 800;

/**
 * The turn for a drag of (dx, dy) on the screen, where y points down. A positive yaw turns to the left
 * and a positive pitch looks up, so a drag to the right gives a negative x and a drag up a positive y.
 */
export function lookTurn(dx: number, dy: number, speed: number, swapY: boolean): { x: number; y: number } {
  const k = LOOK_PER_POINT * speed;
  // "0 -" and not "-": no drag gives 0 and not -0.
  return { x: 0 - dx * k, y: 0 - dy * k * (swapY ? -1 : 1) };
}

export type ActionKey = 'sting' | 'up' | 'honey' | 'grab';

/** A round button: its size, and the place of its middle from the right and the bottom edge of the safe area. */
export interface ButtonPlace { key: ActionKey; size: number; right: number; bottom: number }

const STING = 142;
const SMALL = 104;
const GAP = 9;
const STING_RIGHT = 16 + STING / 2;
const STING_BOTTOM = 26 + STING / 2;

/** Sting sits in the corner. The other buttons stand around it in a tight arc: 0 is to its left, 90 is above it. */
export const BUTTONS: readonly ButtonPlace[] = [
  { key: 'sting', size: STING, right: STING_RIGHT, bottom: STING_BOTTOM },
  ...([['up', 0], ['honey', 50], ['grab', 100]] as const).map(([key, deg]) => {
    const far = (STING + SMALL) / 2 + GAP;
    const a = (deg * Math.PI) / 180;
    return { key, size: SMALL, right: Math.round(STING_RIGHT + Math.cos(a) * far), bottom: Math.round(STING_BOTTOM + Math.sin(a) * far) };
  }),
];

export interface Insets { top: number; right: number; bottom: number; left: number }
export interface Circle { key: string; x: number; y: number; r: number }

/** The buttons as circles on a screen of this size. */
export function buttonCircles(width: number, height: number, safe: Insets): Circle[] {
  return BUTTONS.map((b) => ({ key: b.key, x: width - safe.right - b.right, y: height - safe.bottom - b.bottom, r: b.size / 2 }));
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
