/**
 * The honey statue of the player: a cube of 7 x 7 x 7 places, and each one is empty or has a block of one color.
 * It stays on this device only. It always takes 343 signs, so it can never fill the storage. No DOM, so tests run it in Node.
 */
export const STATUE_KEY = 'bee-stinger-statue-v1';
export const SIZE = 7;
const PLACES = SIZE ** 3;
/** Honey, amber, dark honey, milk, berry, and mint. */
export const HONEY_COLORS = ['#ffc42e', '#f08a1c', '#7a3f12', '#fff3d0', '#e8557f', '#5fc48a'] as const;

const inside = (v: number): boolean => Number.isInteger(v) && v >= 0 && v < SIZE;
const at = (x: number, y: number, z: number): number => x + z * SIZE + y * SIZE * SIZE;

export interface Block { x: number; y: number; z: number; color: number }

export class Statue {
  /** 0 is empty, 1 is the first color. */
  private cells = new Uint8Array(PLACES);
  /** Counts the changes, so the view knows when to build the picture again. */
  version = 0;
  constructor(private storage: Pick<Storage, 'getItem' | 'setItem'> | null) {
    let text = '';
    try { text = storage?.getItem(STATUE_KEY) ?? ''; } catch { /* starts empty */ }
    // A broken text gives an empty statue, and a sign that is no color gives an empty place.
    if (text.length === PLACES) for (let i = 0; i < PLACES; i++) { const c = Number(text[i]); if (c >= 1 && c <= HONEY_COLORS.length) this.cells[i] = c; }
  }
  private keep(): void {
    this.version++;
    try { this.storage?.setItem(STATUE_KEY, this.cells.join('')); } catch { /* the statue stays until the page closes */ }
  }
  /** The number of the color, or 0. Outside of the cube everything is empty. */
  get(x: number, y: number, z: number): number { return inside(x) && inside(y) && inside(z) ? this.cells[at(x, y, z)]! : 0; }
  /** Puts a block into an empty place. False if there is one, or if the place is outside. */
  put(x: number, y: number, z: number, color: number): boolean {
    if (!inside(x) || !inside(y) || !inside(z) || !Number.isInteger(color) || color < 1 || color > HONEY_COLORS.length || this.get(x, y, z)) return false;
    this.cells[at(x, y, z)] = color;
    this.keep();
    return true;
  }
  take(x: number, y: number, z: number): boolean {
    if (!this.get(x, y, z)) return false;
    this.cells[at(x, y, z)] = 0;
    this.keep();
    return true;
  }
  clear(): void { this.cells.fill(0); this.keep(); }
  /** All blocks, from the ground up. */
  get blocks(): Block[] {
    const out: Block[] = [];
    this.cells.forEach((color, i) => { if (color) out.push({ x: i % SIZE, y: Math.floor(i / SIZE / SIZE), z: Math.floor(i / SIZE) % SIZE, color }); });
    return out;
  }
}

/** A place that a finger points at: the block that it meets, and the empty place in front of it. */
export interface Aim { block: Block | null; free: { x: number; y: number; z: number } | null }
/**
 * Follows a line through the cube, from place to place. The cube reaches from 0 to SIZE in each direction.
 * If no block stands in the way, the floor counts, so the first block can stand anywhere.
 */
export function aimAt(s: Pick<Statue, 'get'>, from: readonly [number, number, number], way: readonly [number, number, number]): Aim {
  // First to the cube itself.
  let t0 = 0, t1 = Infinity;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(way[k]!) < 1e-9) { if (from[k]! < 0 || from[k]! > SIZE) return { block: null, free: null }; continue; }
    const a = -from[k]! / way[k]!, b = (SIZE - from[k]!) / way[k]!;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
  }
  if (t0 >= t1) return { block: null, free: null };
  const p = from.map((v, k) => v + way[k]! * (t0 + 1e-6)), cell = p.map((v) => Math.min(SIZE - 1, Math.max(0, Math.floor(v))));
  let last: number[] | null = null;
  for (let n = 0; n < SIZE * 3 + 3; n++) {
    const [x, y, z] = cell as [number, number, number], color = s.get(x, y, z);
    if (color) return { block: { x, y, z, color }, free: last && { x: last[0]!, y: last[1]!, z: last[2]! } };
    // The next wall between two places.
    let next = -1, near = Infinity;
    for (let k = 0; k < 3; k++) { if (Math.abs(way[k]!) < 1e-9) continue; const t = (cell[k]! + (way[k]! > 0 ? 1 : 0) - from[k]!) / way[k]!; if (t < near) { near = t; next = k; } }
    last = [...cell];
    cell[next] = cell[next]! + Math.sign(way[next]!);
    if (next === 1 && cell[1]! < 0) return { block: null, free: { x, y, z } };
    if (cell[next]! < 0 || cell[next]! >= SIZE) break;
  }
  return { block: null, free: null };
}
