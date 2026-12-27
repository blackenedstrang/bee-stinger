import type Phaser from 'phaser';
import { audio, type Sfx, type Track } from '../audio';
import { parseLevel, spanAt, type EntitySpot, type ParsedLevel } from '../core/level';
import { aim, clamp, flowersNeeded, isExitOpen } from '../core/rules';
import { DIFFICULTY, TILE, TUNING, type DifficultyMode } from '../core/tuning';
import { bossName } from '../core/level';
import type { BossKind, Chunk, ExitRule, Place } from '../core/types';
import { hits, type Box } from './actor';
import { Bee, type Pad } from './bee';
import { Boss, type Arena } from './boss';
import { Baby, Bat, Bear, type Enemy, type EnemyKind } from './enemies';
import { Fx } from './fx';
import { Crate, Door, Platform, Switch } from './gadgets';
import { Stage } from './stage';
import { fit, picture } from './textures';
import type { World } from './world';

const T = TUNING;
const STEP = 1 / 60;

export interface Run {
  chunks: Chunk[];
  rule: ExitRule;
  boss: BossKind | null;
  /** Story level, or 0 for the endless mode. */
  n: number;
  mode: DifficultyMode;
  honey: number;
  endless: { lap: number; score: number; hearts: number; speed: number; warn: number; gap: number } | null;
}
export interface LevelResult { honey: number; hearts: number; score: number }
export interface Hud {
  hearts: number; honey: number; honeyOn: boolean;
  goal: { icon: 'flower' | 'bear'; now: number; need: number } | null;
  boss: { name: string; now: number; max: number } | null;
  canFly: boolean; shooting: boolean; score: number | null;
}
export interface Host {
  controls: Pad;
  hud(s: Hud): void;
  say(line: string): void;
  tell(text: string, ms: number): void;
  blood(): boolean;
  /** The level is won. The end scene still plays, but the progress is safe from now on. */
  won(honey: number): void;
  finish(r: LevelResult): void;
  /** The endless run ended because all hearts were lost. */
  endlessScore(score: number): void;
}

interface Flower { x: number; y: number; img: Phaser.GameObjects.Image; full: boolean; arena: boolean; counted: boolean; backAt: number; place: Place }
interface Shot { kind: 'sting' | 'honey' | 'blob' | 'log'; img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; g: number; r: number; die: number }
interface Post { x: number; y: number; img: Phaser.GameObjects.Image; on: boolean }

const PLACE_TRACK: Record<Place, Track> = { hive: 'hive', forest: 'forest', cave: 'cave', moon: 'moon' };

export class Level implements World {
  now = 0;
  bee: Bee;
  fx: Fx;
  diff: { warn: number; speed: number; gap: number };
  beeGone = false;
  paused = false;
  /** A test can run the game faster. The steps stay the same. */
  speed = 1;
  readonly map: ParsedLevel;
  private acc = 0;
  private stage: Stage;
  private enemies: Enemy[] = [];
  boss: Boss | null = null;
  private arena: Arena | null = null;
  fighting = false;
  private introDone = false;
  private frozen = false;
  private flowers: Flower[] = [];
  private flowerCount = 0;
  private flowerTotal = 0;
  private enemyTotal = 0;
  private spikes: Box[] = [];
  private posts: Post[] = [];
  private spawn: { x: number; y: number };
  private exit: { x: number; y: number; img: Phaser.GameObjects.Image; open: boolean } | null = null;
  private doors: Door[] = [];
  private platforms: Platform[] = [];
  private crates: Crate[] = [];
  private switches: Switch[] = [];
  private shots: Shot[] = [];
  private talked = new Set<number>();
  private timers: { at: number; fn: () => void }[] = [];
  private sleeper: { x: number; y: number; img: Phaser.GameObjects.Image; chunk: number; state: 'sleep' | 'alarm' | 'fight' | 'done'; left: number; zzz: Phaser.GameObjects.Image } | null = null;
  private dark: Phaser.GameObjects.Image;
  private darkUntil = 0;
  private solids: Phaser.GameObjects.Group;
  private thins: Phaser.GameObjects.Group;
  private tops: Phaser.GameObjects.Group;
  private walkers: Phaser.GameObjects.Group;
  private flyers: Phaser.GameObjects.Group;
  private crateGroup: Phaser.GameObjects.Group;
  private lifts: Phaser.GameObjects.Group;
  private before = { sting: false, sticky: false, up: false };
  private ended = false;
  private opened = false;
  private nextHint = 0;
  private nextSnore = 0;
  private score: number;
  private kingBee: Phaser.GameObjects.Image | null = null;
  private skipIntro: (() => void) | null = null;
  private falls = 0;

