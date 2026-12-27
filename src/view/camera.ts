/**
 * Where the camera stands in each view, and how it stays out of walls, trees, doors, and the ground.
 * Only numbers here: no Three.js and no page, so the tests check it in all courses.
 */
import type { ViewName, Zoom } from '../core/views';
import { clamp, smooth, wrap, yawTo } from '../sim/math';
import { T } from '../sim/tuning';
import type { Bee, HiveView, WorldView } from '../sim/types';

/** The space in which the camera can be. `m` is the distance that it keeps from everything. */
export interface Room {
  /** False inside of a wall, a door, a platform, or the ground. */
  open(x: number, y: number, z: number, m: number): boolean;
  /** True inside of a tree, a rock, or a pillar. */
  inSolid(x: number, y: number, z: number, m: number): boolean;
  /** The direction of the way at this place, as a yaw. */
  way(z: number): number;
}
/** The distance to the walls that the camera always keeps. */
export const KEEP = 0.45;
/** The camera changes from one view to another in this time. */
export const CHANGE = 0.4;

/** The height of the ceiling of a cave. It comes down at the sides, as in scenery/land.ts. */
export function roofAt(w: WorldView, x: number, z: number): number {
  const s = w.slice(clamp(z, w.endZ, 0)), k = domeAt(w, z);
  if (!Number.isFinite(s.ceil)) return Infinity;
  const cs = clamp(Math.abs(x - s.cx) / ((s.half + 0.25) * k), 0, 1) ** (1 / 0.55);
  return s.floor + (s.ceil - s.floor) * k * Math.sqrt(Math.max(0, 1 - cs * cs)) ** 0.8;
}
/** Both ends of a cave close like a dome. */
function domeAt(w: WorldView, z: number): number { const t = clamp(Math.max(0, z - 2, w.endZ - 3 - z) / 9, 0, 1); return Math.sqrt(1 - t * t); }

/** The room of a level: the course with everything that stands on it. */
export function levelRoom(w: WorldView): Room {
  // Behind the start and behind the end the land goes up.
  const ends = (z: number) => smooth(clamp(Math.max(z - 3, w.endZ - 2 - z) / 4, 0, 1)) * 1.6;
  const low = (x: number, z: number): number => { const at = clamp(z, w.endZ, 0), s = w.slice(at); return (s.pit ? s.floor - 3.4 : w.ground(x, at)) + ends(z); };
  return {
    open(x, y, z, m) {
      if (z > 7.5 || z < w.endZ - 5.5) return false;
      const s = w.slice(clamp(z, w.endZ, 0)), cave = Number.isFinite(s.ceil);
      if (Math.abs(x - s.cx) > s.half * (cave ? domeAt(w, z) : 1) - m) return false;
      if (y < Math.max(low(x, z), low(x, z - m), low(x, z + m)) + m * 0.75) return false;
      if (cave && y > Math.min(roofAt(w, x, z), roofAt(w, x + Math.sign(x - s.cx) * m, z)) - m) return false;
      for (const d of w.doors) if (Math.abs(z - d.z) < 0.9 + m) {
        if (d.open < 0.95 && Math.abs(z - d.z) < 0.45 + m) return false;
        // The posts and the beam of an open door.
        const top = s.floor + Math.min(s.ceil - s.floor, 11);
        if (Math.abs(x - s.cx) > s.half - 0.95 - m || Math.abs(y - top + 0.5) < 0.9 + m) return false;
      }
      for (const p of w.pads) if (Math.abs(x - p.x) < p.w / 2 + m && Math.abs(z - p.z) < p.d / 2 + m && y < p.y + m && y > p.y - 2.2 - m) return false;
      return true;
    },
    inSolid(x, y, z, m) {
      for (const s of w.solids) if (Math.abs(s.z - z) < 3 && y < s.y + s.h + m && Math.hypot(s.x - x, s.z - z) < s.r * 1.1 + m) return true;
      return false;
    },
    way(z) {
      const a = w.slice(clamp(z + 7, w.endZ, 0)), b = w.slice(clamp(z - 7, w.endZ, 0));
      return yawTo(b.cx - a.cx, -14);
    },
  };
}
/** The room of the beehive: round, with pots and a throne at the wall. */
export function hiveRoom(h: HiveView): Room {
  return {
    open: (x, y, z, m) => Math.hypot(x, z) < h.radius - 2.4 - m && y > 0.3 + m && y < h.height - 2.6 - m,
    inSolid: () => false,
    way: () => 0,
  };
}

