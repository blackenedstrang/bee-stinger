import { TILE } from './tuning';
import type { BossKind, Cell, Chunk, Link, Place, PlatformDef, Waypoint } from './types';

export const ROWS = 12;

/** Every character that a chunk map can hold. */
export const LEGEND: Record<string, string> = {
  '.': 'empty',
  '#': 'solid ground or wall',
  '=': 'thin platform: the bee can jump through it from below and stand on it',
  F: 'flower head: the bee collects honey here and can stand on it; the stem grows down to the ground',
  S: 'start of the bee (first chunk of a level only)',
  E: 'exit (last chunk of a level without a boss)',
  C: 'checkpoint, stands on the ground',
  B: 'bear',
  V: 'grown-up bear-bat',
  b: 'baby bear-bat',
  '1': 'bear in Hard mode only',
  '2': 'grown-up bear-bat in Hard mode only',
  '3': 'baby bear-bat in Hard mode only',
  Z: 'the sleeping bear with the siren',
  '^': 'spikes, stand on the ground',
  X: 'box',
  R: 'bell that puts the boxes of this chunk back',
  o: 'button, lies on the ground',
  L: 'lever, stands on the ground',
  D: 'door cell; cells above each other are one door',
  g: 'gate cell of the siren scene or of an endless piece',
  G: 'door cell of a boss room',
  K: 'start of the boss',
};

export interface Rect { x: number; y: number; w: number; h: number }
export type EntityKind =
  | 'flower' | 'start' | 'exit' | 'checkpoint' | 'bear' | 'bat' | 'baby' | 'sleeper'
  | 'spikes' | 'box' | 'bell' | 'button' | 'lever' | 'boss';

export interface EntitySpot {
  kind: EntityKind;
  /** Centre of the cell, in world pixels. */
  x: number; y: number;
  col: number; row: number;
  chunk: number;
  hardOnly?: boolean;
  /** For flowers: the y of the ground below, so that the stem can be drawn. */
  groundY?: number;
}
export interface DoorSpot extends Rect { kind: 'door' | 'gate' | 'bossdoor'; chunk: number; cells: Cell[] }
export interface ChunkSpan { chunk: Chunk; index: number; x0: number; x1: number; col0: number }
export interface PlatformSpot { x0: number; y0: number; x1: number; y1: number; w: number; period: number; off: boolean; chunk: number; cell: Cell }
export interface LinkSpot { from: Cell; to: Cell[]; chunk: number }
export interface TalkSpot { x: number; line: string }
export interface RouteSpot extends Omit<Waypoint, 'at'> { x: number; y: number; chunk: number; place: Place }

export interface ParsedLevel {
  cols: number; width: number; height: number;
  grid: string[];
  solids: Rect[];
  thins: Rect[];
  doors: DoorSpot[];
  entities: EntitySpot[];
  platforms: PlatformSpot[];
  links: LinkSpot[];
  talks: TalkSpot[];
  route: RouteSpot[];
  spans: ChunkSpan[];
}

const KIND: Record<string, [EntityKind, boolean?]> = {
  F: ['flower'], S: ['start'], E: ['exit'], C: ['checkpoint'], B: ['bear'], V: ['bat'], b: ['baby'],
  '1': ['bear', true], '2': ['bat', true], '3': ['baby', true], Z: ['sleeper'], '^': ['spikes'],
  X: ['box'], R: ['bell'], o: ['button'], L: ['lever'], K: ['boss'],
};

/** Joins cells into as few rectangles as possible: first runs in a row, then equal runs below each other. */
export function mergeCells(grid: string[], ch: string): Rect[] {
  const runs: { c0: number; c1: number; r0: number; r1: number }[] = [];
  grid.forEach((row, r) => {
    let c = 0;
    while (c < row.length) {
      if (row[c] !== ch) { c++; continue; }
      const c0 = c;
      while (c < row.length && row[c] === ch) c++;
      const above = ch === '=' ? undefined : runs.find((q) => q.c0 === c0 && q.c1 === c && q.r1 === r);
      if (above) above.r1 = r + 1;
      else runs.push({ c0, c1: c, r0: r, r1: r + 1 });
    }
  });
  return runs.map((q) => ({ x: q.c0 * TILE, y: q.r0 * TILE, w: (q.c1 - q.c0) * TILE, h: (q.r1 - q.r0) * TILE }));
}