  constructor(readonly scene: Phaser.Scene, private run: Run, private host: Host) {
    const d = DIFFICULTY[run.mode], e = run.endless;
    this.diff = { warn: d.warn * (e?.warn ?? 1), speed: d.speed * (e?.speed ?? 1), gap: d.gap * (e?.gap ?? 1) };
    this.score = e?.score ?? 0;
    const map = (this.map = parseLevel(run.chunks));
    this.stage = new Stage(scene, map);
    this.fx = new Fx(scene, () => host.blood());
    const group = () => scene.add.group();
    this.solids = group(); this.thins = group(); this.tops = group(); this.walkers = group(); this.flyers = group(); this.crateGroup = group(); this.lifts = group();
    const wall = (x: number, y: number, w: number, h: number, g: Phaser.GameObjects.Group, oneWay = false) => {
      const z = scene.add.zone(x + w / 2, y + h / 2, w, h);
      scene.physics.add.existing(z, true);
      if (oneWay) { const c = (z.body as Phaser.Physics.Arcade.StaticBody).checkCollision; c.down = c.left = c.right = false; }
      g.add(z);
      return z;
    };
    for (const r of map.solids) wall(r.x, r.y, r.w, r.h, this.solids);
    for (const r of map.thins) wall(r.x, r.y, r.w, 14, this.thins, true);
    wall(-64, -600, 64, map.height + 900, this.solids);
    wall(map.width, -600, 64, map.height + 900, this.solids);
    const border = group();
    for (const s of map.spans) if (s.chunk.place !== 'cave') wall(s.x0, -100, s.x1 - s.x0, 118, border);
    wall(0, -200, map.width, 100, border);

    const hard = d.extraEnemies;
    const start = map.entities.find((q) => q.kind === 'start') ?? { x: 96, y: 9.5 * TILE };
    this.spawn = { x: start.x, y: start.y };
    this.bee = new Bee(scene, start.x, start.y + 10, run.honey, run.n === 0);
    if (e) this.bee.hearts.now = e.hearts;
    let postNo = 0;
    for (const q of map.entities) {
      if (q.hardOnly && !hard) continue;
      const span = map.spans[q.chunk]!, place = span.chunk.place;
      switch (q.kind) {
        case 'flower': {
          for (let y = q.y + 20; y < q.groundY!; y += 60) picture(scene, q.x, Math.min(y + 32, q.groundY! - 30), 'stem', 4);
          const kind = place === 'hive' ? 'forest' : place;
          const img = picture(scene, q.x, q.y, `flower_full_${kind}`, 5);
          const arena = !!span.chunk.boss;
          this.flowers.push({ x: q.x, y: q.y, img, full: true, arena, counted: false, backAt: 0, place: kind });
          if (!arena) this.flowerTotal++;
          wall(q.x - 24, q.y - 10, 48, 12, this.tops, true);
          break;
        }
        case 'bear': case 'bat': case 'baby': this.addEnemy(q.kind, q.x, q.y, q.chunk); break;
        case 'sleeper': this.sleeper = { x: q.x, y: q.y, chunk: q.chunk, state: 'sleep', left: T.siren.bears, img: picture(scene, q.x, q.y + 32 - 54, 'bear_sleep', 9), zzz: picture(scene, q.x + 40, q.y - 70, 'zzz', 9) }; break;
        case 'spikes': picture(scene, q.x, q.y, 'spikes', 4); this.spikes.push({ x: q.x, y: q.y + 16, w: 50, h: 30 }); break;
        case 'checkpoint':
          if (span.chunk.boss || postNo++ % d.checkpointEvery === 0) this.posts.push({ x: q.x, y: q.y, img: picture(scene, q.x, q.y - 16, 'checkpoint_off', 4), on: false });
          break;
        case 'exit': this.exit = { x: q.x, y: q.y, img: picture(scene, q.x, q.y + 32 - 72, 'exit_closed', 3), open: false }; break;
        case 'box': { const c = new Crate(scene, { x: q.x, y: q.y }, q.chunk); this.crates.push(c); this.crateGroup.add(c.zone); break; }
        case 'button': case 'lever': case 'bell': this.switches.push(new Switch(scene, q.kind, q.x, q.y, q.chunk, [q.col, q.row])); break;
        case 'boss': this.makeBoss(q); break;
        case 'start': break;
      }
    }
    this.enemyTotal = this.enemies.length;
    for (const s of map.doors) { const door = new Door(scene, s); this.doors.push(door); this.solids.add(door.zone); if (s.kind === 'gate' && !run.endless) door.set(true, true); }
    for (const p of map.platforms) { const l = new Platform(scene, p); this.platforms.push(l); this.lifts.add(l.zone); }

    const add = scene.physics.add, bee = this.bee.zone;
    // One collider for each group: Phaser does not look into groups that come in an array.
    for (const g of [this.crateGroup, this.walkers, this.flyers]) add.collider(g, this.solids);
    add.collider(bee, this.solids);
    add.collider(bee, border);
    const notDropping = () => this.now > this.bee.dropUntil;
    add.collider(bee, this.thins, undefined, notDropping);
    add.collider(bee, this.tops, undefined, notDropping);
    add.collider(bee, this.lifts);
    add.collider(this.crateGroup, this.thins);
    add.collider(this.crateGroup, this.lifts);
    add.collider(this.crateGroup, this.crateGroup);
    add.collider(this.walkers, this.thins);
    add.collider(this.walkers, this.lifts);
    add.collider(this.walkers, this.crateGroup);
    add.collider(bee, this.crateGroup, (_b, c) => {
      const crate = this.crates.find((k) => k.zone === c);
      const bb = this.bee.body;
      if (!crate) return;
      if (bb.touching.right && crate.body.touching.left) crate.push = 1;
      else if (bb.touching.left && crate.body.touching.right) crate.push = -1;
    });
    this.dark = scene.add.image(0, 0, 'dark').setDepth(50).setVisible(false);
    // The scene starts when the bee is at the door, so the bee king stands near it. Farther away he is not on the screen of an iPad.
    if (run.boss === 'king' && !run.endless) this.kingBee = picture(scene, this.arena!.x0 + 390, this.arena!.floor - 44, 'beeking', 9);
    // The endless mode has no story.
    this.introDone = !!run.endless;
    if (this.sleeper) audio.music(null); else audio.music(PLACE_TRACK[map.spans[0]!.chunk.place]);
    this.render(0);
  }

