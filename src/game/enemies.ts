import type Phaser from 'phaser';
import { audio } from '../audio';
import { clamp } from '../core/rules';
import { TILE, TUNING } from '../core/tuning';
import { Actor } from './actor';
import { picture } from './textures';
import type { World } from './world';

export type EnemyKind = 'bear' | 'bat' | 'baby';

export abstract class Enemy extends Actor {
  abstract readonly kind: EnemyKind;
  readonly home: { x: number; y: number };
  helper = false;
  /** Index of the chunk where it lives. */
  chunk = 0;
  counted = true;
  stuckUntil = 0;
  state = 'idle';
  protected until = 0;
  protected t = Math.random() * 5;

  constructor(protected world: World, x: number, y: number, w: number, h: number, key: string) {
    super(world.scene, x, y, w, h, key, 10);
    this.home = { x, y };
    this.facing = -1;
  }
  get stuck(): boolean { return this.world.now < this.stuckUntil; }
  stick(ms: number): void {
    this.stuckUntil = this.world.now + ms;
    this.vx = 0;
    this.squash = 0.6;
    audio.sfx('splat');
  }
  protected set(state: string, ms: number): void { this.state = state; this.until = this.world.now + ms; }
  /** Time in ms until the state ends. */
  get left(): number { return Math.max(0, this.until - this.world.now); }
  protected get over(): boolean { return this.world.now >= this.until; }
  /** Goes back to where it started, for example after the bee lost all hearts. */
  goHome(): void { this.place(this.home.x, this.home.y); this.stuckUntil = 0; this.state = 'idle'; this.until = 0; }
  abstract step(dt: number): void;
  abstract render(): void;
}

export class Bear extends Enemy {
  readonly kind = 'bear' as const;
  private dir: 1 | -1 = -1;
  private wasAir = false;
  private warn: Phaser.GameObjects.Image | null = null;
  constructor(world: World, x: number, y: number) { super(world, x, y, 74, 92, 'bear_walk1'); }

  step(dt: number): void {
    const w = this.world, C = TUNING.bear, bee = w.bee, now = w.now;
    const moon = w.placeAt(this.x) === 'moon';
    this.t += dt;
    this.vy = Math.min(this.vy + TUNING.bee.gravity * (moon ? TUNING.bee.moonGravityScale : 1) * dt, 900);
    if (this.stuck) { this.vx = 0; this.state = 'idle'; return; }
    const dx = bee.x - this.x, dy = this.y - bee.y;
    const sees = Math.abs(dx) < C.sightX && !w.beeGone;
    if (this.state === 'crouch') {
      this.vx = 0;
      if (this.over) {
        this.facing = this.dir = dx > 0 ? 1 : -1;
        this.vy = -(moon ? C.moonHopSpeed : C.hopSpeed);
        this.vx = moon ? clamp(dx * 1.1, -260, 260) : this.dir * C.hopForward;
        this.squash = -0.7;
        this.wasAir = false;
        this.set('hop', 3000);
      }
      return;
    }
    if (this.state === 'hop') {
      if (!this.grounded) this.wasAir = true;
      const box = { x: this.x, y: this.y + 8, w: this.w + 22, h: this.h + 20 };
      if (w.beeTouches(box)) w.hurtBee(C.damage, this.x, true);
      if (this.grounded && this.wasAir) {
        audio.sfx('stomp');
        w.fx.dust(this.x, this.body.bottom);
        w.shake(moon ? 5 : 3);
        this.squash = 0.8;
        this.vx = 0;
        this.set('rest', C.restMs);
      }
      return;
    }
    if (this.state === 'rest') { this.vx = 0; if (this.over) this.state = 'idle'; return; }
    if (sees && Math.abs(dx) < C.stompRangeX * (moon ? 1.6 : 1) && dy < (moon ? 700 : 150) && dy > -120 && this.grounded) {
      this.vx = 0;
      this.facing = dx > 0 ? 1 : -1;
      this.set('crouch', C.crouchMs * w.diff.warn);
      this.squash = 0.4;
      audio.sfx('crouch');
      return;
    }
    if (sees && Math.abs(dx) > 30) this.dir = dx > 0 ? 1 : -1;
    else if (!sees && Math.abs(this.x - this.home.x) > TILE * 2.5) this.dir = this.x > this.home.x ? -1 : 1;
    if (this.grounded && !w.canWalk(this.x, this.body.bottom, this.dir, this.w / 2)) {
      if (sees) { this.vx = 0; this.facing = this.dir; return; }
      this.dir = -this.dir as 1 | -1;
    }
    this.facing = this.dir;
    this.vx = this.dir * C.walkSpeed * w.diff.speed * (sees ? 1.25 : 0.7);
    if (w.beeTouches(this.rect) && now > bee.hurtUntil) bee.vx += this.dir * 40;
  }
  render(): void {
    const w = this.world;
    if (this.stuck) this.show(Math.floor(w.now / 320) % 2 ? 'bear_stuck1' : 'bear_stuck2');
    else if (this.state === 'crouch') this.show('bear_crouch');
    else if (this.state === 'hop') this.show('bear_hop');
    else this.show(Math.abs(this.vx) > 5 && Math.floor(this.t * 5) % 2 ? 'bear_walk2' : 'bear_walk1');
    const shiver = this.state === 'crouch' ? Math.sin(w.now / 18) * 1.5 : 0;
    this.draw(shiver);
    if (this.state === 'crouch' && !this.stuck) {
      this.warn ??= picture(this.scene, this.x, this.y, 'warn', 15);
      this.warn.setPosition(this.x, this.body.top - 44);
    } else if (this.warn) { this.warn.destroy(); this.warn = null; }
    if (this.stuck && Math.floor(w.now / 640) % 2 === 0 && Math.floor((w.now - 17) / 640) % 2 === 1) audio.sfx('lick');
  }
  override destroy(): void { this.warn?.destroy(); this.warn = null; super.destroy(); }
}

