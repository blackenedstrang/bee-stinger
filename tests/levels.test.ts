import { describe, expect, it } from 'vitest';
import { LINES } from '../src/audio/lines';
import { buildLap, seeded } from '../src/core/endless';
import { checkChunk, parseLevel, ROWS } from '../src/core/level';
import { TILE, TUNING } from '../src/core/tuning';
import type { Cell, Chunk, Waypoint } from '../src/core/types';
import { BOSS_ROOMS, ENDLESS_PIECES, ENDLESS_START, LEVELS } from '../src/levels';

const ALL = [...new Set([...LEVELS.flatMap((l) => l.chunks), ...ENDLESS_PIECES, ...BOSS_ROOMS, ENDLESS_START])];
const CAVES = ALL.filter((c) => c.place === 'cave');
const FLYING = ALL.filter((c) => c.place !== 'cave');

const count = (c: Chunk, ch: string) => c.rows.join('').split(ch).length - 1;
const total = (chunks: Chunk[], ch: string) => chunks.reduce((n, c) => n + count(c, ch), 0);
function find(c: Chunk, chars: string): Cell[] {
  const out: Cell[] = [];
  c.rows.forEach((row, r) => [...row].forEach((ch, x) => { if (chars.includes(ch)) out.push([x, r]); }));
  return out;
}
const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
const mid = (n: number) => (n + 0.5) * TILE;

// ------------------------------------------------------------------ a small copy of the bee and the world, without Phaser
const HALF = 20; // the body of the bee is 40 x 40 pixels
const DT = 1 / 60;
const B = TUNING.bee;

/** One chunk with its boxes, doors, and platforms in a given state. */
class Room {
  boxes: Cell[];
  open = new Set<string>();
  started = new Set<string>();
  constructor(readonly c: Chunk) { this.boxes = find(c, 'X'); }
  at(col: number, row: number): string { return row < 0 ? '#' : (this.c.rows[row]?.[col] ?? (row >= ROWS ? '.' : col < 0 || col >= this.w ? '.' : '#')); }
  get w(): number { return this.c.rows[0]!.length; }
  private door(col: number, row: number): boolean { return this.at(col, row) === 'D' && !this.open.has(`${col}`); }
  use(from: Cell): void {
    for (const l of this.c.links ?? []) if (same(l.from, from)) for (const t of l.to) {
      if (this.at(t[0], t[1]) === 'D') this.open.add(`${t[0]}`);
      this.started.add(`${t[0]},${t[1]}`);
    }
  }
  openAll(): void { for (const l of this.c.links ?? []) this.use(l.from); }
  solid(x: number, y: number): boolean {
    const col = Math.floor(x / TILE), row = Math.floor(y / TILE);
    if (col < 0 || col >= this.w) return row >= 10 || row < 1;
    return this.at(col, row) === '#' || this.door(col, row) || this.boxes.some(([bc, br]) => Math.abs(x - mid(bc)) < 29 && y > br * TILE + 4 && y < (br + 1) * TILE);
  }
  hits(x: number, y: number, h = HALF): boolean {
    for (const dx of [-h, 0, h - 0.01]) for (const dy of [-h, 0, h - 0.01]) if (this.solid(x + dx, y + dy)) return true;
    return false;
  }
  /** Top edges that hold the bee only from above: thin platforms, flowers, and every place where a platform can be. */
  tops(rows?: number[]): { x0: number; x1: number; y: number; flower?: boolean }[] {
    const out: { x0: number; x1: number; y: number; flower?: boolean }[] = find(this.c, '=').map(([c, r]) => ({ x0: c * TILE, x1: (c + 1) * TILE, y: r * TILE }));
    for (const [c, r] of find(this.c, 'F')) out.push({ x0: mid(c) - 24, x1: mid(c) + 24, y: mid(r) - 10, flower: true });
    for (const p of this.c.platforms ?? []) {
      const moves = !p.off || this.started.has(`${p.from[0]},${p.from[1]}`);
      const end = moves ? p.to : p.from;
      const c0 = Math.min(p.from[0], end[0]), c1 = Math.max(p.from[0], end[0]) + p.w;
      for (let r = Math.min(p.from[1], end[1]); r <= Math.max(p.from[1], end[1]); r++) if (!rows || rows.includes(r)) out.push({ x0: c0 * TILE, x1: c1 * TILE, y: r * TILE });
    }
    return out;
  }
}
const touches = (x: number, y: number, bx: number, by: number, w: number, h: number) => Math.abs(x - bx) * 2 < 32 + w && Math.abs(y - by) * 2 < 34 + h;
const touchesFlower = (x: number, y: number, [c, r]: Cell) => touches(x, y, mid(c), mid(r) - 4, 56, 62);
const touchesSpike = (x: number, y: number, [c, r]: Cell) => touches(x, y, mid(c), mid(r) + 16, 50, 30);

