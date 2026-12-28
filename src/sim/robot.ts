/** A simple player for the tests. It sees only what a player sees too, and it turns no faster than a thumb can. */
import { clamp, wrap, yawTo } from './math';
import type { Input, Vec } from './types';
import type { World } from './world';

/** `atOnce`: the plan already points to the goal, without the time of a turn. The side view needs it, because the stick alone gives the direction there. */
export function createRobot(skill = 1, atOnce = false): (w: World, dt: number) => Input {
  let press = 0, stuckFor = 0, lastZ = 0, sideStep = 1;
  /** How long it tried to get each item. After three seconds it gives up. */
  const tried = new Map<object, number>();
  return (w, dt) => {
    const b = w.bee, out: Input = { x: 0, z: 0, lookX: 0, lookY: 0, up: false, sting: false, honey: false, grab: false };
    press += dt;
    const look = (p: Vec, lift = 0): number => {
      const dx = p.x - b.x, dz = p.z - b.z, want = yawTo(dx, dz), pitch = Math.atan2(p.y + lift - b.y - 1.1, Math.hypot(dx, dz) || 0.1), max = atOnce ? 7 : 3.2 * skill * dt;
      const off = wrap(want - b.yaw);
      out.lookX = clamp(off, -max, max); out.lookY = clamp(clamp(pitch, -1, 1) - b.pitch, -max, max);
      return atOnce ? 0 : Math.abs(off);
    };
    const dist = (p: { x: number; z: number }) => Math.hypot(p.x - b.x, p.z - b.z);
    const tap = press % (0.45 / skill) < dt * 2;
    const slice = w.slice(b.z);
    if (w.phase === 'fight' || w.phase === 'over') {
      const o = w.boss!, size = 2, helper = w.foes.find((f) => f.state !== 'down' && dist(f) < 9);
      const goal = helper ?? { x: o.x, y: o.y + size, z: o.z }, off = look(goal, helper ? 0.4 : 0);
      out.sting = off < 0.3 && tap;
      const d = dist(o), ring = w.shots.find((s) => s.kind === 'ring' && Math.abs(dist(s) - s.r) < 3.2);
      out.z = d < 10 ? -1 : d > 15 ? 0.8 : 0;
      out.x = o.state === 'warn' || o.state === 'act' || w.shots.some((s) => s.kind === 'rock' || s.kind === 'goo') ? (Math.floor(w.time / 3) % 2 ? 1 : -1) : 0.3;
      if (b.honey < 12) { const f = w.flowers.filter((k) => k.arena && k.full).sort((p, q) => dist(p) - dist(q))[0]; if (f) { look(f); out.z = 1; out.x = 0; } }
      out.up = !!ring || (w.fly && b.y < slice.floor + 2.5 && o.attack === 'slam');
      return out;
    }
    const zone = w.zone, here = w.zones[zone]!, foe = w.foes.filter((f) => f.state !== 'down' && dist(f) < 14 && f.z < b.z + 6).sort((p, q) => dist(p) - dist(q))[0];
    if (foe) {
      const off = look(foe, foe.kind === 'bear' ? 1.3 : 0.6);
      out.sting = off < 0.35 && tap;
      if (!slice.pit) { out.z = dist(foe) < 5 ? -0.6 : foe.state === 'sleep' ? 1 : 0.15; out.x = foe.kind === 'bat' ? 0.5 : 0; return out; }
    }
    const door = w.doors.find((d) => !d.want && d.zone === zone && d.z < b.z);
    let goal: Vec | null = null;
    if (door?.need === 'switch') {
      const s = w.switches.find((k) => w.doors[k.door] === door)!;
      if (s.kind === 'lever') goal = s;
      else if (b.held) { goal = s; if (dist(s) < 6 && look(s) < 0.3) { out.grab = tap; return out; } } else {
        const k = w.boxes.filter((q) => q.z < here.z0 && q.z > here.z1).sort((p, q) => dist(p) - dist(q))[0];
        if (k) { goal = k; if (dist(k) < 2.6) out.grab = tap; }
      }
    } else if (door?.need === 'flowers') goal = w.flowers.filter((f) => f.full && f.z < here.z0 && f.z > here.z1).sort((p, q) => dist(p) - dist(q))[0] ?? null;
    if (!goal && !slice.pit && !w.gear.bubble) {
      // It takes what lies near the way. It does not look for the key and the chest.
      const i = w.items.find((k) => k.got < 0 && k.kind !== 'key' && !(k.kind === 'heart' && b.hearts >= 3) && k.z < b.z - 0.5 && k.z > b.z - 10 && k.y - w.ground(k.x, k.z) < 3 && !w.slice(k.z).pit && !w.blocked(k.z) && (tried.get(k) ?? 0) < 3);
      if (i) { tried.set(i, (tried.get(i) ?? 0) + dt); goal = i; }
    }
    if (!goal) {
      const pad = w.pads.filter((p) => !p.ledge && p.z < b.z - 1.2).sort((p, q) => q.z - p.z)[0], ahead = w.slice(b.z - 7);
      if (!w.fly && !w.gear.bubble && pad && (ahead.pit || slice.pit) && w.slice(b.z - 1).pit === true || (!w.fly && !w.gear.bubble && pad && ahead.pit)) goal = { x: pad!.x, y: pad!.y, z: pad!.z };
      const z = b.z - 8, s = w.slice(z);
      if (!goal || (slice.pit && !ahead.pit && w.pads.every((p) => p.ledge || p.z > b.z - 1.2))) goal = { x: s.cx, y: s.floor + (w.fly ? 1.8 : 1.1), z };
    }
    const off = look(goal);
    out.z = off < 0.5 ? 1 : 0.1;
    if (!w.fly && b.grounded) {
      // Jump at the edge: the ground ends one step ahead.
      const s = 0.9, x = b.x - Math.sin(b.yaw) * s, z = b.z - Math.cos(b.yaw) * s, edge = w.slice(z).pit && !w.pads.some((p) => Math.abs(x - p.x) < p.w / 2 + 0.2 && Math.abs(z - p.z) < p.d / 2 + 0.2);
      if (edge && off < 0.25) out.up = true;
      else if (edge) out.z = -0.2;
    }
    // In the air: hold the button to glide, and stop above the platform.
    if (!w.fly && !b.grounded && !w.gear.bubble) { out.up = b.vy < 0 && dist(goal) > 1.5; if (slice.pit && dist(goal) < 1) out.z = -0.4; }
    stuckFor = Math.abs(b.z - lastZ) < 0.02 ? stuckFor + dt : Math.max(0, stuckFor - dt * 2); lastZ = b.z;
    if (stuckFor > 1.5) { if (stuckFor < 1.55) sideStep = -sideStep; out.x = sideStep; if (stuckFor > 3) stuckFor = 0; }
    return out;
  };
}