  // ---------------------------------------------------------------- World
  placeAt(x: number): Place { return spanAt(this.map, x).chunk.place; }
  beeTouches(box: Box): boolean { return !this.beeGone && hits({ x: this.bee.x, y: this.bee.y, w: 32, h: 34 }, box); }
  shake(n: number): void { this.stage.shake(n); }
  cell(x: number, y: number): string { return this.map.grid[Math.floor(y / TILE)]?.[Math.floor(x / TILE)] ?? '.'; }
  private solidAt(x: number, y: number): boolean {
    if (this.cell(x, y) === '#') return true;
    return this.doors.some((d) => !d.open && x > d.spot.x && x < d.spot.x + d.spot.w && y > d.spot.y && y < d.spot.y + d.spot.h);
  }
  canWalk(x: number, bottom: number, dir: 1 | -1, half: number): boolean {
    const fx = x + dir * (half + 10);
    if (this.solidAt(fx, bottom - 20) || this.solidAt(fx, bottom - 70)) return false;
    if (this.cell(fx, bottom - 20) === '^') return false;
    const under = this.cell(fx, bottom + 20);
    return under === '#' || under === '=';
  }
  helperCount(): number { return this.enemies.filter((q) => q.helper).length; }
  summon(kind: EnemyKind): void {
    const a = this.arena!;
    const x = this.bee.x > (a.x0 + a.x1) / 2 ? a.x0 + 90 : a.x1 - 90;
    const q = this.addEnemy(kind, x, kind === 'bear' ? a.floor - 60 : a.top + 150, this.map.spans.length - 1);
    q.helper = true;
    q.counted = false;
    this.fx.dust(q.x, q.y, 9);
  }
  hurtBee(damage: number, fromX: number, steals: boolean): void {
    if (this.beeGone || this.ended || !this.bee.hearts.hit(damage, this.now)) return;
    const b = this.bee;
    if (steals && b.honey.steal() > 0) this.fx.burst('honeyblob', 5, b.x, b.y, 190, { g: 700, life: 0.7, up: 160, size: 0.7 });
    b.knock(fromX, this.now);
    audio.sfx('hurt');
    this.fx.drops(b.x, b.y);
    this.shake(6);
    if (b.hearts.dead) this.die();
  }
  throwBlob(x: number, y: number, tx: number, ty: number, speed: number): void {
    const d = Math.hypot(tx - x, ty - y) || 1;
    audio.sfx('blob');
    this.addShot('blob', 'blob', x, y, ((tx - x) / d) * speed, ((ty - y) / d) * speed, 0, 13, 4500);
  }
  throwLog(x: number, y: number, tx: number, ty: number): void {
    const t = clamp(Math.hypot(tx - x, ty - y) / T.boss.logSpeed + 0.35, 0.6, 1.3), g = 900;
    audio.sfx('dash');
    this.addShot('log', 'log', x, y, (tx - x) / t, (ty - y) / t - (g * t) / 2, g, 24, 4000);
  }

  // ---------------------------------------------------------------- setup helpers
  private addEnemy(kind: EnemyKind, x: number, y: number, chunk: number): Enemy {
    const q = kind === 'bear' ? new Bear(this, x, y - 14) : kind === 'bat' ? new Bat(this, x, y) : new Baby(this, x, y);
    q.chunk = chunk;
    this.enemies.push(q);
    (kind === 'bear' ? this.walkers : this.flyers).add(q.zone);
    return q;
  }
  private makeBoss(q: EntitySpot): void {
    const door = this.map.doors.find((k) => k.kind === 'bossdoor')!;
    let r = q.row;
    while (r < 11 && this.map.grid[r + 1]![q.col] !== '#') r++;
    let top = 0;
    while (this.map.grid[top]![q.col] === '#') top++;
    this.arena = { x0: door.x + TILE, x1: this.map.width, top: top * TILE, floor: (r + 1) * TILE };
    this.boss = new Boss(this, this.run.boss!, q.x, q.y, this.arena);
    this.walkers.add(this.boss.zone);
    if (this.run.boss === 'king' && !this.run.endless) this.boss.img.setVisible(false);
  }
  private addShot(kind: Shot['kind'], key: string, x: number, y: number, vx: number, vy: number, g: number, r: number, life: number): void {
    this.shots.push({ kind, img: picture(this.scene, x, y, key, 14), x, y, vx, vy, g, r, die: this.now + life });
  }
  private after(ms: number, fn: () => void): void { this.timers.push({ at: this.now + ms, fn }); }

  // ---------------------------------------------------------------- loop
  frame(deltaMs: number): void {
    if (this.paused) return;
    this.acc += Math.min(deltaMs, 100) * this.speed;
    let n = 0;
    while (this.acc >= STEP * 1000 && n++ < 60) {
      this.acc -= STEP * 1000;
      this.step(STEP);
      // The level can end in this step. Its pictures are then gone, so it must not draw again.
      if (this.paused) return;
    }
    this.render(Math.min(deltaMs, 100) / 1000);
  }

