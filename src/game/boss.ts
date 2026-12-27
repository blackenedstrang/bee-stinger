import type Phaser from 'phaser';
import { audio } from '../audio';
import { clamp } from '../core/rules';
import { TUNING } from '../core/tuning';
import type { BossKind } from '../core/types';
import { Actor } from './actor';
import { fit, picture } from './textures';
import type { World } from './world';

const C = TUNING.boss;
export interface Arena { x0: number; x1: number; top: number; floor: number }
type Attack = 'stomp' | 'leap' | 'quake' | 'charge' | 'throw' | 'blobs' | 'dive';
const ART_PREFIX: Record<BossKind, string> = { bear: 'gbear', bat: 'gbat', moon: 'mbear', king: 'king' };
const CYCLE: Record<BossKind, Attack[]> = {
  bear: ['stomp', 'throw', 'charge', 'stomp', 'throw'],
  bat: ['blobs', 'dive', 'dive'],
  moon: ['leap', 'charge', 'leap', 'leap'],
  king: ['quake', 'charge', 'quake', 'stomp', 'quake'],
};

export class Boss extends Actor {
  lives: number;
  readonly max: number;
  state = 'wait';
  attack: Attack | null = null;
  down = false;
  safeUntil = 0;
  stuckUntil = 0;
  private immuneUntil = 0;
  private until = 0;
  private step_ = 0;
  private wasAir = false;
  private thrown = 0;
  private nextSummon = 0;
  private t = 0;
  private warnImg: Phaser.GameObjects.Image | null = null;
  private readonly start: { x: number; y: number };

  constructor(private world: World, readonly kind: BossKind, x: number, y: number, private arena: Arena) {
    super(world.scene, x, kind === 'bat' ? y : arena.floor - 92, kind === 'bat' ? 150 : 140, kind === 'bat' ? 110 : 180, `${ART_PREFIX[kind]}_${kind === 'bat' ? 'fly1' : 'walk1'}`, 10);
    this.max = this.lives = kind === 'king' ? C.kingLives : C.lives;
    this.start = { x: this.x, y: this.y };
    this.facing = -1;
    this.centred = kind === 'bat';
  }
  get flying(): boolean { return this.kind === 'bat'; }
  get stuck(): boolean { return this.world.now < this.stuckUntil; }
  /** Time in ms until the state ends. */
  get left(): number { return Math.max(0, this.until - this.world.now); }
  get safe(): boolean { return this.world.now < this.safeUntil; }

  begin(): void {
    this.state = 'idle';
    this.until = this.world.now + 900;
    this.nextSummon = this.world.now + 4500;
  }
  reset(): void {
    this.lives = this.max;
    this.place(this.start.x, this.start.y);
    this.state = 'wait';
    this.attack = null;
    this.stuckUntil = this.safeUntil = this.immuneUntil = 0;
    this.step_ = 0;
    this.facing = -1;
  }
  stick(): boolean {
    const now = this.world.now;
    if (now < this.immuneUntil || this.down) return false;
    this.stuckUntil = now + TUNING.honey.bossStickyMs;
    this.immuneUntil = this.stuckUntil + TUNING.honey.bossStickyImmuneMs;
    this.squash = 0.4;
    this.state = 'idle';
    this.attack = null;
    this.until = this.stuckUntil + 500;
    audio.sfx('splat');
    return true;
  }
  /** Returns true if the shot took a life. */
  hit(): boolean {
    if (this.safe || this.down || this.state === 'wait') return false;
    this.lives--;
    this.safeUntil = this.world.now + C.hitSafeMs;
    this.squash = 0.5;
    if (this.lives <= 0) {
      this.down = true;
      this.vx = 0;
      audio.sfx('bossDown');
    } else audio.sfx('bossHit');
    return true;
  }