/** How far the camera gets on the straight way from `a` to `b`: 0 to 1. With `solids` a tree stops it too. */
export function reach(room: Room, ax: number, ay: number, az: number, bx: number, by: number, bz: number, m: number, solids: boolean): number {
  const len = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(1, Math.ceil(len / 0.18));
  for (let k = 1; k <= n; k++) {
    const t = k / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
    if (!room.open(x, y, z, m) || (solids && room.inSolid(x, y, z, m * 0.8))) return (k - 1) / n;
  }
  return 1;
}

/** A camera that looks at the bee from outside: a middle, the direction to it, and a distance. `yaw` and `pitch` are where it looks. */
interface Orbit { x: number; y: number; z: number; round: number; high: number; len: number; yaw: number; pitch: number; fov: number }
export interface Shot { x: number; y: number; z: number; yaw: number; pitch: number; fov: number; /** 0: in the eyes of the bee. 1: outside. */ out: number }
export const FOV = 72;
const FOV_OF = { eyes: FOV, behind: 62, side: 58 } as const;
/** The side view looks a little ahead on the way, so that the player sees the enemies early. */
const AHEAD = 0.36;
/** The side camera never turns farther toward the back of the bee than this. */
const MOST = 1.2;
const near = (now: number, to: number, rate: number, dt: number): number => now + (to - now) * (1 - Math.exp(-rate * dt));