  private step(dt: number): void {
    this.now += dt * 1000;
    const pad = this.host.controls, bee = this.bee;
    if (this.skipIntro && ((pad.up && !this.before.up) || (pad.sting && !this.before.sting))) this.skipIntro();
    for (const p of this.platforms) p.step(dt);
    for (const c of this.crates) c.step(dt, this.beeGone ? 0 : pad.x);
    if (this.beeGone && bee.hearts.dead) { bee.vy += 1100 * dt; bee.vx *= 0.98; }
    else bee.move(pad, dt, this.now, this.placeAt(bee.x), this.frozen || this.ended);
    if (!this.frozen && !this.beeGone && !this.ended) this.act(pad);
    // While the bee pushes a box, it keeps the speed of the box. If not, it stops at each contact.
    for (const c of this.crates) if (c.vx !== 0 && Math.abs(bee.vx) < Math.abs(c.vx) + 25) bee.vx = c.vx * 1.2;
    this.before = { sting: pad.sting, sticky: pad.sticky, up: pad.up };
    for (const q of this.enemies) if (Math.abs(q.x - bee.x) < 1500) q.step(dt); else { q.vx = 0; if (q.kind !== 'bear') q.vy = 0; }
    this.boss?.step(dt);
    this.stepShots(dt);
    (this.scene.physics.world as Phaser.Physics.Arcade.World).singleStep();
    this.triggers();
    this.fx.step(dt);
    const due = this.timers.filter((t) => t.at <= this.now);
    if (due.length) { this.timers = this.timers.filter((t) => t.at > this.now); for (const t of due) t.fn(); }
  }

  private target(): { x: number; y: number } | null {
    const b = this.bee;
    let best: { x: number; y: number } | null = null, bd = 760;
    const see = (q: { x: number; y: number }) => {
      const dx = (q.x - b.x) * b.facing, d = Math.hypot(q.x - b.x, q.y - b.y);
      if (dx > 0 && d < bd) { bd = d; best = q; }
    };
    this.enemies.forEach(see);
    if (this.boss && this.fighting && !this.boss.down) see(this.boss);
    return best;
  }

  private act(pad: Pad): void {
    const b = this.bee, now = this.now;
    if (pad.sting && !this.before.sting) {
      if (b.armed) {
        if (b.honey.amount >= T.honey.shotCost) {
          if (b.canAct(now)) {
            const a = aim(b, b.facing, this.target(), T.shot.maxTurnDeg);
            if (b.tryShoot(now)) this.addShot('sting', 'stinger', b.x + b.facing * 26, b.y + 4, a.x * T.shot.speed, a.y * T.shot.speed, 0, 11, T.shot.lifeMs);
          }
        } else {
          if (now > this.nextHint) { this.nextHint = now + 9000; audio.sfx('empty'); this.host.say('low_honey'); }
          b.tryCloseSting(now);
        }
      } else b.tryCloseSting(now);
    }
    if (now < b.stingUntil) {
      const box = b.stingBox();
      for (const q of [...this.enemies]) if (hits(box, q.rect)) this.beat(q);
      if (this.sleeper?.state === 'sleep' && hits(box, { x: this.sleeper.x, y: this.sleeper.y, w: 90, h: 80 })) this.alarm();
    }
    if (pad.sticky && !this.before.sticky && this.run.n !== 1) {
      if (b.honey.spend(T.honey.stickyCost)) {
        const a = aim(b, b.facing, this.target(), T.shot.maxTurnDeg);
        this.addShot('honey', 'honeyblob', b.x + b.facing * 24, b.y, a.x * 520, a.y * 520, 0, 15, 1300);
        audio.sfx('shoot');
        b.squash = 0.4;
      } else {
        audio.sfx('empty');
        if (now > this.nextHint) { this.nextHint = now + 9000; this.host.say('low_honey'); }
      }
    }
  }

  private beat(q: Enemy): void {
    if (!q.alive) return;
    audio.sfx('enemyDown');
    this.fx.spark(q.x, q.y);
    this.fx.dust(q.x, q.y);
    this.fx.drops(q.x, q.y);
    this.score++;
    this.removeEnemy(q);
  }
  private removeEnemy(q: Enemy): void {
    this.walkers.remove(q.zone); this.flyers.remove(q.zone);
    q.destroy();
    this.enemies = this.enemies.filter((k) => k !== q);
  }

  private stepShots(dt: number): void {
    for (const s of this.shots) {
      s.vy += s.g * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const box = { x: s.x, y: s.y, w: s.r * 2, h: s.r * 2 };
      let gone = this.now > s.die || s.y > this.map.height + 80;
      if (s.kind === 'sting' || s.kind === 'honey') {
        const hit = this.enemies.find((q) => hits(box, q.rect));
        if (hit) { if (s.kind === 'sting') this.beat(hit); else { hit.stick(T.honey.stickyMs); if (this.run.n === 2 && hit.kind === 'bear' && !this.stuckSaid) { this.stuckSaid = true; this.host.say('forest_stuck'); } } gone = true; }
        else if (this.boss && this.fighting && !this.boss.down && hits(box, this.boss.rect)) {
          gone = true;
          if (s.kind === 'sting') { if (this.boss.hit()) { this.fx.spark(s.x, s.y, 9); this.fx.drops(s.x, s.y); this.shake(4); if (this.boss.down) this.bossDown(); } else this.fx.spark(s.x, s.y, 3); }
          else if (!this.boss.stick()) this.fx.burst('honeyblob', 3, s.x, s.y, 120, { g: 600, life: 0.4, size: 0.5 });
        }
      } else if (this.beeTouches({ ...box, w: s.r * 1.6, h: s.r * 1.6 })) {
        if (s.kind === 'log') { this.hurtBee(T.boss.touchDamage, s.x, false); this.fx.dust(s.x, s.y); }
        else if (!this.bee.hearts.isSafe(this.now)) { this.darkUntil = this.now + T.bearBat.blindMs; audio.sfx('splat'); }
        gone = true;
      }
      if (!gone && this.solidAt(s.x, s.y)) {
        gone = true;
        if (s.kind === 'honey') { this.fx.burst('honeyblob', 4, s.x, s.y, 120, { g: 600, life: 0.4, size: 0.5 }); audio.sfx('splat'); }
        else if (s.kind === 'log') { this.fx.dust(s.x, s.y); audio.sfx('stomp'); }
        else if (s.kind === 'blob') this.fx.burst('blob', 4, s.x, s.y, 110, { g: 500, life: 0.4, size: 0.4 });
      }
      if (gone) { s.img.destroy(); s.r = -1; }
    }
    this.shots = this.shots.filter((s) => s.r >= 0);
  }