  step(dt: number): void {
    const w = this.world, bee = w.bee, now = w.now, a = this.arena;
    this.t += dt;
    const g = TUNING.bee.gravity * (this.kind === 'moon' ? TUNING.bee.moonGravityScale : 1);
    if (!this.flying || this.stuck || this.down) this.vy = Math.min(this.vy + g * dt, 1100);
    if (this.down || this.state === 'wait') { this.vx = 0; if (this.state === 'wait' && this.flying) this.vy = 0; return; }
    // The side walls of the arena.
    const half = this.w / 2 + 6;
    if (this.x < a.x0 + half && this.vx < 0) this.vx = 0;
    if (this.x > a.x1 - half && this.vx > 0) this.vx = 0;
    if (this.stuck) { this.vx = 0; return; }
    if (w.beeTouches({ x: this.x, y: this.y + 6, w: this.w - 26, h: this.h - 22 })) w.hurtBee(C.touchDamage, this.x, !this.flying);
    if (now > this.nextSummon) {
      const max = this.kind === 'king' ? C.kingHelpers : C.helpers;
      this.nextSummon = now + C.summonEveryMs * w.diff.gap;
      if (w.helperCount() < max) {
        audio.sfx('summon');
        w.summon(this.kind === 'bear' ? 'bear' : this.kind === 'moon' ? (Math.random() < 0.6 ? 'bear' : 'bat') : 'bat');
      }
    }
    const dx = bee.x - this.x;
    if (this.state === 'idle') {
      this.facing = dx > 0 ? 1 : -1;
      if (this.flying) this.hover(dt, dx);
      else this.vx = Math.abs(dx) > 90 ? this.facing * 70 * w.diff.speed : 0;
      if (now >= this.until && (this.flying || this.grounded)) this.pick();
      return;
    }
    if (this.state === 'warn') {
      this.vx = this.flying ? this.vx * 0.9 : 0;
      if (this.flying) this.vy = Math.sin(this.t * 30) * 30;
      this.facing = dx > 0 ? 1 : -1;
      if (now >= this.until) this.launch(dx);
      return;
    }
    if (this.state === 'rest') {
      this.vx = 0;
      if (this.flying) this.vy = Math.sin(this.t * 5) * 14;
      if (now >= this.until) this.toIdle();
      return;
    }
    this.act(dt, dx);
  }

  private toIdle(): void {
    this.state = 'idle';
    this.attack = null;
    this.until = this.world.now + C.attackGapMs * this.world.diff.gap;
  }
  private rest(ms: number): void { this.state = 'rest'; this.vx = 0; this.until = this.world.now + ms; }
  private pick(): void {
    const w = this.world, bee = w.bee;
    let next = CYCLE[this.kind][this.step_++ % CYCLE[this.kind].length]!;
    // No safe place: if the bee hides high up, the boss uses the attack that gets there.
    const high = this.body.top - bee.y > 60;
    if (high && this.kind === 'bear') next = 'throw';
    if (high && this.kind === 'moon') next = 'leap';
    if (high && this.kind === 'king') next = 'quake';
    this.attack = next;
    this.state = 'warn';
    this.until = w.now + C.warnMs * w.diff.warn;
    audio.sfx(next === 'blobs' ? 'screech' : 'warn');
  }
  private launch(dx: number): void {
    const w = this.world, bee = w.bee;
    this.state = 'attack';
    this.wasAir = false;
    this.thrown = 0;
    this.until = w.now + 3200;
    const jump = (v: number, vx: number) => { this.vy = -v; this.vx = vx; this.squash = -0.6; audio.sfx('dash'); };
    switch (this.attack) {
      case 'stomp': jump(C.jumpSpeed, clamp(dx * 0.9, -330, 330)); break;
      case 'leap': jump(810, clamp(dx * 0.75, -300, 300)); break;
      case 'quake': jump(C.kingJumpSpeed, clamp(dx * 0.65, -320, 320)); break;
      case 'charge': this.vx = this.facing * C.chargeSpeed * w.diff.speed; this.until = w.now + 1700; audio.sfx('dash'); break;
      case 'dive': {
        const d = Math.hypot(dx, bee.y - this.y) || 1;
        this.vx = (dx / d) * C.diveSpeed * w.diff.speed;
        this.vy = ((bee.y - this.y) / d) * C.diveSpeed * w.diff.speed;
        this.until = w.now + Math.min(1500, (d / C.diveSpeed) * 1000 + 120);
        audio.sfx('dash');
        break;
      }
      case 'throw': case 'blobs': this.vx = 0; this.vy = this.flying ? 0 : this.vy; break;
      default: this.toIdle();
    }
  }
  private act(dt: number, dx: number): void {
    const w = this.world, bee = w.bee, now = w.now;
    switch (this.attack) {
      case 'stomp': case 'leap': case 'quake': {
        if (!this.grounded) this.wasAir = true;
        if (this.wasAir && this.grounded) {
          w.fx.dust(this.x - 50, this.body.bottom); w.fx.dust(this.x + 50, this.body.bottom);
          this.squash = 0.7;
          if (this.attack === 'quake') {
            audio.sfx('quake');
            w.shake(12);
            if (bee.grounded) w.hurtBee(C.quakeDamage, this.x, false);
          } else {
            audio.sfx('stomp');
            w.shake(7);
            if (bee.grounded && Math.abs(dx) < this.w / 2 + 60) w.hurtBee(C.touchDamage, this.x, true);
          }
          this.rest(900);
        }
        break;
      }
      case 'charge':
        if (Math.abs(this.vx) < 20 || now >= this.until || this.body.blocked.left || this.body.blocked.right) { w.shake(4); this.rest(850); }
        break;
      case 'dive':
        this.facing = this.vx > 0 ? 1 : -1;
        if (now >= this.until || this.body.blocked.down) this.rest(1500);
        break;
      case 'throw': {
        const n = Math.floor((now - (this.until - 3200)) / 330);
        if (n > this.thrown && this.thrown < 3) {
          this.thrown++;
          w.throwLog(this.x - this.facing * 75, this.body.top - 5, bee.x + (this.thrown - 2) * 70, bee.y);
          this.squash = 0.3;
        }
        if (this.thrown >= 3) this.rest(900);
        break;
      }
      case 'blobs': {
        for (const o of [-110, 0, 110]) w.throwBlob(this.x + this.facing * 60, this.y + 10, bee.x + o, bee.y - Math.abs(o) * 0.3, TUNING.bearBat.blobSpeed * 1.25 * w.diff.speed);
        this.rest(700);
        break;
      }
      default: this.toIdle();
    }
    void dt;
  }
  private hover(dt: number, dx: number): void {
    const a = this.arena;
    const tx = clamp(this.world.bee.x - this.facing * 260, a.x0 + 120, a.x1 - 120), ty = a.floor - 235 + Math.sin(this.t * 1.6) * 40;
    this.vx += clamp((tx - this.x) * 1.2 - this.vx, -500 * dt, 500 * dt);
    this.vx = clamp(this.vx, -170, 170);
    this.vy += clamp((ty - this.y) * 2 - this.vy, -600 * dt, 600 * dt);
    void dx;
  }

