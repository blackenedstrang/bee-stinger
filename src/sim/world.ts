/** The rules of a level. `step` moves the world on by a short time. The view and the tests read the public fields. */
import { PLAN } from './bossplan';
import { HOME_LEVEL } from '../core/save';
import { buildCourse, GATE, type Course } from './course';
import { Items } from './items';
import { canFly, type LevelDef } from './levels';
import { clamp, seeded, turn, wrap, yawTo } from './math';
import { Sculpt } from './sculpt';
import { MODES, T, type Mode } from './tuning';
import { buildLand, Wild } from './wild';
import type { Bee, Boss, Box, Flower, Foe, FoeKind, FoeState, Input, News, Shot, Slice, Vec, WorldView } from './types';

const NONE: never[] = [];
export const NO_INPUT: Input = { x: 0, z: 0, lookX: 0, lookY: 0, up: false, sting: false, honey: false, grab: false };
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** A thief of this kind sees the bee from here. */
const near0 = (f: Foe, dist: number) => dist < (f.kind === 'bear' ? T.bear.sight : f.kind === 'bat' ? T.bat.sight : T.baby.sight);
/** What a friend explains at the start of a zone. Each hint comes only in the first level that has such a zone; later the friends tell jokes. */
const HINT: Partial<Record<string, { level: number; line: string }>> = {
  flowers: { level: 1, line: 'flowers' }, bears: { level: 1, line: 'sculpt' }, rings: { level: 1, line: 'ring' }, boxes: { level: 1, line: 'grab' },
  bats: { level: 2, line: 'bats' }, pits: { level: 2, line: 'no_fly' }, lever: { level: 2, line: 'lever' }, bounce: { level: 2, line: 'bounce' }, siren: { level: 3, line: 'dark' },
};
/** How to work with honey: level and number of the zone where a friend says it. Each time the shape helps right there. */
const SHAPE_HINT: Record<string, string> = { '1:6': 'honey', '2:5': 'shape_wall', '3:4': 'shape_bear', '4:1': 'shape_step' };
/** What the friends say on the way out of the beehive, zone by zone. */
const HOME_HINT = ['move', 'up', 'sting', 'joke3', 'joke14', 'hive_exit'];
/** Number of jokes in lines.ts: joke1, joke2, and so on. */
export const JOKES = 14;

export class World implements WorldView {
  readonly theme; readonly n; readonly seed; readonly fly;
  time = 0;
  bee: Bee;
  foes: Foe[] = []; boss: Boss | null = null; shots: Shot[] = [];
  news: News[] = [];
  /** wait: before the arena. fight. over: the boss is down. done: the level is won. */
  phase: 'way' | 'fight' | 'over' | 'done' = 'way';
  score = 0;
  /** For the counts of the player: bears and bats that the bee beat, and if the boss is beaten. */
  beaten = 0;
  bossBeaten = false;
  flowersTaken = 0;
  deaths = 0;
  private c: Course;
  private rng: () => number;
  private id = 1;
  private spawn: Vec & { yaw: number };
  private safeSpot: Vec;
  private stingAt = -9; private honeyAt = -9; private stuckBossAt = -99; private nextAttack = 0; private overAt = 0; private jumpAt = -9; private groundAt = -9;
  private was = { sting: false, honey: false, grab: false, up: false };
  private zoneFlowers = new Map<number, number>();
  private wave = new Map<number, number>();
  private bossGoal: Vec = { x: 0, y: 0, z: 0 };
  private mode;
  private stuff: Items; private wild: Wild | null;
  private sculpt = new Sculpt(this);
  private lowTold = -99; private heldOnce = false; private tiredTold = false;

  constructor(readonly def: LevelDef, mode: Mode = 'normal', honey = 20, hearts: number = T.bee.hearts) {
    this.theme = def.theme; this.n = def.n; this.seed = def.seed; this.fly = canFly(def.theme);
    this.mode = { ...MODES[mode], speed: MODES[mode].speed * def.speed };
    this.c = def.wild ? buildLand(def, mode) : buildCourse(def, mode);
    this.stuff = new Items(this, this.c);
    this.rng = seeded(def.seed + 5);
    // In the open world the bee can also come in through the gate at the far end.
    const end = def.wild?.from === 'end' ? this.c.gates![0]! : null, z = end ? end.z + 11 : def.wild ? -17 : -3, x = end ? end.x : this.c.slice(z).cx;
    this.spawn = { x, y: this.c.ground(x, z), z, yaw: end ? Math.PI : 0 };
    this.safeSpot = { ...this.spawn };
    this.bee = { ...this.spawn, pitch: 0, vx: 0, vy: 0, vz: 0, grounded: true, flying: false, hearts, honey: this.def.dry ? 0 : clamp(honey, 20, 100), safe: 1, blind: 0, fast: 0, stung: 9, held: null };
    for (const f of this.c.foes) this.addFoe(f.kind, f, f.zone, f.asleep ? 'sleep' : 'walk');
    this.wild = def.wild ? new Wild(this, this.c, def.wild) : null;
  }
  get zones() { return this.c.zones; } get flowers() { return this.c.flowers; } get boxes() { return this.c.boxes; } get switches() { return this.c.switches; }
  get doors() { return this.c.doors; } get bouncers() { return this.c.bouncers; } get rings() { return this.c.rings; } get pads() { return this.c.pads; }
  get posts() { return this.c.posts; } get solids() { return this.c.solids; } get friends() { return this.c.friends; } get endZ() { return this.c.endZ; } get arena() { return this.c.arena; }
  get items() { return this.stuff.items; } get chest() { return this.stuff.chest; } get gear() { return this.stuff.gear; } get helpers() { return this.stuff.helpers; } get drops() { return this.stuff.drops; }
  get shapes() { return this.sculpt.shapes; } get ghost() { return this.sculpt.ghost; }
  get animals() { return this.wild?.animals ?? NONE; } get gates() { return this.wild?.gates ?? NONE; }
  slice(z: number): Slice { return this.c.slice(z); }
  ground(x: number, z: number): number { return this.c.ground(x, z); }
  /** The zone where the bee is. */
  get zone(): number { const i = this.c.zones.findIndex((q) => this.bee.z > q.z1); return i < 0 ? this.c.zones.length - 1 : i; }
  /** Things to count for the display: what opens the next door. */
  goal(): { icon: 'flower' | 'bear' | 'switch' | 'friend'; now: number; need: number } | null {
    if (this.wild) return this.wild.friends();
    const d = this.c.doors.find((k) => !k.want && k.z < this.bee.z);
    if (!d || d.need === 'boss' || d.zone !== this.zone) return null;
    if (d.need === 'flowers') return { icon: 'flower', now: Math.min(d.count, this.zoneFlowers.get(d.zone) ?? 0), need: d.count };
    if (d.need === 'foes') return { icon: 'bear', now: this.wave.get(d.zone) ?? 0, need: this.waveSize() };
    return { icon: 'switch', now: 0, need: 1 };
  }
  private waveSize(): number { return 4 + this.mode.extra * 2; }
  sfx(name: string, at?: Vec): void { this.news.push(at ? { type: 'sfx', name, at: { x: at.x, y: at.y, z: at.z } } : { type: 'sfx', name }); }
  burst(look: 'spark' | 'dust' | 'blood' | 'honey' | 'goo' | 'leaf' | 'star', at: Vec, up = 0): void { this.news.push({ type: 'burst', look, at: { x: at.x, y: at.y + up, z: at.z } }); }
  private lookTold = false;
  private talk(i: number): string {
    if (this.def.wild) return i ? `joke${((this.def.wild.land * 4 + i) % JOKES) + 1}` : this.def.wild.land ? `world_${this.theme}` : 'wild';
    const kind = this.c.zones[i]!.kind, first = this.c.zones.findIndex((q) => q.kind === kind) === i, hint = HINT[kind];
    if (this.def.n === HOME_LEVEL) return HOME_HINT[i] ?? '';
    if (i === 0) return `world_${this.theme}`;
    if (kind === 'arena') return `boss_${this.def.boss}`;
    if (hint?.level === this.def.n && first) return hint.line;
    const shape = SHAPE_HINT[`${this.def.n}:${i}`];
    if (shape) return shape;
    return `joke${((this.def.n * 5 + i) % JOKES) + 1}`;
  }
  /** Where each thief of the open world lives. */
  private camps = new Map<number, { x: number; z: number }>();
  say(line: string): void { this.news.push({ type: 'say', line }); }
  addFoe(kind: FoeKind, at: Vec, zone: number, state: FoeState = 'walk', helper = false): Foe {
    const f: Foe = { id: this.id++, kind, state, x: at.x, y: at.y, z: at.z, yaw: Math.PI, t: this.rng() * 1.5, siren: false, vy: 0, zone, helper, sore: 0, mad: 0 };
    this.foes.push(f);
    if (this.def.wild) this.camps.set(f.id, { x: at.x, z: at.z });
    return f;
  }

