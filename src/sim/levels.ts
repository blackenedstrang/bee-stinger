/** The levels of the story, and the endless rounds. A level is a list of zones, see course.ts. */
import { HOME_LEVEL } from '../core/save';
import { seeded } from './math';
import { CAVES, type BossKind, type Theme, type ZoneKind } from './types';

export interface LevelDef { n: number; name: string; theme: Theme; /** Null: the level ends at its exit. */ boss: BossKind | null; bossName: string; lives: number; seed: number; zones: ZoneKind[]; speed: number; /** There is no honey in this level, so the bee can neither throw nor build. */ dry?: boolean }
const L = (n: number, name: string, theme: Theme, boss: BossKind, bossName: string, lives: number, zones: ZoneKind[]): LevelDef => ({ n, name, theme, boss, bossName, lives, seed: n * 101, zones, speed: 1 });

export const LEVELS: LevelDef[] = [
  L(1, 'Flower Meadow', 'meadow', 'boulder', 'Boulder Bear', 3, ['flowers', 'bears', 'rings', 'boxes', 'flowers', 'bears']),
  L(2, 'Crystal Cave', 'crystal', 'crystal', 'Crystal Bat', 3, ['flowers', 'bats', 'pits', 'lever', 'bears', 'bounce']),
  L(3, 'Night Forest', 'night', 'siren', 'Siren Bear', 4, ['siren', 'rings', 'bounce', 'bears', 'lever', 'bats', 'rings']),
  L(4, 'Lava Cave', 'lava', 'lava', 'Lava Bear', 4, ['pits', 'bears', 'boxes', 'bounce', 'bats', 'pits', 'bears']),
  L(5, 'Autumn Forest', 'autumn', 'leaf', 'Leaf Bear', 4, ['flowers', 'bats', 'rings', 'boxes', 'bears', 'bounce', 'siren']),
  L(6, 'Mushroom Cave', 'mushroom', 'goo', 'Goo Bat', 4, ['bounce', 'bats', 'lever', 'pits', 'boxes', 'bears', 'bounce']),
  L(7, 'Snow Forest', 'snow', 'snow', 'Snow Bear', 5, ['rings', 'bears', 'siren', 'lever', 'bats', 'rings', 'boxes']),
  L(8, 'Jungle', 'jungle', 'jungle', 'Jungle Bear', 5, ['bats', 'boxes', 'bounce', 'bears', 'rings', 'flowers', 'siren', 'bats']),
  L(9, 'Bear Moon', 'moon', 'moon', 'Moon Bear', 5, ['rings', 'bears', 'pits', 'bats', 'bounce', 'bears', 'lever', 'rings']),
  L(10, 'Our Beehive', 'hive', 'king', 'Bear King', 10, ['bats', 'boxes', 'bears', 'siren']),
];
/** Where the story starts. The hive has no honey left, only baby bear-bats, and the way out is always open. The designer asked for it. */
export const HOME: LevelDef = { n: HOME_LEVEL, name: 'The Beehive', theme: 'hive', boss: null, bossName: '', lives: 0, seed: 1111, zones: ['nest', 'nest', 'nest', 'nest'], speed: 1, dry: true };
export const levelOf = (n: number): LevelDef => (n === HOME_LEVEL ? HOME : LEVELS[n - 1]!);
export const canFly = (t: Theme): boolean => !CAVES.includes(t);

/** A round of the endless mode: one world after the other in a mixed order, with other zones and a boss each time. */
export function endlessLevel(seed: number, lap: number): LevelDef {
  const rng = seeded(seed * 977 + lap * 31 + 7);
  const world = LEVELS[(seed + lap * 7) % 10]!, boss = LEVELS[(seed + lap * 3 + 4) % 10]!;
  const kinds: ZoneKind[] = ['flowers', 'bears', 'siren', 'boxes', 'lever', 'bats', 'bounce', 'rings', 'pits'];
  const zones: ZoneKind[] = [];
  while (zones.length < 5) { const k = kinds[Math.floor(rng() * kinds.length)]!; if (!zones.includes(k)) zones.push(k); }
  return { ...world, n: 0, name: lap === 0 ? 'Endless' : `Round ${lap + 1}`, boss: boss.boss, bossName: boss.bossName, lives: Math.min(boss.lives, 3 + Math.floor(lap / 2)), seed: seed * 131 + lap, zones, speed: Math.min(1.5, 1 + lap * 0.05) };
}
