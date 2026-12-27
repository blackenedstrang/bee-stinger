export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const smooth = (t: number): number => t * t * (3 - 2 * t);
/** Turns an angle into the range from -PI to PI. */
export const wrap = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
/** The yaw that looks from one place to another. */
export const yawTo = (dx: number, dz: number): number => Math.atan2(-dx, -dz);
export const turn = (from: number, to: number, max: number): number => from + clamp(wrap(to - from), -max, max);
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
