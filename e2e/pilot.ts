/**
 * The flying part of the test robot. It looks about one second ahead: it tries many ways to hold the stick and the
 * Up button, guesses what the bears, the bear-bats, the boss, and the logs do in that time, and takes the best way.
 * It only reads the state of the game. The numbers come from src/core/tuning.ts.
 */
import { TUNING } from '../src/core/tuning';

export interface P { x: number; y: number }
export interface Move { x: number; y: number; up: boolean }
interface Foe extends P { kind: string; vx: number; vy: number; state: string; left: number; stuck: boolean; helper: boolean; chunk: number }
interface BossView extends P { kind: string; vx: number; vy: number; left: number; grounded: boolean; lives: number; state: string; attack: string | null; safe: boolean; stuck: boolean }
interface ShotView extends P { kind: string; vx: number; vy: number; g: number; r: number }
export interface View {
  now: number; canFly: boolean; fighting: boolean; warn: number; speed: number;
  bee: P & { vx: number; vy: number; grounded: boolean; facing: number; safeLeft: number; hurt: number; honey: number };
  enemies: Foe[]; boss: BossView | null; shots: ShotView[]; spikes: P[];
  arena: { x0: number; x1: number; top: number; floor: number } | null;
  doors: { x: number; open: boolean; top: number; rows: number }[];
  platforms: { x: number; y: number; w: number; vx: number; vy: number }[];
  crates: P[]; flowers: P[];
}
type World = 'moon' | 'other';

const T = 64, DT = 1 / 30, G = 1150, MOON = 0.55, HALF = 20;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** The walls and floors near the bee. */
export class Rock {
  private shut = new Set<number>();
  private boxes: P[];
  constructor(private grid: string[], s: View) {
    for (const d of s.doors) if (!d.open) for (let k = 0; k < d.rows; k++) this.shut.add(Math.floor(d.x / T) * 16 + d.top + k);
    this.boxes = s.crates.map((c) => ({ x: c.x, y: c.y }));
  }
  solid(x: number, y: number): boolean {
    const c = Math.floor(x / T), r = Math.floor(y / T);
    if (c < 0 || c >= this.grid[0]!.length) return true;
    if (r < 0) return false;
    if (r > 11) return true;
    if (this.grid[r]![c] === '#') return true;
    // A door is 6 pixels narrower than its square on each side, and a box can stand between two squares.
    if (this.shut.has(c * 16 + r) && x - c * T > 7 && x - c * T < T - 7) return true;
    return this.boxes.some((q) => Math.abs(x - q.x) < 27 && Math.abs(y - q.y) < 27);
  }
  thin(x: number, y: number): boolean { return this.grid[Math.floor(y / T)]?.[Math.floor(x / T)] === '='; }
  box(x: number, y: number, h = HALF - 1): boolean {
    return this.solid(x - h, y - h) || this.solid(x + h, y - h) || this.solid(x - h, y + h) || this.solid(x + h, y + h);
  }
  /** True if nothing solid is between two points. */
  sees(p: P, q: P): boolean {
    const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 12);
    for (let k = 1; k < n; k++) if (this.solid(p.x + ((q.x - p.x) * k) / n, p.y + ((q.y - p.y) * k) / n)) return false;
    return true;
  }
}

interface Body { x: number; y: number; vx: number; vy: number; grounded: boolean }
interface Ghost { kind: string; x: number; y: number; vx: number; vy: number; state: string; left: number; attack: string | null; air: boolean }

function stepBee(b: Body, m: Move, rock: Rock, s: View, g: number, hurt: number): void {
  if (hurt <= 0) {
    const want = m.x * TUNING.bee.walkSpeed * (b.grounded ? 1 : 1.18), rate = (want === 0 ? TUNING.bee.drag : TUNING.bee.accel) * DT;
    b.vx += clamp(want - b.vx, -rate, rate);
  }
  if (m.up) b.vy = Math.max(-TUNING.bee.maxRise, b.vy - TUNING.bee.riseAccel * DT);
  else { b.vy += g * DT; const max = m.y > 0.5 ? 460 : 120; if (b.vy > max) b.vy = Math.max(max, b.vy - 2600 * DT); }
  const nx = b.x + b.vx * DT;
  if (rock.box(nx, b.y)) b.vx = 0; else b.x = nx;
  const ny = b.y + b.vy * DT;
  b.grounded = false;
  if (ny < 38) { b.y = 38; b.vy = 0; return; }
  if (rock.box(b.x, ny)) { if (b.vy > 0) b.grounded = true; b.vy = 0; return; }
  // The bee drops through a flower only if the stick points straight down.
  if (b.vy > 0 && !(m.y > 0.75 && m.x === 0)) {
    const foot = b.y + HALF, to = ny + HALF, top = Math.floor(to / T) * T;
    const on = (foot <= top + 1 && (rock.thin(b.x - 19, to) || rock.thin(b.x + 19, to)))
      || s.platforms.some((p) => b.x > p.x - 18 && b.x < p.x + p.w + 18 && foot <= p.y + 4 && to >= p.y)
      || s.flowers.some((f) => Math.abs(f.x - b.x) < 44 && foot <= f.y - 9 && to >= f.y - 10);
    if (on) { b.grounded = true; b.vy = 0; return; }
  }
  b.y = ny;
}

