/** Shared types. This file must not import Phaser, so that tests can run in Node. */

export type Place = 'hive' | 'forest' | 'cave' | 'moon';
export type BossKind = 'bear' | 'bat' | 'moon' | 'king';
export type Cell = readonly [col: number, row: number];

/** A step of the way through a chunk. The test robot follows it, so it proves that the chunk can be finished. */
export interface Waypoint {
  at: Cell;
  /** go: move there. jump: jump toward it. push: push a box until the box is at `at`. wait: stand there for `ms`. */
  do?: 'go' | 'jump' | 'push' | 'wait' | 'lever';
  ms?: number;
}

/** Connects a button (o) or a lever (L) to doors (D) or moving platforms. */
export interface Link {
  from: Cell;
  /** Any cell of the door, or the `from` cell of a platform. */
  to: Cell[];
}

export interface PlatformDef {
  /** Left cell of the platform at the start of its path. */
  from: Cell;
  to: Cell;
  /** Width in tiles. */
  w: number;
  /** Seconds for the way there and back. */
  period: number;
  /** True means that it stands still until a linked lever starts it. */
  off?: boolean;
}

export interface Talk {
  /** The line plays when the bee passes this column. */
  col: number;
  line: string;
}

export interface Chunk {
  id: string;
  place: Place;
  /** 12 strings with the same length. See LEGEND in level.ts. */
  rows: string[];
  links?: Link[];
  platforms?: PlatformDef[];
  talks?: Talk[];
  route: Waypoint[];
  /** The chunk can be a piece of the endless mode. */
  endless?: boolean;
  /** The siren scene of Forest 1. */
  siren?: boolean;
  /** A boss room. */
  boss?: BossKind;
}

export type ExitRule = 'open' | 'flowers' | 'enemies';

export interface LevelDef {
  n: number;
  id: string;
  name: string;
  place: Place;
  chunks: Chunk[];
  /** What opens the exit, or the boss door if the level has a boss. */
  rule: ExitRule;
  boss?: BossKind;
}

export interface Settings {
  blood: boolean;
  music: boolean;
  sound: boolean;
  captions: boolean;
}
