/**
 * The controls of the side view. The pad speaks about the screen, but the rules want to know what the bee does: how far it turns and moves.
 * Right on the pad is forward on the way, left is back, up is away from the player, and down is toward the player.
 * The bee turns to where it goes, or to an enemy that is near. No camera and no page here, so the tests check it.
 */
import { PLAN } from '../sim/bossplan';
import { clamp, wrap, yawTo } from '../sim/math';
import { T } from '../sim/tuning';
import type { Bee, Boss, Foe, Input, Vec, WorldView } from '../sim/types';

export interface Move { x: number; z: number }
/** Turns the pad into a direction in the world. `way` is the yaw that points to the right side of the screen. */
export function padToWorld(x: number, z: number, way: number): Move {
  // Up on the pad goes away from the player: to the left side of the way.
  return { x: -Math.sin(way) * x - Math.cos(way) * z, z: -Math.cos(way) * x + Math.sin(way) * z };
}
/** The same back: what the pad must show, so that the bee moves in this direction. */
export function worldToPad(m: Move, way: number): { x: number; z: number } {
  return { x: -Math.sin(way) * m.x - Math.cos(way) * m.z, z: -Math.cos(way) * m.x + Math.sin(way) * m.z };
}
/** The movement of a bee that looks along `yaw`. It moves to its sides a little slower, and this evens it out. */
export function worldToBee(m: Move, yaw: number): { x: number; z: number } {
  const x = (Math.cos(yaw) * m.x - Math.sin(yaw) * m.z) / 0.8, z = -Math.sin(yaw) * m.x - Math.cos(yaw) * m.z, len = Math.max(1, Math.hypot(x, z));
  return { x: x / len, z: z / len };
}

const TURN = 9, TILT = 6, SEE = 16, SEE_BOSS = 34;
const heart = (f: Foe): Vec => ({ x: f.x, y: f.y + (f.kind === 'bear' ? 1.3 : f.kind === 'bat' ? 0.8 : 0.4), z: f.z });
const heartOf = (o: Boss): Vec => ({ x: o.x, y: o.y + PLAN[o.kind].size, z: o.z });

export class SideSteer {
  /** The tilt that the thumb or the mouse gives. It goes back to level by itself. */
  private tilt = 0; private calm = 9;
  private foe: Foe | Boss | null = null;
  /** The enemy that the bee watches. */
  get watched(): Foe | Boss | null { return this.foe; }

  /** `phase` is the phase of the world: the boss counts only in the fight. */
  step(pad: Input, w: WorldView & { phase: string }, way: number, dt: number): Input {
    const b = w.bee, s = w.slice(b.z);
    let m = padToWorld(pad.x, pad.z, way);
    // The own wall stops the bee a little earlier, because the camera needs a place between the wall and the bee.
    const gap = s.cx + s.half - b.x, slow = clamp((gap - 2.7) / 1.6, 0, 1);
    if (m.x > 0) m = { x: m.x * slow, z: m.z };
    const speed = Math.hypot(m.x, m.z);
    this.foe = this.pick(w, m, speed);
    this.calm = Math.abs(pad.lookY) > 1e-4 ? 0 : this.calm + dt;
    this.tilt = clamp(this.tilt + pad.lookY * 1.3, -0.95, 0.95);
    if (this.calm > 0.5) this.tilt *= Math.exp(-3.5 * dt);
    if (Math.abs(this.tilt) < 0.02) this.tilt = 0;

    let yaw = b.yaw, pitch = this.tilt || this.cruise(w, m, speed);
    const plate = b.held && !this.foe ? w.switches.find((q) => q.kind === 'plate' && !q.on && Math.hypot(q.x - b.x, q.z - b.z) < 8.5) : undefined;
    if (this.foe) {
      const at = 'lives' in this.foe ? heartOf(this.foe) : heart(this.foe), dx = at.x - b.x, dz = at.z - b.z;
      yaw = yawTo(dx, dz); pitch = Math.atan2(at.y - b.y - T.eye, Math.hypot(dx, dz) || 0.1);
    } else if (plate) yaw = yawTo(plate.x - b.x, plate.z - b.z); else if (speed > 0.12) yaw = yawTo(m.x, m.z);
    // A sting or a throw goes to the watched enemy at once, also when the bee still turns.
    const now = (pad.sting || pad.honey || pad.grab) && (this.foe || plate), off = wrap(yaw - b.yaw), up = clamp(pitch, -1.1, 1.1) - b.pitch;
    const lookX = now ? off : clamp(off, -TURN * dt, TURN * dt), lookY = now ? up : clamp(up, -TILT * dt, TILT * dt);
    return { ...pad, ...worldToBee(m, b.yaw + lookX), lookX, lookY };
  }

