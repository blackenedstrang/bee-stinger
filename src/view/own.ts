/** The own bee in the views from outside: it reads the rules and moves the hero model. */
import { wrap } from '../sim/math';
import type { Bee, News, WorldView } from '../sim/types';
import { wearHat } from './models/hats';
import { calm, makeHero, type HeroPose } from './models/hero';

export class OwnBee {
  private hero = makeHero();
  readonly root = this.hero.root;
  private size = 1; private yaw = 0; private was = 0; private held = false;
  private pose: HeroPose = calm();
  private hat = 0;
  /** A hat takes the place of the crown. Without a hat, the crown of the last level is back. */
  wear(hat: number): void { if (hat !== this.hat) { this.hat = hat; wearHat(this.root, hat); } }
  /** How large the bee is right now, for the bubble around it. */
  get scale(): number { return this.size; }

  news(n: News): void {
    if (n.type === 'hurt') this.pose.hurt = 0;
    // The honey of the player makes its sound without a place.
    else if (n.type === 'sfx' && (n.name === 'blob' || n.name === 'sculpt') && !n.at) this.pose.threw = 0;
  }
  clear(): void { this.pose.hurt = this.pose.threw = 9; this.held = false; }

  /** `soft`: the bee turns to where it goes, so its model turns a little slower than the rules. */
  update(b: Bee, dt: number, time: number, o: { armed: boolean; making: boolean; crowned: boolean; happy: boolean; soft: boolean }): void {
    // From the side the bee is far away, so it grows a little.
    this.size += ((o.soft ? 1.28 : 1) - this.size) * Math.min(1, dt * 6); this.root.scale.setScalar(this.size);
    const p = this.pose, off = wrap(b.yaw - this.yaw);
    this.yaw = o.soft && dt > 0 ? wrap(this.yaw + off * (1 - Math.exp(-15 * dt))) : b.yaw;
    p.turn = dt > 0 ? wrap(this.yaw - this.was) / dt : 0; this.was = this.yaw;
    if (this.held && !b.held) p.threw = 0;
    this.held = !!b.held;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    p.time = time; p.ahead = -s * b.vx - c * b.vz; p.side = c * b.vx - s * b.vz; p.up = b.vy;
    p.air = !b.grounded; p.fly = b.flying; p.fast = b.fast > 0; p.stung = b.stung; p.threw += dt; p.hurt += dt;
    p.armed = o.armed; p.making = o.making; p.crowned = o.crowned && !this.hat; p.happy = o.happy; p.holding = this.held; p.blind = b.blind > 0; p.safe = b.safe > 0;
    this.root.position.set(b.x, b.y, b.z); this.root.rotation.y = this.yaw;
    this.hero.pose(p);
  }
  private up = 0;
  /** Where the box is: in the paws, in front of the breast. From behind it is higher, because the head of the bee would hide it. */
  boxAt(b: Bee, high: boolean): { x: number; y: number; z: number; yaw: number; size: number } {
    this.up += ((high ? 0.62 : 0) - this.up) * 0.12;
    return { x: b.x - Math.sin(this.yaw) * 0.98 * this.size, y: b.y + (0.32 + this.up) * this.size, z: b.z - Math.cos(this.yaw) * 0.98 * this.size, yaw: this.yaw, size: 0.62 * this.size };
  }
}

/** The height of the floor under the bee, for its shadow: the ground, a platform, or the liquid in a pit. */
export function floorUnder(w: WorldView, x: number, y: number, z: number): number {
  const s = w.slice(z);
  let g = s.pit ? s.floor - 3.65 : w.ground(x, z);
  for (const p of w.pads) if (Math.abs(x - p.x) < p.w / 2 + 0.2 && Math.abs(z - p.z) < p.d / 2 + 0.2 && y > p.y - 0.7) g = Math.max(g, p.y);
  return g;
}