/** One step of an enemy. Returns the damage that it does to the bee now. */
function stepFoe(q: Ghost, b: Body, rock: Rock, s: View, world: World): number {
  const dx = b.x - q.x, dy = b.y - q.y, g = G * (world === 'moon' ? MOON : 1);
  q.left -= DT * 1000;
  if (q.kind === 'bear') {
    if (q.state === 'crouch') {
      if (q.left <= 0) { q.state = 'hop'; q.air = true; q.vy = world === 'moon' ? -830 : -300; q.vx = world === 'moon' ? clamp(dx * 1.1, -260, 260) : (dx > 0 ? 150 : -150); }
      return 0;
    }
    if (q.state === 'hop') {
      q.vy = Math.min(900, q.vy + g * DT);
      if (!rock.solid(q.x + Math.sign(q.vx) * 38 + q.vx * DT, q.y) && !rock.solid(q.x + Math.sign(q.vx) * 38 + q.vx * DT, q.y + 40)) q.x += q.vx * DT;
      const ny = q.y + q.vy * DT;
      if (q.vy < 0 && (rock.solid(q.x - 34, ny - 46) || rock.solid(q.x + 34, ny - 46))) q.vy = 0;
      else if (q.vy > 0 && (rock.solid(q.x - 34, ny + 46) || rock.solid(q.x + 34, ny + 46) || (rock.thin(q.x, ny + 46) && !rock.thin(q.x, q.y + 46)))) { q.state = 'rest'; q.left = 750; }
      else q.y = ny;
      return Math.abs(b.x - q.x) < 72 && Math.abs(b.y - q.y - 8) < 80 ? 1 : 0;
    }
    if (q.state === 'rest') { if (q.left <= 0) q.state = 'idle'; return 0; }
    if (Math.abs(dx) < 135 * (world === 'moon' ? 1.6 : 1) && -dy < (world === 'moon' ? 700 : 150) && -dy > -120) { q.state = 'crouch'; q.left = 500 * s.warn; }
    return 0;
  }
  if (q.kind === 'bat' || q.kind === 'baby') {
    const d = Math.hypot(dx, dy) || 1, v = (q.kind === 'bat' ? 119 : 105) * s.speed;
    if (q.state !== 'screech' && d < 420) { q.vx += clamp((dx / d) * v - q.vx, -420 * DT, 420 * DT); q.vy += clamp((dy / d) * v - q.vy, -420 * DT, 420 * DT); }
    q.x += q.vx * DT; q.y += q.vy * DT;
    return q.kind === 'bat' ? (Math.abs(b.x - q.x) < 52 && Math.abs(b.y - q.y) < 46 ? 1 : 0) : Math.abs(b.x - q.x) < 40 && Math.abs(b.y - q.y) < 38 ? 0.5 : 0;
  }
  return 0;
}