interface Move { x: number; y: number; ok: boolean; why: string; trace: [number, number][] }
/** Moves the bee in a cave like src/game/bee.ts does. It steers to targetX and stops where it stands on something. */
function caveMove(room: Room, x: number, y: number, targetX: number, jump: boolean, hold = true, platformRows?: number[]): Move {
  const tops = room.tops(platformRows), spikes = find(room.c, '^');
  const trace: [number, number][] = [[x, y]];
  let vx = 0, vy = jump ? -B.jumpSpeed : 0, float = B.floatMs, still = 0;
  for (let i = 0; i < 60 * 14; i++) {
    const dx = targetX - x;
    const want = Math.abs(dx) < 7 ? 0 : Math.sign(dx) * B.walkSpeed * Math.min(1, Math.abs(dx) / 30 + 0.2);
    const rate = (want === 0 ? B.drag : B.accel) * DT;
    vx += Math.max(-rate, Math.min(rate, want - vx));
    if (i > 0 || !jump) vy += B.gravity * DT;
    if (jump && hold && vy > B.floatSpeed && float > 0) { vy = B.floatSpeed; float -= DT * 1000; }
    vy = Math.min(vy, B.maxFall);
    const nx = x + vx * DT;
    if (room.hits(nx, y)) vx = 0; else x = nx;
    let ground = false;
    const ny = y + vy * DT;
    if (vy > 0) {
      const top = tops.find((t) => y + HALF <= t.y + 0.5 && ny + HALF >= t.y && x + HALF > t.x0 && x - HALF < t.x1);
      if (top) { y = top.y - HALF; ground = true; }
    }
    if (!ground) {
      if (room.hits(x, ny)) {
        if (vy > 0) { ground = true; while (!room.hits(x, y + 0.5) && y < ny) y += 0.5; }
        vy = 0;
      } else y = ny;
    }
    if (ground) { vy = 0; float = B.floatMs; }
    trace.push([x, y]);
    if (y > ROWS * TILE + 40) return { x, y, ok: false, why: 'falls out of the cave', trace };
    if (spikes.some((s) => touchesSpike(x, y, s))) return { x, y, ok: false, why: 'touches spikes', trace };
    if (ground && Math.abs(vx) < 3) { if (++still > 4) return { x, y, ok: true, why: '', trace }; } else still = 0;
    if (ground && jump && i > 5) return { x, y, ok: true, why: '', trace };
  }
  return { x, y, ok: false, why: 'never comes to rest', trace };
}

/** Pushes a box from its place to `to` on the grid. Returns the cells that it passes, or null if the way is not free. */
function pushBox(room: Room, to: Cell): { from: Cell; dir: 1 | -1; way: Cell[] } | null {
  const i = room.boxes.map((b, k) => ({ k, d: Math.abs(b[0] - to[0]) })).sort((a, b) => a.d - b.d)[0]?.k;
  if (i === undefined) return null;
  const from = room.boxes[i]!, dir = to[0] > from[0] ? 1 : -1, way: Cell[] = [from];
  room.boxes.splice(i, 1);
  let [c, r] = from;
  while (c !== to[0]) {
    c += dir;
    if (room.solid(mid(c), mid(r))) return null;
    while (!room.solid(mid(c), mid(r + 1)) && room.at(c, r + 1) !== '=') { r++; if (r > ROWS) return null; }
    way.push([c, r]);
  }
  if (r !== to[1]) return null;
  room.boxes.push(to);
  if (room.at(to[0], to[1]) === 'o') room.use(to);
  return { from, dir, way };
}