  step(dt: number, input: Input): void {
    if (this.phase === 'done') return;
    // The game does not stop while the player chooses a shape. It only gets slow.
    if (input.wheel) dt *= T.sculpt.slow;
    this.time += dt;
    const press = { sting: input.sting && !this.was.sting, honey: input.honey && !this.was.honey, grab: input.grab && !this.was.grab, up: input.up && !this.was.up };
    this.was = { sting: input.sting, honey: input.honey, grab: input.grab, up: input.up };
    this.moveBee(dt, input, press.up);
    if (press.grab) this.grab();
    if (input.sting && this.time - this.stingAt > T.sting.pause) this.sting(press.sting);
    if (press.honey) this.throwHoney();
    if (input.place && this.time - this.placedAt > 0.1) { this.placedAt = this.time; this.sculpt.put(input.place); }
    this.touchThings(dt);
    this.stuff.step(dt);
    this.wild?.step(dt);
    this.sculpt.step(dt, input.wheel);
    this.moveBoxes(dt);
    this.runDoors(dt);
    for (const f of [...this.foes]) this.moveFoe(f, dt);
    this.foes = this.foes.filter((f) => !(f.state === 'down' && f.t > 1.6));
    this.runFight(dt);
    this.moveShots(dt);
  }

  /** One long picture is cut into short steps with the same input. They must not place a shape two times. */
  private placedAt = -9;

  // ---------- the bee ----------
  /** The place that carries a thing at (x, z), if its feet are at y or above. */
  support(x: number, y: number, z: number): number {
    let g = this.c.ground(x, z);
    for (const p of this.c.pads) if (Math.abs(x - p.x) < p.w / 2 + 0.3 && Math.abs(z - p.z) < p.d / 2 + 0.3 && y > p.y - 0.7) g = Math.max(g, p.y);
    return this.sculpt.support(x, y, z, g);
  }
  private moveBee(dt: number, i: Input, pressUp: boolean): void {
    const b = this.bee, B = T.bee;
    b.yaw = wrap(b.yaw + i.lookX); b.pitch = clamp(b.pitch + i.lookY, -1.25, 1.25);
    b.safe = Math.max(0, b.safe - dt); b.blind = Math.max(0, b.blind - dt); b.fast = Math.max(0, b.fast - dt); b.stung += dt;
    const len = Math.max(1, Math.hypot(i.x, i.z)), fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
    const top = b.fast > 0 ? B.fast : this.fly ? B.fly : B.walk, sx = (i.x / len) * top * 0.8, sz = (i.z / len) * top;
    // A small look up or down does not change the height, so the bee can fly level without care.
    const lift = this.fly ? Math.sign(b.pitch) * Math.max(0, Math.abs(b.pitch) - 0.14) : 0, cos = Math.cos(lift);
    const wx = fx * sz * cos + Math.cos(b.yaw) * sx, wz = fz * sz * cos - Math.sin(b.yaw) * sx, k = Math.min(1, dt * B.grip);
    b.vx += (wx - b.vx) * k; b.vz += (wz - b.vz) * k;
    for (const p of this.c.pads) if (p.period) { const was = p.x; p.x = p.x0 + Math.sin((this.time / p.period) * Math.PI * 2 + p.phase) * p.dx; if (b.grounded && Math.abs(b.y - p.y) < 0.1 && Math.abs(b.x - was) < p.w / 2 && Math.abs(b.z - p.z) < p.d / 2) b.x += p.x - was; }
    if (pressUp) this.jumpAt = this.time;
    if (b.grounded) this.groundAt = this.time;
    if (this.stuff.gear.bubble > 0) {
      // A bubble carries the bee up slowly. To come down again, the player looks down.
      const want = b.pitch < -0.4 ? -T.item.rise : i.up ? T.item.rise * 1.8 : T.item.rise;
      b.vy += (want - b.vy) * Math.min(1, dt * 4);
    } else if (this.fly) {
      const want = Math.sin(lift) * sz + (i.up ? B.up : 0);
      b.vy += (want - b.vy) * Math.min(1, dt * (b.vy > B.up + 1 ? 1.6 : B.grip));
    } else {
      if (this.time - this.jumpAt < 0.14 && this.time - this.groundAt < 0.13) { b.vy = B.jump; this.jumpAt = this.groundAt = -9; b.grounded = false; this.sfx('jump'); }
      b.vy -= B.gravity * dt;
      if (i.up && b.vy < -B.floatFall) b.vy = -B.floatFall;
    }
    const oldZ = b.z, oldY = b.y;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    // Doors, trees, and the sides of the course.
    for (const d of this.c.doors) if (d.open < 0.75) { if (oldZ > d.z && b.z < d.z + 0.9) b.z = Math.max(b.z, Math.min(oldZ, d.z + 0.9)); else if (oldZ <= d.z && b.z > d.z - 0.9) b.z = Math.min(b.z, Math.max(oldZ, d.z - 0.9)); }
    if (this.phase === 'fight') b.z = clamp(b.z, this.c.arena.z1 + 1.5, this.c.arena.z0 - 1.5);
    b.z = clamp(b.z, this.c.endZ + 2, 4);
    for (const s of this.c.solids) if (b.y < s.y + s.h) { const d = flat(b, s), r = s.r + B.radius; if (d < r && d > 0.001) { b.x = s.x + ((b.x - s.x) / d) * r; b.z = s.z + ((b.z - s.z) / d) * r; } }
    const s = this.c.slice(b.z);
    b.x = clamp(b.x, s.cx - s.half + B.radius, s.cx + s.half - B.radius);
    const roof = Math.min(s.ceil - 1.6, s.floor + (this.wild ? T.wild.sky : this.fly ? B.ceiling : 99));
    if (b.y > roof) { b.y = roof; b.vy = Math.min(0, b.vy); }
    const g = this.support(b.x, oldY, b.z);
    b.grounded = b.y <= g + 0.02;
    if (b.grounded) { if (b.vy < -8) this.sfx('stomp'); b.y = g; b.vy = Math.max(0, b.vy); }
    b.flying = this.fly && !b.grounded;
    if (b.grounded && !s.pit) this.safeSpot = { x: b.x, y: b.y, z: b.z };
    if (s.pit && b.y < s.floor - 4) {
      this.hurt(0.5, null);
      if (b.hearts > 0) { Object.assign(b, this.safeSpot, { vx: 0, vy: 0, vz: 0, grounded: true }); this.news.push({ type: 'back' }); }
    }
  }
  /** `from` pushes the bee away. */
  hurt(damage: number, from: Vec | null, steals = false): boolean {
    const b = this.bee;
    if (b.safe > 0 || b.hearts <= 0 || this.phase === 'over' || this.phase === 'done') return false;
    if (this.stuff.guard()) { if (from) { const d = Math.max(0.5, flat(b, from)); b.vx = ((b.x - from.x) / d) * 6; b.vz = ((b.z - from.z) / d) * 6; } return false; }
    b.hearts = Math.max(0, b.hearts - damage); b.safe = T.bee.safe;
    if (steals) b.honey = Math.max(0, b.honey - T.honey.stomp);
    if (from) { const d = Math.max(0.5, flat(b, from)); b.vx = ((b.x - from.x) / d) * 11; b.vz = ((b.z - from.z) / d) * 11; }
    this.news.push({ type: 'hurt' }, { type: 'shake', power: 0.5 }); this.sfx('hurt');
    if (b.hearts <= 0) this.lose();
    return true;
  }
  private lose(): void {
    const b = this.bee;
    this.deaths++;
    if (!this.def.dry) b.honey = Math.max(20, Math.floor(b.honey * (1 - T.honey.lose)));
    this.drop();
    Object.assign(b, { x: this.spawn.x, y: this.spawn.y, z: this.spawn.z, yaw: this.spawn.yaw, pitch: 0, vx: 0, vy: 0, vz: 0, hearts: T.bee.hearts, safe: 2.5, blind: 0, fast: 0 });
    this.safeSpot = { ...this.spawn };
    this.shots = [];
    this.stuff.lost(this.spawn.z); this.sculpt.clear();
    this.news.push({ type: 'back' }); this.sfx('lose'); this.say('lose1');
    if (this.phase === 'fight') {
      // The boss keeps the lives that it lost, so a second try is easier.
      const boss = this.boss!, m = this.c.arena.mid;
      this.foes = this.foes.filter((f) => !f.helper);
      Object.assign(boss, { x: m.x, y: m.y + (boss.flies ? 5 : 0), z: m.z, state: 'intro', t: 0, vy: 0, safe: 0 });
      this.phase = 'way'; this.c.arena.door.want = true; this.c.arena.door.open = 1;
    }
  }