  private triggers(): void {
    const b = this.bee, now = this.now;
    // A bear-bat with sticky wings can fall into a hole. It is then beaten.
    for (const q of [...this.enemies]) if (q.y > this.map.height + 60) this.beat(q);
    if (b.y > this.map.height + 60 && !b.hearts.dead) {
      this.falls++;
      b.place(b.safe.x, b.safe.y);
      this.hurtBee(1, b.x, false);
      // No push after a fall. If not, the bee flies into the same hole again.
      if (!b.hearts.dead) { b.vx = 0; b.vy = 0; b.hurtUntil = 0; }
    }
    if (this.beeGone || this.ended) return;
    if (b.body.blocked.down && this.cell(b.x, b.body.bottom + 10) === '#' && this.cell(b.x - 40, b.body.bottom + 10) === '#' && this.cell(b.x + 40, b.body.bottom + 10) === '#' && !this.spikes.some((s) => Math.abs(s.x - b.x) < 110 && Math.abs(s.y - b.y) < 90)) b.safe = { x: b.x, y: b.y };
    for (const s of this.spikes) if (this.beeTouches(s)) this.hurtBee(T.spikeDamage, s.x, false);
    for (const f of this.flowers) {
      if (!f.full && f.arena && now > f.backAt) { f.full = true; fit(f.img, `flower_full_${f.place}`); }
      if (f.full && this.beeTouches({ x: f.x, y: f.y - 4, w: 56, h: 62 })) {
        f.full = false;
        f.backAt = now + T.honey.arenaRefillMs;
        fit(f.img, `flower_empty_${f.place}`);
        b.honey.collect();
        if (!f.arena && !f.counted) { f.counted = true; this.flowerCount++; }
        audio.sfx('collect');
        this.fx.burst('spark', 5, f.x, f.y, 120, { life: 0.4 });
      }
    }
    // Where the bee can fly, a checkpoint works at every height.
    for (const p of this.posts) if (!p.on && this.beeTouches(this.placeAt(p.x) === 'cave' ? { x: p.x, y: p.y - 30, w: 70, h: 190 } : { x: p.x, y: this.map.height / 2, w: 70, h: this.map.height + 200 })) {
      p.on = true;
      fit(p.img, 'checkpoint_on');
      this.spawn = { x: p.x, y: p.y };
      b.hearts.refill();
      audio.sfx('checkpoint');
      this.fx.spark(p.x, p.y - 40);
    }
    this.map.talks.forEach((t, i) => { if (!this.talked.has(i) && b.x > t.x) { this.talked.add(i); this.host.say(t.line); } });
    this.runSwitches();
    this.runSleeper();
    this.runDoors();
    if (this.exit?.open && this.beeTouches({ x: this.exit.x, y: this.exit.y - 30, w: 60, h: 110 })) this.win();
    else if (this.exit && !this.exit.open && now > this.nextHint && this.beeTouches({ x: this.exit.x, y: this.exit.y - 30, w: 100, h: 120 })) this.explainGoal();
  }
  private explainGoal(): void {
    this.nextHint = this.now + 6000;
    audio.sfx('empty');
    if (this.run.rule === 'flowers') { const n = flowersNeeded(this.flowerTotal) - this.flowerCount; this.host.tell(`The door is closed. Find ${n} more ${n === 1 ? 'flower' : 'flowers'}!`, 3200); }
    else { const n = this.left(); this.host.tell(`The door is closed. Beat ${n} more ${n === 1 ? 'enemy' : 'enemies'}!`, 3200); }
  }