const onPlatform = (c: Chunk, [x, r]: Cell) => (c.platforms ?? []).some((p) => x >= Math.min(p.from[0], p.to[0]) && x < Math.max(p.from[0], p.to[0]) + p.w && r + 1 >= Math.min(p.from[1], p.to[1]) && r + 1 <= Math.max(p.from[1], p.to[1]));

interface Walk { problems: string[]; flowers: Set<string>; path: [number, number][] }

/** Follows the route of a cave chunk with the real numbers of the bee. */
function walkCave(c: Chunk): Walk {
  const room = new Room(c), problems: string[] = [], flowers = new Set<string>(), path: [number, number][] = [];
  const first = c.route[0]!;
  let x = mid(first.at[0]), y = (first.at[1] + 1) * TILE - HALF, pushed = false;
  const see = (m: Move) => {
    path.push(...m.trace);
    for (const f of find(c, 'F')) if (m.trace.some(([px, py]) => touchesFlower(px, py, f))) flowers.add(`${f}`);
    if (pushed) for (const [bc, br] of find(c, 'R')) if (m.trace.some(([px, py]) => touches(px, py, mid(bc), mid(br), 44, 60))) problems.push('rings the bell after the push');
    x = m.x; y = m.y;
  };
  for (const [i, p] of c.route.slice(1).entries()) {
    const rows = [c.route[i]!.at, p.at].filter((q) => onPlatform(c, q)).map((q) => q[1] + 1); // a platform is where the route expects it
    const name = `${p.do ?? 'go'} ${p.at}`, tx = mid(p.at[0]), ty = (p.at[1] + 1) * TILE - HALF;
    if (p.do === 'wait') { x = tx; y = ty; path.push([x, y]); continue; }
    if (p.do === 'push') {
      const way = pushBox(room, p.at);
      if (!way) { problems.push(`${name}: the box does not get there`); continue; }
      if (Math.sign(mid(way.from[0]) - x) !== way.dir) problems.push(`${name}: the bee is on the wrong side of the box`);
      pushed = true;
      const m = caveMove(room, x, y, mid(p.at[0]) - way.dir * 52, false);
      if (!m.ok) problems.push(`${name}: ${m.why}`);
      see(m);
      continue;
    }
    const jump = p.do === 'jump';
    let m = caveMove(room, x, y, tx, jump, true, rows);
    see(m);
    // A flower can catch the bee on the way. Then it simply jumps again.
    for (let k = 0; k < 2 && jump && m.ok && Math.abs(m.y - ty) > 6 && room.tops().some((t) => t.flower && Math.abs(m.y + HALF - t.y) < 2); k++) { m = caveMove(room, x, y, tx, true, true, rows); see(m); }
    if (!m.ok) problems.push(`${name}: ${m.why}`);
    else if (Math.abs(m.x - tx) > 40 || Math.abs(m.y - ty) > (find(c, 'F').some((f) => same(f, p.at)) ? 60 : 30)) problems.push(`${name}: ends at ${(m.x / TILE).toFixed(1)},${(m.y / TILE).toFixed(1)}`);
    if (p.do === 'lever') {
      if (!find(c, 'L').some((l) => same(l, p.at))) problems.push(`${name}: there is no lever`);
      room.use(p.at);
    }
  }
  return { problems, flowers, path };
}