  // ---------- sting, honey, boxes ----------
  private targets(): { at: Vec; r: number; foe: Foe | null }[] {
    const list: { at: Vec; r: number; foe: Foe | null }[] = [];
    for (const f of this.foes) if (f.state !== 'down') list.push({ at: { x: f.x, y: f.y + (f.kind === 'bear' ? 1.3 : f.kind === 'bat' ? 0.8 : 0.4), z: f.z }, r: f.kind === 'baby' ? 0.6 : 1.1, foe: f });
    if (this.boss && this.phase === 'fight' && this.boss.state !== 'down') list.push({ at: { x: this.boss.x, y: this.boss.y + PLAN[this.boss.kind].size, z: this.boss.z }, r: PLAN[this.boss.kind].size, foe: null });
    return list;
  }
  /** The nearest target in the direction of the view. A near target needs less aim than a far one. */
  aim(): { at: Vec; r: number; foe: Foe | null; dist: number } | null {
    const b = this.bee, ey = b.y + T.eye, cp = Math.cos(b.pitch), dx = -Math.sin(b.yaw) * cp, dy = Math.sin(b.pitch), dz = -Math.cos(b.yaw) * cp;
    let best = null, value = 1e9;
    for (const t of this.targets()) {
      const x = t.at.x - b.x, y = t.at.y - ey, z = t.at.z - b.z, dist = Math.hypot(x, y, z) || 0.01;
      if (dist > T.sting.far || this.blocked(t.at.z)) continue;
      const angle = Math.max(0, Math.acos(clamp((x * dx + y * dy + z * dz) / dist, -1, 1)) - Math.atan(t.r / dist));
      if (angle > (dist - t.r < T.sting.near ? T.sting.nearCone : T.sting.farCone)) continue;
      const v = dist * (1 + angle * 4);
      if (v < value) { value = v; best = { ...t, dist }; }
    }
    return best;
  }
  /** True if a closed door is between the bee and this z. */
  blocked(z: number): boolean { return this.c.doors.some((d) => d.open < 0.4 && (d.z - z) * (d.z - this.bee.z) < 0); }
  private sting(pressed: boolean): void {
    const b = this.bee;
    if (b.held) { if (pressed) { this.stingAt = this.time; this.throwBox(); } return; }
    this.stingAt = this.time; b.stung = 0;
    const t = this.aim(), power = this.stuff.gear.power > 0;
    if (t && t.foe && t.dist - t.r < T.sting.near) {
      const d = Math.max(1, flat(b, t.at)), k = clamp((t.dist - t.r) * 5, 0, 16);
      b.vx = ((t.at.x - b.x) / d) * k; b.vz = ((t.at.z - b.z) / d) * k;
      this.sfx('sting'); this.hitFoe(t.foe);
      // The super stinger also reaches everybody who stands near, and it goes on as a shot behind them.
      if (power) { for (const o of this.targets()) if (o.foe && o.foe !== t.foe && Math.hypot(o.at.x - b.x, o.at.y - b.y - T.eye, o.at.z - b.z) - o.r < T.sting.near + 1 && Math.abs(wrap(yawTo(o.at.x - b.x, o.at.z - b.z) - b.yaw)) < 1.3) this.hitFoe(o.foe); this.shoot('sting', T.sting.speed, null, 0, t.foe.id); }
      return;
    }
    if (!power && b.honey < T.sting.cost) { this.sfx('empty'); if (!this.def.dry && this.time - this.lowTold > 8) { this.lowTold = this.time; this.say('low_honey'); } return; }
    if (!power) b.honey -= T.sting.cost;
    this.shoot('sting', T.sting.speed, t ? t.at : null, 0);
    this.sfx('shoot');
  }
  private shoot(kind: 'sting' | 'honey', speed: number, at: Vec | null, up: number, past = -1): void {
    const b = this.bee, cp = Math.cos(b.pitch);
    const from = { x: b.x - Math.sin(b.yaw) * 0.6, y: b.y + T.eye - 0.25, z: b.z - Math.cos(b.yaw) * 0.6 };
    let d = { x: -Math.sin(b.yaw) * cp, y: Math.sin(b.pitch), z: -Math.cos(b.yaw) * cp };
    if (at) { const l = Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z) || 1; d = { x: (at.x - from.x) / l, y: (at.y - from.y) / l, z: (at.z - from.z) / l }; if (kind === 'honey') up = (l / speed) * 6; }
    this.shots.push({ id: this.id++, kind, ...from, vx: d.x * speed, vy: d.y * speed + up, vz: d.z * speed, r: 0.35, t: 0, ...(kind === 'sting' && this.stuff.gear.power > 0 ? { r: 0.8, past: [past] } : {}) });
  }
  private throwHoney(): void {
    if (this.time - this.honeyAt < 0.5) return;
    if (this.bee.honey < T.honey.cost) { this.sfx('empty'); return; }
    this.honeyAt = this.time; this.bee.honey -= T.honey.cost;
    const t = this.aim(), pal = this.wild?.aim();
    this.shoot('honey', T.honey.speed, t && t.dist < 26 ? t.at : pal ?? null, 3);
    this.sfx('blob');
  }
  /** The box that the bee can take now. */
  nearBox(): Box | null {
    const b = this.bee;
    let best: Box | null = null, d = T.box.reach + (this.fly ? 1 : 0);
    for (const k of this.c.boxes) { const n = Math.hypot(k.x - b.x, k.y + 0.4 - b.y - 0.6, k.z - b.z); if (!k.held && n < d && !(k === this.thrown && this.time - this.thrownAt < 0.7)) { d = n; best = k; } }
    return best;
  }
  /** The box that just left the paws. A quick second tap must not catch it again. */
  private thrown: Box | null = null; private thrownAt = -9;
  private grab(): void {
    if (this.bee.held) { this.throwBox(); return; }
    const k = this.nearBox();
    if (!k) return;
    k.held = true; this.bee.held = k; this.sfx('button');
    if (!this.heldOnce) { this.heldOnce = true; this.say(this.c.switches.some((s) => s.kind === 'plate' && Math.abs(s.z - k.z) < 40) ? 'plate' : 'throw'); }
  }
  private drop(): void { if (this.bee.held) { this.bee.held.held = false; this.bee.held = null; } }
  private throwBox(): void {
    const b = this.bee, k = b.held;
    if (!k) return;
    this.drop();
    this.thrown = k; this.thrownAt = this.time;
    const t = this.aim(), v = T.box.throwSpeed;
    // Without an enemy in view the box lands softly in front of the bee, or on a plate near that place.
    const plate = this.c.switches.find((s) => s.kind === 'plate' && flat(s, b) < 9);
    const goal = t && t.dist < 24 ? t.at : plate && Math.abs(wrap(yawTo(plate.x - b.x, plate.z - b.z) - b.yaw)) < 0.7 ? plate : null;
    if (goal) { const d = Math.hypot(goal.x - k.x, goal.z - k.z), time = Math.max(0.25, d / (goal === plate ? 9 : v)); k.vx = (goal.x - k.x) / time; k.vz = (goal.z - k.z) / time; k.vy = (goal.y - k.y) / time + 9 * time; } else { const p = Math.max(-0.4, b.pitch); k.vx = -Math.sin(b.yaw) * 12; k.vz = -Math.cos(b.yaw) * 12; k.vy = 3 + Math.sin(p) * 9; }
    this.sfx('dash');
  }
  private boxTime = new Map<number, number>();
  private moveBoxes(dt: number): void {
    const b = this.bee;
    for (const k of this.c.boxes) {
      if (k.held) { k.x = b.x - Math.sin(b.yaw) * 1.5; k.z = b.z - Math.cos(b.yaw) * 1.5; k.y = b.y + 0.25; k.yaw = b.yaw; k.vx = k.vy = k.vz = 0; continue; }
      const moving = Math.hypot(k.vx, k.vz) > 4;
      k.vy -= 18 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt;
      const s = this.c.slice(k.z), g = this.support(k.x, k.y, k.z);
      if (Math.abs(k.x - s.cx) > s.half - 0.6) { k.x = clamp(k.x, s.cx - s.half + 0.6, s.cx + s.half - 0.6); k.vx *= -0.3; }
      for (const d of this.c.doors) if (d.open < 0.75 && Math.abs(k.z - d.z) < 0.8) { k.z = d.z + (k.z > d.z ? 0.8 : -0.8); k.vz *= -0.3; }
      if (k.y <= g) { if (k.vy < -5) this.sfx('stomp', k); k.y = g; k.vy = 0; const f = Math.max(0, 1 - dt * 7); k.vx *= f; k.vz *= f; }
      if (moving) for (const t of this.targets()) if (Math.hypot(t.at.x - k.x, t.at.y - k.y - 0.4, t.at.z - k.z) < t.r + 0.8) { if (t.foe) this.hitFoe(t.foe); else this.hitBoss(k); k.vx *= -0.2; k.vz *= -0.2; k.vy = 4; break; }
      // A box that lies about for a while goes home, except on a plate.
      const away = flat(k, k.home) > 1.5 && !this.c.switches.some((q) => q.kind === 'plate' && flat(q, k) < 1.5);
      const t = away ? (this.boxTime.get(k.id) ?? 0) + dt : 0;
      this.boxTime.set(k.id, t);
      if (s.pit && k.y < s.floor - 5 || t > T.box.home + (this.phase === 'fight' ? 0 : 14)) { this.burst('spark', k, 0.5); Object.assign(k, k.home, { vx: 0, vy: 0, vz: 0 }); this.boxTime.set(k.id, 0); this.burst('spark', k, 0.5); }
    }
  }

  // ---------- things on the way ----------
  private touchThings(dt: number): void {
    const b = this.bee, eye = { x: b.x, y: b.y + 0.8, z: b.z };
    for (const f of this.c.flowers) {
      if (!f.full) { if (f.arena && this.phase === 'fight') { const id = this.c.flowers.indexOf(f), t = (this.wave.get(-1 - id) ?? 0) + dt; this.wave.set(-1 - id, t); if (t > T.flower.back) { f.full = true; this.wave.set(-1 - id, 0); } } continue; }
      if (Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z) > T.flower.reach) continue;
      this.takeFlower(f);
    }
    if (this.wild) {
      // Here a post is a place to rest, as often as the bee wants.
      for (const p of this.c.posts) if (flat(p, b) < 3.2 && (!p.on || b.hearts < T.bee.hearts)) { p.on = true; this.spawn = { x: p.x + 1.5, y: this.c.ground(p.x + 1.5, p.z + 1), z: p.z + 1, yaw: b.yaw }; b.hearts = T.bee.hearts; this.sfx('checkpoint'); this.burst('spark', p, 1.5); }
    } else for (const p of this.c.posts) if (!p.on && b.z < p.z + 1) { p.on = true; this.spawn = { x: p.x + 1.5, y: p.y, z: p.z + 1, yaw: 0 }; b.hearts = T.bee.hearts; this.sfx('checkpoint'); this.burst('spark', p, 1.5); }
    for (const r of this.c.rings) { r.used += dt; if (r.used > 1.5 && Math.hypot(r.x - eye.x, r.y - eye.y, r.z - eye.z) < 2.3) { r.used = 0; b.fast = T.bee.fastTime; b.honey = Math.min(100, b.honey + 2); this.score += 1; this.sfx('dash'); this.burst('spark', r); } }
    for (const m of this.c.bouncers) { m.t += dt; if (m.t > 0.3 && flat(m, b) < 1.7 && b.y < m.y + 0.9 && b.y > m.y - 0.4 && b.vy <= 0.5) { m.t = 0; b.vy = this.fly ? 17 : 12.5; b.grounded = false; this.jumpAt = this.groundAt = -9; this.sfx('jump', m); this.burst('star', m, 0.6); } }
    this.c.friends.forEach((f, i) => { if (!f.said && (this.wild ? flat(f, b) < 9 || i === 0 && this.time > 1.5 : b.z < f.z + 2)) { f.said = true; const line = this.talk(i); if (line) this.say(line); } });
    if (this.def.n === HOME_LEVEL && !this.lookTold && this.time > 5) { this.lookTold = true; this.say('look'); }
    for (const s of this.c.switches) {
      const door = this.c.doors[s.door]!;
      if (s.kind === 'lever') { if (!s.on && (flat(s, b) < 2 && Math.abs(b.y - s.y) < 3 || this.shots.some((q) => q.kind === 'sting' && flat(q, s) < 1.6 && Math.abs(q.y - s.y - 1) < 2))) { s.on = true; door.want = true; this.sfx('lever', s); this.say('door_open'); } } else {
        const on = this.c.boxes.some((k) => !k.held && flat(k, s) < 1.5 && k.y < s.y + 0.8) || (flat(b, s) < 1.3 && b.grounded);
        if (on !== s.on) { s.on = on; this.sfx('button', s); }
        if (on && !door.want) this.say('door_open');
        door.want = on || door.open >= 1 && b.z < door.z;
      }
    }
  }
  takeFlower(f: Flower): void {
    const b = this.bee, zone = this.c.zones.findIndex((q) => f.z > q.z1);
    f.full = false; b.honey = Math.min(100, b.honey + T.flower.honey); this.flowersTaken++; this.score += 1;
    this.zoneFlowers.set(zone, (this.zoneFlowers.get(zone) ?? 0) + 1);
    this.sfx('collect'); this.burst('honey', f);
  }
  private runDoors(dt: number): void {
    for (const d of this.c.doors) {
      if (!d.want && d.need === 'flowers' && (this.zoneFlowers.get(d.zone) ?? 0) >= d.count) this.openDoor(d);
      if (!d.want && d.need === 'foes' && (this.wave.get(d.zone) ?? 0) >= this.waveSize()) this.openDoor(d);
      d.open = clamp(d.open + (d.want ? dt / 0.7 : -dt / (d === this.c.arena.door ? 0.5 : 2)), 0, 1);
    }
  }
  private openDoor(d: { want: boolean }): void { d.want = true; this.sfx('exitOpen'); this.say('door_open'); }

  // ---------- bears and bats ----------
  hitFoe(f: Foe, byBee = true): void {
    if (f.state === 'down') return;
    // The designer says: he always wakes up. A sting from far away only wakes him.
    if (f.state === 'sleep') { this.wake(f); return; }
    f.state = 'down'; f.t = 0; f.siren = false;
    if (byBee) this.beaten++;
    if (f.loot) { this.bee.honey = Math.min(100, this.bee.honey + f.loot); f.loot = 0; this.burst('honey', f, 1.2); this.sfx('collect', f); }
    this.score += f.kind === 'baby' ? 3 : 5;
    this.sfx('enemyDown', f); this.burst('blood', f, 1);
    const q = this.c.zones[f.zone];
    if (q?.kind === 'siren' && !f.helper) this.wave.set(f.zone, (this.wave.get(f.zone) ?? 0) + 1);
  }
  /** A sting from far away. A bear on its feet only gets furious from the first one. A bear in honey cannot dodge, so one is enough. */
  private shotFoe(f: Foe): void {
    if (f.kind !== 'bear' || f.state === 'sleep' || f.state === 'stuck' || ++f.sore >= T.bear.far) { this.hitFoe(f); return; }
    f.mad = T.bear.mad; if (f.state === 'rest') this.set(f, 'walk');
    this.sfx('bossHit', f); this.burst('spark', f, 1.6);
    if (!this.madTold) { this.madTold = true; this.say('mad'); }
  }
  private madTold = false;
  private set(f: { state: string; t: number }, state: FoeState): void { f.state = state; f.t = 0; }
  private moveFoe(f: Foe, dt: number): void {
    const b = this.bee, q = this.c.zones[f.zone]!, dist = flat(f, b), W = this.mode.warn, V = this.mode.speed;
    f.t += dt; f.mad = Math.max(0, f.mad - dt);
    const near = b.z < q.z0 + 6 && b.z > q.z1 - 5 && b.hearts > 0;
    const walk = (goal: { x: number; z: number }, speed: number) => {
      const want = yawTo(goal.x - f.x, goal.z - f.z);
      f.yaw = turn(f.yaw, want, dt * 5); f.x -= Math.sin(want) * speed * dt; f.z -= Math.cos(want) * speed * dt;
    };
    const ground = this.c.ground(f.x, f.z), bait = f.kind === 'bat' ? null : this.sculpt.lure(f);
    // A thief with honey runs away from the bee. A thief without honey walks around its camp until it smells the bee.
    const flees = !!f.loot && dist < 42, camp = this.camps.get(f.id), roams = !!camp && !near0(f, dist);
    const away = (v: number) => walk({ x: f.x * 2 - b.x + Math.sin(f.id * 3) * 4, z: f.z * 2 - b.z }, v * V);
    const stroll = () => { const k = Math.floor(this.time / 4 + f.id), g = { x: camp!.x + Math.cos(k * 2.4) * 7, z: camp!.z + Math.sin(k * 2.4) * 7 }; if (flat(g, f) > 1) walk(g, 1.6); };
    if (f.kind === 'bear') {
      switch (f.state) {
        case 'sleep':
          if (near && dist < 13) this.wake(f);
          break;
        case 'walk':
          // Honey smells better than a bee.
          if (flees) away(T.wild.flee); else if (bait) { if (flat(bait, f) > 1.9) walk(bait, T.bear.speed * V); else { f.yaw = turn(f.yaw, yawTo(bait.x - f.x, bait.z - f.z), dt * 5); this.sculpt.lick(bait, dt); } } else if (near && (dist < T.bear.sight || q.kind === 'siren')) { walk(b, T.bear.speed * V * (f.mad > 0 ? T.bear.rage : 1)); this.weave(f, dist, dt); if (dist < T.bear.hopRange && f.t > 0.4) { this.set(f, 'crouch'); this.sfx('crouch', f); } } else if (roams) stroll();
          break;
        case 'crouch': f.yaw = turn(f.yaw, yawTo(b.x - f.x, b.z - f.z), dt * 5); if (f.t > T.bear.crouch * W) { this.set(f, 'hop'); f.vy = this.theme === 'moon' ? 9 : 5.5; } break;
        case 'hop': {
          const g = this.theme === 'moon' ? 14 : 18;
          f.vy -= g * dt; f.y += f.vy * dt; f.x -= Math.sin(f.yaw) * 6.5 * V * dt; f.z -= Math.cos(f.yaw) * 6.5 * V * dt;
          if (dist < T.bear.hit && Math.abs(b.y - f.y) < 1.7) { if (this.hurt(T.bear.damage, f, !this.wild)) this.wild?.rob(f); }
          if (f.y <= ground && f.vy < 0) { this.land(f, dist); this.sfx('stomp', f); this.burst('dust', f); if (dist < 8) this.news.push({ type: 'shake', power: 0.25 }); }
          break;
        }
        case 'rest': if (f.t > T.bear.rest) this.set(f, 'walk'); break;
        case 'stuck': if (f.t > T.honey.hold) this.set(f, 'walk'); break;
      }
      if (f.state !== 'hop') f.y = ground;
    } else {
      const baby = f.kind === 'baby', S = baby ? T.baby : T.bat;
      const height = (this.wild ? ground : this.c.slice(f.z).floor) + (baby ? 1.2 : 3.4) + Math.sin(this.time * 2.3 + f.id) * 0.35;
      if (f.state === 'stuck') { f.y = Math.max(ground, f.y - 9 * dt); if (f.t > T.honey.hold) this.set(f, 'walk'); } else if (f.state !== 'down') {
        const goalY = bait ? bait.y + 1.1 : baby && dist < 8 ? clamp(b.y + 0.4, ground + 0.3, ground + 9) : Math.max(height, baby ? 0 : Math.min(b.y + 1, height + 4));
        f.y += clamp(goalY - f.y, -3.5 * dt, 3.5 * dt);
        if (flees && f.state === 'walk') away(T.wild.flee + 0.6); else if (bait && f.state === 'walk') {
          if (flat(bait, f) > 1.4) walk(bait, S.speed * V); else { f.yaw = turn(f.yaw, yawTo(bait.x - f.x, bait.z - f.z), dt * 5); this.sculpt.lick(bait, dt); }
        } else if (near && dist < S.sight) {
          f.yaw = turn(f.yaw, yawTo(b.x - f.x, b.z - f.z), dt * 4);
          if (baby) {
            if (f.state === 'rest') { f.x += Math.sin(f.yaw) * 3 * dt; f.z += Math.cos(f.yaw) * 3 * dt; if (f.t > 1.3) this.set(f, 'walk'); } else {
              walk(b, S.speed * V);
              if (Math.hypot(dist, b.y + 0.6 - f.y) < 1.1) { if (this.hurt(S.damage, f)) this.wild?.rob(f); this.set(f, 'rest'); }
            }
          } else if (f.state === 'walk') {
            const away = dist - T.bat.keep, side = f.id % 2 ? 1 : -1, a = f.yaw;
            f.x += (-Math.sin(a) * clamp(away, -1, 1) + Math.cos(a) * 0.5 * side) * S.speed * V * dt; f.z += (-Math.cos(a) * clamp(away, -1, 1) - Math.sin(a) * 0.5 * side) * S.speed * V * dt;
            if (f.t > T.bat.pause && !this.blocked(f.z)) { this.set(f, 'screech'); this.sfx('screech', f); }
          } else if (f.state === 'screech' && f.t > T.bat.screech * W) { this.enemyShot('goo', { x: f.x, y: f.y + 0.6, z: f.z }, T.bat.goo * V, 0); this.set(f, 'walk'); }
        } else if (roams && f.state === 'walk') stroll();
      } else f.y = Math.max(ground, f.y - 8 * dt);
    }
    for (const o of this.foes) if (o !== f && o.state !== 'down' && f.state !== 'down') { const d = flat(o, f); if (d < 2.2 && d > 0.01) { f.x += ((f.x - o.x) / d) * dt * 2.5; f.z += ((f.z - o.z) / d) * dt * 2.5; } }
    if (f.state !== 'down') this.sculpt.block(f, f.kind === 'baby' ? 0.5 : 0.9, 1.4);
    f.z = clamp(f.z, q.z1 + 2, q.z0 - 2);
    const s = this.c.slice(f.z);
    f.x = clamp(f.x, s.cx - s.half + 1.2, s.cx + s.half - 1.2);
    if (q.kind === 'siren' && f.state === 'down' && f.t - dt <= 0.8 && f.t > 0.8 && !f.helper) { const made = this.wave.get(1000 + f.zone) ?? 0; if (made > 0 && made < this.waveSize() - 1) this.reinforce(f.zone); }
  }
  /** A bear runs in curves until it is close. */
  private weave(f: Foe, dist: number, dt: number): void {
    if (dist < T.bear.hopRange || f.mad > 0) return;
    const v = Math.cos(this.time * 2.4 + f.id * 1.9) * T.bear.weave * dt;
    f.x += Math.cos(f.yaw) * v; f.z -= Math.sin(f.yaw) * v;
  }
  /** How many hops each bear made without a rest. */
  private hops = new Map<number, number>();
  /** After a hop a bear hops again at once, if the bee is still near. It rests only after a few hops. */
  private land(f: Foe, dist: number): void {
    const n = (this.hops.get(f.id) ?? 0) + 1, again = n < this.mode.hops && dist < T.bear.hopRange + 4 && this.bee.hearts > 0;
    this.hops.set(f.id, again ? n : 0);
    this.set(f, again ? 'crouch' : 'rest');
    if (again) f.t = Math.max(0, T.bear.crouch - T.bear.again) * this.mode.warn;
  }
  private wake(f: Foe): void { this.set(f, 'rest'); f.siren = true; this.sfx('siren', f); this.say('siren'); this.reinforce(f.zone); this.reinforce(f.zone); }
  /** One more bear comes to the siren. */
  private reinforce(zone: number): void {
    const made = this.wave.get(1000 + zone) ?? 0, q = this.c.zones[zone]!, z = q.z1 + 7 + (made % 2) * 6, s = this.c.slice(z), x = s.cx + (made % 2 ? -1 : 1) * (s.half - 2);
    this.wave.set(1000 + zone, made + 1);
    const f = this.addFoe('bear', { x, y: this.c.ground(x, z), z }, zone);
    this.burst('dust', f, 0.5);
  }
  private enemyShot(kind: 'goo' | 'rock', from: Vec, speed: number, spread: number, b: Vec = this.bee): void {
    const dx = b.x - from.x, dy = b.y + 0.8 - from.y, dz = b.z - from.z, l = Math.hypot(dx, dz) || 1, a = yawTo(dx, dz) + spread, time = l / speed;
    this.shots.push({ id: this.id++, kind, x: from.x, y: from.y, z: from.z, vx: -Math.sin(a) * speed, vz: -Math.cos(a) * speed, vy: dy / time + 4 * time, r: kind === 'rock' ? 0.6 : 0.45, t: 0 });
    this.sfx('blob', from);
  }

  // ---------- the boss ----------
  private runFight(dt: number): void {
    const A = this.c.arena, b = this.bee;
    if (this.phase === 'way') {
      if (!this.def.boss) {
        if (this.wild) return;
        if (b.z < this.c.endZ + 7) { this.phase = 'done'; this.sfx('win'); this.news.push({ type: 'won' }); }
        return;
      }
      if (!this.boss && b.z < A.z0 + 45) this.boss = { kind: this.def.boss, flies: PLAN[this.def.boss].flies, state: 'intro', attack: 'slam', t: 0, yaw: Math.PI, lives: this.def.lives, max: this.def.lives, vy: 0, safe: 0, x: A.mid.x, y: A.mid.y + (PLAN[this.def.boss].flies ? 5 : 0), z: A.mid.z };
      if (b.z < A.z0 - 4) { this.phase = 'fight'; A.door.want = false; this.boss!.t = 0; this.boss!.state = 'intro'; this.sfx('warn'); }
      return;
    }
    const o = this.boss!;
    if (this.phase === 'over') {
      o.t += dt; o.y = Math.max(A.mid.y, o.y - 9 * dt);
      if (this.time - this.overAt > 3.4) { this.phase = 'done'; this.sfx('win'); this.news.push({ type: 'won' }); }
      return;
    }
    const B = T.boss, plan = PLAN[o.kind], W = this.mode.warn, V = this.mode.speed, dist = flat(o, b), size = plan.size;
    // A honey bear draws the boss too, until he breaks it.
    const bait = this.sculpt.lure(o, 24), goal: Vec = bait ?? b, far = bait ? flat(o, bait) + 5 : dist;
    o.t += dt; o.safe = Math.max(0, o.safe - dt);
    const g = A.mid.y, face = (rate: number) => { o.yaw = turn(o.yaw, yawTo(goal.x - o.x, goal.z - o.z), rate * dt); };
    const go = (v: number) => { o.x -= Math.sin(o.yaw) * v * dt; o.z -= Math.cos(o.yaw) * v * dt; };
    const to = (state: Boss['state']) => {
      // A boss that lost half of its lives makes two attacks in a row before it gets tired.
      if (state === 'tired' && o.state === 'act' && o.lives <= o.max / 2 && !this.row) { this.row = true; o.attack = plan.attacks[this.nextAttack++ % plan.attacks.length]!; o.state = 'warn'; o.t = B.warn * W * 0.35; this.sfx('warn', o); return; }
      if (state === 'tired') this.row = false;
      o.state = state; o.t = 0;
    };
    const touch = (r: number) => { if (dist < r && b.y < o.y + size * 1.7 && b.y + 1.2 > o.y) this.hurt(o.kind === 'king' ? B.king : B.damage, o); };
    if (o.flies && o.state !== 'tired' && o.state !== 'stuck' && !(o.state === 'act' && o.attack === 'dive')) o.y += clamp(g + 4.6 + Math.sin(this.time * 1.7) * 0.6 - o.y, -4 * dt, 4 * dt);
    switch (o.state) {
      case 'intro': face(3); if (o.t > B.intro) to('wait'); break;
      case 'wait':
        face(2.5);
        if (far > (o.flies ? 11 : 7)) go(B.walk * V); else if (o.flies && far < 8) go(-B.walk);
        touch(size * 0.9);
        if (o.t > B.wait / V) { o.attack = plan.attacks[this.nextAttack++ % plan.attacks.length]!; to('warn'); this.sfx('warn', o); }
        break;
      case 'warn':
        if (o.t < B.warn * W * 0.8) face(3.5);
        if (o.t > B.warn * W) {
          to('act');
          if (o.attack === 'slam') { o.vy = plan.jump; this.bossGoal = { x: goal.x, y: g, z: goal.z }; this.sfx('jump', o); }
          if (o.attack === 'charge' || o.attack === 'roll') this.sfx('dash', o);
          if (o.attack === 'dive') { this.bossGoal = { x: goal.x, y: Math.max(g + 0.4, goal.y - 0.6), z: goal.z }; this.sfx('screech', o); }
          if (o.attack === 'throw') { const kind = o.kind === 'goo' ? 'goo' : 'rock'; for (const s of o.lives <= o.max / 2 ? [-0.3, 0, 0.3] : [-0.16, 0.16]) this.enemyShot(kind, { x: o.x, y: o.y + size * 1.4, z: o.z }, B.rock * V, s, goal); }
          if (o.attack === 'call') { const n = Math.min(o.kind === 'king' ? 2 : 1 + this.mode.extra, 3 - this.foes.filter((f) => f.helper && f.state !== 'down').length); for (let k = 0; k < n; k++) this.addFoe('baby', { x: o.x + (k * 2 - 1) * 4, y: g + 3, z: o.z }, this.c.zones.length - 2, 'walk', true); this.sfx('summon', o); }
        }
        break;
      case 'act': {
        if (o.attack === 'slam') {
          o.vy -= 14 * dt; o.y += o.vy * dt;
          const left = (o.vy + Math.sqrt(Math.max(0, o.vy * o.vy + 28 * (o.y - g)))) / 14, d = flat(o, this.bossGoal), v = Math.min(8, d / Math.max(0.1, left));
          if (d > 0.2) { o.x += ((this.bossGoal.x - o.x) / d) * v * dt; o.z += ((this.bossGoal.z - o.z) / d) * v * dt; }
          if (o.vy < 0) touch(size);
          if (o.y <= g) { o.y = g; o.vy = 0; this.shots.push({ id: this.id++, kind: 'ring', x: o.x, y: g, z: o.z, vx: 0, vy: 0, vz: 0, r: size, t: 0 }); this.sfx('quake', o); this.news.push({ type: 'shake', power: 0.8 }); this.burst('dust', o); to('tired'); }
        } else if (o.attack === 'charge') { go(B.charge * V); touch(size); if (o.t > 1.5 || this.atWall(o, size)) { if (this.atWall(o, size)) { this.news.push({ type: 'shake', power: 0.6 }); this.sfx('stomp', o); this.burst('star', o, 3); } to('tired'); } } else if (o.attack === 'roll') { face(1.1); go(B.roll * V); touch(size); if (o.t > 2.3) to('tired'); } else if (o.attack === 'dive') {
          const d = Math.hypot(this.bossGoal.x - o.x, this.bossGoal.y - o.y, this.bossGoal.z - o.z), v = Math.min(d, B.dive * V * dt) / (d || 1);
          o.x += (this.bossGoal.x - o.x) * v; o.y += (this.bossGoal.y - o.y) * v; o.z += (this.bossGoal.z - o.z) * v;
          touch(size);
          if (d < 0.6 || o.t > 1.8) to('tired');
        } else if (o.t > 0.6) to('tired');
        // A wall or a honey bear stops a boss that runs, and then he sees stars.
        if (o.attack !== 'slam' && this.sculpt.smash(o, size * 0.7)) { this.news.push({ type: 'shake', power: 0.6 }); this.sfx('stomp', o); this.burst('star', o, 3); to('tired'); }
        break;
      }
      case 'tired': if (o.t < dt * 1.5) this.sculpt.smash(o, size); if (!this.tiredTold) { this.tiredTold = true; this.say('boss_tired'); } o.y = Math.max(g, o.y - 7 * dt); if (o.t > B.tired * (o.attack === 'throw' || o.attack === 'call' ? 0.5 : 1)) to('wait'); break;
      case 'stuck': o.y = Math.max(g, o.y - 9 * dt); if (o.t > T.honey.holdBoss) to('wait'); break;
    }
    if (o.state === 'wait') this.sculpt.block(o, size * 0.8, 3);
    o.z = clamp(o.z, A.z1 + 8, A.z0 - 8);
    const s = this.c.slice(o.z);
    o.x = clamp(o.x, s.cx - s.half + size, s.cx + s.half - size);
  }
  /** The boss is in the second attack of a row. */
  private row = false;
  private atWall(o: Boss, size: number): boolean { const s = this.c.slice(o.z); return Math.abs(o.x - s.cx) > s.half - size - 0.3 || o.z > this.c.arena.z0 - 8.3 || o.z < this.c.arena.z1 + 8.3; }
  hitBoss(from: Vec): void {
    const o = this.boss;
    if (!o || this.phase !== 'fight' || o.safe > 0 || o.state === 'down' || o.state === 'intro') return;
    o.lives--; o.safe = T.boss.safe; this.score += 5;
    this.sfx('bossHit', o); this.burst('blood', from); this.news.push({ type: 'shake', power: 0.2 });
    // After a hit the boss shakes it off and starts its next attack, so each life costs one attack.
    if (o.lives > 0) { if (o.state === 'tired' || o.state === 'stuck' || o.state === 'wait') { o.state = 'wait'; o.t = T.boss.wait * 0.55; } return; }
    this.bossBeaten = true;
    o.state = 'down'; o.t = 0; this.phase = 'over'; this.overAt = this.time; this.score += 20;
    this.shots = [];
    for (const f of this.foes) if (f.helper) this.hitFoe(f, false);
    for (const d of this.c.doors) if (d.need === 'boss') d.want = true;
    this.sfx('bossDown', o); this.burst('star', o, 3);
  }

  // ---------- shots ----------
  private moveShots(dt: number): void {
    const b = this.bee;
    this.shots = this.shots.filter((s) => {
      s.t += dt;
      if (s.kind === 'ring') {
        s.r += T.boss.ringSpeed * this.mode.speed * dt;
        if (Math.abs(flat(s, b) - s.r) < 0.7 && b.y < s.y + 0.8 && !this.sculpt.shelters(s, b)) this.hurt(T.boss.king, s);
        return s.r < T.boss.ringEnd;
      }
      if (s.kind !== 'sting') s.vy -= (s.kind === 'honey' ? 12 : 8) * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const c = this.c.slice(s.z), ground = this.c.ground(s.x, s.z);
      const out = s.y < ground || s.y > c.ceil || Math.abs(s.x - c.cx) > c.half + 2 || s.t > 3 || this.c.doors.some((d) => d.open < 0.4 && Math.abs(s.z - d.z) < 0.6) || this.c.solids.some((q) => flat(q, s) < q.r && s.y < q.y + q.h);
      if (s.kind === 'goo' || s.kind === 'rock') {
        if (Math.hypot(s.x - b.x, s.y - b.y - 0.8, s.z - b.z) < s.r + 0.55) {
          if (s.kind === 'goo' && b.safe <= 0 && !this.stuff.gear.shield) { b.blind = T.bat.blind; this.sfx('splat'); }
          this.hurt(T.bat.damage, null);
          this.burst(s.kind === 'goo' ? 'goo' : 'dust', s);
          return false;
        }
        if (this.sculpt.stops(s, s.r)) { this.burst('honey', s); this.sfx('splat', s); return false; }
        if (out) this.burst(s.kind === 'goo' ? 'goo' : 'dust', s);
        return !out;
      }
      const hit = this.targets().find((t) => !s.past?.includes(t.foe?.id ?? 0) && Math.hypot(t.at.x - s.x, t.at.y - s.y, t.at.z - s.z) < t.r + (s.past ? 0.8 : 0.45));
      // The super stinger flies on to the next enemy in front of it. It hits each enemy one time.
      if (hit && s.past) {
        s.past.push(hit.foe?.id ?? 0); if (hit.foe) this.hitFoe(hit.foe); else this.hitBoss(s);
        const v = Math.hypot(s.vx, s.vy, s.vz);
        let far = 16;
        for (const t of this.targets()) {
          const dx = t.at.x - s.x, dy = t.at.y - s.y, dz = t.at.z - s.z, l = Math.hypot(dx, dy, dz) || 1;
          if (s.past.includes(t.foe?.id ?? 0) || l > far || (dx * s.vx + dy * s.vy + dz * s.vz) / (l * v) < 0.6) continue;
          far = l; s.vx = (dx / l) * v; s.vy = (dy / l) * v; s.vz = (dz / l) * v;
        }
        return !out;
      }
      if (s.kind === 'sting') { if (hit) { if (hit.foe) this.shotFoe(hit.foe); else this.hitBoss(s); return false; } if (out) this.burst('dust', s); return !out; }
      if (s.kind === 'honey' && this.wild?.feed(s, out ? T.honey.splash : 1.3)) { this.burst('honey', s); this.sfx('splat', s); return false; }
      if (!hit && !out) return true;
      this.burst('honey', s); this.sfx('splat', s);
      for (const t of this.targets()) if (Math.hypot(t.at.x - s.x, t.at.y - s.y, t.at.z - s.z) < t.r + T.honey.splash) {
        if (t.foe) { this.set(t.foe, 'stuck'); t.foe.vy = 0; } else if (this.time - this.stuckBossAt > T.honey.bossRest && this.boss!.state !== 'intro') { this.stuckBossAt = this.time; this.boss!.state = 'stuck'; this.boss!.t = 0; this.boss!.vy = 0; }
      }
      return false;
    });
  }
}
export { GATE };