export class CameraRig {
  shot: Shot = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: FOV, out: 0 };
  /** The yaw that the way has on the screen of the side view, for the input. In the beehive it is the yaw of the camera. */
  wayYaw = 0;
  /** The enemy that the bee watches. The side view moves and goes back a little, so that both are in the picture. */
  focus: { x: number; z: number } | null = null;
  private lead = 2.5; private back = 0; private over = 0;
  private view: ViewName;
  private from: ViewName;
  private t = 1;
  /** Soft copies of values that jump. */
  private y = 0; private slide = AHEAD; private len = 0; private free = 1; private turned = 0; private lifted = 0; private round: number | null = null;
  private last = { x: 1e9, y: 0, z: 0 };

  constructor(view: ViewName = 'eyes') { this.view = this.from = view; }
  get now(): ViewName { return this.view; }
  /** Between two views, or outside of the bee. */
  get outside(): boolean { return this.view !== 'eyes' || this.t < 1; }

  show(view: ViewName): void {
    if (view === this.view) return;
    // A second change in the middle of the first one starts from the view that is nearer.
    this.from = this.t < 0.5 ? this.from : this.view; this.view = view; this.t = 0;
  }
  /** The next picture starts with no memory of the old place: a new level, or the way back to a checkpoint. */
  jump(): void { this.last.x = 1e9; }

  /** `peekX` and `peekY` are the turn of the thumb in the side view, in radians. */
  update(dt: number, b: Bee, room: Room, zoom: Zoom, round: boolean, peekX = 0, peekY = 0): Shot {
    const far = Math.hypot(b.x - this.last.x, b.y - this.last.y, b.z - this.last.z) > 5;
    if (far) { this.y = b.y; this.free = 1; this.slide = AHEAD; this.len = 0; this.lead = 2.5; this.back = this.over = 0; this.wayYaw = room.way(b.z); this.round = null; }
    this.last.x = b.x; this.last.y = b.y; this.last.z = b.z;
    this.y = Math.abs(b.y - this.y) > 2.5 ? b.y - Math.sign(b.y - this.y) * 2.5 : near(this.y, b.y, 12, dt);
    this.t = Math.min(1, this.t + dt / CHANGE);
    const k = smooth(this.t), s = this.shot;
    if (this.view === 'eyes' && this.t === 1) {
      this.round = null; this.turned = this.lifted = 0;
      s.x = b.x; s.y = b.y + T.eye; s.z = b.z; s.yaw = b.yaw; s.pitch = b.pitch; s.fov = FOV; s.out = 0;
      return s;
    }
    if (!round) { this.wayYaw += wrap(room.way(b.z) - this.wayYaw) * (1 - Math.exp(-3 * dt)); }
    const side = this.view === 'side' || this.from === 'side';
    if (side) { if (round) this.hiveTurn(dt, b, peekX, peekY); else { this.turned = near(clamp(this.turned + peekX * 0.7, -0.4, 0.4), 0, 1.1, dt); this.lifted = near(clamp(this.lifted + peekY * 0.5, -0.2, 0.25), 0, 1.1, dt); } }
    const a = this.t < 1 ? this.orbit(this.from, dt, b, room, zoom, round) : null, o = this.orbit(this.view, dt, b, room, zoom, round);
    if (a) {
      o.x = a.x + (o.x - a.x) * k; o.y = a.y + (o.y - a.y) * k; o.z = a.z + (o.z - a.z) * k; o.len = a.len + (o.len - a.len) * k;
      o.round = a.round + wrap(o.round - a.round) * k; o.high = a.high + (o.high - a.high) * k; o.yaw = a.yaw + wrap(o.yaw - a.yaw) * k; o.pitch = a.pitch + (o.pitch - a.pitch) * k; o.fov = a.fov + (o.fov - a.fov) * k;
    }
    return this.place(dt, b, room, o);
  }

  private orbit(view: ViewName, dt: number, b: Bee, room: Room, zoom: Zoom, round: boolean): Orbit {
    const fov = FOV_OF[view];
    if (view === 'eyes') return { x: b.x, y: b.y + T.eye, z: b.z, round: b.yaw, high: b.pitch, len: 0, yaw: b.yaw, pitch: b.pitch, fov };
    if (view === 'behind') {
      // When the bee looks up, the camera goes down less than the look, so it does not sink into the ground.
      const p = b.pitch, high = clamp((p > 0 ? p * 0.45 : p * 0.8) - 0.2, -1.1, 0.14);
      return { x: b.x, y: this.y + T.eye + 0.5, z: b.z, round: b.yaw, high, len: zoom.behind, yaw: b.yaw, pitch: p * (p > 0 ? 0.72 : 0.92) - 0.09, fov };
    }
    if (round) { const yaw = this.round ?? b.yaw; return { x: b.x, y: this.y + 0.9, z: b.z, round: yaw, high: this.lifted - 0.42, len: zoom.side * 0.84, yaw, pitch: this.lifted - 0.38, fov: 62 }; }
    // The side view: the camera stands on the right side of the way and looks across it. Near its own wall there is little room, so it slides toward the back of the bee.
    const way = this.wayYaw, y = this.y + 0.9 + zoom.side * 0.24, min = Math.min(zoom.side, 7), nx = Math.cos(way), nz = -Math.sin(way);
    // How far the enemy is on the way: positive is to the right side of the screen. The picture goes a little too far to the right, because the action buttons cover that corner.
    const f = this.focus, on = f ? -Math.sin(way) * (f.x - b.x) - Math.cos(way) * (f.z - b.z) : 0;
    this.lead = near(this.lead, f ? clamp(on * 0.5 + (on > 0 ? Math.min(on * 0.1, 1) : 0), -7, 8) : 2.5, 2.5, dt); this.back = near(this.back, f ? clamp((Math.abs(on) - 5) * 0.55, 0, 5) : 0, 2.5, dt);
    // An enemy between the camera and the bee would fill the lower corner, so the camera goes back behind it, if there is room.
    this.over = near(this.over, f ? clamp((nx * (f.x - b.x) + nz * (f.z - b.z)) * 0.65, 0, 8) : 0, 2.5, dt);
    const far = zoom.side + this.back, ahead = AHEAD - this.back * 0.06;
    let gap = 0;
    while (gap < far + this.over && room.open(b.x + nx * (gap + 0.25), y, b.z + nz * (gap + 0.25), KEEP)) gap += 0.25;
    const over = Math.min(this.over, Math.max(0, gap - far * 0.9));
    gap -= over;
    const want = clamp(gap / Math.cos(ahead), min, far), slide = clamp(Math.acos(clamp(gap / want, -1, 1)), ahead, MOST);
    this.slide = near(this.slide, slide, 3.5, dt); this.len = near(this.len || want, want, 3.5, dt);
    const turn = way + Math.PI / 2 - this.slide + this.turned, lead = this.lead * (1 - (this.slide - ahead) / (MOST - ahead));
    const px = b.x - Math.sin(way) * lead + nx * over, pz = b.z - Math.cos(way) * lead + nz * over;
    return { x: px, y: this.y + 1.35, z: pz, round: turn, high: this.lifted - 0.2 - this.back * 0.05 - Math.max(0, zoom.side - this.len) * 0.02, len: this.len, yaw: turn, pitch: this.lifted - 0.17 - this.back * 0.035 - this.over * 0.022, fov };
  }
  /** In the beehive the thumb turns the camera around the bee, and the camera follows a bee that flies to the side. */
  private hiveTurn(dt: number, b: Bee, x: number, y: number): void {
    this.round ??= b.yaw;
    const v = Math.hypot(b.vx, b.vz), off = v > 1.5 ? wrap(yawTo(b.vx, b.vz) - this.round) : 0;
    this.round = wrap(this.round + x + Math.sin(off) * Math.min(1, v / 8) * 0.9 * dt);
    this.lifted = clamp(this.lifted + y, -0.45, 0.35); this.wayYaw = this.round;
  }
  /** Puts the camera at the end of its arm, and nearer to the bee when something is in the way. */
  private place(dt: number, b: Bee, room: Room, o: Orbit): Shot {
    const s = this.shot, c = Math.cos(o.high) * o.len, x = o.x + Math.sin(o.round) * c, y = o.y - Math.sin(o.high) * o.len, z = o.z + Math.cos(o.round) * c;
    const hy = b.y + T.eye, across = this.view === 'side';
    // A tree between the camera and the bee gets a hole, see see.ts, so the camera only must not stand in it.
    let t = reach(room, b.x, hy, b.z, x, y, z, KEEP, false);
    // From behind, the camera also comes in front of the tree, but softly.
    const tree = across ? 1 : reach(room, b.x, hy, b.z, x, y, z, KEEP, true);
    const at = (q: number) => [b.x + (x - b.x) * q, hy + (y - hy) * q, b.z + (z - b.z) * q] as const;
    for (let p = at(t); t > 0 && room.inSolid(...p, KEEP * 0.8); p = at(t)) t = Math.max(0, t - 0.04);
    // It comes nearer at once and goes back softly.
    const want = Math.min(t, tree);
    this.free = Math.min(t, near(this.free, want, want < this.free ? 9 : 4, dt));
    if (this.free < t) for (let p = at(this.free); this.free > 0 && room.inSolid(...p, KEEP * 0.8); p = at(this.free)) this.free = Math.max(0, this.free - 0.04);
    [s.x, s.y, s.z] = at(this.free);
    s.yaw = o.yaw; s.pitch = o.pitch; s.fov = o.fov;
    s.out = clamp(Math.hypot(s.x - b.x, s.y - hy, s.z - b.z) / 0.7, 0, 1);
    return s;
  }
}
