/** Things that somebody built: crates, plates, levers, rings, lanterns, and everything that flies through the air. */
import type * as THREE from 'three';
import type { Theme } from '../../sim/types';
import { ball, cap, donut, lathe, rock, shard, star, tube, type Raw, type V3 } from '../models/skin';
import { HEAT, Prop, Skin, TONES, WOOD_X, WOOD_Y, WOOD_Z, block, join, once } from './kit';

const PI = Math.PI, { sin, cos, exp, min, max } = Math;
const now = () => performance.now() / 1000;
const ease = (t: number) => t * t * (3 - 2 * t);
/** Grows a little too far and then settles. */
const pop = (t: number) => { const q = min(1, max(0, t)) - 1; return 1 + 2.4 * q * q * q + 1.4 * q * q; };

/** A flat plate with n corners. It looks along +z, and turn[1] turns it to the side. */
export function tile(at: V3, r: number, deep: number, n: number, turn: V3 = [0, 0, 0], bevel = false): Raw {
  return lathe(at, bevel ? [[r, -deep / 2], [r, deep / 4], [r * 0.9, deep / 2], [0.001, deep / 2]] : [[r, -deep / 2], [r * 0.94, deep / 2], [0.001, deep / 2]], n, [turn[0] + PI / 2, 0, turn[2] - turn[1]]);
}

/* ---- the crate ---- */

export function makeBox(theme: Theme) {
  const c = TONES[theme], p = new Prop(once(`box-${theme}`, () => {
    const k = new Skin(), H = 0.45, w = 0.17, y = H;
    k.add(block([0, y, 0], [0.8, 0.8, 0.8], 0.02), { color: c.wood, bone: 0, fur: 1, crack: WOOD_Y, paint: (_x, _y, _z, q) => { q.multiplyScalar(0.72); } });
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const e = H - w / 2;
      k.add(block([a * e, y, b * e], [w, 0.9, w], 0.035), { color: c.wood, bone: 0, fur: 1, glow: 0.15, crack: WOOD_Y, line: true });
      k.add(block([0, y + a * e, b * e], [0.9 - w * 2, w, w * 0.8], 0.03), { color: c.wood, bone: 0, fur: 1, glow: 0.15, crack: WOOD_X, line: true });
      k.add(block([a * e, y + b * e, 0], [w * 0.8, w, 0.9 - w * 2], 0.03), { color: c.wood, bone: 0, fur: 1, glow: 0.15, crack: WOOD_Z, line: true });
    }
    // A sign with a honeycomb on each side, and honey that runs over the edge.
    for (let i = 0; i < 4; i++) { const a = (i * PI) / 2, x = sin(a), z = cos(a); k.add(tile([x * 0.42, y, z * 0.42], 0.23, 0.07, 6, [0, a, 0]), { color: c.trim, bone: 0, line: true, glow: 0.25 }); k.add(tile([x * 0.455, y, z * 0.455], 0.145, 0.05, 6, [0, a, 0]), { color: 0xffb01c, bone: 0, glow: 0.4, gloss: 0.7 }); }
    k.add(cap([0.02, 0.84, 0], [0.33, 0.13, 0.31], PI / 2, [0, 0, 0], 9, 2), { color: 0xffa516, bone: 0, glow: 0.35, gloss: 1, line: true });
    return join(k);
  }));
  let hot = 0, last = 0;
  return {
    root: p.mesh,
    set(s: { held: boolean; near: boolean }): void {
      const t = now(), dt = min(0.1, t - last); last = t;
      hot += ((s.near ? 1 : 0) - hot) * min(1, dt * 12);
      const q = 1 + hot * (0.05 + 0.03 * sin(t * 7)), tilt = s.held ? 0.05 * sin(t * 5) : 0;
      p.move(0, 0, 0, 0, tilt, 0, tilt * 0.7, q, q, q, 0, hot * 0.05 * (1 + sin(t * 7)), 0);
      p.hot = hot * (0.75 + 0.25 * sin(t * 7));
    },
  };
}

/* ---- switches ---- */