  private pick(w: WorldView & { phase: string }, m: Move, speed: number): Foe | Boss | null {
    const b = w.bee;
    let best: Foe | Boss | null = null, value = 1e9;
    const look = (f: Foe | Boss, at: Vec, sight: number, more: number) => {
      const dx = at.x - b.x, dz = at.z - b.z, d = Math.hypot(dx, dz) || 0.1;
      if (d > sight || w.doors.some((q) => q.open < 0.4 && (q.z - at.z) * (q.z - b.z) < 0)) return;
      const away = speed > 0.3 && (dx * m.x + dz * m.z) / d / speed < -0.3;
      // The bee turns its back on an enemy that it leaves behind.
      if (away && d > sight * 0.5) return;
      const v = d + more + Math.abs(wrap(yawTo(dx, dz) - b.yaw)) * 2 - (f === this.foe ? 2.5 : 0);
      if (v < value) { value = v; best = f; }
    };
    for (const f of w.foes) if (f.state !== 'down') look(f, heart(f), SEE, f.state === 'sleep' ? 5 : 0);
    if (w.boss && w.phase === 'fight' && w.boss.state !== 'down') look(w.boss, heartOf(w.boss), SEE_BOSS, 3);
    return best;
  }

  /** In the open air the bee comes back to a good height by itself: to the height of the next flower or ring, or a little above the ground. */
  private cruise(w: WorldView, m: Move, speed: number): number {
    const b = w.bee;
    if (!w.fly || speed < 0.2) return 0;
    const ux = m.x / speed, uz = m.z / speed;
    let want = w.ground(b.x + ux * 4, b.z + uz * 4) + 1.5, far = 11;
    const see = (p: Vec, down: number) => {
      const dx = p.x - b.x, dz = p.z - b.z, on = dx * ux + dz * uz;
      if (on > 0.5 && on < far && Math.abs(dx * uz - dz * ux) < 2.6) { far = on; want = p.y - down; }
    };
    for (const f of w.flowers) if (f.full) see(f, 0.8);
    for (const r of w.rings) if (r.used > 1.5) see(r, 0.8);
    const h = want - b.y;
    // The rules ignore a tilt below 0.14, so the bee flies level at a good height.
    return Math.abs(h) < 0.35 ? 0 : Math.sign(h) * Math.min(0.5, 0.14 + Math.abs(h) * 0.13);
  }
}

/** The beehive: the thumb turns the camera, and the bee flies to where the stick points on the screen. */
export function hiveSteer(pad: Input, b: Bee, cam: number, dt: number): Input {
  const m = { x: Math.cos(cam) * pad.x - Math.sin(cam) * pad.z, z: -Math.sin(cam) * pad.x - Math.cos(cam) * pad.z }, speed = Math.hypot(m.x, m.z);
  const off = speed > 0.12 ? clamp(wrap(yawTo(m.x, m.z) - b.yaw), -TURN * dt, TURN * dt) : 0;
  // It flies at the height of the doors.
  const h = 1.9 - b.y, pitch = speed > 0.2 && Math.abs(h) > 0.3 ? Math.sign(h) * Math.min(0.5, 0.14 + Math.abs(h) * 0.12) : 0;
  return { ...pad, ...worldToBee(m, b.yaw + off), lookX: off, lookY: clamp(pitch - b.pitch, -TILT * dt, TILT * dt) };
}