  private runSwitches(): void {
    const b = this.bee;
    for (const s of this.switches) {
      if (s.kind === 'button') {
        const on = this.beeTouches(s.box) || this.crates.some((c) => hits(c.rect, s.box));
        if (on !== s.on) { s.on = on; audio.sfx('button'); this.link(s); }
        continue;
      }
      const touch = this.beeTouches(s.box);
      const was = this.touching.has(s);
      if (touch && !was) {
        this.touching.add(s);
        if (s.kind === 'lever') { if (!s.on) { s.on = true; audio.sfx('lever'); this.link(s); this.fx.spark(s.x, s.y, 5); } }
        else {
          audio.sfx('bell');
          s.ring();
          for (const c of this.crates) if (c.chunk === s.chunk) { this.fx.dust(c.x, c.y); c.goHome(); if (hits(c.rect, b.rect)) b.place(c.x, c.y - 56); this.fx.dust(c.x, c.y); }
        }
      } else if (!touch && was) this.touching.delete(s);
    }
    // A door does not close on the bee or on a box.
    for (const d of this.doors) if (d.open && this.closing.has(d) && !this.inDoor(d)) { this.closing.delete(d); d.set(false); }
  }
  private touching = new Set<Switch>();
  private closing = new Set<Door>();
  private inDoor(d: Door): boolean {
    const box = { x: d.x, y: d.spot.y + d.spot.h / 2, w: TILE + 8, h: d.spot.h };
    return hits(this.bee.rect, box) || this.crates.some((c) => hits(c.rect, box));
  }
  private link(s: Switch): void {
    for (const l of this.map.links) {
      if (l.from[0] !== s.cell[0] || l.from[1] !== s.cell[1]) continue;
      for (const [c, r] of l.to) {
        for (const p of this.platforms) if (p.spot.cell[0] === c && p.spot.cell[1] === r) p.on = s.on;
        const door = this.doors.find((d) => d.spot.cells.some((q) => q[0] === c && q[1] === r));
        if (!door) continue;
        const open = this.map.links.some((k) => k.to.some((q) => q[0] === c && q[1] === r) && this.switches.some((w) => w.on && w.cell[0] === k.from[0] && w.cell[1] === k.from[1]));
        if (open) { this.closing.delete(door); door.set(true); } else this.closing.add(door);
      }
    }
  }

  private left(): number { return this.enemies.filter((q) => q.counted).length; }

  private runDoors(): void {
    const b = this.bee;
    if (!this.opened) {
      this.opened = isExitOpen(this.run.rule, { flowers: this.flowerCount, flowersTotal: this.flowerTotal, enemiesLeft: this.left() });
      if (this.opened) {
        if (this.exit) { this.exit.open = true; fit(this.exit.img, 'exit_open'); }
        for (const d of this.doors) if (d.spot.kind === 'bossdoor') d.set(true, this.run.rule === 'open');
        if (this.run.rule !== 'open') { audio.sfx('exitOpen'); this.host.say('door_open'); }
      }
    }
    for (const d of this.doors) {
      if (d.spot.kind === 'bossdoor') {
        if (!this.opened && this.now > this.nextHint && Math.abs(d.x - b.x) < 90) this.explainGoal();
        if (this.boss && !this.fighting && !this.boss.down && this.opened && b.x > d.spot.x + TILE * 2.4) this.startFight(d);
      }
      if (d.spot.kind === 'gate' && this.run.endless && !d.open) {
        const left = this.enemies.filter((q) => q.counted && q.chunk < d.spot.chunk).length;
        if (left === 0) d.set(true);
        else if (this.now > this.nextHint && Math.abs(d.x - b.x) < 90) { this.nextHint = this.now + 5000; audio.sfx('empty'); this.host.tell(`Beat ${left} more to open the gate!`, 2600); }
      }
    }
  }

  // ---------------------------------------------------------------- the sleeping bear
  private runSleeper(): void {
    const s = this.sleeper;
    if (!s || s.state === 'done') return;
    const b = this.bee;
    if (s.state === 'sleep') {
      if (this.now > this.nextSnore) { this.nextSnore = this.now + 2300; if (Math.abs(s.x - b.x) < 900) audio.sfx('snore'); }
      if (Math.abs(b.x - s.x) < 120 || b.x > s.x) this.alarm();
      return;
    }
    if (s.state === 'fight') {
      const alive = this.enemies.filter((q) => q.chunk === s.chunk).length;
      if (s.left > 0 && alive - (this.woken?.alive ? 1 : 0) < T.siren.atOnce && this.now > this.nextBear) {
        this.nextBear = this.now + 1300;
        const gates = this.doors.filter((d) => d.spot.kind === 'gate').map((d) => d.x).sort((p, q) => p - q);
        const x = s.left % 2 ? gates[gates.length - 1]! - 90 : gates[0]! + 90;
        const q = this.addEnemy('bear', x, s.y, s.chunk);
        this.fx.dust(q.x, q.y, 9);
        s.left--;
      } else if (s.left === 0 && alive === 0) {
        s.state = 'done';
        for (const d of this.doors) if (d.spot.kind === 'gate') d.set(true);
        audio.sfx('exitOpen');
      }
    }
  }
  private nextBear = 0;
  private woken: Enemy | null = null;
  private stuckSaid = false;
  /** The bee starts again outside of the gates, so they must open. The bears that are left come at the next alarm. */
  private sleepAgain(): void {
    const s = this.sleeper;
    if (!s || (s.state !== 'alarm' && s.state !== 'fight')) return;
    const alive = this.enemies.filter((q) => q.chunk === s.chunk);
    if (s.state === 'fight') s.left = Math.max(0, s.left + alive.length - (this.woken?.alive ? 1 : 0));
    for (const q of alive) this.removeEnemy(q);
    s.state = 'sleep';
    fit(s.img, 'bear_sleep');
    s.img.setY(s.y + 32 - 54).setVisible(true).setRotation(0);
    s.zzz.setVisible(true);
    for (const d of this.doors) if (d.spot.kind === 'gate') d.set(true, true);
    audio.music(null);
  }
  private alarm(): void {
    const s = this.sleeper!;
    s.state = 'alarm';
    s.zzz.setVisible(false);
    fit(s.img, 'bear_alarm');
    s.img.setY(s.y + 32 - 54);
    audio.sfx('siren');
    this.shake(8);
    this.host.say('forest_siren');
    this.after(400, () => { for (const d of this.doors) if (d.spot.kind === 'gate') d.set(false); });
    this.after(2500, () => {
      if (s.state !== 'alarm') return;
      s.state = 'fight';
      s.img.setVisible(false);
      this.woken = this.addEnemy('bear', s.x, s.y, s.chunk);
      audio.music('forest');
    });
  }