/** Follows the route of a flying chunk in straight lines. */
function flyRoute(c: Chunk): Walk {
  const room = new Room(c), problems: string[] = [], flowers = new Set<string>(), path: [number, number][] = [];
  let [x, y] = [mid(c.route[0]!.at[0]), mid(c.route[0]!.at[1])], pushed = false;
  const line = (tx: number, ty: number, name: string, target: Cell | null) => {
    const sx = x, sy = y, n = Math.ceil(Math.hypot(tx - sx, ty - sy) / 6), tops = room.tops();
    for (let i = 1; i <= n; i++) {
      const nx = sx + ((tx - sx) * i) / n, ny = sy + ((ty - sy) * i) / n;
      if (room.hits(nx, ny, 23)) { problems.push(`${name}: rock, a door, or a box at ${(nx / TILE).toFixed(1)},${(ny / TILE).toFixed(1)}`); break; }
      for (const t of tops) {
        if (!(ny > y && y + HALF <= t.y && ny + HALF > t.y && nx + HALF > t.x0 && nx - HALF < t.x1)) continue;
        if (t.flower && target && Math.abs(mid(target[0]) - (t.x0 + 24)) < 2) continue;
        problems.push(`${name}: something thin is in the way at ${(nx / TILE).toFixed(1)},${(ny / TILE).toFixed(1)}`);
      }
      if (find(c, '^').some((s) => touchesSpike(nx, ny, s))) { problems.push(`${name}: spikes at ${(nx / TILE).toFixed(1)}`); break; }
      if (pushed && find(c, 'R').some((b) => touches(nx, ny, mid(b[0]), mid(b[1]), 44, 60))) problems.push(`${name}: rings the bell after the push`);
      for (const f of find(c, 'F')) if (touchesFlower(nx, ny, f)) flowers.add(`${f}`);
      x = nx; y = ny;
      path.push([x, y]);
    }
    x = tx; y = ty;
  };
  c.route.slice(1).forEach((p, i) => {
    const name = `${p.do ?? 'go'} ${p.at}`, last = c.route[i]!;
    if (find(c, 'F').some((f) => same(f, last.at)) && p.at[1] > last.at[1] && p.at[0] === last.at[0]) problems.push(`${name}: the flower is in the way`);
    if (p.do === 'push') {
      const box = room.boxes[0]!, way = pushBox(room, p.at);
      if (!way) { problems.push(`${name}: the box does not get there`); return; }
      room.boxes = [box];
      line(mid(box[0] - way.dir), mid(box[1]), name, null);
      room.boxes = [];
      pushed = true;
      const flat = way.way.filter((k) => k[1] === box[1]).at(-1)!;
      line(mid(flat[0] - (flat[0] === p.at[0] ? way.dir : 0)), mid(box[1]), name, null);
      room.boxes = [p.at];
      return;
    }
    line(mid(p.at[0]), mid(p.at[1]), name, p.at);
    if (p.do === 'lever') { if (!find(c, 'L').some((l) => same(l, p.at))) problems.push(`${name}: there is no lever`); room.use(p.at); }
  });
  return { problems, flowers, path };
}

const walks = new Map(ALL.map((c) => [c.id, c.place === 'cave' ? walkCave(c) : flyRoute(c)]));
const tilesFrom = (path: [number, number][], [c, r]: Cell) => Math.min(...path.map(([x, y]) => Math.hypot(x - mid(c), y - mid(r)))) / TILE;

/** All places that the bee can reach in a cave, with every kind of step and jump. */
function explore(room: Room, start: [number, number]) {
  const key = (x: number, y: number) => `${Math.floor(x / TILE)},${Math.round(y / 8)}`;
  const nodes = new Map<string, { x: number; y: number; next: Set<string> }>(), touched = new Set<string>();
  const queue = [{ x: start[0], y: start[1] }];
  nodes.set(key(...start), { x: start[0], y: start[1], next: new Set() });
  const things = find(room.c, 'FLRC');
  while (queue.length) {
    const q = queue.shift()!, node = nodes.get(key(q.x, q.y))!;
    for (let d = -5; d <= 5; d++) for (const [jump, hold] of [[false, false], [true, true], [true, false]] as const) {
      const tx = mid(Math.floor(q.x / TILE) + d);
      if (tx < 0 || tx > room.w * TILE) continue;
      const m = caveMove(room, q.x, q.y, tx, jump, hold);
      for (const t of things) if (m.trace.some(([x, y]) => (room.at(t[0], t[1]) === 'F' ? touchesFlower(x, y, t) : touches(x, y, mid(t[0]), mid(t[1]), 44, 60)))) touched.add(`${t}`);
      if (!m.ok) continue;
      const k = key(m.x, m.y);
      node.next.add(k);
      if (!nodes.has(k)) { nodes.set(k, { x: m.x, y: m.y, next: new Set() }); queue.push(m); }
    }
  }
  /** Places from which the bee can not get to any place that passes the test. */
  const cannotReach = (goal: (x: number, y: number) => boolean): string[] => {
    const good = new Set([...nodes].filter(([, n]) => goal(n.x, n.y)).map(([k]) => k));
    for (let more = true; more;) { more = false; for (const [k, n] of nodes) if (!good.has(k) && [...n.next].some((q) => good.has(q))) { good.add(k); more = true; } }
    return [...nodes].filter(([k]) => !good.has(k)).map(([, n]) => `${(n.x / TILE).toFixed(1)},${(n.y / TILE).toFixed(1)}`);
  };
  return { nodes, touched, cannotReach };
}