  render(): void {
    const p = ART_PREFIX[this.kind], now = this.world.now;
    let k: string;
    if (this.down) k = 'hurt';
    else if (this.stuck) k = 'stuck';
    else if (this.safe && this.safeUntil - now > C.hitSafeMs - 380) k = 'hurt';
    else if (this.flying) {
      if (this.attack === 'dive' && this.state !== 'warn') k = this.state === 'rest' ? 'fly2' : 'dive';
      else if (this.state === 'warn') k = this.attack === 'blobs' ? 'screech' : 'dive';
      else k = Math.floor(this.t * 6) % 2 ? 'fly1' : 'fly2';
    } else if (this.state === 'warn') k = this.attack === 'throw' ? 'throw' : this.attack === 'charge' ? 'charge' : 'crouch';
    else if (this.state === 'attack') k = this.attack === 'charge' ? 'charge' : this.attack === 'throw' ? 'throw' : 'jump';
    else k = Math.abs(this.vx) > 8 && Math.floor(this.t * 4) % 2 ? 'walk2' : 'walk1';
    this.centred = this.flying && !this.stuck && !this.down;
    this.show(`${p}_${k}`);
    const shiver = this.state === 'warn' ? Math.sin(now / 16) * 2 : 0;
    this.draw(this.centred ? Math.sin(this.t * 6) * 5 : shiver, 0);
    this.img.setAlpha(this.safe && !this.down && Math.floor(now / 80) % 2 ? 0.55 : 1);
    if (this.state === 'warn') {
      this.warnImg ??= picture(this.scene, this.x, this.y, 'warn', 15);
      fit(this.warnImg, 'warn');
      this.warnImg.setPosition(this.x, this.body.top - 50);
    } else if (this.warnImg) { this.warnImg.destroy(); this.warnImg = null; }
  }
  override destroy(): void { this.warnImg?.destroy(); super.destroy(); }
}
