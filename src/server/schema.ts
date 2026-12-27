/**
 * The tables of the online progress. This is the only place that describes them.
 * The Worker makes them itself when they are missing, so nobody has to run a migration.
 * To change a table that already holds data, add a new statement that also works on the old table.
 */
import { STAT_KEYS } from '../core/stats';

export const SCHEMA = [
  // One row for each player. `code_hash` is the SHA-256 of the recovery code; the code itself is not stored.
  // `save` is a CloudSave of src/online/merge.ts as JSON: finished levels, honey, settings, and so on.
  // `shared` is 1 after a second device used the code.
  `CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    save TEXT NOT NULL,
    shared INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  ) WITHOUT ROWID`,
  // The best endless score of a player for each difficulty.
  `CREATE TABLE IF NOT EXISTS scores (
    player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    mode TEXT NOT NULL CHECK (mode IN ('normal', 'hard')),
    score INTEGER NOT NULL,
    round INTEGER NOT NULL,
    version TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (player_id, mode)
  ) WITHOUT ROWID`,
  // What a player did, counted by each device on its own (src/core/stats.ts). `device` is a random text that the game makes.
  // A device always sends its whole count, so a call that comes two times counts one time. The sum over the devices is the total.
  // `gen` is the number of deletions, as in the save. Rows with an older number belong to deleted progress and do not count.
  `CREATE TABLE IF NOT EXISTS stats (
    player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    device TEXT NOT NULL,
    gen INTEGER NOT NULL,
    ${STAT_KEYS.map((k) => `${k} INTEGER NOT NULL`).join(', ')},
    PRIMARY KEY (player_id, device)
  ) WITHOUT ROWID`,
  'CREATE INDEX IF NOT EXISTS scores_best ON scores (mode, score DESC, updated_at)',
];
