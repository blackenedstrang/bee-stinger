import type Phaser from 'phaser';
import { audio } from '../audio';
import { Hearts, Honey, clamp } from '../core/rules';
import { TUNING } from '../core/tuning';
import type { Place } from '../core/types';
import { Actor } from './actor';
import { fit, picture } from './textures';

const B = TUNING.bee;

export interface Pad { x: number; y: number; up: boolean; sting: boolean; sticky: boolean }

export class Bee extends Actor {
  hearts = new Hearts();
  honey: Honey;
  armed = false;
  stingUntil = 0;
  hurtUntil = 0;
  dropUntil = 0;
  flapping = false;
  private nextSting = 0;
  private floatLeft = 0;
  private lastGround = 0;
  private jumpWanted = -1e9;
  private upBefore = false;
  private jumping = false;
  private wings: Phaser.GameObjects.Image[];
  private crown: Phaser.GameObjects.Image | null = null;
  private t = 0;
  /** Last place on firm ground. The bee comes back here after a fall out of the world. */
  safe: { x: number; y: number };

  constructor(scene: Phaser.Scene, x: number, y: number, honey: number, crowned: boolean) {
    super(scene, x, y, 40, 40, 'bee_idle', 12);
    this.honey = new Honey(honey);
    this.wings = [picture(scene, x, y, 'bee_wing', 11).setOrigin(0.5, 1), picture(scene, x, y, 'bee_wing', 13).setOrigin(0.5, 1)];
    if (crowned) this.crown = picture(scene, x, y, 'crown', 13);
    this.safe = { x, y };
  }

  move(pad: Pad, dt: number, now: number, place: Place, frozen: boolean): void {
    this.t += dt;
    const p = frozen ? { x: 0, y: 0, up: false } : pad;
    const grounded = this.grounded;
    const canFly = place !== 'cave';
    const g = B.gravity * (place === 'moon' ? B.moonGravityScale : 1);
    if (now >= this.hurtUntil) {
      const want = Math.abs(p.x) < 0.15 ? 0 : p.x * B.walkSpeed * (grounded || !canFly ? 1 : 1.18);
      const rate = (want === 0 ? B.drag : B.accel) * dt;
      this.vx += clamp(want - this.vx, -rate, rate);
      if (Math.abs(p.x) > 0.15) this.facing = p.x > 0 ? 1 : -1;
    }
    if (grounded) {
      this.lastGround = now;
      this.floatLeft = B.floatMs;
      this.jumping = false;
    }
    this.flapping = false;
    const pressed = p.up && !this.upBefore;
    this.upBefore = p.up;
    if (canFly) {
      if (p.up) {
        this.vy = Math.max(-B.maxRise, this.vy - B.riseAccel * dt);
        this.flapping = true;
      } else {
        this.vy += g * dt;
        const max = p.y > 0.5 ? B.diveSpeed : B.sinkSpeed;
        if (!grounded && this.vy > max) this.vy = Math.max(max, this.vy - 2600 * dt);
      }
    } else {
      if (pressed) this.jumpWanted = now;
      if (now - this.jumpWanted < B.jumpBufferMs && now - this.lastGround < B.coyoteMs && !this.jumping) {
        this.vy = -B.jumpSpeed;
        this.jumping = true;
        this.jumpWanted = -1e9;
        this.squash = -0.8;
        audio.sfx('jump');
      } else {
        this.vy += g * dt;
        if (this.jumping && !p.up && this.vy < -200) this.vy *= 0.86;
        if (p.up && this.vy > B.floatSpeed && this.floatLeft > 0 && !grounded) {
          this.vy = B.floatSpeed;
          this.floatLeft -= dt * 1000;
          this.flapping = true;
        }
        this.vy = Math.min(this.vy, B.maxFall);
      }
    }
    if (this.flapping) audio.sfx('buzz');
    if (p.y > 0.75 && grounded) this.dropUntil = now + 220;
  }

  /** How far a jump is. Only the test robot reads it. */
  air(now: number): { jumping: boolean; floatLeft: number; sinceGround: number } { return { jumping: this.jumping, floatLeft: this.floatLeft, sinceGround: now - this.lastGround }; }

  tryCloseSting(now: number): boolean {
    if (now < this.nextSting) return false;
    this.nextSting = now + TUNING.sting.cooldownMs;
    this.stingUntil = now + TUNING.sting.activeMs;
    this.vx = this.facing * Math.max(Math.abs(this.vx), TUNING.sting.lunge);
    audio.sfx('sting');
    return true;
  }
  tryShoot(now: number): boolean {
    if (now < this.nextSting) return false;
    if (!this.honey.spend(TUNING.honey.shotCost)) return false;
    this.nextSting = now + TUNING.shot.cooldownMs;
    this.vx -= this.facing * 60;
    this.squash = 0.5;
    audio.sfx('shoot');
    return true;
  }
  canAct(now: number): boolean { return now >= this.nextSting; }
  stingBox(): { x: number; y: number; w: number; h: number } {
    const r = TUNING.sting.reach;
    return { x: this.x + this.facing * (r / 2), y: this.y + 4, w: r + 20, h: 64 };
  }
  knock(fromX: number, now: number): void {
    this.hurtUntil = now + 260;
    this.vx = (this.x < fromX ? -1 : 1) * 260;
    this.vy = -230;
  }

  render(now: number): void {
    const blink = this.hearts.isSafe(now) && !this.hearts.dead && Math.floor(now / 90) % 2 === 0;
    const air = !this.grounded;
    const key = now < this.hurtUntil ? 'bee_hurt' : now < this.stingUntil ? 'bee_sting' : this.armed ? 'bee_armed' : air ? 'bee_fly' : 'bee_idle';
    this.show(key);
    const walk = !air && Math.abs(this.vx) > 30;
    const bob = walk ? -Math.abs(Math.sin(this.t * 14)) * 5 : Math.sin(this.t * 3) * 1.5;
    const tilt = air ? clamp(this.vx / 900, -0.25, 0.25) : 0;
    this.draw(bob, tilt);
    this.img.setAlpha(blink ? 0.35 : 1);
    const beat = Math.sin(this.t * (this.flapping || air ? 60 : 9)) * (this.flapping || air ? 0.65 : 0.12);
    this.wings.forEach((w, i) => {
      w.setPosition(this.img.x - this.facing * (6 - i * 5), this.img.y - 14);
      w.setRotation((-0.55 - i * 0.25 + beat * (i ? 1 : -0.8)) * this.facing).setFlipX(this.facing < 0).setAlpha(blink ? 0.2 : 0.85);
    });
    if (this.crown) { fit(this.crown, 'crown'); this.crown.setPosition(this.img.x + this.facing * 8, this.img.y - 34).setAlpha(blink ? 0.35 : 1); }
  }
  setVisible(v: boolean): void { this.img.setVisible(v); this.wings.forEach((w) => w.setVisible(v)); this.crown?.setVisible(v); }
}