/** The edges of a crate as thin bars, with a cross on the front. */
function frame(k: Skin, y: number, h: number, bone: number, color: number, r: number): void {
  const o = { color, bone, glow: 0.9, line: true };
  for (const a of [-1, 1]) for (const b of [-1, 1]) { k.add(tube([[a * h, y - h, b * h], [a * h, y + h, b * h]], [r, r], 4, 1, 1, true), o); k.add(tube([[-h, y + a * h, b * h], [h, y + a * h, b * h]], [r, r], 4, 1, 1, true), o); k.add(tube([[a * h, y + b * h, -h], [a * h, y + b * h, h]], [r, r], 4, 1, 1, true), o); }
}
function arrow(k: Skin, y: number, bone: number, color: number): void {
  k.add(shard([0, y + 0.7, 0], 0.55, 0.75, [PI, 0, 0], 4, 0.95), { color, bone, glow: 0.7, line: true });
  k.add(block([0, y + 0.95, 0], [0.38, 0.55, 0.38], 0.05), { color, bone, glow: 0.7, line: true });
}

export function makePlate() {
  const p = new Prop(once('plate', () => {
    const k = new Skin(), sign = (bone: number, color: number) => {
      // The sign of a crate lies on the plate.
      const bar = (x0: number, z0: number, x1: number, z1: number) => k.add(tube([[x0, 0.225, z0], [x1, 0.225, z1]], [0.085, 0.085], 4, 1, 1, true), { color, bone, glow: 0.6 }), h = 0.48;
      bar(-h, -h, h, -h); bar(h, -h, h, h); bar(h, h, -h, h); bar(-h, h, -h, -h); bar(-h, -h, h, h); bar(h, -h, -h, h);
      k.add(donut([0, 0.2, 0], 1.02, 0.07, [PI / 2, 0, 0], [1, 1, 1], 18, 3), { color, bone, glow: 0.7 });
    };
    k.add(lathe([0, 0, 0], [[1.36, -0.12], [1.3, 0.1], [1.18, 0.14], [1.12, 0.06]], 20), { color: 0x59647c, bone: 0, fur: 0.4, line: true });
    k.add(lathe([0, 0, 0], [[1.1, -0.1], [1.1, 0.17], [1.02, 0.21], [0.001, 0.215]], 20), { color: 0xf2ead8, bone: 1, line: true, fur: 0.3 });
    sign(2, 0xff5a1f); sign(3, 0x2fd35a);
    frame(k, 0.95, 0.42, 4, 0xffc21f, 0.045);
    return join(k);
  }));
  let on = -1, last = 0;
  return {
    root: p.mesh,
    set(s: { on: boolean }): void {
      const t = now(), dt = min(0.1, t - last), goal = s.on ? 1 : 0; last = t;
      on = on < 0 ? goal : on + max(-dt * 4, min(dt * 6, goal - on));
      const y = -0.13 * ease(on), a = on < 0.5 ? 1 : 0.001, b = on < 0.5 ? 0.001 : 1, f = max(0.001, 1 - on), beat = 1 + 0.03 * sin(t * 4) * (1 - on);
      p.move(0, 0, 0, 0); p.move(1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, y); p.move(2, 0, 0.2, 0, 0, 0, 0, a * beat, a, a * beat, 0, y); p.move(3, 0, 0.2, 0, 0, 0, 0, b, b, b, 0, y);
      // A crate of light turns over the plate and says what belongs here.
      p.move(4, 0, 0.95, 0, 0, t * 0.9, 0, f, f, f, 0, 0.1 * sin(t * 2.4) - 0.6 * on); p.glow = 0.75 + 0.35 * sin(t * 4) * (1 - on) + 0.3 * on;
    },
  };
}