// ------------------------------------------------------------------ the tests
describe('every chunk', () => {
  it.each(ALL.map((c) => [c.id, c] as const))('%s follows the rules', (_id, c) => {
    expect(checkChunk(c)).toEqual([]);
    const w = c.rows[0]!.length;
    if (c !== ENDLESS_START) { expect(w).toBeGreaterThanOrEqual(20); expect(w).toBeLessThanOrEqual(36); }
    if (c.place === 'hive') expect(c.rows[0]).toMatch(/^#+$/);
    if (c.place === 'forest' || c.place === 'moon') expect((c.rows[0]! + c.rows[1]!).replace(/[DgGF]/g, '.')).toMatch(/^\.+$/);
    for (const t of c.talks ?? []) { expect(LINES).toHaveProperty(t.line); expect(t.col).toBeLessThan(w); }
    for (const p of c.platforms ?? []) for (const end of [p.from, p.to]) for (let k = 0; k < p.w; k++) expect(c.rows[end[1]]![end[0] + k]).not.toBe('#');
  });
  it('has its own id', () => expect(new Set(ALL.map((c) => c.id)).size).toBe(ALL.length));
  it('gives each bear room to walk and to stand up', () => {
    for (const c of ALL) for (const [x, r] of find(c, 'B1')) {
      const floor = (k: number) => '#='.includes(c.rows[r + 1]![k] ?? ' ') && c.rows[r]![k] !== '#' && c.rows[r - 1]![k] !== '#' && c.rows[r]![k] !== '^';
      let a = x, b = x;
      while (floor(a - 1)) a--;
      while (floor(b + 1)) b++;
      expect(b - a + 1, `${c.id}: bear at ${x},${r}`).toBeGreaterThanOrEqual(4);
    }
  });
  it.each(ALL.map((c) => [c.id, c] as const))('%s has a route that works', (id, c) => {
    const { problems, flowers, path } = walks.get(id)!;
    expect(problems).toEqual([]);
    const w = c.rows[0]!.length, last = c.route.at(-1)!.at;
    expect(c.route[0]!.at[0]).toBeLessThanOrEqual(3);
    expect(last[0]).toBeGreaterThanOrEqual(w - (count(c, 'E') ? 5 : 2));
    if (!c.boss) {
      expect(flowers.size, `flowers on the route: ${[...flowers].join(' ')}`).toBeGreaterThanOrEqual(count(c, 'F') * TUNING.honey.exitFlowerRatio * 1.4);
      for (const e of find(c, 'BVbZ')) expect(tilesFrom(path, e), `enemy at ${e}`).toBeLessThanOrEqual(2.6);
    }
  });
});

describe('caves', () => {
  it('have jumps of at most 2 tiles up and 4 tiles wide', () => {
    for (const c of CAVES) c.route.forEach((p: Waypoint, i) => {
      if (p.do !== 'jump') return;
      const a = c.route[i - 1]!.at;
      expect(a[1] - p.at[1], `${c.id}: jump to ${p.at}`).toBeLessThanOrEqual(2);
      expect(Math.abs(a[0] - p.at[0]), `${c.id}: jump to ${p.at}`).toBeLessThanOrEqual(4);
    });
  });
  it.each(CAVES.map((c) => [c.id, c] as const))('%s has no trap, and each flower can be reached', (_id, c) => {
    const left = (x: number) => x < 2 * TILE, right = (x: number) => x > (c.rows[0]!.length - 2) * TILE;
    const start: [number, number] = [mid(1), 10 * TILE - HALF];
    // Before the puzzle is solved: pull each lever that is in reach until nothing changes. Then the bell and a box must be in reach.
    const locked = new Room(c);
    for (let n = -1; n !== locked.started.size;) {
      n = locked.started.size;
      const e = explore(locked, start);
      expect(e.cannotReach(left), 'trapped before the puzzle is solved').toEqual([]);
      for (const l of find(c, 'L')) if (e.touched.has(`${l}`)) locked.use(l);
      for (const r of find(c, 'R')) expect(e.touched).toContain(`${r}`);
    }
    const end = new Room(c);
    end.openAll();
    end.boxes = c.route.filter((p) => p.do === 'push').map((p) => p.at);
    if (!end.boxes.length) expect([...locked.open].sort()).toEqual([...end.open].sort());
    const e = explore(end, start);
    expect(e.cannotReach(right), 'can not get to the right end').toEqual([]);
    expect(e.cannotReach(left), 'can not go back to the left end').toEqual([]);
    for (const f of find(c, 'FCL')) expect(e.touched, `${f}`).toContain(`${f}`);
  }, 60_000);
});

describe('flying places', () => {
  it.each(FLYING.filter((c) => count(c, 'D')).map((c) => [c.id, c] as const))('%s: box, bell, and lever are in front of the door', (_id, c) => {
    const room = new Room(c), seen = new Set(['1,8']), queue: Cell[] = [[1, 8]];
    while (queue.length) {
      const [x, y] = queue.pop()!;
      for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
        if (a < 0 || a >= room.w || b < 0 || b >= ROWS || seen.has(`${a},${b}`) || '#D'.includes(room.at(a, b))) continue;
        seen.add(`${a},${b}`);
        queue.push([a, b]);
      }
    }
    for (const t of find(c, 'XRLo')) expect(seen).toContain(`${t}`);
  });
});

