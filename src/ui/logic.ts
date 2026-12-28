/** Pure rules of the HTML layer. No DOM here, so Vitest can test them in Node. */
import { HOME_LEVEL, LEVEL_COUNT, isLevelOpen, type SaveData } from '../core/save';
import type { ShapeKind } from '../sim/types';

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

export type ActionKey = 'sting' | 'up' | 'honey' | 'grab' | 'build';

/** A round button: its size, and the place of its middle from the right and the bottom edge of the safe area. */
export interface ButtonPlace { key: ActionKey; size: number; right: number; bottom: number }

const STING = 142;
const SMALL = 104;
const BUILD = 92;
const GAP = 9;
const STING_RIGHT = 16 + STING / 2;
const STING_BOTTOM = 26 + STING / 2;

/** Sting sits in the corner. The other buttons stand around it in a tight arc: 0 is to its left, 90 is above it. Build stands behind the gap between Up and Honey. */
export const BUTTONS: readonly ButtonPlace[] = [
  { key: 'sting', size: STING, right: STING_RIGHT, bottom: STING_BOTTOM },
  ...([['up', 0], ['honey', 50], ['grab', 100]] as const).map(([key, deg]) => {
    const far = (STING + SMALL) / 2 + GAP;
    const a = (deg * Math.PI) / 180;
    return { key, size: SMALL, right: Math.round(STING_RIGHT + Math.cos(a) * far), bottom: Math.round(STING_BOTTOM + Math.sin(a) * far) };
  }),
  { key: 'build', size: BUILD, right: STING_RIGHT + 191, bottom: STING_BOTTOM + 89 },
];

export interface Insets { top: number; right: number; bottom: number; left: number }
export interface Circle { key: string; x: number; y: number; r: number }

/** The buttons as circles on a screen of this size. */
export function buttonCircles(width: number, height: number, safe: Insets): Circle[] {
  return BUTTONS.map((b) => ({ key: b.key, x: width - safe.right - b.right, y: height - safe.bottom - b.bottom, r: b.size / 2 }));
}

const PICTURE = 108, FAR = 136;
/** The pictures of the wheel stand to the left of the thumb and above it, where no hand covers them. y points down. */
export const WHEEL = {
  size: PICTURE, reach: FAR + PICTURE / 2,
  /** So much place stays between the middle and the right edge. */
  right: 96,
  /** A finger nearer to the middle than this chooses nothing. */
  dead: 46,
  places: ([['wall', 188], ['step', 134], ['bear', 80]] as const).map(([kind, deg]): { kind: ShapeKind; x: number; y: number } => ({ kind, x: Math.round(Math.cos((deg * Math.PI) / 180) * FAR), y: -Math.round(Math.sin((deg * Math.PI) / 180) * FAR) })),
};
/** The shape in the direction of the thumb, seen from the middle of the wheel, or null in the middle and on the empty side. */
export function wheelAt(dx: number, dy: number): ShapeKind | null {
  const len = Math.hypot(dx, dy);
  if (len < WHEEL.dead) return null;
  let best: ShapeKind | null = null, near = Math.cos((42 * Math.PI) / 180);
  for (const p of WHEEL.places) { const same = (dx * p.x + dy * p.y) / (len * Math.hypot(p.x, p.y)); if (same > near) { near = same; best = p.kind; } }
  return best;
}
/** The shape under a tap, or null next to the pictures. A tap needs the picture itself, and not only its direction. */
export const shapeUnder = (dx: number, dy: number): ShapeKind | null => WHEEL.places.find((p) => Math.hypot(dx - p.x, dy - p.y) < WHEEL.size * 0.6)?.kind ?? null;
/** The place of a caught mouse on the wheel. It never goes far out, so a short move back is enough to choose another picture. */
export function wheelPush(x: number, y: number): { x: number; y: number } { const k = Math.min(1, FAR / (Math.hypot(x, y) || 1)); return { x: x * k, y: y * k }; }
/** Hold the Honey button this long to open the wheel. A shorter touch throws honey. */
export const HOLD_MS = 350;
/** A press that ends before this and chose nothing still throws honey. */
export const HOLD_LATE = 500;
/** A thumb that moves farther than this before the wheel opens wants to look around, and not to build. */
export const HOLD_SLOP = 50;

/** The wheel that the Build button opened closes by itself after this time, because the game is slow while it is open. */
export const BUILD_MS = 7000;

/** After this time on the page of a finished level the next one starts by itself. */
export const NEXT_MS = 6000;

export type NodeState = 'done' | 'next' | 'open' | 'locked';

export function nodeState(s: SaveData, n: number): NodeState {
  if (n === HOME_LEVEL) return s.began ? 'done' : 'next';
  if (n <= s.finished) return 'done';
  // The first one shows the way to a new player.
  if (!s.began && !s.finished) return isLevelOpen(s, n) ? 'open' : 'locked';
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