export function makeLever() {
  const p = new Prop(once('lever', () => {
    const k = new Skin();
    k.add(lathe([0, 0, 0], [[0.8, -0.1], [0.74, 0.16], [0.62, 0.24], [0.001, 0.25]], 14), { color: 0x59647c, bone: 0, fur: 0.4, line: true });
    for (const q of [-1, 1]) { k.add(block([0, 0.5, q * 0.2], [0.62, 0.72, 0.15], 0.05), { color: 0xffc21f, bone: 0, line: true }); k.add(tile([0, 0.6, q * 0.29], 0.16, 0.08, 8, [0, q > 0 ? 0 : PI, 0]), { color: 0x59647c, bone: 0, gloss: 0.6 }); }
    // The handle stands upright here. set() leans it to one side.
    k.add(tube([[0, 0.55, 0], [0, 1.3, 0], [0, 1.75, 0]], [0.09, 0.075, 0.07], 7), { color: 0xe6edf7, bone: 1, gloss: 0.8, line: true });
    k.add(donut([0, 1.52, 0], 0.09, 0.05, [PI / 2, 0, 0], [1, 1, 1], 9, 4), { color: 0xffc21f, bone: 1 });
    k.add(ball([0, 1.92, 0], 0.38, 11, 7), { color: 0xff2f2a, bone: 2, gloss: 1, glow: 0.3, line: true });
    k.add(ball([0, 1.92, 0], 0.38, 11, 7), { color: 0x2fd35a, bone: 3, gloss: 1, glow: 0.35, line: true });
    arrow(k, 2.55, 4, 0xffc81f);
    return join(k);
  }));
  let on = -1, last = 0;
  return {
    root: p.mesh,
    set(s: { on: boolean; time: number }): void {
      const dt = min(0.1, max(0, s.time - last)), goal = s.on ? 1 : 0; last = s.time;
      on = on < 0 ? goal : on + max(-dt * 4, min(dt * 3.2, goal - on));
      const lean = 0.62 - 1.24 * pop(on) + 0.03 * sin(s.time * 3) * (1 - on), a = on < 0.5 ? 1 : 0.001, b = on < 0.5 ? 0.001 : 1, beat = 1 + 0.09 * max(0, sin(s.time * 5)) * (1 - on), f = max(0.001, 1 - on * 1.6);
      p.move(0, 0, 0, 0); p.move(1, 0, 0.55, 0, 0, 0, lean);
      // The ball grows around its own center, which moves with the handle.
      const x = -sin(lean) * 1.37, y = cos(lean) * 1.37 - 1.37;
      p.move(2, 0, 1.92, 0, 0, 0, lean, a * beat, a * beat, a * beat, x, y); p.move(3, 0, 1.92, 0, 0, 0, lean, b, b, b, x, y);
      p.move(4, 0, 2.55, 0, 0, s.time * 1.6, 0, f, f, f, x, 0.14 * sin(s.time * 5)); p.glow = 1 + 0.4 * sin(s.time * 5) * (1 - on);
    },
  };
}

/* ---- the ring of speed ---- */

export function makeRing() {
  const p = new Prop(once('ring', () => {
    const k = new Skin();
    k.add(donut([0, 0, 0], 1.87, 0.17, [0, 0, 0], [1, 1, 1], 27, 6), { color: 0xffb41a, bone: 0, line: true, glow: 0.35, gloss: 0.8 });
    k.add(donut([0, 0, 0], 1.7, 0.05, [0, 0, 0], [1, 1, 1], 27, 4), { color: 0xffffff, bone: 0, glow: 1 });
    // Three rows of arrows. Each row starts behind the ring and runs through it, toward negative z.
    for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2 + PI / 4, x = sin(a), y = cos(a), at = (r: number, s: number, z: number): V3 => [x * r + y * s, y * r - x * s, z];
      k.add(tube([at(1.62, -0.3, 0.22), at(1.32, 0, -0.18), at(1.62, 0.3, 0.22)], [0.07, 0.1, 0.07], 4, 1, 1, true), { color: 0x18b4ff, bone: 1 + row, line: true, glow: 0.9 });
    }
    return join(k);
  }));
  return {
    root: p.mesh,
    set(s: { used: number; time: number }): void {
      const flash = exp(-s.used * 6), back = min(1, max(0, (s.used - 1.2) / 0.3)), big = 1 + 0.3 * flash * cos(s.used * 14) + 0.02 * sin(s.time * 4) * back;
      p.move(0, 0, 0, 0, 0, 0, s.time * 0.5, big, big, 1 + flash);
      for (let row = 0; row < 3; row++) { const t = (s.time * 0.9 + row / 3) % 1, e = max(0.001, sin(t * PI) * (0.35 + 0.65 * back)); p.move(1 + row, 0, 0, 0, 0, 0, 0, e, e, e, 0, 0, 1.3 - 2.6 * t); }
      p.grey = 0.75 * (1 - back) * (1 - flash); p.glow = 0.15 + 0.95 * back + 2.5 * flash; p.hot = flash;
    },
  };
}

/* ---- the lantern that remembers the bee ---- */

