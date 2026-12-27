/** The beehive between the levels: a round room with a door for each level. The bee flies into a door to start it. */
import { LEVELS } from './levels';
import { clamp, wrap, yawTo } from './math';
import { T } from './tuning';
import type { Bee, HiveDoor, HiveSpot, HiveView, Input } from './types';

export class Hive implements HiveView {
  readonly radius = 17; readonly height = 13;
  time = 0;
  bee: Bee;
  doors: HiveDoor[] = [];
  readonly crowned: boolean;
  /** On both sides of the throne. */
  readonly spots: readonly HiveSpot[] = ([['mirror', -1], ['statue', 1]] as const).map(([kind, q]) => { const x = q * 6.2, z = -8.6; return { kind, x, y: 0, z, yaw: yawTo(-x, -z) }; });
  /** `next` is the door that the bee looks at when it comes in. */
  constructor(readonly finished: number, isOpen: (n: number) => boolean, endlessOpen: boolean) {
    this.crowned = finished >= LEVELS.length;
    const all = [...LEVELS.map((d) => ({ n: d.n, theme: d.theme })), { n: 0, theme: 'hive' as const }];
    // The doors fill the circle except for a gap at the back, where the throne stands.
    all.forEach((d, i) => {
      const a = Math.PI * (0.16 + (1.68 * i) / (all.length - 1)), x = -Math.sin(a) * (this.radius - 0.4), z = -Math.cos(a) * (this.radius - 0.4);
      this.doors.push({ n: d.n, theme: d.theme, x, y: 0, z, yaw: yawTo(-x, -z), open: d.n === 0 ? endlessOpen : isOpen(d.n), done: d.n > 0 && d.n <= finished });
    });
    const next = this.next;
    this.bee = { x: 0, y: 2.2, z: 0, yaw: yawTo(next.x, next.z), pitch: 0, vx: 0, vy: 0, vz: 0, grounded: false, flying: true, hearts: 3, honey: 0, safe: 0, blind: 0, fast: 0, stung: 9, held: null };
  }
  get next(): HiveDoor { return this.doors.find((d) => d.open && !d.done && d.n > 0) ?? this.doors.at(-1)!; }
  /** The mirror or the statue, if the bee is close to it. */
  get near(): HiveSpot | null { return this.spots.find((s) => Math.hypot(s.x - this.bee.x, s.z - this.bee.z) < 5) ?? null; }
  /** Moves the bee. Returns the number of the door that it flies into, or null. */
  step(dt: number, i: Input): number | null {
    const b = this.bee;
    this.time += dt;
    b.yaw = wrap(b.yaw + i.lookX); b.pitch = clamp(b.pitch + i.lookY, -1.2, 1.2);
    const len = Math.max(1, Math.hypot(i.x, i.z)), v = 8.5, lift = Math.sign(b.pitch) * Math.max(0, Math.abs(b.pitch) - 0.14), k = Math.min(1, dt * T.bee.grip);
    const f = (i.z / len) * v, s = (i.x / len) * v * 0.8;
    b.vx += (-Math.sin(b.yaw) * f * Math.cos(lift) + Math.cos(b.yaw) * s - b.vx) * k;
    b.vz += (-Math.cos(b.yaw) * f * Math.cos(lift) - Math.sin(b.yaw) * s - b.vz) * k;
    b.vy += (Math.sin(lift) * f + (i.up ? T.bee.up : 0) - b.vy) * k;
    b.x += b.vx * dt; b.z += b.vz * dt; b.y = clamp(b.y + b.vy * dt, 0, this.height - 3);
    b.grounded = b.y <= 0.01; b.flying = !b.grounded;
    const r = Math.hypot(b.x, b.z), max = this.radius - 1.6;
    let into: number | null = null;
    for (const d of this.doors) if (d.open && Math.hypot(d.x - b.x, d.z - b.z) < 2.6 && b.y < 4.5 && b.vx * (d.x - b.x) + b.vz * (d.z - b.z) > 2) into = d.n;
    if (r > max) { b.x *= max / r; b.z *= max / r; }
    for (const s of this.spots) { const d = Math.hypot(b.x - s.x, b.z - s.z), own = 2.3; if (d < own && d > 0.001 && b.y < 5) { b.x = s.x + ((b.x - s.x) / d) * own; b.z = s.z + ((b.z - s.z) / d) * own; } }
    return into;
  }
}