function stepBoss(q: Ghost, b: Body, s: View, world: World): number {
  const a = s.arena!, dx = b.x - q.x, floor = a.floor - 90, g = G * (world === 'moon' ? MOON : 1);
  let hit = 0;
  q.left -= DT * 1000;
  if (q.state === 'warn') {
    if (q.left <= 0) {
      q.state = 'attack'; q.air = false; q.left = 3200;
      const jump = (v: number, k: number, m: number) => { q.vy = -v; q.vx = clamp(dx * k, -m, m); q.air = true; };
      if (q.attack === 'stomp') jump(640, 0.9, 330);
      else if (q.attack === 'leap') jump(810, 0.75, 300);
      else if (q.attack === 'quake') jump(980, 0.65, 320);
      else if (q.attack === 'charge') { q.vx = Math.sign(dx || 1) * 430 * s.speed; q.left = 1700; }
      else q.vx = 0;
    }
  } else if (q.state === 'attack') {
    if (q.left <= 0) { q.state = 'rest'; q.left = 900; q.vx = 0; }
  } else if (q.state === 'idle') q.vx = Math.abs(dx) > 90 ? Math.sign(dx) * 70 * s.speed : 0;
  else q.vx = 0;
  if (q.y < floor || q.vy < 0) q.vy = Math.min(1100, q.vy + g * DT);
  q.x = clamp(q.x + q.vx * DT, a.x0 + 70, a.x1 - 70);
  q.y += q.vy * DT;
  if (q.y >= floor) {
    q.y = floor; q.vy = 0;
    if (q.air) {
      q.air = false;
      if (b.y > a.floor - 60 && q.attack === 'quake') hit = 0.5;
      if (b.y > a.floor - 60 && q.attack !== 'quake' && Math.abs(b.x - q.x) < 150) hit = 1;
      q.state = 'rest'; q.left = 900; q.vx = 0;
    }
  }
  if (Math.abs(b.x - q.x) < 82 && Math.abs(b.y - q.y - 6) < 104) hit = 1;
  return hit;
}

const ghost = (q: Foe): Ghost => ({ kind: q.kind, x: q.x, y: q.y, vx: q.vx, vy: q.vy, state: q.stuck ? 'stuck' : q.state, left: q.left, attack: null, air: q.state === 'hop' });
const bossGhost = (q: BossView): Ghost => ({ kind: q.kind, x: q.x, y: q.y, vx: q.vx, vy: q.vy, state: q.stuck ? 'stuck' : q.state, left: q.left, attack: q.attack, air: q.state === 'attack' && !q.grounded });

/** Where a bear that is in the air comes down. */
export function landing(q: Foe, rock: Rock, s: View, world: World): P {
  const g = ghost(q), far: Body = { x: q.x + q.vx * 9, y: -5000, vx: 0, vy: 0, grounded: false };
  for (let k = 0; k < 130 && g.state === 'hop'; k++) stepFoe(g, far, rock, s, world);
  return { x: g.x, y: g.y };
}

/** True if a sting that the bee shoots now hits the boss. */
export function shotHits(s: View, world: World): boolean {
  const b = s.bee, q = s.boss!, dir = b.facing;
  if (q.safe) return false;
  let best: P | null = null, bd = 760;
  for (const k of [...s.enemies, q]) { const d = Math.hypot(k.x - b.x, k.y - b.y); if ((k.x - b.x) * dir > 0 && d < bd) { bd = d; best = k; } }
  if (!best) return false;
  const max = Math.PI / 6, a = clamp(Math.atan2(best.y - b.y, (best.x - b.x) * dir), -max, max);
  const p = { x: b.x + dir * 26, y: b.y + 4 }, g = bossGhost(q);
  const still: Body = { x: b.x, y: b.y, vx: 0, vy: 0, grounded: false };
  for (let t = 0; t < 1.45; t += DT) {
    p.x += Math.cos(a) * dir * 620 * DT; p.y += Math.sin(a) * 620 * DT;
    stepBoss(g, still, s, world);
    if (Math.abs(p.x - g.x) < 74 && Math.abs(p.y - g.y) < 92) return true;
    if (p.x < s.arena!.x0 || p.x > s.arena!.x1 || p.y > s.arena!.floor || p.y < 0) return false;
  }
  return false;
}

const TRY: Move[] = [-1, 0, 1].flatMap((x) => [{ x, y: 0, up: true }, { x, y: 0, up: false }, { x, y: 1, up: false }]);
let before: Move = TRY[4]!;

