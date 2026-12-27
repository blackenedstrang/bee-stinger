import type Phaser from 'phaser';
import { picture } from './textures';

interface Bit { img: Phaser.GameObjects.Image; vx: number; vy: number; g: number; spin: number; life: number; max: number; size: number }

/** Small flying pictures: sparks, dust, drops. */
export class Fx {
  private bits: Bit[] = [];
  constructor(private scene: Phaser.Scene, private blood: () => boolean) {}

  burst(key: string, n: number, x: number, y: number, speed: number, o: { g?: number; life?: number; up?: number; size?: number } = {}): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      const v = speed * (0.6 + Math.random() * 0.6);
      const img = picture(this.scene, x, y, key, 16);
      const life = (o.life ?? 0.5) * (0.8 + Math.random() * 0.2);
      this.bits.push({ img, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up ?? 0), g: o.g ?? 0, spin: (Math.random() - 0.5) * 8, life, max: life, size: img.scaleX * (o.size ?? 1) });
    }
  }
  /** A few cartoon drops. They are gone after less than a second. The switch in the settings turns them off. */
  drops(x: number, y: number): void {
    if (this.blood()) this.burst('drop', 5, x, y, 130, { g: 700, life: 0.8, up: 120 });
  }
  spark(x: number, y: number, n = 7): void { this.burst('spark', n, x, y, 210, { life: 0.4 }); }
  dust(x: number, y: number, n = 6): void { this.burst('dust', n, x, y, 110, { life: 0.45, up: 40 }); }

  step(dt: number): void {
    for (const b of this.bits) {
      b.life -= dt;
      b.vy += b.g * dt;
      b.img.x += b.vx * dt;
      b.img.y += b.vy * dt;
      b.img.rotation += b.spin * dt;
      const k = Math.max(0, b.life / b.max);
      b.img.setAlpha(Math.min(1, k * 2)).setScale(b.size * (0.5 + 0.5 * k));
      if (b.life <= 0) b.img.destroy();
    }
    this.bits = this.bits.filter((b) => b.life > 0);
  }
  clear(): void { for (const b of this.bits) b.img.destroy(); this.bits = []; }
}
