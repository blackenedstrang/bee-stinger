import Phaser from 'phaser';
import { artSize, fit, picture } from './textures';

export interface Box { x: number; y: number; w: number; h: number }
export const hits = (a: Box, b: Box): boolean => Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;

/**
 * An invisible collision box with a picture that follows it.
 * x and y are the centre of the box. The picture stands on the bottom edge of the box.
 */
export class Actor {
  readonly zone: Phaser.GameObjects.Zone;
  readonly body: Phaser.Physics.Arcade.Body;
  readonly img: Phaser.GameObjects.Image;
  facing: 1 | -1 = 1;
  alive = true;
  squash = 0;
  protected key: string;
  /** True: the picture is centred on the box (flyers). False: it stands on the floor of the box. */
  centred = false;

  constructor(protected scene: Phaser.Scene, x: number, y: number, readonly w: number, readonly h: number, key: string, depth: number) {
    this.zone = scene.add.zone(x, y, w, h);
    scene.physics.add.existing(this.zone);
    this.body = this.zone.body as Phaser.Physics.Arcade.Body;
    this.body.setAllowGravity(false);
    this.key = key;
    this.img = picture(scene, x, y, key, depth);
  }
  get x(): number { return this.body.center.x; }
  get y(): number { return this.body.center.y; }
  get rect(): Box { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
  get grounded(): boolean { return this.body.blocked.down || this.body.touching.down; }
  get vx(): number { return this.body.velocity.x; }
  set vx(v: number) { this.body.velocity.x = v; }
  get vy(): number { return this.body.velocity.y; }
  set vy(v: number) { this.body.velocity.y = v; }

  place(x: number, y: number): void {
    this.body.reset(x, y);
    this.body.setVelocity(0, 0);
  }
  show(key: string): void {
    if (this.key !== key) { this.key = key; fit(this.img, key); }
  }
  /** Moves the picture to the box. Call it after the physics step. */
  draw(bobY = 0, tilt = 0): void {
    const s = artSize(this.key);
    const sx = (s.w / this.img.frame.width) * (1 + this.squash * 0.25);
    const sy = (s.h / this.img.frame.height) * (1 - this.squash * 0.25);
    this.img.setScale(sx, sy).setFlipX(this.facing < 0).setRotation(tilt);
    const y = this.centred ? this.y + bobY : this.body.bottom - (s.h * (1 - this.squash * 0.25)) / 2 + 2 + bobY;
    this.img.setPosition(this.x, y);
    this.squash *= 0.86;
  }
  destroy(): void {
    this.alive = false;
    this.zone.destroy();
    this.img.destroy();
  }
}
