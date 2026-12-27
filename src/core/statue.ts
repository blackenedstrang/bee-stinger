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