/** The best way to hold the controls now, to get to `goal` without a hit. */
export function steer(s: View, rock: Rock, goal: P, world: World, o: { near?: number; off?: boolean } = {}): Move & { risk: number } {
  const b = s.bee, g = G * (world === 'moon' ? MOON : 1), N = s.boss && s.fighting ? 54 : 38;
  const foes = s.enemies.filter((q) => Math.abs(q.x - b.x) < 700);
  const spikes = s.spikes.filter((k) => Math.abs(k.x - b.x) < 460);
  const shots = s.shots.filter((k) => k.kind === 'log' || k.kind === 'blob');
  let best = { ...TRY[4]!, risk: 0 }, bc = 1e12;
  // A jump of a boss takes more than a second, so in a fight the robot looks farther ahead.
  for (const first of TRY) for (const then of TRY) {
    const body: Body = { x: b.x, y: b.y, vx: b.vx, vy: b.vy, grounded: b.grounded };
    const gs = foes.map(ghost), boss = s.boss && s.fighting ? bossGhost(s.boss) : null;
    const flying = shots.map((k) => ({ ...k }));
    let cost = 0, risk = 0, close = 1e9, safe = b.safeLeft, hurt = b.hurt;
    if (first.up !== before.up) cost += 2;
    if (first.x !== before.x) cost += 1;
    for (let k = 0; k < N; k++) {
      stepBee(body, k < 1 ? before : k < 5 ? first : then, rock, s, g, hurt);
      hurt -= DT * 1000; safe -= DT * 1000;
      let hit = 0;
      for (const q of gs) {
        if (q.state === 'gone') continue;
        const h = stepFoe(q, body, rock, s, world);
        // The robot stings each enemy that comes near enough, so that enemy is no danger any more.
        if (k > 3 && canSting(q, { bee: { ...body, facing: q.x >= body.x ? 1 : -1 } } as unknown as View) === 2) { q.state = 'gone'; cost -= 130 * (1 - k / N); continue; }
        hit = Math.max(hit, h);
      }
      if (boss) hit = Math.max(hit, stepBoss(boss, body, s, world));
      for (const p of flying) {
        p.vy += p.g * DT; p.x += p.vx * DT; p.y += p.vy * DT;
        const r = p.r * 0.8 + 24;
        if (Math.abs(p.x - body.x) < r && Math.abs(p.y - body.y) < r) hit = Math.max(hit, p.kind === 'log' ? 1 : 0.15);
      }
      for (const p of spikes) if (Math.abs(p.x - body.x) < 46 && Math.abs(p.y + 16 - body.y) < 38) hit = 1;
      if (hit && safe <= 0) { risk += hit * (1 - (0.5 * k) / N); safe = 500; }
      if (o.off && body.grounded) cost += 6;
      const d = Math.hypot(goal.x - body.x, goal.y - body.y);
      close = Math.min(close, d);
      cost += (close * 0.92 + d * 0.08) / N;
      if (cost + risk * 900 - 300 > bc) break;
    }
    // The second way is held for a long time and can go past the goal, so the nearest point counts and not the end.
    cost += close * 0.6 + risk * 900;
    if (cost < bc) { bc = cost; best = { ...first, risk }; }
  }
  // Close to the goal a thumb moves the stick only a little.
  const dx = goal.x - b.x;
  before = { x: best.x, y: best.y, up: best.up };
  if (best.risk === 0 && best.x !== 0 && Math.sign(dx) === best.x && Math.abs(dx) < (o.near ?? 40)) best.x = clamp(dx / 40, -1, 1);
  return best;
}

/** A place beside an enemy from which the sting reaches it. */
export function beside(q: Foe, s: View, rock: Rock, world: World): P {
  const at = q.kind === 'bear' && q.state === 'hop' ? landing(q, rock, s, world) : q;
  const bear = q.kind === 'bear', b = s.bee;
  const spots: [number, number][] = bear ? [[92, 0], [92, -45], [80, -62], [40, -68]] : [[84, 0], [84, -25], [84, 25], [60, -50]];
  let best: P = { x: at.x, y: at.y - 70 }, bd = 1e9;
  for (const [i, [ox, oy]] of spots.entries()) for (const side of [-1, 1]) {
    const p = { x: at.x + side * ox, y: at.y + oy };
    if (p.y < 40 || rock.box(p.x, p.y) || !rock.sees(p, at)) continue;
    const d = Math.hypot(p.x - b.x, p.y - b.y) + i * 25;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
/** 0: too far. 1: turn first. 2: sting now. */
export function canSting(q: P & { kind: string }, s: View): 0 | 1 | 2 {
  const b = s.bee, dx = q.x - b.x, dir = dx >= 0 ? 1 : -1, bear = q.kind === 'bear';
  const w = bear ? 37 : q.kind === 'bat' ? 33 : 18, h = bear ? 46 : q.kind === 'bat' ? 27 : 15;
  if (Math.abs(dx) > 84 + w - 8 || Math.abs(q.y - b.y - 4) > 32 + h - 8) return 0;
  return b.facing === dir || Math.abs(dx) < w ? 2 : 1;
}