export function makePost(theme: Theme) {
  const c = TONES[theme], p = new Prop(once(`post-${theme}`, () => {
    const k = new Skin(), X = 0.62;
    k.add(lathe([0, 0, 0], [[0.42, -0.1], [0.36, 0.12], [0.24, 0.2], [0.001, 0.21]], 9), { color: c.dark, bone: 0, fur: 0.8, line: true });
    k.add(tube([[0, 0.1, 0], [-0.06, 0.9, 0], [0, 1.8, 0], [0.22, 2.3, 0], [0.5, 2.4, 0], [X, 2.26, 0], [X, 2.1, 0]], [0.14, 0.1, 0.09, 0.08, 0.065, 0.045, 0.03], 7, 2), { color: c.wood, bone: 0, fur: 1, crack: WOOD_Y, line: true });
    for (const y of [0.55, 1.35]) k.add(donut([-0.04, y, 0], 0.115, 0.045, [PI / 2, 0, 0], [1, 1, 1], 9, 4), { color: c.trim, bone: 0 });
    // The lantern hangs on the hook and swings.
    k.add(lathe([X, 1.86, 0], [[0.31, 0], [0.3, 0.07], [0.09, 0.26], [0.001, 0.3]], 6), { color: c.dark, bone: 1, line: true });
    k.add(lathe([X, 1.24, 0], [[0.001, -0.06], [0.22, -0.02], [0.27, 0.06], [0.001, 0.08]], 6), { color: c.dark, bone: 1, line: true });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2, x = sin(a), z = cos(a); k.add(tube([[X + x * 0.25, 1.28, z * 0.25], [X + x * 0.28, 1.88, z * 0.28]], [0.028, 0.028], 4), { color: c.dark, bone: 1 }); }
    k.add(lathe([X, 1.32, 0], [[0.2, 0], [0.225, 0.16], [0.17, 0.2], [0.001, 0.21]], 8), { color: 0x8f98a8, bone: 2 });
    k.add(lathe([X, 1.3, 0], [[0.19, 0], [0.25, 0.22], [0.24, 0.46], [0.12, 0.56], [0.001, 0.57]], 10), { color: 0xffa816, bone: 3, glow: 0.8, gloss: 1, line: true });
    // Stars turn around the lantern when it burns.
    for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; k.add(star([X + sin(a) * 0.62, 1.6 + 0.12 * cos(a * 2), cos(a) * 0.62], 0.13, [0, a, 0]), { color: 0xffe45a, bone: 4, glow: 1.2, line: true }); }
    return join(k);
  }));
  let on = -1, last = 0;
  return {
    root: p.mesh,
    set(s: { on: boolean; time: number }): void {
      const dt = min(0.1, max(0, s.time - last)), goal = s.on ? 1 : 0, t = s.time; last = t;
      on = on < 0 ? goal : on + max(-dt * 3, min(dt * 2, goal - on));
      const wild = sin(on * PI), swing = (0.05 + 0.5 * wild) * sin(t * (2 + 6 * wild)), a = max(0.001, pop(on)), X = 0.62;
      p.move(0, 0, 0, 0); p.move(1, X, 2.24, 0, swing * 0.5, 0, swing); p.move(2, X, 2.24, 0, swing * 0.5, 0, swing, on < 0.3 ? 1 : 0.001);
      // The honey grows out of the bottom of the lantern.
      p.move(3, X, 1.3, 0, 0, 0, swing, a, a, a, sin(swing) * 0.94, 0); p.move(4, X, 1.6, 0, 0, t * 1.4, 0, a, a, a, 0, 0.06 * sin(t * 3)); p.glow = 1 + 0.2 * sin(t * 6) + wild;
    },
  };
}

/* ---- things that fly ---- */

/** A wave that runs over the ground. The first form has a radius of 1 m, the second one of 2 m, so the wall keeps its thickness. */
function wave(radius: number): Raw {
  const N = 64, prof: V3[] = [[0.34, 0, 0], [0.3, 0.36, 1], [0.44, 0.82, 2], [0.14, 0.6, 1], [-0.14, 0.26, 0], [-0.42, 0, 0]], col: V3[] = [[0.62, 0, 0.09], [1, 0.05, 0.05], [1, 0.95, 0.7]], m: Raw = { p: [], n: [], i: [], c: [] };
  for (let i = 0; i < N; i++) { const a = (i / N) * PI * 2, x = sin(a), z = cos(a), high = 0.88 + 0.12 * sin((i * PI) / 2);
    prof.forEach(([r, y, c], j) => { const b = prof[max(0, j - 1)]!, e = prof[min(prof.length - 1, j + 1)]!, nr = b[1] - e[1], ny = e[0] - b[0], l = -Math.hypot(nr, ny) || 1; m.p.push(x * (radius + r), y * high, z * (radius + r)); m.n.push((x * nr) / l, (-Math.abs(ny) - 0.1) / l, (z * nr) / l); m.c!.push(...col[c]!); }); }
  const J = prof.length;
  for (let i = 0; i < N; i++) for (let j = 0; j < J - 1; j++) { const a = i * J + j, b = ((i + 1) % N) * J + j; m.i.push(a, b, a + 1, b, b + 1, a + 1); }
  return m;
}