/** Puts chunks next to each other and turns the text into world positions. */
export function parseLevel(chunks: Chunk[]): ParsedLevel {
  const grid = Array.from({ length: ROWS }, (_, r) => chunks.map((c) => c.rows[r]).join(''));
  const cols = grid[0]!.length;
  const spans: ChunkSpan[] = [];
  const entities: EntitySpot[] = [];
  const doors: DoorSpot[] = [];
  const platforms: PlatformSpot[] = [];
  const links: LinkSpot[] = [];
  const talks: TalkSpot[] = [];
  const route: RouteSpot[] = [];
  let col0 = 0;
  chunks.forEach((chunk, index) => {
    const w = chunk.rows[0]!.length;
    const base = col0;
    const shift = (c: Cell): Cell => [c[0] + base, c[1]];
    spans.push({ chunk, index, col0: base, x0: base * TILE, x1: (base + w) * TILE });
    for (let r = 0; r < ROWS; r++) {
      for (let c = base; c < base + w; c++) {
        const ch = grid[r]![c]!;
        const k = KIND[ch];
        if (k) {
          const e: EntitySpot = { kind: k[0], x: (c + 0.5) * TILE, y: (r + 0.5) * TILE, col: c, row: r, chunk: index };
          if (k[1]) e.hardOnly = true;
          if (k[0] === 'flower') {
            let g = r + 1;
            while (g < ROWS && grid[g]![c] !== '#' && grid[g]![c] !== '=') g++;
            e.groundY = g * TILE;
          }
          entities.push(e);
        }
        if ((ch === 'D' || ch === 'g' || ch === 'G') && grid[r - 1]?.[c] !== ch) {
          let r1 = r;
          const cells: Cell[] = [];
          while (grid[r1]?.[c] === ch) { cells.push([c, r1]); r1++; }
          doors.push({ kind: ch === 'D' ? 'door' : ch === 'g' ? 'gate' : 'bossdoor', x: c * TILE, y: r * TILE, w: TILE, h: (r1 - r) * TILE, chunk: index, cells });
        }
      }
    }
    for (const p of (chunk.platforms ?? []) as PlatformDef[]) {
      const a = shift(p.from), b = shift(p.to);
      platforms.push({ x0: a[0] * TILE, y0: a[1] * TILE, x1: b[0] * TILE, y1: b[1] * TILE, w: p.w * TILE, period: p.period, off: !!p.off, chunk: index, cell: a });
    }
    for (const l of (chunk.links ?? []) as Link[]) links.push({ from: shift(l.from), to: l.to.map(shift), chunk: index });
    for (const t of chunk.talks ?? []) talks.push({ x: (t.col + base) * TILE, line: t.line });
    for (const p of chunk.route) {
      const { at, ...rest } = p;
      route.push({ ...rest, x: (at[0] + base + 0.5) * TILE, y: (at[1] + 0.5) * TILE, chunk: index, place: chunk.place });
    }
    col0 += w;
  });
  return { cols, width: cols * TILE, height: ROWS * TILE, grid, solids: mergeCells(grid, '#'), thins: mergeCells(grid, '='), doors, entities, platforms, links, talks, route, spans };
}

export function spanAt(level: ParsedLevel, x: number): ChunkSpan {
  return level.spans.find((s) => x < s.x1) ?? level.spans[level.spans.length - 1]!;
}

const ON_GROUND = 'SECB1Z^XRoLK';

/** Returns every problem in a chunk. An empty list means that the chunk is good. */
export function checkChunk(chunk: Chunk): string[] {
  const out: string[] = [];
  const say = (m: string) => out.push(`${chunk.id}: ${m}`);
  const { rows } = chunk;
  if (rows.length !== ROWS) { say(`has ${rows.length} rows, not ${ROWS}`); return out; }
  const w = rows[0]!.length;
  rows.forEach((r, i) => { if (r.length !== w) say(`row ${i} has ${r.length} characters, not ${w}`); });
  if (out.length) return out;
  const at = (c: number, r: number) => rows[r]?.[c] ?? '#';
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < w; c++) {
    const ch = at(c, r);
    if (!(ch in LEGEND)) say(`unknown character "${ch}" at ${c},${r}`);
    if (ON_GROUND.includes(ch) && !(ch === 'K' && chunk.boss === 'bat')) {
      const below = at(c, r + 1);
      if (below !== '#' && below !== '=') say(`"${ch}" at ${c},${r} does not stand on ground`);
    }
    if ((ch === 'D' || ch === 'G' || ch === 'g') && at(c, r + 1) !== ch && at(c, r + 1) !== '#') say(`the door at ${c},${r} does not reach the ground`);
    if ((ch === 'D' || ch === 'G' || ch === 'g') && at(c, r - 1) !== ch && r > 0 && at(c, r - 1) !== '#') say(`the bee can go over the door at ${c},${r}`);
  }
  for (const c of [0, 1, w - 2, w - 1]) {
    if (at(c, 10) !== '#' || at(c, 11) !== '#') say(`column ${c} needs ground in rows 10 and 11, so that chunks fit together`);
    for (let r = 5; r < 10; r++) if (at(c, r) === '#') say(`column ${c} must be open in rows 5 to 9`);
  }
  if (chunk.place === 'cave') for (let c = 0; c < w; c++) if (at(c, 0) !== '#') say(`a cave needs rock in row 0 (column ${c})`);
  const flat = rows.join('');
  if (flat.includes('X') && !flat.includes('R')) say('has a box but no bell');
  for (const l of chunk.links ?? []) {
    const f = at(l.from[0], l.from[1]);
    if (f !== 'o' && f !== 'L') say(`a link starts at ${l.from} but there is no button or lever`);
    for (const t of l.to) {
      const isPlatform = (chunk.platforms ?? []).some((p) => p.from[0] === t[0] && p.from[1] === t[1]);
      if (at(t[0], t[1]) !== 'D' && !isPlatform) say(`a link goes to ${t} but there is no door or platform`);
    }
  }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < w; c++) {
    if ((at(c, r) === 'o' || at(c, r) === 'L') && !(chunk.links ?? []).some((l) => l.from[0] === c && l.from[1] === r)) say(`the button or lever at ${c},${r} has no link`);
  }
  if (chunk.route.length < 2) say('needs a route');
  for (const p of chunk.route) if (at(p.at[0], p.at[1]) === '#') say(`the route goes into rock at ${p.at}`);
  if (chunk.boss) {
    if (!flat.includes('K')) say('a boss room needs K');
    if (!flat.includes('G')) say('a boss room needs a door G');
    if (!flat.includes('F')) say('a boss room needs flowers');
  }
  return out;
}

export function bossName(k: BossKind): string {
  return { bear: 'Giant Bear', bat: 'Giant Bear-Bat', moon: 'Moon Bear', king: 'Bear King' }[k];
}