  // ---------------------------------------------------------------- boss fight
  private startFight(door: Door): void {
    const boss = this.boss!, bee = this.bee;
    this.fighting = true;
    door.set(false);
    bee.armed = true;
    const go = () => {
      this.frozen = false;
      this.skipIntro = null;
      boss.img.setVisible(true);
      if (this.kingBee) { const k = this.kingBee; this.kingBee = null; this.fx.dust(k.x, k.y, 8); k.destroy(); }
      boss.begin();
      audio.music(boss.kind === 'king' ? 'king' : 'boss');
      if (boss.kind === 'bear') this.host.say('boss_bear');
      if (boss.kind === 'bat') this.host.say('boss_bat');
      if (boss.kind === 'king') {
        this.host.say('king_fight');
        this.after(2600, () => { if (this.fighting && this.boss && !this.boss.down) this.host.say('king_quake'); });
      }
    };
    if (boss.kind !== 'king' || this.run.endless || this.introDone) { this.introDone = true; go(); return; }
    // The Bear King lands on the bee king.
    this.introDone = true;
    this.frozen = true;
    audio.music(null);
    const king = this.kingBee!;
    let done = false;
    const end = () => { if (!done) { done = true; boss.place(boss.x, this.arena!.floor - 92); go(); } };
    this.after(700, () => { if (done) return; audio.sfx('warn'); boss.place(king.x, 60); boss.img.setVisible(true); });
    const land = () => {
      if (done) return;
      if (!boss.grounded) { this.after(30, land); return; }
      audio.sfx('quake');
      this.shake(14);
      this.fx.dust(king.x, king.y + 30, 12);
      this.fx.drops(king.x, king.y);
      fit(king, 'beeking_down').setDepth(13).setY(this.arena!.floor - 40).setX(king.x - 130);
      this.host.say('king_fall');
      // A tap skips the rest only after the landing. If not, a player who taps Up to fly misses the scene.
      this.after(900, () => { if (!done) this.skipIntro = end; });
      this.after(2600, end);
    };
    this.after(900, land);
  }
  private bossDown(): void {
    const boss = this.boss!;
    this.score += 1;
    this.beeGone = true;
    this.host.won(this.bee.honey.amount);
    audio.music(null);
    for (const q of [...this.enemies]) if (q.helper) { this.fx.dust(q.x, q.y); this.removeEnemy(q); }
    this.clearShots();
    for (let i = 0; i < 8; i++) this.after(i * 190, () => { if (boss.alive) { this.fx.spark(boss.x + (Math.random() - 0.5) * 150, boss.y + (Math.random() - 0.5) * 150, 8); this.shake(6); } });
    this.after(1600, () => { this.fx.dust(boss.x, boss.y, 16); this.fx.spark(boss.x, boss.y, 16); this.walkers.remove(boss.zone); boss.destroy(); this.boss = null; this.bee.armed = false; });
    this.after(2100, () => this.win());
  }

  // ---------------------------------------------------------------- losing and winning
  private die(): void {
    this.beeGone = true;
    audio.sfx('lose');
    this.bee.vy = -420;
    this.darkUntil = 0;
    if (this.run.endless) { this.host.endlessScore(this.score); this.score = 0; }
    this.after(1300, () => this.respawn());
  }
  private respawn(): void {
    const b = this.bee;
    const lost = b.honey.loseSome();
    b.hearts.refill();
    b.hearts.protect(this.now, 2200);
    b.place(this.spawn.x, this.spawn.y + 6);
    b.safe = { ...this.spawn };
    this.beeGone = false;
    this.clearShots();
    this.fx.clear();
    for (const q of [...this.enemies]) if (q.helper) this.removeEnemy(q); else q.goHome();
    for (const c of this.crates) if (!this.switches.some((s) => s.kind === 'button' && s.on && hits(c.rect, s.box))) c.goHome();
    this.sleepAgain();
    if (this.fighting && this.boss) {
      this.fighting = false;
      this.boss.reset();
      b.armed = false;
      for (const d of this.doors) if (d.spot.kind === 'bossdoor') d.set(true, true);
      for (const f of this.flowers) if (f.arena) f.backAt = 0;
      audio.music(PLACE_TRACK[this.placeAt(b.x)]);
    }
    this.host.say('lose1');
    if (lost > 0) this.fx.burst('honeyblob', 3, b.x, b.y, 150, { g: 700, life: 0.6, up: 120, size: 0.6 });
  }
  private clearShots(): void { for (const s of this.shots) s.img.destroy(); this.shots = []; }
  private win(): void {
    if (this.ended) return;
    this.ended = true;
    this.beeGone = true;
    this.host.won(this.bee.honey.amount);
    audio.music(null);
    audio.sfx('win');
    this.fx.spark(this.bee.x, this.bee.y, 14);
    this.after(1300, () => { this.paused = true; this.host.finish({ honey: this.bee.honey.amount, hearts: this.bee.hearts.now, score: this.score }); });
  }

