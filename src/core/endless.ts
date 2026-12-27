import { TUNING } from './tuning';
import type { BossKind, Chunk } from './types';

export type Rng = () => number;

/** Small random generator with a seed, so that a test can repeat a run. */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A short piece with a gate. The gate opens when the enemies of the piece before it are beaten.
 * Behind every second gate stands a checkpoint.
 */
export function gateChunk(i: number, place: Chunk['place']): Chunk {
  const mid = '...g..';
  const roof = place === 'cave' ? '######' : mid;
  const rows = [roof, ...Array.from({ length: 8 }, () => mid), i % 2 === 1 ? '...gC.' : mid, '######', '######'];
  return { id: `gate-${i}`, place, rows, route: [{ at: [1, 9] }, { at: [5, 9] }] };
}

export interface Lap { chunks: Chunk[]; boss: BossKind }

/** One lap: ten pieces in a random order, a gate behind each one, and then a boss room. */
export function buildLap(pieces: Chunk[], bossRooms: Chunk[], start: Chunk, rng: Rng, lap: number): Lap {
  const pool = pieces.filter((p) => p.endless);
  const bosses = bossRooms.filter((b) => b.boss);
  const chunks: Chunk[] = [start];
  let last = '';
  for (let i = 0; i < TUNING.endless.bossEvery; i++) {
    const options = pool.filter((p) => p.id !== last);
    const pick = options[Math.floor(rng() * options.length)]!;
    last = pick.id;
    chunks.push(pick, gateChunk(i, pick.place));
  }
  const room = bosses[lap < 1 ? 0 : Math.floor(rng() * bosses.length)]!;
  chunks.push(room);
  return { chunks, boss: room.boss! };
}

/** The endless mode gets slowly harder, up to a limit. */
export function endlessScale(lap: number): { speed: number; warn: number; gap: number } {
  const step = Math.min(lap, TUNING.endless.maxStep);
  return { speed: 1 + step * 0.05, warn: 1 - step * 0.05, gap: 1 - step * 0.05 };
}