/** The bear-bat of the caves. */
export class Bat extends Enemy {
  readonly kind = 'bat' as const;
  private nextThrow: number;
  private swoopUntil = 0;
  constructor(world: World, x: number, y: number) {
    super(world, x, y, 66, 54, 'bat_fly1');
    this.centred = true;
    this.nextThrow = world.now + 1200 + Math.random() * 900;
  }
  step(dt: number): void {
    const w = this.world, C = TUNING.bearBat, bee = w.bee, now = w.now;
    this.t += dt;
    if (this.stuck) { this.vx = 0; this.vy = Math.min(this.vy + 1100 * dt, 700); return; }
    const dx = bee.x - this.x, dy = bee.y - this.y;
    const sees = Math.hypot(dx, dy) < C.sight && !w.beeGone;
    if (w.beeTouches({ ...this.rect, w: this.w - 14, h: this.h - 12 })) w.hurtBee(C.damage, this.x, false);
    if (this.state === 'screech') {
      this.vx *= 0.9; this.vy *= 0.9;
      this.facing = dx > 0 ? 1 : -1;
      if (this.over) {
        w.throwBlob(this.x + this.facing * 24, this.y, bee.x, bee.y, C.blobSpeed * w.diff.speed);
        this.state = 'idle';
        this.nextThrow = now + C.throwEveryMs * w.diff.gap;
        this.swoopUntil = now + 1500;
      }
      return;
    }
    let tx = this.home.x + Math.sin(this.t * 0.8) * 80, ty = this.home.y + Math.sin(this.t * 1.7) * 18;
    let speed: number = C.speed;
    if (sees) {
      this.facing = dx > 0 ? 1 : -1;
      const swoop = now < this.swoopUntil;
      tx = bee.x - this.facing * (swoop ? 30 : C.keepDistance);
      ty = bee.y - (swoop ? 6 : 70) + Math.sin(this.t * 2.2) * 22;
      if (swoop) speed *= 1.25;
      if (now > this.nextThrow && Math.abs(dx) < C.sight * 0.9) {
        this.set('screech', C.screechMs * w.diff.warn);
        audio.sfx('screech');
        return;
      }
    }
    speed *= w.diff.speed;
    const d = Math.hypot(tx - this.x, ty - this.y) || 1;
    const k = Math.min(1, d / 60);
    this.vx += clamp(((tx - this.x) / d) * speed * k - this.vx, -420 * dt, 420 * dt);
    this.vy += clamp(((ty - this.y) / d) * speed * k - this.vy, -420 * dt, 420 * dt);
  }
  render(): void {
    if (this.stuck) this.show('bat_stuck');
    else if (this.state === 'screech') this.show('bat_screech');
    else this.show(Math.floor(this.t * 9) % 2 ? 'bat_fly1' : 'bat_fly2');
    this.centred = !this.stuck;
    this.draw(this.stuck ? 0 : Math.sin(this.t * 9) * 3, this.state === 'screech' ? Math.sin(this.world.now / 20) * 0.08 : 0);
  }
}

export class Baby extends Enemy {
  readonly kind = 'baby' as const;
  private fleeUntil = 0;
  constructor(world: World, x: number, y: number) {
    super(world, x, y, 36, 30, 'baby_fly1');
    this.centred = true;
  }
  step(dt: number): void {
    const w = this.world, C = TUNING.babyBat, bee = w.bee, now = w.now;
    this.t += dt;
    if (this.stuck) { this.vx = 0; this.vy = Math.min(this.vy + 1100 * dt, 600); return; }
    const dx = bee.x - this.x, dy = bee.y - this.y, d = Math.hypot(dx, dy) || 1;
    if (now > this.fleeUntil && w.beeTouches(this.rect)) {
      w.hurtBee(C.damage, this.x, false);
      this.fleeUntil = now + 1000;
    }
    let ax = this.home.x + Math.sin(this.t * 1.3) * 90 - this.x, ay = this.home.y + Math.sin(this.t * 2.6) * 34 - this.y;
    if (d < C.sight && !w.beeGone) { ax = dx; ay = dy + Math.sin(this.t * 6) * 50; this.facing = dx > 0 ? 1 : -1; }
    if (now < this.fleeUntil) { ax = -dx; ay = -120; }
    const n = Math.hypot(ax, ay) || 1, s = C.speed * w.diff.speed * Math.min(1, n / 40);
    this.vx += clamp((ax / n) * s - this.vx, -330 * dt, 330 * dt);
    this.vy += clamp((ay / n) * s - this.vy, -330 * dt, 330 * dt);
  }
  render(): void {
    this.show(Math.floor(this.t * 12) % 2 ? 'baby_fly1' : 'baby_fly2');
    this.draw(Math.sin(this.t * 12) * 2, clamp(this.vx / 700, -0.2, 0.2));
  }
}
