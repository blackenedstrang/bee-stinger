/** The models of plants, rocks, and other things. Each is painted once and copied many times. `solid` is hard, `soft` sways and has two sides. */
import * as THREE from 'three';
import { Mesher, at, blob, box, chunky, clamp, cyl, flat, foliage, hex, join, lathe, leaf, lerp, mix, mul, noise, paint, pick, put, seeded, step, tube, type Col, type Part, type Rng } from './kit';

/** `far` is a simple model of the same size for a look from far away. */
export interface Twin { solid?: Part; soft?: Part; far?: Part }
const up = (low: Col, high: Col, h: number) => (_x: number, y: number): Col => mix(low, high, y / h);
const swayUp = (h: number, k: number) => (_x: number, y: number): number => clamp((y / h) ** 2 * k);

/* ---- Trees ---- */
/** The body of a crown: dark below, bright on top, with soft spots, so that the leaves on it melt into it. */
const crownColor = (leaves: readonly Col[], r: number, k: number) => (x: number, y: number, z: number): Col => { const t = clamp(y / r * 0.5 + 0.5); return mul(mix(mix(leaves[0]!, leaves[1] ?? leaves[0]!, t + 0.4 * noise(x * 1.8, z * 1.8, k)), leaves[2] ?? leaves[1] ?? leaves[0]!, step(0.7, 1.1, t) * 0.5), lerp(0.5, 1.02, t)); };
/** A tree with a round soft crown. The trunk has the radius 1 at the height of the bee and the crown starts at `y0`. */
export function roundTree(seed: number, bark: Col, leaves: readonly Col[], o: { h?: number; crown?: number; leaf?: number; count?: number; y0?: number; glow?: number; balls?: number } = {}): Twin {
  const rnd = seeded(seed), h = o.h ?? 9, y0 = o.y0 ?? h * 0.42, crown = o.crown ?? 3.4, solid = new Mesher(), soft = new Mesher(), balls = o.balls ?? 5, bend = (rnd() - 0.5) * 0.9, bend2 = (rnd() - 0.5) * 0.9;
  const trunk = tube([[0, -0.6, 0], [0, 0.15, 0], [bend * 0.15, 1.2, 0], [bend * 0.6, y0 * 0.8, bend2 * 0.4], [bend, y0 + crown * 0.5, bend2]], [1.55, 1.12, 0.78, 0.6, 0.35], 9);
  solid.add(paint(trunk, (x, y, z) => mul(bark, 0.62 + 0.3 * clamp(y / y0) + 0.22 * noise(Math.atan2(z, x) * 3.2, y * 0.5, seed))), at(0, 0, 0));
  for (let k = 0; k < 4; k++) { const a = k * 1.6 + rnd(), r = 1.9 + rnd() * 0.5; solid.add(paint(tube([[Math.cos(a) * 0.6, 0.5, Math.sin(a) * 0.6], [Math.cos(a) * 1.2, 0.12, Math.sin(a) * 1.2], [Math.cos(a) * r, -0.25, Math.sin(a) * r]], [0.42, 0.3, 0.12], 5), mul(bark, 0.62)), at(0, 0, 0)); }
  const coarse = new Mesher(); coarse.add(paint(cyl(0.5, 1.0, y0 + crown * 0.3, 6, true), mul(bark, 0.78)), at(0, 0, 0));
  for (let k = 0; k < balls; k++) {
    const a = (k / (balls - 1)) * Math.PI * 2 + rnd(), top = k === balls - 1, r = crown * (top ? 0.8 : 0.62 + rnd() * 0.12), d = top ? 0 : crown * 0.62;
    const x = bend + Math.cos(a) * d, y = y0 + crown * (top ? 1.15 : 0.55 + rnd() * 0.25), z = bend2 + Math.sin(a) * d;
    soft.add(paint(blob(r * 0.97, 2, 0.3, k + seed, false, 2.3), crownColor(leaves, r, k)), at(x, y, z)); coarse.add(paint(blob(r * 1.02, 1, 0.3, k + seed, false, 2.3), crownColor(leaves, r, k)), at(x, y, z));
    foliage(soft, x, y, z, r, r * 0.88, o.count ?? 40, o.leaf ?? 0.38, leaves, rnd, 0.66, o.glow ?? 0);
  }
  return { solid: solid.part(), soft: soft.part(), far: coarse.part() };
}
/** The same crown with few large leaves, for places that nobody reaches. */
export function farTree(seed: number, bark: Col, leaves: readonly Col[], h: number, r: number): Part {
  const rnd = seeded(seed), m = new Mesher();
  m.add(paint(cyl(0.22, 0.4, h * 0.6, 5, true), mul(bark, 0.7)), at(0, 0, 0));
  for (let k = 0; k < 2; k++) { const a = k * 2.1 + rnd(), d = k ? r * 0.62 : 0, q = r * (k ? 0.72 : 0.95), c = pick(leaves, rnd()); m.add(paint(blob(q, 1, 0.22, seed + k), (_x, y) => mul(c, lerp(0.5, 1.12, clamp(y / q * 0.5 + 0.55)))), at(Math.cos(a) * d, h * 0.62 + (k ? 0 : r * 0.5), Math.sin(a) * d)); }
  return m.part();
}
/** A fir with skirts of branches. `snow` lies on the upper side. */
export function fir(seed: number, bark: Col, low: Col, high: Col, h: number, snow?: Col, layers = 6, seg = 11): Twin {
  const rnd = seeded(seed), solid = new Mesher(), soft = new Mesher();
  solid.add(paint(tube([[0, -0.5, 0], [0, 0.3, 0], [0, h * 0.3, 0], [0, h * 0.85, 0]], [1.45, 1.0, 0.7, 0.15], 8), (x, y, z) => mul(bark, 0.7 + 0.25 * noise(Math.atan2(z, x) * 4, y * 0.6, seed) + 0.2 * clamp(y / h))), at(0, 0, 0));
  const y0 = h * 0.24, r0 = h * 0.29;
  for (let k = 0; k < layers; k++) {
    const t = k / layers, y = lerp(y0, h * 0.9, t ** 0.92), r = r0 * (1 - t) ** 0.85 + 0.35, rise = (h / layers) * 1.25, pos: number[] = [], idx: number[] = [], turn = rnd() * 6;
    for (let ring = 0; ring < 3; ring++) for (let j = 0; j < seg * 2; j++) {
      const a = (j / (seg * 2)) * Math.PI * 2 + turn, long = j % 2 === 0 ? 1 : 0.7, q = [0.06, 0.55, 1][ring]! * (ring === 2 ? long : 1);
      pos.push(Math.cos(a) * r * q, y + rise * [1, 0.36, -0.02][ring]! - (ring === 2 ? (long === 1 ? 0.24 : -0.05) * r * 0.5 : 0) + (rnd() - 0.5) * 0.12, Math.sin(a) * r * q);
      if (ring) { const o = (ring - 1) * seg * 2, j1 = (j + 1) % (seg * 2); idx.push(o + j, o + j1, o + j + seg * 2, o + j1, o + j1 + seg * 2, o + j + seg * 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    soft.add(paint(g, (x, yy, z) => { const d = Math.hypot(x, z) / r, c = mix(low, high, step(0.25, 1, d) * 0.8 + t * 0.25); return snow ? mix(c, snow, step(0.12, 0.62, d + noise(x * 1.6, z * 1.6, k) * 0.35 + (yy > y + rise * 0.5 ? 0.45 : 0))) : c; }, 0, (x, _y, z) => (Math.hypot(x, z) / r) * 0.07), at(0, 0, 0), undefined, 0);
  }
  return { solid: solid.part(), soft: soft.part() };
}
export const withFar = (t: Twin, far: Part): Twin => ({ ...t, far });
export function farFir(low: Col, high: Col, h: number, snow?: Col): Part {
  const m = new Mesher();
  for (let k = 0; k < 4; k++) { const r = h * 0.26 * (1 - k * 0.21), hh = h * 0.4; m.add(paint(new THREE.ConeGeometry(r, hh, 7, 1, true), (_x, y) => { const c = mix(low, high, 0.3 + 0.7 * clamp(0.5 - y / hh)); return snow ? mix(c, snow, 0.35 + 0.45 * clamp(0.5 - y / hh)) : c; }), at(0, h * (0.28 + k * 0.2), 0, k)); }
  return m.part();
}
export function palm(seed: number, bark: Col, low: Col, high: Col, h: number, fronds = 9): Twin {
  const rnd = seeded(seed), solid = new Mesher(), soft = new Mesher(), b = (rnd() - 0.5) * 2.4, pts: [number, number, number][] = [], rad: number[] = [];
  for (let k = 0; k <= 9; k++) { const t = k / 9; pts.push([b * t * t, -0.4 + (h + 0.4) * t, b * 0.4 * t * t]); rad.push(lerp(1.05, 0.42, t ** 0.6) * (k % 2 ? 0.9 : 1.06) + (k === 0 ? 0.4 : 0)); }
  solid.add(paint(tube(pts, rad, 8), (_x, y) => mul(bark, 0.66 + 0.35 * (((y * 1.3) % 1 + 1) % 1))), at(0, 0, 0));
  for (let k = 0; k < 3; k++) solid.add(paint(blob(0.42, 1), up(hex(0x4d2b17), hex(0x8a5a2d), 0.4)), at(b + Math.cos(k * 2.1) * 0.55, h - 0.35, b * 0.4 + Math.sin(k * 2.1) * 0.55));
  for (let k = 0; k < fronds; k++) soft.add(frond(4.6 + rnd() * 1.2, low, high), at(b, h - 0.1, b * 0.4, (k / fronds) * Math.PI * 2 + rnd() * 0.3, 1, 1, 0.35 + (k % 3) * 0.3), mul([1, 1, 1], 0.88 + rnd() * 0.12), k * 0.13);
  const coarse = new Mesher(), f = frond(5, low, high, 4, 1.3); coarse.add(paint(tube([pts[0]!, pts[5]!, pts[9]!], [1.1, 0.6, 0.45], 5), mul(bark, 0.85)), at(0, 0, 0)); for (let k = 0; k < 8; k++) coarse.add(f, at(b, h - 0.1, b * 0.4, k * 0.785, 1, 1, 0.35 + (k % 3) * 0.3));
  return { solid: solid.part(), soft: soft.part(), far: coarse.part() };
}
/** One long leaf of a palm or a fern, with teeth on both sides. It leaves the root upward and falls toward +z. */
export function frond(len: number, low: Col, high: Col, teeth = 9, wide = 0.95): Part {
  const m = new Mesher(), pt = (t: number): [number, number, number] => { const a = 0.15 + 1.75 * t; return [0, (Math.sin(a) - Math.sin(0.15)) * len * 0.42 + t * len * 0.12, (1 - Math.cos(a)) * len * 0.62 + t * len * 0.15]; };
  for (let k = 0; k < teeth; k++) {
    const t0 = 0.08 + (k / teeth) * 0.9, t1 = t0 + 0.92 / teeth, a = pt(t0), b = pt(Math.min(1, t1)), w = wide * Math.sin(Math.PI * clamp(t0 * 0.85 + 0.12)) + 0.08, tip = pt(Math.min(1, t1 + 0.1)), sw = 0.24 * t0 * t0;
    for (const s of [-1, 1]) {
      const c0 = mix(low, high, t0 * 0.7), c1 = mix(low, high, 0.4 + t0 * 0.6), nx = s * 0.3;
      const p = m.vertex(a[0], a[1], a[2], nx, 0.9, -0.2, c0, 0, sw), q = m.vertex(b[0], b[1], b[2], nx, 0.9, -0.2, c0, 0, sw), r = m.vertex(s * w, tip[1] - w * 0.28, tip[2], nx, 0.85, 0.2, c1, 0, sw * 1.3);
      m.tri(p, q, r);
    }
  }
  return m.part();
}
/** A tree with a thick grey trunk and hanging vines for the jungle. */
export function jungleTree(seed: number, bark: Col, leaves: readonly Col[], h: number): Twin {
  const t = roundTree(seed, bark, leaves, { h, crown: 4.2, y0: h * 0.58, count: 52, leaf: 1.0 }), rnd = seeded(seed + 3), solid = new Mesher(), soft = new Mesher();
  solid.add(t.solid!, at(0, 0, 0)); soft.add(t.soft!, at(0, 0, 0));
  for (let k = 0; k < 5; k++) { const a = rnd() * 6.28, r = 1.4 + rnd() * 2.2, l = h * (0.26 + rnd() * 0.2); soft.add(vine(l, seed + k), at(Math.cos(a) * r, h * 0.66, Math.sin(a) * r, rnd() * 6)); }
  for (let k = 0; k < 6; k++) { const a = rnd() * 6.28, y = 0.4 + rnd() * h * 0.4; soft.add(bigLeaf(hex(0x1c6b2c), hex(0x58b83a), 1.3), at(Math.cos(a) * 0.75, y, Math.sin(a) * 0.75, Math.PI / 2 - a, 0.8, 0.8, 0.7)); }
  return { solid: solid.part(), soft: soft.part(), far: t.far! };
}
export function vine(len: number, seed: number): Part {
  const m = new Mesher(), rnd = seeded(seed), n = Math.ceil(len / 0.55), pts: [number, number, number][] = [];
  for (let k = 0; k <= 5; k++) pts.push([Math.sin(k + seed) * 0.16, -len * (k / 5), Math.cos(k * 1.3 + seed) * 0.16]);
  m.add(paint(tube(pts, [0.05, 0.05, 0.045, 0.04, 0.035, 0.02], 4), hex(0x3f6b2a), 0, (_x, y) => (-y / len) * 0.12), at(0, 0, 0));
  for (let k = 0; k < n; k++) { const y = -(k / n) * len, a = rnd() * 6.28; m.add(paint(leaf(0.42, (t) => 0.16 * Math.sin(Math.PI * (t * 0.85 + 0.12)), 0.9, 2), mix(hex(0x2f8a35), hex(0x86d045), rnd()), 0, (-y / 4) * 0.05 + 0.02), at(Math.sin(k) * 0.12, y, Math.cos(k) * 0.12, a, 1, 1, 1.2)); }
  return m.part();
}

/* ---- Low plants ---- */
export function grassTuft(low: Col, high: Col, h: number, blades: number, wide: number, seed: number, glow = 0): Part {
  const m = new Mesher(), rnd = seeded(seed);
  for (let k = 0; k < blades; k++) {
    const a = (k / blades) * 6.28 + rnd(), l = h * (0.6 + rnd() * 0.5), c = Math.cos(a), s = Math.sin(a), sw = 0.2 * Math.min(1, h), out = l * (0.25 + rnd() * 0.35), pt = (t: number, w: number): number => { const d = 0.08 * h + out * t * t; return m.vertex(c * d - s * w, l * t, s * d + c * w, c, 1, s, mix(low, high, l * t / h), glow, sw * t * t); };
    const p = pt(0, -wide), q = pt(0, wide), u = pt(0.55, -wide * 0.8), v = pt(0.55, wide * 0.8), e = pt(1, 0); m.tri(p, q, u); m.tri(q, v, u); m.tri(u, v, e);
  }
  // All grass has normals that point up, so it takes the light of the ground.
  const p = m.part(); for (let k = 0; k < p.n.length; k += 3) { p.n[k] = p.n[k]! * 0.25; p.n[k + 1] = 0.95; p.n[k + 2] = p.n[k + 2]! * 0.25; } return p;
}
/** One blade of grass that is taller than the bee. */
export const bigBlade = (low: Col, high: Col, h: number, bend: number): Part => paint(leaf(h, (t) => h * 0.045 * (1 - t ** 2.2) + 0.01, bend, 6, 0.5, 0.05), up(low, high, h), 0, swayUp(h, 0.55));
export function daisy(h: number, petal: Col, petal2: Col, heart: Col, seed: number, r = 0.95): Part {
  const m = new Mesher(), rnd = seeded(seed), b = (rnd() - 0.5) * 0.5, green = hex(0x3f8f2f), tip: [number, number, number] = [b, h, 0.35], sw = swayUp(h, 0.3);
  m.add(paint(tube([[0, -0.3, 0], [b * 0.2, h * 0.4, 0], [b * 0.7, h * 0.8, 0.12], tip], [0.11, 0.09, 0.07, 0.08], 6), up(mul(green, 0.65), hex(0x7cc24a), h), 0, sw), at(0, 0, 0));
  for (let k = 0; k < 2; k++) m.add(paint(leaf(1.5, (t) => 0.26 * Math.sin(Math.PI * clamp(t * 0.9 + 0.08)), 0.9, 4), up(mul(green, 0.7), hex(0x86cf4e), 1.5), 0, 0.05), at(b * 0.2, h * (0.12 + k * 0.2), 0, k * 3 + rnd()));
  const n = 13; for (let k = 0; k < n; k++) m.add(paint(leaf(r, (t) => 0.2 * r * Math.sin(Math.PI * clamp(t * 0.82 + 0.12)) + 0.02, -0.5 + rnd() * 0.25, 3, 0.2, 1.32), (_x, _y, z) => mix(petal2, petal, clamp(z / r * 1.6)), 0.06, sw(0, h)), at(tip[0], tip[1], tip[2], (k / n) * 6.283, 1, 1, 0.0).premultiply(TILT(tip)));
  m.add(paint(new THREE.SphereGeometry(r * 0.33, 10, 6, 0, 6.284, 0, 1.7).scale(1, 0.62, 1), (_x, y) => mix(mul(heart, 0.7), heart, y / (r * 0.18)), 0.12, sw(0, h)), at(tip[0], tip[1], tip[2]).premultiply(TILT(tip)));
  return m.part();
}
const tiltM = new THREE.Matrix4(), tiltA = new THREE.Matrix4();
const TILT = (p: readonly [number, number, number]): THREE.Matrix4 => tiltM.makeTranslation(p[0], p[1], p[2]).multiply(tiltA.makeRotationX(0.5)).multiply(tiltA.makeTranslation(-p[0], -p[1], -p[2]));
export function smallFlower(petal: Col, heart: Col, seed: number, h = 0.34, glow = 0.05): Part {
  const m = new Mesher(), sw = swayUp(h, 0.1);
  m.add(paint(tube([[0, 0, 0], [0.02, h, 0]], [0.018, 0.014], 3), hex(0x4f9a35), 0, sw), at(0, 0, 0));
  for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.283 + seed, q = (d: number, f: number, y: number, c: Col) => m.vertex(0.02 + Math.cos(a + f) * d, h + y, Math.sin(a + f) * d, 0, 1, 0, c, glow, 0.08), o = q(0, 0, 0, mul(petal, 0.7)), l = q(0.1, -0.5, 0.03, petal), e = q(0.15, 0, 0.02, petal), r = q(0.1, 0.5, 0.03, petal); m.tri(o, e, l); m.tri(o, r, e); }
  { const ring = Array.from({ length: 5 }, (_, k) => m.vertex(0.02 + Math.cos(k * 1.2566) * 0.04, h + 0.02, Math.sin(k * 1.2566) * 0.04, 0, 1, 0, mul(heart, 0.8), glow, 0.08)), mid = m.vertex(0.02, h + 0.05, 0, 0, 1, 0, heart, glow, 0.08); for (let k = 0; k < 5; k++) m.tri(mid, ring[(k + 1) % 5]!, ring[k]!); }
  return m.part();
}
/** A leaf of a maple that lies on the ground. */
export function fallen(): Part {
  const m = new Mesher(), mid = m.vertex(0, 0.05, 0, 0, 1, 0, [0.95, 0.95, 0.95]), n = 10, ring = Array.from({ length: n }, (_, k) => { const a = (k / n) * 6.283, r = k % 2 ? 0.07 : 0.17; return m.vertex(Math.cos(a) * r, 0.05 + (k % 3) * 0.02, Math.sin(a) * r, 0, 1, 0, k % 2 ? [0.8, 0.8, 0.8] : [1, 1, 1]); });
  for (let k = 0; k < n; k++) m.tri(mid, ring[(k + 1) % n]!, ring[k]!); return m.part();
}
export function dandelion(h: number, seed: number): Part {
  const m = new Mesher(), rnd = seeded(seed), b = (rnd() - 0.5) * 0.7, sw = swayUp(h, 0.3);
  m.add(paint(tube([[0, -0.2, 0], [b * 0.4, h * 0.5, 0], [b, h, 0]], [0.09, 0.07, 0.06], 5), up(hex(0x4d8a35), hex(0xa7c96a), h), 0, sw), at(0, 0, 0));
  m.add(paint(blob(0.14, 1), hex(0xc7a86a), 0, 0.3), at(b, h, 0));
  for (let k = 0; k < 46; k++) { const y = 1 - 2 * ((k + 0.5) / 46), a = k * 2.4, w = Math.sqrt(1 - y * y), n: [number, number, number] = [Math.cos(a) * w, y, Math.sin(a) * w], c = hex(0xffffff), r = 0.62, id = [0, 1, 2].map((j) => { const f = (j / 3) * 6.28 + a; return m.vertex(b + n[0] * r + Math.cos(f) * 0.17, h + n[1] * r + Math.sin(f) * 0.17 * w, n[2] * r + Math.sin(f) * 0.17, n[0], n[1], n[2], c, 0.12, 0.3); }); const o = m.vertex(b, h, 0, n[0], n[1], n[2], hex(0xe9e2cf), 0, 0.3); m.tri(o, id[0]!, id[1]!); m.tri(o, id[1]!, id[2]!); }
  return m.part();
}
/** A broad leaf on a stem, like a banana plant. */
export const bigLeaf = (low: Col, high: Col, len: number): Part => paint(leaf(len, (t) => len * 0.2 * Math.sin(Math.PI * clamp(t * 0.93 + 0.05)) ** 0.8, 1.35, 6, 0.35, 0.15), (x, y, z) => mul(mix(low, high, Math.hypot(y, z) / len), Math.abs(x) < 0.01 ? 1.25 : 0.94 + 0.1 * Math.sin(Math.hypot(y, z) * 14)), 0, (_x, y, z) => clamp((Math.hypot(y, z) / len) ** 2 * 0.16));
export function leafBush(low: Col, high: Col, len: number, n: number, seed: number): Part { const m = new Mesher(), rnd = seeded(seed), l = bigLeaf(low, high, len); for (let k = 0; k < n; k++) m.add(l, at(0, 0, 0, (k / n) * 6.283 + rnd() * 0.5, 0.7 + rnd() * 0.5, 0.7 + rnd() * 0.6, (k % 2) * 0.3), mul([1, 1, 1], 0.8 + rnd() * 0.2), rnd()); return m.part(); }
export function fern(low: Col, high: Col, len: number, n: number, seed: number): Part { const m = new Mesher(), rnd = seeded(seed), f = frond(len, low, high, 7, len * 0.17); for (let k = 0; k < n; k++) m.add(f, at(0, 0, 0, (k / n) * 6.283 + rnd() * 0.4, 0.8 + rnd() * 0.4), undefined, rnd()); return m.part(); }
export function bush(r: number, leaves: readonly Col[], seed: number, count = 60, size = 0.36, glow = 0): Part {
  const m = new Mesher(), rnd = seeded(seed);
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + rnd(), d = k ? r * 0.55 : 0, q = r * (k ? 0.68 : 0.95); m.add(paint(blob(q * 0.88, 1, 0.12, k + seed), crownColor(leaves, q, k)), at(Math.cos(a) * d, q * 0.45, Math.sin(a) * d)); foliage(m, Math.cos(a) * d, q * 0.5, Math.sin(a) * d, q, q * 0.9, count / 3 | 0, size, leaves, rnd, 0.6, glow); }
  return m.part();
}

/* ---- Mushrooms, crystals, rocks ---- */
export interface Shroom { stem: Col; stem2: Col; cap: Col; cap2: Col; gill: Col; spot?: Col; glowCap?: number; glowGill?: number; glowSpot?: number }
/** A mushroom with a stem of the radius `r` and a cap of the radius `R` at the height `h`. */
export function mushroom(s: Shroom, r: number, R: number, h: number, seed: number, seg = 18, flatK = 0.55): Part {
  const m = new Mesher(), rnd = seeded(seed), H = R * flatK, b = (rnd() - 0.5) * h * 0.1;
  m.add(paint(tube([[0, -0.4, 0], [0, h * 0.1, 0], [b, h * 0.5, 0], [0, h * 0.86, 0], [0, h, 0]], [r * 1.5, r * 1.12, r * 0.82, r * 0.8, r * 1.1], 10), (x, y, z) => mul(mix(s.stem2, s.stem, clamp(y / h)), 0.9 + 0.12 * Math.sin(Math.atan2(z, x) * 9)), (_x, y) => (s.glowGill ?? 0) * 0.35 * clamp(y / h) ** 2), at(0, 0, 0));
  m.add(paint(lathe([[r * 1.25, h - H * 0.62], [r, h - H * 0.55], [r * 0.9, h - H * 0.35]], 10), mul(s.stem, 1.05), (s.glowGill ?? 0) * 0.3), at(0, 0, 0));
  const top: [number, number][] = [], n = 7; for (let k = 0; k <= n; k++) { const a = (k / n) * Math.PI * 0.5; top.push([Math.cos(a) * R + 0.001, h - H * 0.12 + Math.sin(a) * H]); } top.unshift([R * 0.97, h - H * 0.24]);
  m.add(paint(lathe(top, seg), (x, y, z) => mix(s.cap2, s.cap, clamp((y - h + H * 0.2) / H + 0.1 * noise(x * 2, z * 2, seed))), s.glowCap ?? 0), at(0, 0, 0));
  m.add(paint(lathe([[r * 0.8, h - H * 0.02], [R * 0.6, h - H * 0.1], [R * 0.97, h - H * 0.24]], seg * 2), (x, _y, z) => { const j = Math.round((Math.atan2(z, x) / 6.2832) * seg * 2); return mul(s.gill, (j & 1 ? 0.72 : 1.08) * lerp(0.75, 1.05, Math.hypot(x, z) / R)); }, s.glowGill ?? 0), at(0, 0, 0));
  if (s.spot) for (let k = 0; k < 9; k++) {
    const a = k * 2.4 + rnd(), e = 0.35 + (k % 3) * 0.33 + rnd() * 0.15, q = R * (0.1 + rnd() * 0.1), nx = Math.cos(a) * Math.cos(e), ny = Math.sin(e), nz = Math.sin(a) * Math.cos(e);
    const g = new THREE.SphereGeometry(q, 7, 2, 0, 6.284, 0, 1.4).scale(1, 0.35, 1), v = new THREE.Vector3(nx / R, ny / H, nz / R).normalize();
    m.add(paint(g, s.spot, s.glowSpot ?? 0), new THREE.Matrix4().compose(new THREE.Vector3(nx * R, h - H * 0.12 + ny * H, nz * R), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v), new THREE.Vector3(1, 1, 1)));
  }
  return m.part();
}
/** A mushroom of few faces for the carpet. */
export function tinyShroom(stem: Col, cap: Col, glow: number, h = 0.3, r = 0.17): Part {
  return join(paint(cyl(r * 0.2, r * 0.32, h, 5, true), stem, glow * 0.4), paint(lathe([[r * 0.2, h * 0.86], [r, h * 0.84], [r * 0.82, h * 1.15], [r * 0.4, h * 1.34], [0.001, h * 1.4]], 9), (_x, y) => mul(cap, 0.72 + 0.4 * clamp((y / h - 0.8) * 2)), glow));
}
/** A six-sided crystal with a tip. It is dark at its foot and shines at the tip. */
export function crystal(low: Col, high: Col, r: number, h: number, glow = 0.7, seg = 6): Part {
  const g = flat(lathe([[r * 0.8, -r * 0.5], [r, h * 0.55], [r * 0.82, h * 0.72], [0.001, h]], seg));
  return paint(g, (x, y, z) => mul(mix(low, high, clamp(y / h) ** 0.8), 0.86 + 0.16 * Math.sin(Math.atan2(z, x) * 2.5 + 1)), (_x, y) => glow * (0.25 + 0.75 * clamp(y / h)));
}
export function crystals(low: Col, high: Col, r: number, h: number, n: number, seed: number, glow = 0.7): Part {
  const m = new Mesher(), rnd = seeded(seed), c = crystal(low, high, r, h, glow);
  m.add(c, at(0, 0, 0, rnd() * 6)); for (let k = 1; k < n; k++) { const a = (k / (n - 1)) * 6.283 + rnd() * 0.8, s = 0.35 + rnd() * 0.45, lean = 0.25 + rnd() * 0.45; m.add(c, at(Math.cos(a) * r * 1.1, 0, Math.sin(a) * r * 1.1, -a + Math.PI / 2, s, s, lean), mul([1, 1, 1], 0.8 + rnd() * 0.25)); }
  return m.part();
}
/** A rock with flat faces. `top` lies on the faces that look up: moss, snow, or dust. */
export function rock(low: Col, high: Col, seed: number, top?: Col, detail = 1, sharp = true, bump = 0.45): Part {
  return paint(blob(1, detail, bump, seed * 3.7, sharp), (x, y, z, _nx, ny) => { const c = mul(mix(low, high, clamp(y * 0.55 + 0.5)), 0.92 + 0.16 * noise(x * 3, y * 3, z * 3 + seed)); return top ? mix(c, top, step(0.45, 0.75, ny + noise(x * 4, z * 4, seed) * 0.12)) : c; });
}
/** Six-sided columns of stone of different heights. */
export function basalt(low: Col, high: Col, top: Col, n: number, h: number, seed: number, r = 0.55): Part {
  const m = new Mesher(), rnd = seeded(seed); let k = 0;
  for (let i = -3; i <= 3 && k < n; i++) for (let j = -3; j <= 3 && k < n; j++) {
    const x = (i + j / 2) * r * 1.78, z = j * r * 1.54, d = Math.hypot(x, z) / (r * 1.8 * Math.sqrt(n) * 0.52); if (d > 1.15) continue; k++;
    const hh = h * clamp(1.08 - d * 0.75 + (rnd() - 0.5) * 0.35, 0.15, 1.2), g = flat(cyl(r * 0.96, r, hh + 0.6, 6).translate(0, -0.6, 0)), t = 0.85 + rnd() * 0.3;
    m.add(paint(g, (_x, y, _z, _nx, ny) => mul(ny > 0.7 ? top : mix(low, high, clamp(y / h)), t)), at(x, 0, z, 0.5236));
  }
  return m.part();
}
/** An icicle, a stalactite, or a drop: a cone that hangs down from y = 0. */
export function spike(r: number, h: number, base: Col, tip: Col, seed: number, glow = 0, seg = 7): Part {
  const g = new THREE.ConeGeometry(r, h, seg, 4, true).rotateX(Math.PI).translate(0, -h / 2, 0), p = g.getAttribute('position'); g.deleteAttribute('uv');
  for (let k = 0; k < p.count; k++) { const y = p.getY(k), f = 1 + 0.35 * noise(y * 1.7 + seed, k * 0.0 + Math.atan2(p.getZ(k), p.getX(k)), seed); p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); }
  g.computeVertexNormals(); return paint(g, (_x, y) => mix(base, tip, -y / h), (_x, y) => glow * clamp(-y / h) ** 2);
}
export function pumpkin(seed: number): Part {
  const g = new THREE.SphereGeometry(1, 20, 7), p = g.getAttribute('position'); g.deleteAttribute('uv');
  const f = (x: number, z: number) => Math.abs(Math.cos(Math.atan2(z, x) * 5));
  for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), r = 0.86 + 0.16 * f(x, z), pole = 1 - 0.28 * Math.exp(-(x * x + z * z) * 9); p.setXYZ(k, x * r, y * 0.74 * pole + 0.68, z * r); }
  g.computeVertexNormals();
  return join(paint(g, (x, y, z) => mul(mix(hex(0xc9480c), hex(0xff9d25), clamp(y / 1.3)), 0.72 + 0.36 * f(x, z))), [paint(tube([[0, 1.15, 0], [0.05, 1.45, 0], [0.22, 1.7, 0.05]], [0.16, 0.1, 0.12], 6), up(hex(0x5e7a2c), hex(0x9aa84a), 1.7)), put(0, 0, 0, seed)]);
}
/** An old wall of stone blocks. */
export function ruin(w: number, h: number, seed: number, low: Col, high: Col, moss: Col): Part {
  const m = new Mesher(), rnd = seeded(seed), bh = 0.95;
  for (let r = 0; r * bh < h; r++) { let x = -w / 2 + (r % 2) * -0.5; while (x < w / 2) { const bw = 1.1 + rnd() * 0.9, keep = r * bh < h * (0.45 + 0.6 * noise(x * 0.35 + seed, seed) + 0.35); if (keep) { const t = 0.82 + rnd() * 0.3; m.add(paint(chunky(bw - 0.07, bh - 0.06, 1.1, 0.09), (px, py, pz, _nx, ny) => mix(mul(mix(low, high, 0.5 + py), t), moss, step(0.3, 0.8, ny + noise(px * 2 + x, pz * 2 + r, seed) * 0.6) * 0.85)), at(x + bw / 2, r * bh + 0.4, (rnd() - 0.5) * 0.16, (rnd() - 0.5) * 0.05)); } x += bw; } }
  return m.part();
}
/** A stone column with a face of a bear: big ears, two eyes, a nose. The radius is 1 and the height is `h`. */
export function totem(h: number, low: Col, high: Col, eye: Col, glow: number, moss?: Col): Part {
  const m = new Mesher(), c = (x: number, y: number, z: number, _nx: number, ny: number): Col => { const k = mul(mix(low, high, clamp(y / h)), 0.9 + 0.16 * noise(x * 2.4, y * 2.4, z * 2.4)); return moss ? mix(k, moss, step(0.5, 0.85, ny + noise(x * 3, z * 3, y) * 0.3) * 0.8) : k; };
  m.add(paint(flat(cyl(1.0, 1.2, h * 0.16, 8).translate(0, -0.3, 0)), c), at(0, 0, 0)); m.add(paint(flat(cyl(0.88, 0.94, h * 0.42, 8)), c), at(0, h * 0.13, 0, 0.39)); m.add(paint(flat(cyl(1.06, 1.06, h * 0.05, 8)), c), at(0, h * 0.53, 0));
  m.add(paint(flat(lathe([[0.85, 0], [1.1, h * 0.1], [1.1, h * 0.28], [0.75, h * 0.4], [0.001, h * 0.42]], 10)), c), at(0, h * 0.57, 0));
  for (const s of [-1, 1]) { m.add(paint(flat(cyl(0.34, 0.4, 0.34, 8)), c), at(s * 0.78, h * 0.93, 0.17, 0, 1, 1, -Math.PI / 2)); m.add(paint(blob(0.17, 1), eye, glow), at(s * 0.42, h * 0.79, -0.97)); }
  m.add(paint(flat(blob(0.46, 1).scale(1, 0.72, 0.7)), mul(high, 1.12)), at(0, h * 0.69, -0.98)); m.add(paint(blob(0.15, 1), mul(low, 0.45)), at(0, h * 0.72, -1.28));
  return m.part();
}
/** A fence of wood for the autumn forest. */
export function fence(len: number, seed: number): Part {
  const m = new Mesher(), rnd = seeded(seed), c = (x: number, y: number, z: number): Col => mul(mix(hex(0x6b4326), hex(0xb27a45), clamp(y + 0.3)), 0.85 + 0.25 * noise(x * 1.2, y * 7, z * 3));
  for (const x of [-len / 2, 0, len / 2]) m.add(paint(chunky(0.28, 1.9, 0.28, 0.05), c), at(x, 0.7, 0, 0, 1, 1, 0, (rnd() - 0.5) * 0.16));
  for (const y of [0.55, 1.15]) m.add(paint(chunky(len + 0.4, 0.22, 0.12, 0.04), c), at(0, y, 0.17, 0, 1, 1, 0, (rnd() - 0.5) * 0.05));
  return m.part();
}
/** The cheese of the moon: a yellow rock with round holes. */
export function cheese(seed: number, detail = 2): Part {
  const rnd = seeded(seed), g = blob(1, detail, 0.22, seed), p = g.getAttribute('position'), v = new THREE.Vector3(), holes = Array.from({ length: 11 }, () => ({ v: new THREE.Vector3(rnd() - 0.5, rnd() * 0.7 - 0.2, rnd() - 0.5).normalize(), r: 0.2 + rnd() * 0.24 }));
  const depth = (x: number, y: number, z: number) => { v.set(x, y, z).normalize(); let d = 0; for (const h of holes) d = Math.max(d, 1 - v.distanceTo(h.v) / h.r); return clamp(d * 2.2); };
  const deep: number[] = []; for (let k = 0; k < p.count; k++) { const d = depth(p.getX(k), p.getY(k), p.getZ(k)); deep.push(d); const f = 1 - 0.2 * d; p.setXYZ(k, p.getX(k) * f, p.getY(k) * f, p.getZ(k) * f); }
  g.computeVertexNormals(); let k = 0;
  return paint(g, (_x, y) => mix(mix(hex(0xe0982a), hex(0xffe06a), clamp(y * 0.6 + 0.55)), hex(0x8a4a10), deep[k++]! * 0.95));
}
export function rocket(): Part {
  const white = hex(0xf4f1ea), red = hex(0xe5402f), m = new Mesher();
  m.add(paint(lathe([[0.9, 0.8], [1.35, 2.2], [1.45, 4], [1.1, 6]], 16), (_x, y) => (y > 3.2 && y < 3.7 ? red : white)), at(0, 0, 0)); m.add(paint(lathe([[1.1, 6], [0.62, 7.3], [0.001, 8.4]], 16), red), at(0, 0, 0)); m.add(paint(lathe([[0.95, 0.2], [0.7, 0.9]], 12), hex(0x5a5f6d)), at(0, 0, 0));
  for (let k = 0; k < 3; k++) { const s = new THREE.Shape(); s.moveTo(0, 0.9); s.lineTo(0, 2.9); s.quadraticCurveTo(1.5, 2.3, 1.6, -0.2); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false }).translate(1.0, 0, -0.08); g.deleteAttribute('uv'); m.add(paint(g, mul(red, 0.92)), at(0, 0, 0, k * 2.094)); }
  m.add(paint(new THREE.TorusGeometry(0.5, 0.12, 6, 16).translate(0, 4.8, 1.18), hex(0xffc23a)), at(0, 0, 0)); m.add(paint(new THREE.SphereGeometry(0.46, 12, 8).scale(1, 1, 0.4).translate(0, 4.8, 1.2), hex(0x68d3ff), 0.5), at(0, 0, 0));
  return m.part();
}
/** One cell of a honeycomb: a frame with six sides that looks along +z. `fill`: honey inside. */
export function cell(r: number, depth: number, wax: Col, wax2: Col, fill?: Col, glow = 0.35): Part {
  const m = new Mesher(), inner = r * 0.8, P = (k: number, q: number): [number, number] => [Math.sin((k * Math.PI) / 3) * q, Math.cos((k * Math.PI) / 3) * q];
  for (let k = 0; k < 6; k++) {
    const [ax, ay] = P(k, r), [bx, by] = P(k + 1, r), [cx, cy] = P(k, inner), [dx, dy] = P(k + 1, inner), mx = -Math.sin(((k + 0.5) * Math.PI) / 3), my = -Math.cos(((k + 0.5) * Math.PI) / 3);
    const o = [m.vertex(ax, ay, 0, mx * 0.3 * -1, my * 0.3 * -1, 0.95, wax), m.vertex(bx, by, 0, -mx * 0.3, -my * 0.3, 0.95, wax), m.vertex(cx, cy, 0.06, mx * 0.2, my * 0.2, 0.97, mul(wax, 1.12)), m.vertex(dx, dy, 0.06, mx * 0.2, my * 0.2, 0.97, mul(wax, 1.12))];
    m.tri(o[0]!, o[2]!, o[1]!); m.tri(o[1]!, o[2]!, o[3]!);
    const deep = fill ? depth * 0.35 : depth, w = [m.vertex(cx, cy, 0.06, mx, my, 0.1, wax2), m.vertex(dx, dy, 0.06, mx, my, 0.1, wax2), m.vertex(cx * 0.92, cy * 0.92, -deep, mx, my, 0.1, mul(wax2, 0.5)), m.vertex(dx * 0.92, dy * 0.92, -deep, mx, my, 0.1, mul(wax2, 0.5))];
    m.tri(w[0]!, w[2]!, w[1]!); m.tri(w[1]!, w[2]!, w[3]!);
    const c = m.vertex(0, 0, fill ? -deep + 0.1 : -deep - 0.05, 0, 0, 1, fill ? mul(fill, 1.2) : mul(wax2, 0.34), fill ? glow * 1.3 : 0), e = [cx, cy, dx, dy].map((q) => q * 0.93), z = -deep;
    m.tri(c, m.vertex(e[2]!, e[3]!, z, -mx * 0.3, -my * 0.3, 0.9, fill ? mul(fill, 0.78) : mul(wax2, 0.42), fill ? glow * 0.7 : 0), m.vertex(e[0]!, e[1]!, z, -mx * 0.3, -my * 0.3, 0.9, fill ? mul(fill, 0.78) : mul(wax2, 0.42), fill ? glow * 0.7 : 0));
  }
  return m.part();
}
/** Honey or slime that runs down and ends in a drop. It hangs from y = 0. */
export function drip(r: number, len: number, high: Col, low: Col, glow: number): Part {
  return paint(lathe([[r * 1.5, 0], [r * 0.75, -len * 0.18], [r * 0.5, -len * 0.55], [r * 0.62, -len * 0.8], [r * 0.95, -len * 0.92], [r * 0.6, -len * 0.99], [0.001, -len * 1.02]].reverse() as [number, number][], 8), (_x, y) => mix(high, low, -y / len), glow);
}
export const slab = (w: number, h: number, d: number, low: Col, high: Col): Part => paint(box(w, h, d), up(low, high, h));
export const scatter = (n: number, f: (k: number, rnd: Rng) => void, seed: number): void => { const rnd = seeded(seed); for (let k = 0; k < n; k++) f(k, rnd); };
