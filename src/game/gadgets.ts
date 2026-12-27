import type Phaser from 'phaser';
import { audio } from '../audio';
import type { DoorSpot, PlatformSpot } from '../core/level';
import { platformPhase } from '../core/rules';
import { TILE } from '../core/tuning';
import { Actor } from './actor';
import { artSize, picture } from './textures';

export class Door {
  readonly zone: Phaser.GameObjects.Zone;
  readonly body: Phaser.Physics.Arcade.StaticBody;
  private imgs: Phaser.GameObjects.Image[] = [];
  open = false;
  private part = 0;
  constructor(scene: Phaser.Scene, readonly spot: DoorSpot) {
    this.zone = scene.add.zone(spot.x + spot.w / 2, spot.y + spot.h / 2, spot.w - 12, spot.h);
    scene.physics.add.existing(this.zone, true);
    this.body = this.zone.body as Phaser.Physics.Arcade.StaticBody;
    for (let y = 0; y < spot.h; y += TILE) this.imgs.push(picture(scene, spot.x + 32, spot.y + y + 32, spot.kind, 3));
  }
  get x(): number { return this.spot.x + this.spot.w / 2; }
  set(open: boolean, silent = false): void {
    if (open === this.open) return;
    this.open = open;
    this.body.enable = !open;
    if (!silent) audio.sfx('door');
  }
  render(dt: number): void {
    this.part += ((this.open ? 1 : 0) - this.part) * Math.min(1, dt * 9);
    this.imgs.forEach((img, i) => {
      const from = this.spot.y + i * TILE + 32;
      img.setY(from - this.part * (this.spot.h - 14)).setAlpha(1 - this.part * 0.75);
    });
  }
}

export class Platform {
  readonly zone: Phaser.GameObjects.Zone;
  readonly body: Phaser.Physics.Arcade.Body;
  private imgs: Phaser.GameObjects.Image[] = [];
  private t = 0;
  on: boolean;
  constructor(scene: Phaser.Scene, readonly spot: PlatformSpot) {
    this.on = !spot.off;
    this.zone = scene.add.zone(spot.x0 + spot.w / 2, spot.y0 + 12, spot.w, 24);
    scene.physics.add.existing(this.zone);
    this.body = this.zone.body as Phaser.Physics.Arcade.Body;
    this.body.setAllowGravity(false).setImmovable(true);
    this.body.checkCollision.down = this.body.checkCollision.left = this.body.checkCollision.right = false;
    for (let x = 0; x < spot.w; x += TILE) this.imgs.push(picture(scene, spot.x0 + x + 32, spot.y0 + 12, 'platform', 4));
  }
  step(dt: number): void {
    if (this.on) this.t += dt;
    const k = platformPhase(this.t, this.spot.period);
    const nx = this.spot.x0 + (this.spot.x1 - this.spot.x0) * k, ny = this.spot.y0 + (this.spot.y1 - this.spot.y0) * k;
    this.body.setVelocity((nx - this.body.x) / dt, (ny - this.body.y) / dt);
  }
  render(): void {
    this.imgs.forEach((img, i) => img.setPosition(this.body.x + i * TILE + 32, this.body.y + 14).setTint(this.on ? 0xffffff : 0x9a9aa8));
  }
}

export class Crate extends Actor {
  push = 0;
  private wasAir = false;
  constructor(scene: Phaser.Scene, readonly home: { x: number; y: number }, readonly chunk: number) {
    super(scene, home.x, home.y, 58, 60, 'box', 6);
    this.place(home.x, home.y + 2);
    this.body.pushable = false;
  }
  step(dt: number, wantDir: number): void {
    this.vx = this.push !== 0 && Math.sign(wantDir) === this.push ? this.push * 120 : 0;
    this.push = 0;
    this.vy = Math.min(this.vy + 1150 * dt, 800);
    if (!this.grounded) this.wasAir = true;
    else if (this.wasAir) { this.wasAir = false; audio.sfx('button'); }
  }
  goHome(): void { this.place(this.home.x, this.home.y + 2); }
}

/** A button on the ground, a lever, or a bell. */
export class Switch {
  on = false;
  readonly img: Phaser.GameObjects.Image;
  private swing = 0;
  constructor(scene: Phaser.Scene, readonly kind: 'button' | 'lever' | 'bell', readonly x: number, readonly y: number, readonly chunk: number, readonly cell: [number, number]) {
    this.img = picture(scene, x, y, kind === 'button' ? 'button_up' : kind === 'lever' ? 'lever_off' : 'bell', 4);
  }
  get box(): { x: number; y: number; w: number; h: number } {
    return this.kind === 'button' ? { x: this.x, y: this.y + 20, w: 40, h: 26 } : { x: this.x, y: this.y, w: 44, h: 60 };
  }
  ring(): void { this.swing = 1; }
  render(dt: number, t: number): void {
    const key = this.kind === 'button' ? (this.on ? 'button_down' : 'button_up') : this.kind === 'lever' ? (this.on ? 'lever_on' : 'lever_off') : 'bell';
    if (this.img.texture.key !== key) { const s = artSize(key); this.img.setTexture(key).setDisplaySize(s.w, s.h); }
    if (this.swing > 0.01) { this.img.setRotation(Math.sin(t / 45) * 0.3 * this.swing); this.swing *= Math.exp(-dt * 3); }
  }
}