export type ShotKind = 'sting' | 'honey' | 'goo' | 'rock' | 'ring';
function shot(kind: ShotKind): THREE.BufferGeometry {
  const k = new Skin();
  switch (kind) {
    case 'sting':
      k.add(tube([[0, 0, -0.3], [0, 0, -0.18], [0, 0, 0.05], [0, 0, 0.5]], [0.02, 0.085, 0.075, 0.003], 7), { color: 0xffd21f, bone: 0, line: true, glow: 0.7, gloss: 0.6, paint: (_x, _y, z, q) => { if (z > 0) q.set(0xffffff); } });
      for (const z of [-0.2, -0.06]) k.add(donut([0, 0, z], 0.08, 0.03, [0, 0, 0], [1, 1, 1], 8, 4), { color: 0x33200f, bone: 0 });
      // A tail of light.
      for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2; k.add(tube([[sin(a) * 0.09, cos(a) * 0.09, -0.3], [sin(a + 0.8) * 0.11, cos(a + 0.8) * 0.11, -0.65], [sin(a + 1.6) * 0.05, cos(a + 1.6) * 0.05, -1.05]], [0.012, 0.03, 0.002], 4), { color: 0xfff2a0, bone: 1, glow: 1.4 }); }
      return join(k);
    case 'honey':
      k.add(ball([0, 0, 0], 0.3, 14, 9), { color: 0xffa90f, bone: 0, line: true, glow: 0.35, gloss: 1 });
      for (const [x, y, z, r] of [[0.32, 0.2, 0.1, 0.09], [-0.28, -0.18, 0.2, 0.11], [0.05, 0.34, -0.22, 0.08]] as const) k.add(ball([x, y, z], r, 7, 5), { color: 0xffb41f, bone: 1, line: true, glow: 0.4, gloss: 1 });
      return join(k);
    case 'goo':
      k.add(ball([0, 0, 0], 0.38, 14, 9), { color: 0x4a2a78, bone: 0, line: true, glow: 0.35, gloss: 1 });
      for (const [x, y, z, r] of [[0.3, 0.14, 0.2, 0.13], [-0.26, 0.22, 0.18, 0.15], [0.02, -0.28, 0.24, 0.14], [0.1, 0.3, -0.25, 0.13]] as const) k.add(ball([x, y, z], r, 7, 5), { color: 0x9be22d, bone: 0, line: true, glow: 0.8, gloss: 0.8 });
      for (let i = 0; i < 4; i++) { const a = i * 1.57; k.add(ball([sin(a) * 0.5, 0.12 * cos(a * 2), cos(a) * 0.5], 0.075, 6, 4), { color: 0x4a2a78, bone: 1, line: true, glow: 0.35 }); }
      return join(k);
    case 'rock':
      k.add(rock([0, 0, 0], 0.6, 5, [0, 0, 0], 1), { color: 0x9a8f8a, bone: 0, line: true, fur: 0.6, crack: HEAT });
      for (const [x, y, z, r] of [[0.42, 0.34, 0.2, 0.2], [-0.4, -0.2, 0.36, 0.22], [0.1, -0.4, -0.42, 0.22]] as const) k.add(rock([x, y, z], r, 3), { color: 0xb8aca4, bone: 0, line: true, fur: 0.6 });
      return join(k);
    case 'ring': { const o = { bone: 0, glow: 0.55, line: true }; return join(new Skin().add(wave(1), o), new Skin().add(wave(2), o)); }
  }
}

export function makeShot(kind: ShotKind) {
  const p = new Prop(once(`shot-${kind}`, () => shot(kind))), seed = Math.random() * 6; p.mesh.frustumCulled = kind !== 'ring';
  return {
    root: p.mesh,
    set(s: { r: number; time: number }): void {
      const t = s.time + seed;
      if (kind === 'ring') { p.morph = s.r - 1; p.move(0, 0, 0, 0, 0, 0, 0, 1, 0.94 + 0.1 * sin(s.time * 22), 1); p.glow = 1 + 0.25 * sin(s.time * 22); } else if (kind === 'sting') { p.move(0, 0, 0, 0); p.move(1, 0, 0, 0, 0, 0, t * 16); } else if (kind === 'rock') p.move(0, 0, 0, 0, t * 5, t * 1.7, 0, s.r / 0.6);
      else { const w = 0.13 * sin(t * 17), q = s.r / (kind === 'goo' ? 0.45 : 0.35); p.move(0, 0, 0, 0, t * 2, t * 1.3, 0, q * (1 + w), q * (1 - w), q * (1 + w * 0.6)); p.move(1, 0, 0, 0, t * 3, t * 4, 0, q); }
    },
  };
}