describe('levels', () => {
  it('are the nine levels of the story', () => {
    expect(LEVELS.map((l) => l.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(LEVELS.map((l) => l.rule)).toEqual(['open', 'flowers', 'flowers', 'flowers', 'flowers', 'flowers', 'flowers', 'enemies', 'open']);
    expect(LEVELS.map((l) => l.boss)).toEqual([undefined, undefined, undefined, 'bear', undefined, undefined, 'bat', 'moon', 'king']);
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(9);
  });
  it.each(LEVELS.map((l) => [l.n, l] as const))('level %i has one start and one end', (_n, l) => {
    expect(total(l.chunks, 'S')).toBe(1);
    expect(count(l.chunks[0]!, 'S')).toBe(1);
    const last = l.chunks.at(-1)!;
    expect(total(l.chunks, 'E')).toBe(l.boss ? 0 : 1);
    expect(count(last, 'E')).toBe(l.boss ? 0 : 1);
    expect(l.chunks.filter((c) => c.boss)).toEqual(l.boss ? [last] : []);
    expect(last.boss).toBe(l.boss);
    expect(l.chunks.every((c) => c.place === l.place)).toBe(true);
    if (l.n < 9) {
      // Never more than two chunks in a row without a checkpoint.
      let without = 0;
      for (const c of l.chunks) { without = count(c, 'C') + count(c, 'S') ? 0 : without + 1; expect(without, c.id).toBeLessThanOrEqual(2); }
    }
  });
  it('have the right number of flowers', () => {
    expect(total(LEVELS[0]!.chunks, 'F')).toBe(0);
    for (const l of LEVELS.filter((q) => q.rule === 'flowers')) {
      const n = total(l.chunks.filter((c) => !c.boss), 'F');
      expect(n, `level ${l.n}`).toBeGreaterThanOrEqual(20);
      expect(n, `level ${l.n}`).toBeLessThanOrEqual(30);
    }
  });
  it('have the right enemies, and more of them from level to level', () => {
    expect(total(LEVELS[0]!.chunks, 'B') + total(LEVELS[0]!.chunks, 'V')).toBe(0);
    for (const n of [2, 3, 4]) expect(total(LEVELS[n - 1]!.chunks, 'V')).toBe(0);
    const foes = (n: number) => total(LEVELS[n - 1]!.chunks, 'B') + total(LEVELS[n - 1]!.chunks, 'V');
    expect(foes(3)).toBeGreaterThan(foes(2));
    expect(foes(4)).toBeGreaterThan(foes(3));
    expect(foes(6)).toBeGreaterThan(foes(5));
    expect(foes(7)).toBeGreaterThan(foes(6));
    expect(foes(8)).toBeGreaterThan(foes(7));
    expect(total(LEVELS[8]!.chunks, 'B') + total(LEVELS[8]!.chunks, 'V') + total(LEVELS[8]!.chunks, 'b')).toBe(0);
    for (const l of LEVELS.slice(0, 8)) expect(total(l.chunks, '1') + total(l.chunks, '2') + total(l.chunks, '3'), `level ${l.n}`).toBeGreaterThanOrEqual(3);
  });
  it('has one siren scene, with a gate on each side of the bear and no flowers', () => {
    const c = LEVELS[1]!.chunks[0]!;
    expect(ALL.filter((q) => q.siren)).toEqual([c]);
    expect(count(c, 'F') + count(c, 'B')).toBe(0);
    const gates = parseLevel([c]).doors.map((d) => d.x / TILE), z = find(c, 'Z')[0]![0], s = find(c, 'S')[0]![0], post = find(c, 'C')[0]![0];
    expect(gates).toHaveLength(2);
    expect([s, gates[0], z, gates[1], post]).toEqual([s, gates[0], z, gates[1], post].sort((a, b) => a! - b!));
  });
});

describe('boss rooms', () => {
  it.each(BOSS_ROOMS.map((c) => [c.boss, c] as const))('%s: a checkpoint, a door, and a wide floor', (boss, c) => {
    const g = find(c, 'G'), k = find(c, 'K'), post = find(c, 'C');
    expect(post).toHaveLength(1);
    expect(post[0]![0]).toBeLessThan(g[0]![0]);
    expect(new Set(g.map((q) => q[0])).size).toBe(1);
    expect(g.at(-1)![1]).toBe(9);
    expect(k).toHaveLength(1);
    expect(k[0]![0]).toBeGreaterThan(c.rows[0]!.length * 0.7);
    expect(find(c, 'F').every((f) => f[0] > g[0]![0])).toBe(true);
    expect(count(c, 'F')).toBe(boss === 'king' ? 6 : 4);
    expect(c.rows[10]).toMatch(/^#+$/);
    expect(c.rows[9]).not.toContain('#');
  });
  it('are all four', () => expect(BOSS_ROOMS.map((c) => c.boss)).toEqual(['bear', 'bat', 'moon', 'king']));
});

describe('endless mode', () => {
  it('has enough pieces, and each one has something to fight', () => {
    const n = (place: string) => ENDLESS_PIECES.filter((c) => c.place === place).length;
    expect(n('forest')).toBeGreaterThanOrEqual(5);
    expect(n('cave')).toBeGreaterThanOrEqual(5);
    expect(n('moon')).toBeGreaterThanOrEqual(4);
    for (const c of ENDLESS_PIECES) {
      expect(count(c, 'B') + count(c, 'V'), c.id).toBeGreaterThanOrEqual(2);
      for (const ch of 'SECZgGK') expect(count(c, ch), `${c.id} ${ch}`).toBe(0);
      expect(c.talks, c.id).toBeUndefined();
    }
    expect(count(ENDLESS_START, 'S')).toBe(1);
  });
  it('makes laps that fit together', () => {
    for (let seed = 0; seed < 20; seed++) {
      const lap = buildLap(ENDLESS_PIECES, BOSS_ROOMS, ENDLESS_START, seeded(seed), seed % 3);
      expect(lap.chunks.flatMap(checkChunk)).toEqual([]);
      expect(parseLevel(lap.chunks).entities.filter((e) => e.kind === 'start')).toHaveLength(1);
    }
  });
});
