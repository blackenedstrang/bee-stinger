/** The views of the game: through the eyes of the bee, from behind, or from the side. No DOM and no 3D library here. */
export type ViewName = 'eyes' | 'behind' | 'side';
export const VIEWS: readonly ViewName[] = ['eyes', 'behind', 'side'];

/** Reads a saved view. A strange value falls back to the eyes of the bee. */
export const readView = (v: unknown): ViewName => VIEWS.find((k) => k === v) ?? 'eyes';
export const nextView = (v: ViewName): ViewName => VIEWS[(VIEWS.indexOf(v) + 1) % VIEWS.length]!;

/** How far the camera stands from the bee, in meters: the nearest place, the place at the start, and the farthest one. */
export const REACH: Record<'behind' | 'side', { min: number; start: number; max: number }> = {
  behind: { min: 3, start: 4.6, max: 8.5 },
  side: { min: 6, start: 9.6, max: 14 },
};
export interface Zoom {
  view: ViewName; behind: number; side: number;
  /** How far the wheel turned out of the eyes. A small touch of the wheel must not change the view. */
  push: number;
}
export const freshZoom = (view: ViewName): Zoom => ({ view, behind: REACH.behind.start, side: REACH.side.start, push: 0 });

/** One click of a usual mouse wheel is 100 points. */
const CLICK = 100, STEP = 0.16, FIRM = 60;
/**
 * The wheel moves the camera. All the way in is the view through the eyes of the bee, and out of the eyes comes the view from behind.
 * `points` is positive when the wheel turns toward the player, which moves the camera away from the bee.
 */
export function wheelZoom(z: Zoom, points: number): Zoom {
  if (!points) return z;
  if (z.view === 'eyes') {
    const push = Math.max(0, z.push + points);
    return push < FIRM ? { ...z, push } : { ...z, view: 'behind', behind: REACH.behind.min, push: 0 };
  }
  const k = z.view, r = REACH[k], want = z[k] * Math.exp((points / CLICK) * STEP);
  if (want < r.min && z[k] <= r.min + 1e-6) {
    const push = z.push - points;
    return push < FIRM ? { ...z, push } : { ...z, view: 'eyes', push: 0 };
  }
  return { ...z, [k]: Math.min(r.max, Math.max(r.min, want)), push: 0 };
}
/** Points of a wheel event. Some browsers count in lines or in pages. */
export const wheelPoints = (delta: number, mode: number): number => Math.max(-300, Math.min(300, delta * (mode === 1 ? 33 : mode === 2 ? 300 : 1)));