  // ---------------------------------------------------------------- picture
  private render(dt: number): void {
    const b = this.bee;
    b.render(this.now);
    for (const q of this.enemies) q.render();
    this.boss?.render();
    for (const p of this.platforms) p.render();
    for (const c of this.crates) c.draw(-2);
    for (const s of this.switches) s.render(dt, this.now);
    for (const d of this.doors) d.render(dt);
    for (const s of this.shots) {
      s.img.setPosition(s.x, s.y);
      if (s.kind === 'sting') s.img.setRotation(Math.atan2(s.vy, s.vx));
      else if (s.kind === 'log') s.img.setRotation(this.now / 90);
    }
    for (const f of this.flowers) f.img.setRotation(Math.sin(this.now / 700 + f.x) * 0.06);
    if (this.sleeper?.state === 'sleep') this.sleeper.zzz.setPosition(this.sleeper.x + 34 + Math.sin(this.now / 600) * 6, this.sleeper.y - 66 - ((this.now / 30) % 26)).setAlpha(1 - ((this.now / 30) % 26) / 30);
    else if (this.sleeper?.state === 'alarm') this.sleeper.img.setRotation(Math.sin(this.now / 25) * 0.05);
    this.stage.render(b.x, Math.min(b.y, this.map.height), b.facing, dt);
    const darkLeft = this.darkUntil - this.now;
    if (darkLeft > 0) {
      const v = this.stage.view, size = 2.4 * Math.hypot(v.w, v.h);
      this.dark.setVisible(true).setPosition(b.x, b.y).setDisplaySize(size, size).setAlpha(Math.min(1, darkLeft / 350));
    } else this.dark.setVisible(false);
    const quiet = !!this.sleeper && this.sleeper.state !== 'done';
    this.host.hud({
      hearts: b.hearts.now, honey: b.honey.amount, honeyOn: this.run.n !== 1,
      goal: this.fighting || quiet || this.run.rule === 'open' || this.run.endless ? null
        : this.run.rule === 'flowers' ? { icon: 'flower', now: this.flowerCount, need: flowersNeeded(this.flowerTotal) }
        : { icon: 'bear', now: this.enemyTotal - this.left(), need: this.enemyTotal },
      boss: this.fighting && this.boss ? { name: bossName(this.boss.kind), now: this.boss.lives, max: this.boss.max } : null,
      canFly: this.placeAt(b.x) !== 'cave', shooting: b.armed, score: this.run.endless ? this.score : null,
    });
  }

  /** What a test robot can see. */
  state() {
    const b = this.bee;
    return {
      n: this.run.n, now: this.now, ended: this.ended, frozen: this.frozen, beeGone: this.beeGone, fighting: this.fighting, opened: this.opened, falls: this.falls, score: this.score,
      bee: { x: b.x, y: b.y, vx: b.vx, vy: b.vy, grounded: b.grounded, facing: b.facing, hearts: b.hearts.now, honey: b.honey.amount, armed: b.armed, safe: b.hearts.isSafe(this.now), safeLeft: b.hearts.safeLeft(this.now), hurt: Math.max(0, b.hurtUntil - this.now), ...b.air(this.now) },
      canFly: this.placeAt(b.x) !== 'cave', place: this.placeAt(b.x), dark: this.darkUntil > this.now,
      flowers: this.flowers.map((f) => ({ x: f.x, y: f.y, full: f.full, arena: f.arena })), flowerCount: this.flowerCount, flowerTotal: this.flowerTotal,
      enemies: this.enemies.map((q) => ({ kind: q.kind, x: q.x, y: q.y, vx: q.vx, vy: q.vy, state: q.state, left: q.left, stuck: q.stuck, helper: q.helper, chunk: q.chunk })),
      boss: this.boss ? { kind: this.boss.kind, x: this.boss.x, y: this.boss.y, vx: this.boss.vx, vy: this.boss.vy, left: this.boss.left, grounded: this.boss.grounded, lives: this.boss.lives, state: this.boss.state, attack: this.boss.attack, safe: this.boss.safe, stuck: this.boss.stuck } : null,
      arena: this.arena, shots: this.shots.map((s) => ({ kind: s.kind, x: s.x, y: s.y, vx: s.vx, vy: s.vy, g: s.g, r: s.r })),
      posts: this.posts.map((p) => ({ x: p.x, y: p.y, on: p.on })), warn: this.diff.warn, speed: this.diff.speed,
      spikes: this.spikes.map((k) => ({ x: k.x, y: k.y })),
      crates: this.crates.map((c) => ({ x: c.x, y: c.y, chunk: c.chunk })),
      platforms: this.platforms.map((p) => ({ x: p.body.x, y: p.body.y, w: p.spot.w, on: p.on, vx: p.body.velocity.x, vy: p.body.velocity.y, t: p.t, period: p.spot.period, x0: p.spot.x0, y0: p.spot.y0, x1: p.spot.x1, y1: p.spot.y1 })),
      doors: this.doors.map((d) => ({ kind: d.spot.kind, x: d.x, open: d.open, chunk: d.spot.chunk, top: d.spot.y / TILE, rows: d.spot.h / TILE })),
      switches: this.switches.map((s) => ({ kind: s.kind, x: s.x, y: s.y, on: s.on, chunk: s.chunk })),
      exit: this.exit ? { x: this.exit.x, y: this.exit.y, open: this.exit.open } : null,
      sleeper: this.sleeper ? { x: this.sleeper.x, state: this.sleeper.state, left: this.sleeper.left } : null,
      chunk: spanAt(this.map, b.x).index, width: this.map.width,
    };
  }
  sfx(name: Sfx): void { audio.sfx(name); }
}
