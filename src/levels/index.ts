import type { Chunk, LevelDef } from '../core/types';
import { BAT_ROOM, BEAR_ROOM, KING_ROOM, MOON_ROOM } from './bosses';
import { CAVE_5, CAVE_6, CAVE_7, CAVE_EXTRA } from './cave';
import { FOREST_2, FOREST_3, FOREST_4, FOREST_EXTRA, FOREST_START } from './forest';
import { HIVE_1, HIVE_9 } from './hive';
import { MOON_8, MOON_EXTRA } from './moon';

/** The nine levels of the story, in order. */
export const LEVELS: LevelDef[] = [
  { n: 1, id: 'hive-1', name: 'The Empty Hive', place: 'hive', rule: 'open', chunks: HIVE_1 },
  { n: 2, id: 'forest-1', name: 'The Sleeping Bear', place: 'forest', rule: 'flowers', chunks: FOREST_2 },
  { n: 3, id: 'forest-2', name: 'Boxes and Buttons', place: 'forest', rule: 'flowers', chunks: FOREST_3 },
  { n: 4, id: 'forest-3', name: 'The Giant Bear', place: 'forest', rule: 'flowers', boss: 'bear', chunks: [...FOREST_4, BEAR_ROOM] },
  { n: 5, id: 'cave-1', name: 'Into the Dark', place: 'cave', rule: 'flowers', chunks: CAVE_5 },
  { n: 6, id: 'cave-2', name: 'Levers and Lifts', place: 'cave', rule: 'flowers', chunks: CAVE_6 },
  { n: 7, id: 'cave-3', name: 'The Giant Bear-Bat', place: 'cave', rule: 'flowers', boss: 'bat', chunks: [...CAVE_7, BAT_ROOM] },
  { n: 8, id: 'moon-1', name: 'Bear Moon', place: 'moon', rule: 'enemies', boss: 'moon', chunks: [...MOON_8, MOON_ROOM] },
  { n: 9, id: 'hive-2', name: 'Home Again', place: 'hive', rule: 'open', boss: 'king', chunks: [...HIVE_9, KING_ROOM] },
];

/** The first round of the endless mode uses the first room, later rounds use any of them. */
export const BOSS_ROOMS: Chunk[] = [BEAR_ROOM, BAT_ROOM, MOON_ROOM, KING_ROOM];

/** Pieces for the endless mode: from the story levels, and some that exist only there. */
export const ENDLESS_PIECES: Chunk[] = [
  ...LEVELS.flatMap((l) => l.chunks), ...FOREST_EXTRA, ...CAVE_EXTRA, ...MOON_EXTRA,
].filter((c) => c.endless);

export const ENDLESS_START: Chunk = FOREST_START;
