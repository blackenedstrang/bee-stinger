/** The ten worlds. Each one has its own colors, ground, plants, sky, and things in the air. */
import * as THREE from 'three';
import type { Solid, Theme } from '../../sim/types';
import { Mesher, at, blob, canvas, clamp, fbm, hex, lathe, lerp, linear, mix, mul, noise, paint, pick, put, seeded, shaded, step, type Col, type Part } from './kit';
import { Land, Piece, type Look } from './land';
import * as P from './plants';
import type { Twin } from './plants';
import { backdropMaterial, behind, farShape, globe, halo, makeSky, ridges } from './sky';
import { liquid, makeAir, makeFlock, makeMist, makeRays, type LiquidLook } from './air';
import { seeLiquid } from '../see';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const H = (...list: number[]): Col[] => list.map(hex);
const W: Col = [1, 1, 1];
const vary = (r: number, k = 0.2): Col => mul(W, 1 - k * r);

/* ---- Helpers that several worlds share ---- */
/** The shadow of a tree on the ground, away from the sun. */
function sunShade(land: Land, x: number, z: number, high: number, r: number, k = 0.45): void {
  const [a, b, c] = land.look.sun.from, l = Math.min(1.1, high / Math.max(b, 0.35) / Math.hypot(a, b, c));
  land.shade(x - a * l * 4, z - c * l * 4, r, k); land.shade(x, z, r * 0.62, k);
}
const stand = (c: Piece, t: Twin, s: Solid, r0: number, h0: number, crown = 3.6): void => { const k = s.r / r0; c.put(t, at(s.x, s.y - 0.1, s.z, s.seed, k, s.h / h0), vary((s.seed % 10) / 10)); sunShade(c.land, s.x, s.z, s.h * 0.6, crown * k); };
const boulder = (c: Piece, p: Part, s: Solid): void => { c.solid.add(p, at(s.x, s.y + s.h * 0.28, s.z, s.seed, s.r * 1.05, s.h * 0.66), vary((s.seed % 7) / 7, 0.15)); c.land.shade(s.x, s.z, s.r * 2.1, 0.5); };
/** Puts `n` things at the borders of a piece, from `d0` to `d1` meters outside. */
function border(c: Piece, n: number, d0: number, d1: number, f: (p: { x: number; y: number; z: number; s: number; d: number }, k: number, r: number) => void): void {
  for (let k = 0; k < n; k++) { const p = c.side(lerp(d0, d1, c.rnd() ** 1.4)); if (c.land.cave && (c.land.inPit(p.z, 1.4) || p.z > 6 || p.z < c.land.world.endZ - 7)) continue; if (c.land.inPit(p.z, 0.5) && p.d < 0.8) p.y = c.land.at(p.z).floor; f(p, k, c.rnd()); }
}
function carpet(c: Piece, n: number, kind: string, part: Part, size: [number, number], tint: (n: number, r: number) => Col, wide = 0.97): void {
  for (let k = 0; k < n; k++) { const p = c.inside(wide); if (p) { const q = lerp(size[0], size[1], c.rnd()); c.grow(kind, part, p.x, p.y - 0.03, p.z, q, tint(noise(p.x * 0.12, p.z * 0.12), c.rnd())); } }
}
function carpetOut(c: Piece, n: number, d1: number, kind: string, part: Part, size: [number, number], tint: (n: number, r: number) => Col): void {
  for (let k = 0; k < n; k++) { const p = c.side(c.rnd() ** 1.5 * d1 + 0.1); if (p.z > 6 && c.land.cave) continue; c.grow(kind, part, p.x, p.y - 0.08, p.z, lerp(size[0], size[1], c.rnd()), tint(noise(p.x * 0.12, p.z * 0.12), c.rnd())); }
}
/** The height of the ceiling of a cave. */
const roof = (land: Land, x: number, z: number): number => { const s = land.at(z), u = clamp(Math.abs(x - s.cx) / (s.half + 0.25)), cs = u ** (1 / 0.55); return s.floor + (s.ceil - s.floor) * Math.sqrt(Math.max(0, 1 - cs * cs)) ** 0.8; };
function hang(c: Piece, n: number, f: (x: number, y: number, z: number, u: number, r: number) => void): void {
  for (let k = 0; k < n; k++) { const z = c.z(); if (z > 1 || z < c.land.world.endZ) continue; const q = c.land.at(z), u = (c.rnd() * 2 - 1) * 0.93, x = q.cx + u * q.half; f(x, roof(c.land, x, z) + 0.7 + (c.land.look.rough ?? 1.5) * 0.9, z, u, c.rnd()); }
}
/** Flat pools on the ground. */
function pools(land: Land, list: readonly { x: number; z: number; r: number }[], look: LiquidLook, edge = 0.25): THREE.Mesh {
  const m = new Mesher(), uv: number[] = [], add = (x: number, z: number) => { uv.push(x, z); return m.vertex(x, land.y(x, z) + 0.05, z, 0, 1, 0, W); };
  for (const p of list) { const mid = add(p.x, p.z); let a = 0, b = 0, a0 = 0, b0 = 0; for (let k = 0; k <= 22; k++) { const f = (k / 22) * 6.2832, r = p.r * (1 + edge * fbm(Math.cos(f) * 1.3 + p.x, Math.sin(f) * 1.3 + p.z)); const c = k === 22 ? a0 : add(p.x + Math.cos(f) * r * 0.55, p.z + Math.sin(f) * r * 0.55), d = k === 22 ? b0 : add(p.x + Math.cos(f) * r, p.z + Math.sin(f) * r); if (k) { m.tri(mid, c, a); m.tri(a, c, b); m.tri(c, d, b); } else { a0 = c; b0 = d; } a = c; b = d; } }
  const g = m.build(); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mat = liquid(look, land.clock, land.noise); mat.polygonOffset = true; mat.polygonOffsetFactor = -3; mat.polygonOffsetUnits = -3; return new THREE.Mesh(g, mat);
}
/** Free places for pools: inside the course, not in a pit, and flat enough. */
function poolSpots(land: Land, n: number, r0: number, r1: number, u0 = 0.35, u1 = 0.9): { x: number; z: number; r: number }[] {
  const out: { x: number; z: number; r: number }[] = [], rnd = land.rnd;
  for (let k = 0; k < n * 3 && out.length < n; k++) { const z = lerp(-6, land.world.endZ + 58, rnd()), r = lerp(r0, r1, rnd()), s = land.at(z), x = s.cx + (rnd() < 0.5 ? -1 : 1) * lerp(u0, u1, rnd()) * Math.max(0, s.half - r * 0.8); if (!land.inPit(z, r + 1) && out.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + r)) out.push({ x, z, r }); }
  return out;
}
/** Sheets that fall down at the side of the course: water, lava, or honey. */
function falls(land: Land, list: readonly { z: number; s: number; w: number; top: number; d: number; out: number }[], look: LiquidLook, clear = 1): THREE.Mesh {
  const m = new Mesher(), uv: number[] = [], N = 8, K = 9;
  for (const f of list) { const q = land.at(f.z), start = m.verts; let len = 0, px = 0, py = 0; for (let k = 0; k <= N; k++) { const t = k / N, foot = land.y(q.cx + f.s * (q.half + f.d), f.z) - 0.3, d = f.d + f.out * (1 - Math.min(1, t * 2.2)) ** 2, y = lerp(f.top, foot, t ** 1.15); if (k) len += Math.hypot(d - px, y - py); px = d; py = y; for (let j = 0; j <= K; j++) { const e = (j / K) * 2 - 1, w = f.w * (1 + 0.16 * Math.sin(k * 1.7 + j)) * (0.8 + 0.35 * t), dome = 0.55 * Math.sqrt(1 - e * e * 0.98); uv.push(e * w * 1.5, len * 0.8 + f.z); m.vertex(q.cx + f.s * (q.half + d - dome), y, f.z + e * w, -f.s * 0.9, 0.2, e * 0.4, W); if (k && j) { const o = start + (k - 1) * (K + 1) + j - 1; m.tri(o, o + 1, o + K + 1); m.tri(o + 1, o + K + 2, o + K + 1); } } } }
  const g = m.build(); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return new THREE.Mesh(g, seeLiquid(liquid(look, land.clock, land.noise, -3.2, clear)));
}
/** The sign of the bears on the floor of the arena: a ring with a paw. */
function emblem(mid: THREE.Vector3, r: number, color: number, light: boolean, power: number): THREE.Mesh {
  const t = canvas(512, 512, (g) => {
    g.translate(256, 256); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 14; g.beginPath(); g.arc(0, 0, 238, 0, 7); g.stroke(); g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 214, 0, 7); g.stroke();
    for (let k = 0; k < 24; k++) { g.save(); g.rotate((k / 24) * Math.PI * 2); g.beginPath(); g.moveTo(-9, -206); g.lineTo(9, -206); g.lineTo(0, k % 2 ? -190 : -176); g.fill(); g.restore(); }
    g.beginPath(); g.ellipse(0, 52, 84, 68, 0, 0, 7); g.fill(); for (const [x, y, a] of [[-92, -36, -0.4], [-34, -84, -0.12], [34, -84, 0.12], [92, -36, 0.4]] as const) { g.beginPath(); g.ellipse(x, y, 27, 38, a, 0, 7); g.fill(); }
    g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 420; k++) { g.globalAlpha = 0.5; g.beginPath(); g.arc(Math.sin(k * 91.7) * 250, Math.sin(k * 47.3 + 1) * 250, 1 + (k % 7) * 0.8, 0, 7); g.fill(); }
  });
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, color, transparent: true, opacity: power, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: light ? THREE.AdditiveBlending : THREE.NormalBlending }));
  m.position.set(mid.x, mid.y + 0.04, mid.z); m.renderOrder = 2; return m;
}
/** Things in a ring around the arena, just outside of the border of the course. */
function around(land: Land, z0: number, z1: number, n: number, d: number, f: (c: Piece, x: number, y: number, z: number, face: number, k: number) => void): void {
  for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const z = lerp(z0 - 5, z1 + 5, (k + 0.5) / n), q = land.at(z), x = q.cx + s * (q.half + d); f(land.piece(z), x, land.y(x, z), z, s > 0 ? Math.PI / 2 : -Math.PI / 2, k); }
}
function backdrop(f: (m: Mesher) => void): THREE.Mesh { const m = new Mesher(); f(m); return behind(m.build(), backdropMaterial(), -8); }
const spots = (land: Land, n: number, d0: number, d1: number, y0: number, y1: number): THREE.Vector3[] => Array.from({ length: n }, () => { const z = lerp(4, land.world.endZ, land.rnd()), s = land.at(z), x = s.cx + (land.rnd() < 0.5 ? -1 : 1) * (s.half + lerp(d0, d1, land.rnd())); return V(x, land.y(x, z) + lerp(y0, y1, land.rnd()), z); });

/* ---- 1. Flower Meadow ---- */
function meadow(): Look {
  const G = H(0x3f9a2c, 0x63bf3a, 0x8bd84e), bark = hex(0x9a6a42), green = P.roundTree(3, bark, H(0x3fa034, 0x62c23e, 0x93db55), { count: 84, leaf: 0.36 }), pink = P.roundTree(8, bark, H(0xf08bb4, 0xffb9d2, 0xffdfe8), { count: 90, leaf: 0.33 }), lime = P.roundTree(12, bark, H(0x7ab82e, 0xa8d83f, 0xd9ee6a), { count: 84, leaf: 0.36 });
  const rock = P.rock(hex(0x8a8578), hex(0xc9c2ae), 2, hex(0x76b83f), 2), tuft = P.grassTuft(hex(0x3f9430), hex(0xa4e060), 0.55, 6, 0.045, 1), blades = [0, 1, 2].map((k) => P.bigBlade(hex(0x2f8428), hex(k ? 0x96da4e : 0xc4ea66), 4.4 + k * 0.9, 0.7 + k * 0.35));
  const daisies = [P.daisy(4.6, hex(0xffffff), hex(0xf3d6e6), hex(0xffc62e), 1), P.daisy(3.4, hex(0xffa3c8), hex(0xf0609c), hex(0xffe066), 2, 0.8), P.daisy(5.4, hex(0x9fb6ff), hex(0x6d7cf0), hex(0xffd84a), 5, 0.9)], fluff = P.dandelion(3.8, 4), flower = P.smallFlower(W, hex(0xffcf3a), 1);
  const far = [P.farTree(1, bark, G, 7, 3), P.farTree(4, bark, H(0xe88fb4, 0xffc4da), 6, 2.7)], bush = P.bush(1.5, G, 2, 78, 0.42), stone = P.rock(hex(0xa39d90), hex(0xe2dccb), 5, hex(0x7cc046), 2, true, 0.18);
  return {
    fog: [0xc4e9f6, 42, 170], rim: 0xfff2b8, wind: 1, hemi: [0xdff4ff, 0x86b84a, 2.1], sun: { color: 0xfff0c8, power: 2.5, from: [-0.5, 0.75, -0.3] },
    sky: { top: 0x1f7fe0, mid: 0x69bdf4, low: 0xc4e9f6, sun: { dir: V(-0.5, 0.42, -0.75), color: 0xffedb0, size: 2.2, halo: 1 }, clouds: { color: 0xffffff, shade: 0xb4d0f2, amount: 0.36, stretch: 1.1 } },
    ridges: [{ base: 0.05, high: 0.09, freq: 1.7, seed: 3, top: 0x86bfe0, low: 0xc4e9f6 }, { base: 0.02, high: 0.09, freq: 2.4, seed: 7, top: 0x86cc8a, low: 0xc4e9f6 }, { base: 0, high: 0.07, freq: 3, seed: 5, top: 0x6fbf55, low: 0xb9e4c0, kind: 'round' }],
    texture: 'grass', grain: 5,
    ground: (s) => { const g = mix(mix(hex(0x4fae35), hex(0x86d24a), s.n * 0.8 + 0.5), hex(0xc6e76a), step(0.3, 0.9, s.f) * 0.35); return mix(mix(g, hex(0xead9a0), s.path * 0.75), hex(0x8a6a42), step(0.55, 0.9, s.steep) * 0.6); },
    rise: (d, x, z) => step(0, 4, d) * 1.5 + step(3, 24, d) * (4.5 + 3.5 * noise(x * 0.03, z * 0.03)) + step(26, 80, d) * 5 * noise(x * 0.02 + 5, z * 0.02),
    pit: { deep: 0x1c6fb0, mid: 0x3fb2dc, light: 0xe6fbff, foam: 0.35 },
    dress(c) {
      border(c, 84, 0.2, 7, (p, k, r) => { const m = at(p.x, p.y - 0.2, p.z, r * 6.28, 0.7 + c.rnd() * 0.65); c.soft.add(blades[k % 3]!, m, vary(r), r); if (k % 3 === 0) c.far.add(blades[(k / 3) % 3]!, m, vary(r), r); });
      border(c, 18, 0.3, 6, (p, k, r) => { c.soft.add(k % 6 === 5 ? fluff : daisies[k % 3]!, at(p.x, p.y, p.z, p.s > 0 ? -1.3 + r : 1.3 - r, 0.8 + r * 0.5), undefined, r); });
      border(c, 5, 1.5, 12, (p, _k, r) => { c.soft.add(bush, at(p.x, p.y, p.z, r * 6, 0.8 + r), vary(r), r); });
      border(c, 11, 14, 62, (p, k, r) => { c.solid.add(far[k % 4 === 0 ? 1 : 0]!, at(p.x, p.y - 0.2, p.z, r * 6, 0.9 + r * 0.7), vary(r)); });
      carpet(c, 330, 'tuft', tuft, [0.55, 1.15], (n, r) => mul(mix(W, [1.1, 1.0, 0.75], n), 0.86 + r * 0.14)); carpetOut(c, 260, 9, 'tuft', tuft, [1, 2.1], (_n, r) => vary(r, 0.25));
      carpet(c, 60, 'flower', flower, [0.9, 1.6], (n, r) => pick(n > 0.1 ? H(0xffffff, 0xfff0a0, 0xffffff) : H(0xff9ac4, 0xc7a4ff, 0xffd84a), r));
    },
    solid(c, s) { if (s.look === 'rock') boulder(c, rock, s); else stand(c, [green, pink, lime, green][s.seed % 4]!, s, 0.8, 9); },
    arena(l, a, mid, r) { l.root.add(emblem(mid, r * 0.62, 0xfff3c0, false, 0.55)); around(l, a.z0, a.z1, 6, 0.9, (c, x, y, z, f, k) => { c.solid.add(stone, at(x, y + 1.3, z, f + k, 1.1, 3 + (k % 3) * 0.8), vary(k / 6, 0.12)); l.shade(x, z, 3, 0.4); }); },
    extra(l) {
      const blade = new Mesher(); for (let k = 0; k < 4; k++) { const f = (k / 4) * 6.283, c = Math.cos(f), s = Math.sin(f), q = (a: number, b: number, w: Col) => blade.vertex(c * a - s * b, s * a + c * b, 0, 0, 1, 0, w), a = q(0.01, -0.003, hex(0xe8dfcf)), b = q(0.105, -0.004, W), d = q(0.105, 0.022, W), e = q(0.01, 0.016, hex(0xd8cbb8)); blade.tri(a, b, d); blade.tri(a, d, e); }
      const mill = behind(blade.build(), backdropMaterial(), -7), yaw = -0.62, tower = backdrop((m) => { ridges(m, []); farShape(m, yaw, [[-0.5, -1.6], [0.5, -1.6], [0.32, 1], [-0.32, 1]], 0, 0.17, 0.066, hex(0xfffaf0), hex(0xd9c3ae)); farShape(m, yaw, [[-0.42, 0.95], [0.42, 0.95], [0.18, 1.5], [-0.18, 1.5]], 0, 0.17, 0.066, hex(0xe2664c)); farShape(m, yaw, [[-0.1, -1.2], [0.1, -1.2], [0.1, -0.7], [-0.1, -0.7]], 0, 0.17, 0.066, hex(0x8a5638)); });
      mill.position.set(Math.sin(-yaw) * 0.98, 0.243, -Math.cos(yaw) * 0.98); mill.scale.setScalar(1.27); mill.rotation.set(0, yaw, 0, 'YXZ'); mill.userData.spin = 0.5;
      return [tower, mill, makeFlock('butterfly', spots(l, 46, -7, 3, 1.4, 4), [0xff8a2a, 0xffd23a, 0x5fb8ff, 0xff7ab8, 0xffffff], l.clock, 1, 0.62), makeAir({ kind: 'glow', count: 90, size: 0.045, colors: [0xfff6c0, 0xffffff], speed: [0.5, 0.12, 0.2], swirl: 1 }, l.clock, 1)];
    },
  };
}

/* ---- 2. Crystal Cave ---- */
function crystal(): Look {
  const kinds = [P.crystals(hex(0x1b6f9e), hex(0x7dfff2), 0.42, 3, 6, 1, 0.75), P.crystals(hex(0x5a2ab0), hex(0xd6a0ff), 0.46, 3.4, 6, 2, 0.7), P.crystals(hex(0xa02a8a), hex(0xff9ae0), 0.36, 2.4, 5, 3, 0.7)], glowC = H(0x3fe8e0, 0xa866ff, 0xff70d0);
  const tiny = P.crystals(hex(0x2a86b0), hex(0xa4fff6), 0.09, 0.42, 4, 4, 0.7), tiny2 = P.crystals(hex(0x7038c0), hex(0xe0b4ff), 0.09, 0.36, 4, 6, 0.7), shard = P.crystal(hex(0x3a2470), hex(0x9a6cf0), 0.5, 3.2, 0.35), rock = P.rock(hex(0x33205f), hex(0x6a48b0), 4, hex(0x8f6ae0)), pebble = P.rock(hex(0x3a2468), hex(0x7a58c0), 7, undefined, 0);
  return {
    fog: [0x4a2a98, 14, 92], rim: 0x6fe0ff, wind: 0, hemi: [0xd8b8ff, 0x3ab8c0, 2.5], sun: { color: 0x9af0ff, power: 1.3, from: [0.3, 1, 0.2] }, lamp: [0xd8f0ff, 16, 20], arenaLamp: [0xff7ae0, 220, 46],
    texture: 'rock', grain: 6, facets: true, rough: 1.9,
    ground: (s) => mix(mix(mix(hex(0x54389a), hex(0x7a58c4), s.n * 0.8 + 0.5), hex(0x3f8ab8), step(0.15, 0.7, s.f) * 0.4), hex(0xb8a0ec), s.path * 0.5),
    rise: () => 0,
    wall: (s) => mix(mix(mix(hex(0x5a34a0), hex(0x8a4cc0), s.h * 0.9 + s.f * 0.35), hex(0x2f86b8), step(-0.05, 0.45, s.n) * 0.85), hex(0x4ff0e8), Math.max(step(0.35, -0.02, s.h) * 0.3, s.pit * 0.55)),
    wallGlow: (s) => Math.max(step(0.3, 0, s.h) * 0.12, s.pit * 0.4),
    pit: { deep: 0x0a4a9a, mid: 0x14b4cc, light: 0xa8fff4, glow: 1.2, speed: 1.2, foam: 0.3 },
    dress(c) {
      border(c, 17, -0.5, 1.0, (p, k, r) => { const q = k % 3; if (c.land.inPit(p.z, 1)) return; const s = 0.55 + r * 0.95; c.solid.add(kinds[q]!, at(p.x, p.y - 0.2, p.z, r * 6.28, s, s, 0, p.s * 0.28), vary(r, 0.15)); c.land.shine(p.x, p.z, 5 * s + 1, glowC[q]!, 0.55); });
      border(c, 9, -0.2, 0.8, (p, _k, r) => c.solid.add(rock, at(p.x, p.y, p.z, r * 6, 0.8 + r, 0.7 + r)));
      hang(c, 18, (x, y, z, u, r) => { c.solid.add(r < 0.45 ? kinds[Math.floor(r * 6.6)]! : shard, at(x, y + 0.3, z, r * 30, 0.7 + r * 0.5, 0.7 + r * 0.4 + Math.abs(u) * 0.4, Math.PI + (c.rnd() - 0.5) * 0.3)); });
      for (let k = 0; k < 9; k++) { const z = c.z(), s = c.rnd() < 0.5 ? -1 : 1, q = c.land.at(z), r = c.rnd(); if (z > 2 || z < c.land.world.endZ) continue; c.solid.add(kinds[k % 3]!, at(q.cx + s * (q.half * (1.02 - 0.12 * r) + 0.9), q.floor + (q.ceil - q.floor) * (0.35 + r * 0.32), z, 0, 0.6 + r * 0.5, 0.6 + r * 0.5, 0, s * (1.25 + r * 0.4))); }
      carpet(c, 24, 'tiny', tiny, [0.6, 1.5], (_n, r) => vary(r)); carpet(c, 24, 'tiny2', tiny2, [0.6, 1.5], (_n, r) => vary(r)); carpet(c, 60, 'pebble', pebble, [0.04, 0.17], (_n, r) => vary(r));
    },
    solid(c, s) { const k = s.seed % 3; for (let j = 0; j < 2; j++) c.solid.add(P.crystal(hex([0x1a5f90, 0x4a2496, 0x8a2478][k]!), hex([0x74fff0, 0xc890ff, 0xff90dc][k]!), s.r, s.h * 0.86, 0.55), j ? at(s.x, s.y + s.h + 0.6, s.z, s.seed, 1, 0.95, Math.PI) : at(s.x, s.y, s.z, s.seed)); c.solid.add(kinds[k]!, at(s.x, s.y - 0.2, s.z, s.seed, s.r * 0.75)); c.land.shine(s.x, s.z, 6, glowC[k]!, 0.6); c.land.shade(s.x, s.z, s.r * 2, 0.3); },
    arena(l, a, mid, r) { l.root.add(emblem(mid, r * 0.62, 0x7af4ff, true, 0.55)); around(l, a.z0, a.z1, 6, -0.2, (c, x, y, z, f, k) => { c.solid.add(kinds[k % 3]!, at(x, y - 0.2, z, f, 1.9, 1.75)); l.shine(x, z, 11, glowC[k % 3]!, 0.7); }); },
    extra: (l) => [pools(l, poolSpots(l, 15, 1.2, 2.9), { deep: 0x1c3aa0, mid: 0x2aa4d8, light: 0xb8f4ff, glow: 1.1, speed: 0.7, scale: 1.3, foam: 0.28 }), makeAir({ kind: 'glow', count: 170, size: 0.06, colors: [0x7ffff4, 0xd8a8ff, 0xff9ae4, 0xffffff], speed: [0.05, 0.1, 0.05], swirl: 0.5, blink: 1, box: [30, 12, 30] }, l.clock, 2)],
  };
}

/* ---- 3. Night Forest ---- */
function night(): Look {
  const bark = hex(0x3a3a5e), low = hex(0x0f2c44), high = hex(0x3a7f8c), firs = [1, 2, 3].map((k) => P.withFar(P.fir(k, bark, low, k === 2 ? hex(0x4a7fae) : high, 11, undefined, 7), P.farFir(low, high, 11))), far = P.farFir(hex(0x0f2744), hex(0x2a5a78), 11), moon = V(-0.4, 0.4, -0.82).normalize();
  const fern = P.fern(hex(0x123f4c), hex(0x3f9a9a), 1.7, 7, 1), tuft = P.grassTuft(hex(0x16404a), hex(0x4fa3a0), 0.5, 6, 0.04, 2), glow = P.tinyShroom(hex(0xc8ecff), hex(0x62dcff), 0.8, 0.4, 0.22), big = P.mushroom({ stem: hex(0xa8c8f0), stem2: hex(0x3f5f98), cap: hex(0x5cc8ff), cap2: hex(0x2f5fd0), gill: hex(0x8af0ff), spot: hex(0xd8ffff), glowCap: 0.45, glowGill: 0.9, glowSpot: 1 }, 0.2, 0.95, 1.7, 3, 16);
  const rock = P.rock(hex(0x2c3a5c), hex(0x6a82b0), 3, hex(0x35707a), 2), stone = P.totem(5, hex(0x33446c), hex(0x7a92c4), hex(0xffe27a), 1, hex(0x2f7a80)), eye = paint(blob(0.09, 1), hex(0xffe66a), 1), stump = paint(lathe([[0.9, -0.3], [0.62, 0.25], [0.55, 1], [0.001, 1.02]], 10), (_x, y) => (y > 0.95 ? hex(0x9a8aa0) : mul(bark, 0.8 + y * 0.4)));
  return {
    fog: [0x1d3468, 16, 118], rim: 0x86b4ff, wind: 0.7, hemi: [0x86acff, 0x24506a, 2.1], sun: { color: 0xb8d2ff, power: 1.9, from: [-0.5, 0.7, -0.35] }, lamp: [0xffd9a0, 9, 13],
    sky: { top: 0x040a28, mid: 0x122a66, low: 0x2f5596, stars: 1, sun: { dir: moon, color: 0x8fb4ff, size: 0.01, halo: 1.5 } },
    ridges: [{ base: 0.09, high: 0.12, freq: 2, seed: 2, top: 0x24457e, low: 0x2f5596, kind: 'sharp' }, { base: 0.06, high: 0.06, freq: 3, seed: 6, top: 0x162f5e, low: 0x26487f, kind: 'pine' }, { base: 0.02, high: 0.05, freq: 4, seed: 9, top: 0x0f2247, low: 0x1d3468, kind: 'pine' }],
    texture: 'grass', grain: 5,
    ground: (s) => mix(mix(mix(hex(0x1e4a52), hex(0x2f6f6a), s.n * 0.8 + 0.5), hex(0x2a4a7c), step(0.2, 0.8, s.f) * 0.4), hex(0x7c93b4), s.path * 0.7),
    rise: (d, x, z) => step(0, 3.5, d) * 1.7 + step(3, 30, d) * (5 + 4 * noise(x * 0.04, z * 0.04)),
    pit: { deep: 0x0a1c4a, mid: 0x1f4f94, light: 0xb0d4ff, speed: 0.6 },
    dress(c) {
      border(c, 15, 1.6, 12, (p, k, r) => { c.put(firs[k % 3]!, at(p.x, p.y - 0.2, p.z, r * 6, 0.62 + r * 0.4, 0.75 + r * 0.45), vary(c.rnd(), 0.25)); c.land.shade(p.x, p.z, 3, 0.4); });
      border(c, 22, 11, 46, (p, _k, r) => c.solid.add(far, at(p.x, p.y - 0.3, p.z, r * 6, 0.9 + r * 0.6), vary(r, 0.3)));
      border(c, 26, 0.2, 5, (p, _k, r) => c.soft.add(fern, at(p.x, p.y, p.z, r * 6, 0.7 + r * 0.7), vary(r, 0.3), r));
      border(c, 6, 0, 2, (p, _k, r) => { c.solid.add(big, at(p.x, p.y, p.z, r * 6, 0.6 + r * 0.8)); c.land.shine(p.x, p.z, 4 + r * 2, hex(0x4fd8ff), 0.75); });
      border(c, 2, 0.6, 3, (p, _k, r) => c.solid.add(stump, at(p.x, p.y, p.z, r * 6, 0.9 + r * 0.5)));
      border(c, 3, 3.5, 9, (p) => { for (const e of [-0.17, 0.17]) c.solid.add(eye, at(p.x - p.s * 0.2, p.y + 1.5, p.z + e)); });
      carpet(c, 250, 'tuft', tuft, [0.6, 1.2], (_n, r) => vary(r, 0.3)); carpetOut(c, 170, 7, 'tuft', tuft, [1, 1.9], (_n, r) => vary(r, 0.3)); carpet(c, 26, 'glow', glow, [0.6, 1.3], (_n, r) => vary(r, 0.1));
    },
    solid(c, s) { if (s.look === 'rock') boulder(c, rock, s); else stand(c, firs[s.seed % 3]!, s, 0.85, 11, 3.2); },
    arena(l, a, mid, r) { l.root.add(emblem(mid, r * 0.62, 0x86b8ff, true, 0.4)); around(l, a.z0, a.z1, 5, 0.6, (c, x, y, z, f) => { c.solid.add(stone, at(x, y - 0.2, z, f)); l.shine(x, z, 7, hex(0xc8c07a), 0.35); }); },
    extra(l) {
      const m = globe('moon', moon, 0.36, V(-0.2, 0.5, 0.9));
      return [halo(moon, 2.6, 0x9fc0ff, 0.75), m, makeMist(spots(l, 30, -8, 8, 0.6, 1.6), 0x9ec2ff, 0.4, 9, l.clock, l.noise), makeAir({ kind: 'spark', count: 120, size: 0.15, colors: [0xffe66a, 0xd8ff7a], speed: [0.1, 0.03, 0.1], swirl: 1.8, blink: 1, box: [38, 9, 38] }, l.clock, 3)];
    },
  };
}

/* ---- 4. Lava Cave ---- */
function lava(): Look {
  const low = hex(0x2a1f28), high = hex(0x5e4a55), top = hex(0x82686c), cols = [P.basalt(low, high, top, 9, 3.4, 1), P.basalt(low, high, top, 7, 2.2, 2, 0.7), P.basalt(low, high, top, 5, 5, 3, 0.6)], spike = P.spike(0.8, 3.2, hex(0x4a3a44), hex(0xff7a2a), 1, 0.5), spike2 = P.spike(0.5, 2, hex(0x40323c), hex(0x5e4850), 2), pebble = P.rock(low, high, 3, undefined, 0), hot = P.crystals(hex(0xb8240c), hex(0xffd24a), 0.16, 0.9, 5, 8, 1);
  const lavaLook: LiquidLook = { deep: 0xb81e04, mid: 0xff6a10, light: 0xffe27a, glow: 1.35, speed: 1.6 };
  return {
    fog: [0x7a1e0c, 12, 92], rim: 0xff8a3a, wind: 0, hemi: [0xb8a0c0, 0xff6a20, 2.1], sun: { color: 0xffc090, power: 1.0, from: [0.2, 1, 0.3] }, lamp: [0xffd0a0, 14, 18], arenaLamp: [0xff6a20, 260, 48],
    texture: 'basalt', grain: 7, glow: 'cracks', facets: true, rough: 2.1,
    ground: (s) => mix(mix(mix(hex(0x45404e), hex(0x625a68), s.n * 0.8 + 0.5), hex(0x322e3c), step(0.1, 0.8, s.f) * 0.5), hex(0x9a8c94), s.path * 0.6),
    groundGlow: (s) => clamp(0.3 + s.n * 0.9 + step(0.55, 1, Math.abs(s.u)) * 0.7 - s.path * 0.8) + s.pit,
    rise: () => 0,
    wall: (s) => mix(mix(hex(0x3a3444), hex(0x5c5264), s.h * 0.5 + s.f * 0.4 + 0.2), hex(0xff6a1c), step(0.42, -0.05, s.h) * 0.42 + s.pit * 0.6),
    wallGlow: (s) => clamp(step(0.6, 0.0, s.h) * 0.8 + step(-0.1, 0.3, s.n) * 0.9 + s.pit),
    pit: lavaLook,
    dress(c) {
      border(c, 17, -0.7, 1.2, (p, k, r) => { if (c.land.inPit(p.z, 1)) return; c.solid.add(cols[k % 3]!, at(p.x, p.y - 0.1, p.z, r * 6, 0.7 + r * 0.5, 0.65 + r * 0.8), vary(r, 0.25)); c.land.shade(p.x, p.z, 2.4, 0.3); });
      hang(c, 20, (x, y, z, u, r) => c.solid.add(r < 0.3 ? spike : spike2, at(x, y + 0.3, z, r * 30, 0.7 + r * 0.6, 0.5 + r * 0.5 + Math.abs(u) * 0.4)));
      carpet(c, 90, 'pebble', pebble, [0.05, 0.2], (_n, r) => vary(r, 0.4)); carpet(c, 9, 'hot', hot, [0.5, 1], (_n, r) => vary(r, 0.1), 0.95);
    },
    solid(c, s) { c.solid.add(P.basalt(low, high, top, 7, 1.6, s.seed, 0.5), at(s.x, s.y, s.z, 0, s.r * 0.95, 1)); c.solid.add(paint(lathe([[1.25, 0], [0.95, 1.2], [0.82, s.h * 0.45], [0.95, s.h * 0.8], [1.6, s.h + 0.8]], 9), (x, y, z) => mix(mix(low, high, 0.5 + 0.5 * noise(x * 2, y * 0.8, z * 2)), hex(0xff8a2a), step(0.12, 0.02, Math.abs(noise(x * 1.4 + s.seed, y * 0.5, z * 1.4))) * 0.9), (x, y, z) => step(0.12, 0.02, Math.abs(noise(x * 1.4 + s.seed, y * 0.5, z * 1.4)))), at(s.x, s.y, s.z, 0, s.r, 1)); c.land.shade(s.x, s.z, s.r * 2.4, 0.4); c.land.shine(s.x, s.z, s.r * 4, hex(0xd85a20), 0.4); },
    arena(l, a, mid, r) { l.root.add(emblem(mid, r * 0.62, 0xff8a30, true, 0.7)); around(l, a.z0, a.z1, 6, -0.3, (c, x, y, z, f, k) => { c.solid.add(cols[2]!, at(x, y, z, f, 1.4, 1.2 + (k % 2) * 0.5)); c.solid.add(hot, at(x - Math.sin(f) * 2, y, z, k, 1.7)); l.shine(x, z, 9, hex(0xff7a2a), 0.5); }); },
    extra(l) {
      const list = [], rnd = seeded(l.world.seed); for (let z = -12, s = 1; z > l.world.endZ + 10; z -= 15 + rnd() * 9) { s = -s; if (l.inPit(z, 3)) continue; const q = l.at(z); list.push({ z, s, w: 1.2 + rnd() * 1.1, top: q.floor + (q.ceil - q.floor) * 1.14, d: 0.1, out: -q.half * 0.52 }); l.shine(q.cx + s * q.half, z, 9, hex(0xff7a20), 0.75); }
      const pool = list.map((f) => { const q = l.at(f.z); return { x: q.cx + f.s * (q.half - 0.5), z: f.z, r: 2.2 }; });
      for (let z = -8; z > l.world.endZ + 2; z -= 3.4) { if (l.inPit(z, 3) || rnd() < 0.3) continue; const q = l.at(z), s = rnd() < 0.5 ? -1 : 1; pool.push({ x: q.cx + s * (q.half - 0.1), z, r: 1.1 + rnd() * 0.9 }); l.shine(q.cx + s * q.half, z, 4.5, hex(0xff7a20), 0.6); }
      return [falls(l, list, lavaLook), pools(l, pool, lavaLook), makeAir({ kind: 'spark', count: 150, size: 0.075, colors: [0xff7a1a, 0xffb03a, 0xff4a10], speed: [0.25, 1.1, 0.1], swirl: 0.9, blink: 0.6, box: [34, 13, 34] }, l.clock, 4)];
    },
  };
}

/* ---- 5. Autumn Forest ---- */
function autumn(): Look {
  const bark = hex(0x6e4a38), red = H(0xc8321e, 0xe8562a, 0xf58a3a), orange = H(0xe07a1c, 0xf6a02c, 0xffc84a), gold = H(0xe0a41e, 0xf8cc3a, 0xffe67a), trees = [P.roundTree(21, bark, red, { crown: 3.8, balls: 4 }), P.roundTree(22, bark, orange, { crown: 4, balls: 4 }), P.roundTree(25, bark, gold, { crown: 3.7, balls: 4 })], far = [P.farTree(1, bark, red, 8, 3.2), P.farTree(2, bark, orange, 8, 3.4), P.farTree(3, bark, gold, 7, 3)];
  const pump = P.pumpkin(1), brown = P.mushroom({ stem: hex(0xf2e0bc), stem2: hex(0xc49a68), cap: hex(0xd8682c), cap2: hex(0x9a3d1c), gill: hex(0xe8c890), spot: hex(0xfff0d0) }, 0.22, 0.8, 1.2, 2, 14), heap = P.bush(1.2, H(0xd8641e, 0xf0962c, 0xb84a1e, 0xf6c03c), 5, 90, 0.3), tuft = P.grassTuft(hex(0x9a7426), hex(0xe8c258), 0.55, 6, 0.04, 3), litter = P.fallen(), fence = P.fence(4.4, 1), rock = P.rock(hex(0x7a6458), hex(0xc0a48c), 6, hex(0xc87a34), 2);
  const hay = paint(new THREE.CylinderGeometry(1.1, 1.1, 1.7, 18).rotateZ(Math.PI / 2).translate(0, 1.05, 0), (x, y, z) => mul(hex(0xf0c454), 0.72 + 0.3 * Math.abs(Math.sin(Math.hypot(y - 1.05, z) * 12)) + 0.08 * noise(x * 9, y * 9, z * 9)));
  return {
    fog: [0xf6b878, 28, 134], rim: 0xffc070, wind: 1.1, hemi: [0xffdcc0, 0xd8884a, 2.05], sun: { color: 0xffc070, power: 2.7, from: [0.55, 0.5, -0.6] },
    sky: { top: 0x5b4fae, mid: 0xf08a62, low: 0xffcc80, sun: { dir: V(0.28, 0.15, -0.95), color: 0xffc860, size: 6, halo: 2 }, clouds: { color: 0xffb49a, shade: 0xc06a8a, amount: 0.46, stretch: 2.6 } },
    ridges: [{ base: 0.1, high: 0.16, freq: 1.9, seed: 4, top: 0xc27a8a, low: 0xffcc80, kind: 'sharp' }, { base: 0.05, high: 0.09, freq: 2.4, seed: 8, top: 0xd87a4a, low: 0xffc27a, kind: 'round' }, { base: 0.01, high: 0.07, freq: 3.4, seed: 11, top: 0xb8542c, low: 0xf6b070, kind: 'round' }],
    texture: 'leaves', grain: 5.2,
    ground: (s) => mix(mix(mix(hex(0xc87430), hex(0xe8a840), s.n * 0.9 + 0.5), hex(0xb84a28), step(0.1, 0.8, s.f) * 0.55), hex(0xd8b078), s.path * 0.7),
    rise: (d, x, z) => step(0.5, 6, d) * 1.3 + step(6, 40, d) * (7 + 5 * noise(x * 0.03 + 3, z * 0.03)),
    pit: { deep: 0x6a4a5a, mid: 0xc88a6a, light: 0xffe0a8, speed: 0.7 },
    dress(c) {
      border(c, 7, 2.8, 13, (p, k, r) => { c.put(trees[k % 3]!, at(p.x, p.y - 0.2, p.z, r * 6, 0.62 + r * 0.35, 0.68 + r * 0.4), vary(c.rnd(), 0.16)); sunShade(c.land, p.x, p.z, 4, 3.2, 0.35); });
      border(c, 11, 14, 60, (p, k, r) => c.solid.add(far[k % 3]!, at(p.x, p.y - 0.3, p.z, r * 6, 0.9 + r * 0.6), vary(r)));
      for (const s of [-1, 1]) for (let z = c.z0 - 3; z > c.z1; z -= 4.8) if (c.rnd() < 0.62 && z < 2) { const p = c.side(0.45, z, s), a = c.side(0.45, z - 2.2, s), b = c.side(0.45, z + 2.2, s); c.solid.add(fence, at(p.x, p.y - 0.12, p.z, Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2), vary(c.rnd(), 0.2)); }
      border(c, 6, 0.9, 4, (p, _k, r) => { c.solid.add(pump, at(p.x, p.y - 0.1, p.z, r * 6, 0.45 + r * 0.6), vary(c.rnd(), 0.15)); c.land.shade(p.x, p.z, 1.4, 0.35); });
      border(c, 8, 0.3, 4, (p, _k, r) => c.fine.add(brown, at(p.x, p.y, p.z, r * 6, 0.5 + r * 0.9))); border(c, 5, 0.8, 5, (p, _k, r) => c.soft.add(heap, at(p.x, p.y - 0.3, p.z, r * 6, 0.8 + r * 0.6, 0.6 + r * 0.4), undefined, r)); border(c, 1, 3, 7, (p, _k, r) => c.solid.add(hay, at(p.x, p.y, p.z, r * 3)));
      carpet(c, 150, 'litter', litter, [0.8, 1.5], (_n, r) => pick(H(0xd84a20, 0xf09030, 0xf8c840, 0xb84020), r)); carpet(c, 110, 'tuft', tuft, [0.6, 1.1], (_n, r) => vary(r)); carpetOut(c, 130, 8, 'tuft', tuft, [1, 1.9], (_n, r) => vary(r, 0.25));
    },
    solid(c, s) { if (s.look === 'rock') boulder(c, rock, s); else stand(c, trees[s.seed % 3]!, s, 0.8, 9); },
    arena(l, a, mid, r) { l.root.add(emblem(mid, r * 0.62, 0xfff0c0, false, 0.55)); around(l, a.z0, a.z1, 6, 0.9, (c, x, y, z, f, k) => { c.solid.add(k % 2 ? hay : pump, at(x, y - 0.1, z, f + Math.PI / 2, k % 2 ? 1.2 : 1.7)); if (k % 2) c.solid.add(pump, at(x, y + 2.3, z, f, 0.7)); l.shade(x, z, 2.6, 0.4); }); },
    extra: (l) => [makeAir({ kind: 'leaf', count: 190, size: 0.11, colors: [0xe8501c, 0xf5a024, 0xffd03a, 0xc83418], speed: [0.8, -0.95, 0.3], swirl: 1.3, box: [44, 17, 44] }, l.clock, 5), makeRays(spots(l, 18, -5, 5, -1, 0).map((p) => ({ x: p.x, y: p.y, z: p.z, h: 20, w: 1.7 })), [0.5, -0.9], 0xffc060, 0.2, l.clock)],
  };
}

/* ---- 6. Mushroom Cave ---- */
function mushroom(): Look {
  const pink = { stem: hex(0xffe8f0), stem2: hex(0xb87aa8), cap: hex(0xff6ab0), cap2: hex(0xb8287e), gill: hex(0xffb0d8), spot: hex(0xfff2c8), glowCap: 0.4, glowGill: 0.85, glowSpot: 0.9 }, lime = { stem: hex(0xe8ffd8), stem2: hex(0x5f9a62), cap: hex(0xa8f04a), cap2: hex(0x3a9a3c), gill: hex(0xd8ff9a), spot: hex(0xf8ffd0), glowCap: 0.4, glowGill: 0.85, glowSpot: 0.9 }, aqua = { stem: hex(0xd8fff4), stem2: hex(0x3f8a84), cap: hex(0x4fe8c0), cap2: hex(0x178a86), gill: hex(0xa8ffe8), glowCap: 0.4, glowGill: 0.8 };
  const kinds = [pink, lime, aqua], big = kinds.map((k, i) => P.mushroom(k, 0.55, 2.3, 4.6, i + 1, 20)), mid = kinds.map((k, i) => P.mushroom(k, 0.2, 0.85, 1.4, i + 5, 14, 0.7)), tiny = P.tinyShroom(hex(0xe8f8e0), W, 0.5), glowC = H(0xff7ac0, 0xb0f060, 0x5ff0cc), moss = P.bush(1.1, H(0x2f8a3c, 0x55b848, 0x8edb5a), 3, 72, 0.3), tuft = P.grassTuft(hex(0x1f7a48), hex(0x8ef07a), 0.42, 6, 0.035, 4, 0.12), curl = P.fern(hex(0x1f6a50), hex(0x6ae08a), 1.5, 6, 3), vine = [1, 2].map((k) => P.vine(3.4 + k, k)), bulbs = [0xff8ad0, 0xb8f86a, 0x6af4d8].map((c, k) => P.spike(0.95, 6.4, hex(0x5a2a80), hex(c), k, 1.2)), puff = paint(blob(0.5, 2, 0.1, 2), (_x, y) => mix(hex(0x7a4a9a), hex(0xe0a0ff), y + 0.5), 0.35);
  return {
    fog: [0x8a3f86, 13, 92], rim: 0xffb8e8, wind: 0.5, hemi: [0xffe4f8, 0x9ae0b0, 2.8], sun: { color: 0xffe0f4, power: 1.5, from: [-0.3, 1, 0.3] }, lamp: [0xf0ffd8, 14, 19], arenaLamp: [0xff7ad0, 200, 46],
    texture: 'grass', grain: 4, rough: 2.3,
    ground: (s) => mix(mix(mix(hex(0x2f9a88), hex(0x74d86a), s.n * 0.9 + 0.45), hex(0x9a4aa8), step(0.0, 0.7, s.f) * 0.65), hex(0xf8b0d0), s.path * 0.6),
    rise: () => 0,
    wall: (s) => mix(mix(mix(hex(0x8a3a88), hex(0xd070b0), s.f * 0.5 + 0.5), hex(0x6a3aa0), step(0.4, 0.95, s.h) * 0.8), hex(0x8ae05a), Math.max(step(0.0, 0.4, s.n) * 0.6 * step(1, 0.4, s.h), s.pit * 0.5)),
    wallGlow: (s) => s.pit * 0.3 + step(0.3, 0.6, s.n) * 0.12,
    pit: { deep: 0x1c6a10, mid: 0x66d820, light: 0xf0ff90, glow: 1.2, speed: 1.3 },
    dress(c) {
      border(c, 10, -0.2, 1.4, (p, k, r) => { if (c.land.inPit(p.z, 1.5)) return; const s = 0.5 + r * 0.62; c.solid.add(big[k % 3]!, at(p.x, p.y, p.z, r * 6, s, s, 0, p.s * 0.12)); c.land.shine(p.x, p.z, 5.5, glowC[k % 3]!, 0.6); c.land.shade(p.x, p.z, 1.6, 0.3); });
      border(c, 16, -0.9, 0.8, (p, k, r) => { c.fine.add(mid[k % 3]!, at(p.x, p.y, p.z, r * 6, 0.5 + r * 0.8)); }); border(c, 9, -0.2, 1, (p, _k, r) => { if (!c.land.inPit(p.z, 1)) c.soft.add(moss, at(p.x, p.y, p.z, r * 6, 0.9 + r * 0.8), undefined, r); }); border(c, 12, -0.8, 0.6, (p, _k, r) => { if (!c.land.inPit(p.z, 1)) c.soft.add(curl, at(p.x, p.y, p.z, r * 6, 0.7 + r * 0.6), undefined, r); }); border(c, 6, -0.6, 0.5, (p, _k, r) => { if (!c.land.inPit(p.z, 1)) c.solid.add(puff, at(p.x, p.y + 0.3, p.z, r * 6, 0.8 + r * 1.2)); });
      hang(c, 12, (x, y, z, _u, r) => c.soft.add(vine[r > 0.5 ? 1 : 0]!, at(x, y + 0.2, z, r * 20, 1, 0.5 + r * 0.45), undefined, r)); hang(c, 20, (x, y, z, _u, r) => c.solid.add(bulbs[Math.floor(r * 3)]!, at(x, y + 1.3, z, r * 20, 0.9 + r * 0.6, 0.75 + r * 0.6)));
      carpet(c, 240, 'tuft', tuft, [0.6, 1.2], (_n, r) => vary(r, 0.25)); carpet(c, 60, 'tiny', tiny, [0.7, 1.7], (_n, r) => pick(H(0xff7ac0, 0xb0f060, 0x5ff0cc, 0xffd070), r));
    },
    solid(c, s) { const k = s.seed % 3; c.solid.add(P.mushroom(kinds[k]!, s.r * 0.85, Math.min(3.4, 1.9 + s.r * 1.6), s.h * 0.72, s.seed, 22), at(s.x, s.y, s.z, s.seed)); c.land.shine(s.x, s.z, 6, glowC[k]!, 0.55); c.land.shade(s.x, s.z, s.r * 2.2, 0.4); },
    arena(l, a, m, r) { l.root.add(emblem(m, r * 0.62, 0xc8ff80, true, 0.4)); around(l, a.z0, a.z1, 6, -0.1, (c, x, y, z, f, k) => { c.solid.add(big[k % 3]!, at(x, y, z, f, 1.25, 1.3 + (k % 2) * 0.35)); l.shine(x, z, 10, glowC[k % 3]!, 0.7); }); },
    extra: (l) => [pools(l, poolSpots(l, 9, 0.9, 2), { deep: 0x1c6a10, mid: 0x5cc81c, light: 0xe8ff90, glow: 1.1, scale: 1.6 }), makeAir({ kind: 'glow', count: 180, size: 0.075, colors: [0xc8ff7a, 0xff9ad8, 0x8affd8], speed: [0.12, 0.28, 0.08], swirl: 0.9, blink: 0.5, box: [30, 12, 30] }, l.clock, 6)],
  };
}

/* ---- 7. Snow Forest ---- */
function snow(): Look {
  const bark = hex(0x6a5a62), white = hex(0xf8fcff), firs = [1, 2, 3].map((k) => P.withFar(P.fir(k + 10, bark, hex(0x23586a), hex(0x4a93a0), 11, white, 7), P.farFir(hex(0x2f6478), hex(0x78aabc), 11, white))), far = P.farFir(hex(0x3f7088), hex(0x86b4c8), 11, white), ice = P.crystals(hex(0x5aa0e0), hex(0xe4fbff), 0.4, 2.6, 5, 5, 0.25), iceS = P.crystals(hex(0x7ab8ec), hex(0xf0fdff), 0.08, 0.4, 4, 6, 0.2), rock = P.rock(hex(0x6f80a8), hex(0xa4b4d4), 8, white, 2), drift = paint(blob(1, 2, 0.16, 3), (_x, y) => mix(hex(0xb4cdf2), white, y * 0.7 + 0.6)), clump = paint(blob(1, 1, 0.3, 3), (_x, y) => mix(hex(0xc4d8f6), white, y + 0.5));
  const man = new Mesher(), ball = (r: number, y: number) => man.add(paint(blob(r, 2), (_x, yy) => mix(hex(0xbcd2f4), white, yy / r * 0.6 + 0.6)), at(0, y, 0)); ball(1, 0.8); ball(0.68, 2.1); for (const s of [-1, 1]) { man.add(paint(blob(0.25, 1), hex(0xe4eefc)), at(s * 0.48, 2.65, 0)); man.add(paint(blob(0.08, 1), hex(0x2a2a3c)), at(s * 0.24, 2.25, -0.62)); } man.add(paint(new THREE.ConeGeometry(0.1, 0.6, 8).rotateX(-Math.PI / 2).translate(0, 2.05, -0.9), hex(0xff8a2a)), at(0, 0, 0)); man.add(paint(new THREE.TorusGeometry(0.62, 0.14, 6, 16).rotateX(Math.PI / 2).translate(0, 1.56, 0), hex(0xe0404a)), at(0, 0, 0)); const snowBear = man.part();
  return {
    fog: [0xc9d6f4, 30, 148], rim: 0xe8f4ff, wind: 0.4, hemi: [0xc8dcff, 0x8aa8f0, 1.75], sun: { color: 0xffe0d0, power: 2.5, from: [0.6, 0.55, -0.4] },
    sky: { top: 0x14286e, mid: 0x6a80d8, low: 0xf0ccdf, aurora: 0.85, stars: 0.5, sun: { dir: V(0.6, 0.08, -0.8), color: 0xffb0a0, size: 2, halo: 1.1 } },
    ridges: [{ base: 0.1, high: 0.3, freq: 2.4, seed: 3, top: 0x8a9cdc, low: 0xdcd2ec, kind: 'sharp', snow: 0xf6f4ff }, { base: 0.07, high: 0.15, freq: 3.2, seed: 12, top: 0x9cb0e4, low: 0xd4d6f0, kind: 'sharp', snow: 0xffffff }, { base: 0.02, high: 0.05, freq: 3.4, seed: 5, top: 0x7a9cc4, low: 0xc9d6f4, kind: 'pine' }],
    texture: 'snow', grain: 6,
    ground: (s) => mix(mix(mix(hex(0xdfeafc), hex(0xffffff), s.n + 0.6), hex(0xbcd2f6), step(0.0, 0.8, s.f) * 0.5 + s.steep * 0.5), hex(0xb0c8ee), s.path * 0.55),
    rise: (d, x, z) => step(0, 2.6, d) * 2 + step(3, 26, d) * (6 + 4 * noise(x * 0.045, z * 0.045)) + 0.5 * step(1, 5, d) * noise(x * 0.4, z * 0.4),
    pit: { deep: 0x2a6ab4, mid: 0x7ac0ea, light: 0xffffff, speed: 0.4 },
    dress(c) {
      border(c, 12, 2.2, 13, (p, k, r) => { c.put(firs[k % 3]!, at(p.x, p.y - 0.2, p.z, r * 6, 0.62 + r * 0.42, 0.7 + r * 0.45), vary(c.rnd(), 0.1)); sunShade(c.land, p.x, p.z, 4, 3, 0.25); }); border(c, 22, 13, 58, (p, _k, r) => c.solid.add(far, at(p.x, p.y - 0.3, p.z, r * 6, 0.9 + r * 0.6), vary(r, 0.12)));
      border(c, 8, 0, 2.4, (p, _k, r) => c.solid.add(ice, at(p.x, p.y - 0.1, p.z, r * 6, 0.5 + r * 0.8))); border(c, 14, 0.2, 4, (p, _k, r) => c.solid.add(drift, at(p.x, p.y - 0.2, p.z, r * 6, 1 + r * 1.4, 0.5 + r * 0.6))); if (c.rnd() < 0.8) border(c, 1, 0.7, 1.6, (p) => c.solid.add(snowBear, at(p.x, p.y - 0.1, p.z, p.s * 1.2, 0.95)));
      carpet(c, 110, 'clump', clump, [0.05, 0.2], (_n, r) => vary(r, 0.05)); carpet(c, 24, 'ice', iceS, [0.6, 1.4], (_n, r) => vary(r, 0.1), 0.96);
    },
    solid(c, s) { if (s.look === 'rock') boulder(c, rock, s); else stand(c, firs[s.seed % 3]!, s, 0.85, 11, 3); },
    arena(l, a, mid, r) { l.root.add(pools(l, [{ x: mid.x, z: mid.z, r: r * 0.86 }], { deep: 0x4a8edc, mid: 0x8cc8f2, light: 0xffffff, speed: 0.05, scale: 0.7, foam: 0.45 }, 0.12), emblem(mid.clone().setY(mid.y + 0.03), r * 0.6, 0xffffff, false, 0.6)); around(l, a.z0, a.z1, 6, 0.4, (c, x, y, z, f, k) => c.solid.add(ice, at(x, y - 0.2, z, f + k, 1.6, 1.5 + (k % 2) * 0.5))); },
    extra: (l) => [pools(l, poolSpots(l, 11, 1.4, 3.4), { deep: 0x4a94e0, mid: 0x8cccf4, light: 0xffffff, speed: 0.05, foam: 0.4 }), makeAir({ kind: 'snow', count: 520, size: 0.05, colors: [0xffffff, 0xf0f6ff], speed: [0.5, -1.15, 0.25], swirl: 0.7, box: [40, 18, 40] }, l.clock, 7)],
  };
}

/* ---- 8. Jungle ---- */
function jungle(): Look {
  const bark = hex(0x7a6a50), leaves = H(0x1f7a2c, 0x3aa034, 0x7cc83c), palms = [1, 2].map((k) => P.palm(k, hex(0x9a7048), hex(0x1f7a30), hex(0x9ada42), 10)), trees = [P.jungleTree(1, bark, leaves, 12), P.jungleTree(2, bark, H(0x2f8a2c, 0x5cb432, 0xa8d83c), 11)], far = P.farTree(3, bark, leaves, 13, 4.6), big = P.leafBush(hex(0x14602a), hex(0x64c43a), 3.6, 6, 1), big2 = P.leafBush(hex(0x1f7040), hex(0xa8dc48), 2.6, 7, 2), fern = P.fern(hex(0x1c6a2a), hex(0x8ad846), 2, 8, 2), vines = [1, 2, 3].map((k) => P.vine(4 + k, k));
  const lowS = hex(0x6a6a58), highS = hex(0xb4ac8c), moss = hex(0x6aa83a), ruins = [P.ruin(6, 4.4, 1, lowS, highS, moss), P.ruin(5, 3, 2, lowS, highS, moss)], totem = P.totem(5.4, lowS, highS, hex(0xffb03a), 0.9, moss), rock = P.rock(lowS, highS, 3, moss, 2), cliff = P.rock(hex(0x5c5a48), hex(0x9a9274), 9, moss, 2, true, 0.35), tuft = P.grassTuft(hex(0x1f6a28), hex(0x7cd040), 0.6, 6, 0.06, 5), leaf1 = P.leafBush(hex(0x1f7030), hex(0x9ae04a), 0.5, 5, 4), flower = P.smallFlower(W, hex(0xffe04a), 3, 0.4);
  const bloom = new Mesher(); bloom.add(paint(new THREE.CylinderGeometry(0.05, 0.07, 1.5, 5).translate(0, 0.75, 0), hex(0x3a8a34)), at(0, 0, 0)); for (let k = 0; k < 7; k++) bloom.add(P.bigLeaf(hex(0xb81840), hex(0xff6a3a), 0.9), at(0, 1.45, 0, k * 0.9, 1, 1, 0.2)); const red = bloom.part();
  return {
    fog: [0xb4d68a, 14, 100], rim: 0xf0ff9a, wind: 0.9, hemi: [0xf0ffc8, 0x4a8a3a, 2.0], sun: { color: 0xfff0a8, power: 2.5, from: [0.35, 0.9, -0.3] },
    sky: { top: 0x4ab8b0, mid: 0x9adca8, low: 0xd0ec9a, sun: { dir: V(0.3, 0.6, -0.7), color: 0xfff6b0, size: 3, halo: 1.6 } },
    ridges: [{ base: 0.12, high: 0.34, freq: 3.2, seed: 9, top: 0x7ac09a, low: 0xd0ec9a, kind: 'tower' }, { base: 0.12, high: 0.1, freq: 3, seed: 4, top: 0x5aa85c, low: 0xb4d68a, kind: 'round' }],
    texture: 'grass', grain: 4.5,
    ground: (s) => mix(mix(mix(hex(0x3f7a2c), hex(0x64a438), s.n * 0.9 + 0.5), hex(0x7a5a34), step(0.0, 0.7, s.f) * 0.5), hex(0xc09a62), s.path * 0.75),
    rise: (d, x, z) => step(0, 3, d) * 2.4 + step(3, 16, d) * (6 + 3 * noise(x * 0.05, z * 0.05)) + step(16, 60, d) * 8,
    pit: { deep: 0x1a6a6a, mid: 0x3fb49a, light: 0xeafff0, foam: 0.35 },
    dress(c) {
      border(c, 5, 1.6, 8, (p, k, r) => { c.put(palms[k % 2]!, at(p.x, p.y - 0.2, p.z, r * 6, 0.6 + r * 0.35, 0.8 + r * 0.4)); c.land.shade(p.x, p.z, 3.4, 0.4); }); border(c, 3, 3.2, 10, (p, k, r) => { c.put(trees[k % 2]!, at(p.x, p.y - 0.3, p.z, r * 6, 0.9 + r * 0.4)); c.land.shade(p.x, p.z, 5, 0.4); }); border(c, 8, 14, 48, (p, _k, r) => c.solid.add(far, at(p.x, p.y - 0.5, p.z, r * 6, 0.9 + r * 0.5), vary(r, 0.25)));
      border(c, 15, 0.3, 5, (p, k, r) => { const m = at(p.x, p.y - 0.1, p.z, r * 6, 0.65 + r * 0.7), v = vary(c.rnd(), 0.25); c.soft.add(k % 2 ? big : big2, m, v, r); if (k % 3 === 0) c.far.add(big, m, v, r); }); border(c, 11, 0.1, 4, (p, _k, r) => c.soft.add(fern, at(p.x, p.y, p.z, r * 6, 0.6 + r * 0.6), vary(r, 0.25), r)); border(c, 7, 0.3, 3, (p, _k, r) => c.soft.add(red, at(p.x, p.y, p.z, r * 6, 0.8 + r * 0.8), pick([W, [1, 0.8, 1.2], [1, 1.2, 0.6]] as Col[], c.rnd()), r));
      if (c.rnd() < 0.85) border(c, 1, 0.9, 1.3, (p, _k, r) => { c.solid.add(ruins[r < 0.5 ? 0 : 1]!, at(p.x, p.y - 0.4, p.z, Math.PI / 2 + (r - 0.5) * 0.4)); c.land.shade(p.x, p.z, 3.4, 0.4); }); if (c.rnd() < 0.5) border(c, 1, 0.8, 1, (p) => c.solid.add(totem, at(p.x, p.y - 0.2, p.z, p.s * Math.PI / 2, 0.85)));
      // A branch with vines hangs over the way, above the highest place where the bee flies.
      for (let k = 0; k < 2; k++) { const z = c.z(), q = c.land.at(z); if (z > 0 || z < c.land.world.endZ) continue; const pts: [number, number, number][] = [], w = q.half + 6; for (let j = 0; j <= 6; j++) { const t = j / 6; pts.push([q.cx + lerp(-w, w, t), q.floor + 11.5 + Math.sin(t * Math.PI) * 3.4 + Math.sin(j * 2 + z) * 0.5, z + Math.sin(j * 1.3) * 1.2]); } c.solid.add(paint(P_tube(pts), (_x, y) => mul(mix(bark, moss, 0.4 + 0.3 * Math.sin(y * 3)), 0.9)), at(0, 0, 0)); for (let j = 1; j < 6; j++) for (let i = 0; i < 2; i++) { const p = pts[j]!; c.soft.add(vines[(j + i) % 3]!, at(p[0] + (i - 0.5) * 1.5, p[1], p[2] + i * 0.4, j, 1.2, 0.5 + c.rnd() * 0.3), undefined, c.rnd()); } }
      carpet(c, 180, 'tuft', tuft, [0.6, 1.2], (_n, r) => vary(r, 0.3)); carpet(c, 24, 'leaf', leaf1, [0.6, 1.3], (_n, r) => vary(r, 0.25)); carpet(c, 26, 'flower', flower, [0.9, 1.6], (_n, r) => pick(H(0xff5a4a, 0xff9a2a, 0xe05ad8), r));
    },
    solid(c, s) { if (s.look === 'rock') boulder(c, rock, s); else if (s.seed % 3 === 0) stand(c, palms[0]!, s, 0.85, 10.4, 3.4); else stand(c, trees[s.seed % 2]!, s, 0.8, 12, 4); },
    arena(l, a, mid, r) { l.root.add(emblem(mid, r * 0.62, 0xf4eab0, false, 0.6)); around(l, a.z0, a.z1, 5, 0.6, (c, x, y, z, f, k) => { c.solid.add(k % 2 ? ruins[0]! : totem, at(x, y - 0.3, z, k % 2 ? f + Math.PI : f, k % 2 ? 0.95 : 1.15)); l.shade(x, z, 3.4, 0.45); }); },
    extra(l) {
      const rnd = seeded(l.world.seed + 3), list: { z: number; s: number; w: number; top: number; d: number; out: number }[] = [];
      for (let z = -22, s = -1; z > l.world.endZ + 12; z -= 58 + rnd() * 20) { s = -s; const q = l.at(z); list.push({ z, s, w: 1.9, top: q.floor + 11, d: 0.7, out: 3.2 }); const c = l.piece(z); void c; }
      return [falls(l, list, { deep: 0x4ab0c4, mid: 0xb0ecf0, light: 0xffffff, speed: 1.5 }), pools(l, list.map((f) => { const q = l.at(f.z); return { x: q.cx + f.s * (q.half - 1.2), z: f.z, r: 2.6 }; }), { deep: 0x1f8a90, mid: 0x5cc8b8, light: 0xffffff, foam: 0.35 }), makeFlock('bird', spots(l, 16, -6, 4, 7, 12), [0xf0342a, 0x2a8af0, 0xffc02a, 0x2ac86a], l.clock, 8, 0.8), makeFlock('butterfly', spots(l, 30, -8, 2, 1.4, 4), [0x2aa8ff, 0xff5ad0, 0xffe04a], l.clock, 9, 0.75), makeRays(spots(l, 26, -9, 2, -1, 0).map((p) => ({ x: p.x, y: p.y, z: p.z, h: 19, w: 1.3 })), [0.35, -0.3], 0xf8ffa0, 0.24, l.clock), makeAir({ kind: 'glow', count: 90, size: 0.045, colors: [0xf8ffb0], speed: [0.15, 0.05, 0.1], swirl: 0.8 }, l.clock, 8), cliffs(l, list, cliff)];
    },
  };
}
const P_tube = (pts: [number, number, number][], r = 0.36): THREE.BufferGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), 14, r, 6);
/** The rock behind a waterfall. */
function cliffs(l: Land, list: readonly { z: number; s: number }[], rock: Part): THREE.Object3D {
  const m = new Mesher(), rnd = seeded(9); for (const f of list) { const q = l.at(f.z); for (let k = 0; k < 9; k++) { const y = (k / 9) * 11, side = (k % 3) - 1; m.add(rock, at(q.cx + f.s * (q.half + 3.6 + rnd()), q.floor + y, f.z + side * 2.9 + rnd(), k, 2.1 + rnd() * 0.6, 1.9), vary(rnd(), 0.15)); } }
  return new THREE.Mesh(m.build(), l.solid);
}

/* ---- 9. Bear Moon ---- */
function moon(): Look {
  const chees = [P.cheese(1), P.cheese(2), P.cheese(5)], tinyC = P.cheese(3, 0), rock = P.rock(hex(0x5c6786), hex(0xaab6d2), 4, hex(0xc4cee4), 2), pebble = P.rock(hex(0x66718f), hex(0xb0bad4), 5, undefined, 0), glow = P.crystals(hex(0x4a5ad8), hex(0xb8e0ff), 0.3, 1.9, 5, 9, 0.7), rocket = P.rocket(), planet = V(0.42, 0.36, -0.83).normalize();
  const holes = Array.from({ length: 90 }, (_, k) => { const r = seeded(k * 7 + 3); return { x: (r() - 0.5) * 150, z: 30 - r() * 520, r: 1.6 + r() * r() * 7 }; }), dent = (x: number, z: number): number => { let v = 0; for (const h of holes) { const d = Math.hypot(x - h.x, z - h.z) / h.r; if (d < 1.35) v += d < 0.85 ? -0.75 - 0.25 * (1 - d) : (1.35 - d) * 1.6; } return clamp(v, -1.2, 1); };
  const flagM = new Mesher(); flagM.add(paint(new THREE.CylinderGeometry(0.06, 0.06, 4, 6).translate(0, 2, 0), hex(0xe8ecf4)), at(0, 0, 0)); flagM.add(paint(new THREE.BoxGeometry(2, 1.2, 0.05).translate(1, 3.4, 0), hex(0xff9a2a)), at(0, 0, 0)); flagM.add(paint(blob(0.3, 1).scale(1, 0.9, 0.2), hex(0x6a3a1c)), at(1, 3.3, 0.02)); for (const s of [-1, 1]) flagM.add(paint(blob(0.13, 1).scale(1, 1, 0.4), hex(0x6a3a1c)), at(1 + s * 0.24, 3.58, 0.02)); const flag = flagM.part();
  const pole = P.totem(5, hex(0xb8741c), hex(0xffd85a), hex(0x8ad8ff), 1);
  return {
    fog: [0x232c4e, 60, 215], rim: 0x9ab8ff, wind: 0, hemi: [0xa8baf4, 0x4a5478, 1.35], sun: { color: 0xfff6e0, power: 3.1, from: [-0.65, 0.5, -0.1] },
    sky: { top: 0x01020c, mid: 0x060a24, low: 0x232c4e, stars: 1.5 },
    ridges: [{ base: 0.03, high: 0.12, freq: 3.4, seed: 14, top: 0x4c5a86, low: 0x2c3760, kind: 'crater' }, { base: 0.005, high: 0.07, freq: 4.6, seed: 5, top: 0x7482aa, low: 0x232c4e, kind: 'crater' }],
    texture: 'dust', grain: 9,
    ground: (s) => { const d = dent(s.x, s.z), c = mix(mix(hex(0x8490b2), hex(0xb0bbd6), s.n + 0.5), hex(0x9a90b8), step(0, 0.8, s.f) * 0.35); return mix(d < 0 ? mix(c, hex(0x4a5680), -d * 0.75) : mix(c, hex(0xe0e6f4), d * 0.8), hex(0xd8d4c4), s.path * 0.35 * (d < 0 ? 0.3 : 1)); },
    rise: (d, x, z) => step(0, 3, d) * 1.6 + step(2, 8, d) * 1.6 * (1 - step(10, 20, d)) + step(12, 50, d) * (3 + 5 * noise(x * 0.04, z * 0.04)) + step(1, 5, d) * dent(x, z) * 1.6,
    pit: { deep: 0x1c1260, mid: 0x5a3ad0, light: 0xc8b8ff, glow: 1.1, speed: 1.4, scale: 0.6, foam: 0.3 },
    dress(c) {
      border(c, 15, 0.4, 9, (p, k, r) => { c.solid.add(chees[k % 3]!, at(p.x, p.y + 0.2, p.z, r * 6, 0.6 + r * 1.3, 0.6 + r * 1.1), vary(c.rnd(), 0.12)); sunShade(c.land, p.x, p.z, 1.2, 2 + r * 1.5, 0.5); }); border(c, 12, 0.2, 10, (p, _k, r) => c.solid.add(rock, at(p.x, p.y, p.z, r * 6, 0.5 + r * 1.3, 0.5 + r), vary(r, 0.15))); border(c, 7, 12, 60, (p, k, r) => c.solid.add(k % 2 ? rock : chees[k % 3]!, at(p.x, p.y, p.z, r * 6, 2 + r * 3), vary(r))); border(c, 5, 0.1, 3, (p, _k, r) => { c.solid.add(glow, at(p.x, p.y - 0.1, p.z, r * 6, 0.6 + r * 0.6)); c.land.shine(p.x, p.z, 4, hex(0x8ab0ff), 0.6); });
      if (c.rnd() < 0.4) border(c, 1, 0.6, 1.4, (p) => c.solid.add(flag, at(p.x, p.y, p.z, p.s > 0 ? -0.5 : 0.4)));
      carpet(c, 120, 'pebble', pebble, [0.04, 0.2], (_n, r) => vary(r, 0.25)); carpet(c, 26, 'cheese', tinyC, [0.08, 0.24], (_n, r) => vary(r, 0.1));
    },
    solid(c, s) { const k = s.seed % 3; if (s.look === 'rock') { boulder(c, chees[k]!, s); return; } for (let j = 0, y = 0; y < s.h - 0.5; j++) { const h = Math.min(1.5 * s.r + 0.9, s.h - y); c.solid.add(j % 2 ? rock : chees[(k + j) % 3]!, at(s.x, s.y + y + h * 0.42, s.z, j * 2 + k, s.r * (1.15 - 0.05 * j), h * 0.62)); y += h * 0.86; } sunShade(c.land, s.x, s.z, 5, s.r * 2.4, 0.6); },
    arena(l, a, mid, r) { l.root.add(emblem(mid, r * 0.62, 0xffe08a, false, 0.55)); around(l, a.z0, a.z1, 5, 0.4, (c, x, y, z, f, k) => { c.solid.add(k % 2 ? glow : pole, at(x, y - 0.2, z, f, k % 2 ? 2 : 1.1)); l.shade(x, z, 3, 0.4); }); },
    extra(l) {
      const z = l.world.endZ * 0.28, q = l.at(z), x = q.cx + q.half + 15, m = new Mesher().add(rocket, at(x, l.y(x, z) - 0.2, z, 0.4, 1.5, 1.5, 0, -0.1)), z2 = l.world.endZ * 0.7, q2 = l.at(z2), x2 = q2.cx - q2.half - 16; m.add(rocket, at(x2, l.y(x2, z2) - 0.2, z2, 1.4, 1.5, 1.5, 0, 0.12));
      const g = globe('planet', planet, 0.78, V(-0.7, 0.45, 0.75));
      return [halo(planet, 4.4, 0x4a9aff, 0.9), g, new THREE.Mesh(m.build(), l.solid), makeAir({ kind: 'glow', count: 130, size: 0.05, colors: [0xffffff, 0xffe6a0, 0xa8c8ff], speed: [0.08, 0.05, 0.05], swirl: 0.6, blink: 1 }, l.clock, 9)];
    },
  };
}

/* ---- 10. The broken beehive ---- */
function hive(): Look {
  const wax = hex(0xf0b040), wax2 = hex(0xb86a18), R = 1.35, cells = [P.cell(R, 0.9, wax, wax2), P.cell(R, 0.9, wax, wax2, hex(0xffa816), 0.55), P.cell(R, 0.9, hex(0xd89030), hex(0x8a4a14)), P.cell(R, 0.9, hex(0xf8cc68), wax2, hex(0xffc83a), 0.7)], drips = [P.drip(0.3, 2.6, hex(0xffb020), hex(0xffdc60), 0.5), P.drip(0.2, 1.6, hex(0xffa010), hex(0xffd050), 0.5)];
  const chunk = join6(R, wax, wax2), pot = P.rock(hex(0xb87020), hex(0xf4c25a), 5, hex(0xffdc8a), 2, true, 0.25), blobW = paint(blob(1, 2, 0.25, 6), (_x, y) => mix(hex(0xc87a1c), hex(0xffce62), y * 0.6 + 0.5)), crumb = P.rock(hex(0xc88428), hex(0xffd878), 3, undefined, 0), honey: LiquidLook = { deep: 0xd87808, mid: 0xffa81c, light: 0xfff0a0, glow: 1.1, speed: 0.5 };
  const pillar = (h: number, seed: number): Part => paint(lathe([[1.7, -0.3], [1.15, 0.5], [0.85, h * 0.25], [0.78, h * 0.6], [1.0, h * 0.85], [1.5, h * 0.98], [0.001, h]], 12), (x, y, z) => mul(mix(hex(0xc47c20), hex(0xffd070), clamp(y / h) * 0.7 + 0.2 * noise(x * 2, y * 0.7, z * 2 + seed) + 0.1), 1));
  return {
    fog: [0xf8bc5c, 24, 125], rim: 0xffe89a, wind: 0, hemi: [0xfff0cc, 0xd88a30, 2.0], sun: { color: 0xffe6a8, power: 2.3, from: [0.45, 0.8, -0.35] },
    sky: { top: 0x3f9ae4, mid: 0x9fd6f0, low: 0xf8cc78, sun: { dir: V(0.35, 0.5, -0.8), color: 0xffe9a0, size: 3, halo: 1.8 }, clouds: { color: 0xfffaf0, shade: 0xe8c08a, amount: 0.3, stretch: 1.2 } },
    ridges: [{ base: 0.24, high: 0.44, freq: 2.8, seed: 21, top: 0xd89a48, low: 0xf4b860, kind: 'comb' }, { base: 0.12, high: 0.34, freq: 4, seed: 6, top: 0xb87428, low: 0xf0a844, kind: 'comb' }],
    texture: 'wax', grain: 6.5,
    ground: (s) => mix(mix(mix(hex(0xc07422), hex(0xe8a03a), s.n * 0.9 + 0.5), hex(0xa85c1c), step(0.1, 0.9, s.f) * 0.5), hex(0xffd888), s.path * 0.6),
    rise: (d) => step(1.5, 6, d) * 3 + step(6, 60, d) * 5,
    pit: honey,
    dress(c) {
      const dx = R * Math.sqrt(3), dy = R * 1.5, l = c.land;
      for (const s of [-1, 1]) for (let row = 0; row < 11; row++) for (let z = c.z0 - (row % 2) * dx * 0.5 - 0.01; z > c.z1; z -= dx) {
        const q = l.at(z), top = 7.5 + 6.5 * noise(z * 0.075 + s * 9, l.world.seed) + 1.5 * noise(z * 0.4, s * 3), y = row * dy + 0.3; if (y > top || noise(z * 0.16 + s * 20, y * 0.2, 7) > 0.62) continue;
        const a = l.at(z - 0.6), b = l.at(z + 0.6), lean = Math.atan2((b.cx + s * b.half) - (a.cx + s * a.half), 1.2), n = noise(z * 0.13 + s * 5, y * 0.24, 2), r = c.rnd(), kind = n > 0.12 ? (r < 0.6 ? 1 : 3) : r < 0.3 ? 2 : 0;
        c.solid.add(cells[kind]!, at(q.cx + s * (q.half + 0.7 + 0.35 * noise(z * 0.2, y * 0.3, s) + y * 0.05), q.floor + y, z, -s * Math.PI / 2 + lean, 1, 1, 0.05), vary(c.rnd(), 0.16));
        if (n > 0.2 && r < 0.13) c.solid.add(drips[r < 0.06 ? 0 : 1]!, at(q.cx + s * (q.half + 0.35), q.floor + y - 0.8, z, 0, 1.2, 0.8 + r * 5));
      }
      border(c, 12, 0, 1, (p, _k, r) => { c.solid.add(blobW, at(p.x, p.y - 0.2, p.z, r * 6, 0.6 + r * 0.9, 0.4 + r * 0.5)); c.land.shade(p.x, p.z, 2, 0.25); }); border(c, 3, 0.1, 0.5, (p, _k, r) => c.solid.add(chunk, at(p.x, p.y + 0.6, p.z, r * 6, 0.6 + r * 0.3, 0.6 + r * 0.3, 0.6 + r, r * 2)));
      border(c, 4, 9, 30, (p, _k, r) => c.solid.add(pillar(14, 1), at(p.x, p.y - 2, p.z, r * 6, 1.6 + r)));
      // Ribs of wax still stand over the way. The honey drops from them.
      { const z = c.z(), q = l.at(z), w = q.half + 1.6; if (z < -2 && z > l.world.endZ) { const pts: [number, number, number][] = []; for (let j = 0; j <= 7; j++) { const t = (j / 7) * Math.PI; pts.push([q.cx - Math.cos(t) * w, q.floor + 1 + Math.sin(t) ** 0.7 * 15.5, z + Math.sin(j * 1.7) * 0.8]); } c.solid.add(paint(P_tube(pts, 0.75), (_x, y) => mix(hex(0xb86a1c), hex(0xf8c45c), clamp((y - q.floor) / 16))), at(0, 0, 0)); for (let j = 2; j < 6; j++) c.solid.add(drips[j % 2]!, at(pts[j]![0], pts[j]![1] - 0.4, pts[j]![2], 0, 1.7, 1.4 + (j % 3) * 0.4)); } }
      carpet(c, 80, 'crumb', crumb, [0.05, 0.2], (_n, r) => vary(r, 0.2));
    },
    solid(c, s) { if (s.look === 'rock') { boulder(c, pot, s); return; } c.solid.add(pillar(s.h, s.seed), at(s.x, s.y, s.z, s.seed, s.r * 1.1, 1)); for (let k = 0; k < 4; k++) c.solid.add(drips[k % 2]!, at(s.x + Math.cos(k * 1.7) * s.r * 1.25, s.y + s.h * 0.93, s.z + Math.sin(k * 1.7) * s.r * 1.25, 0, 0.9, 0.7 + k * 0.2)); sunShade(c.land, s.x, s.z, 4, s.r * 2.6, 0.35); },
    arena(l, a, mid, r) { l.root.add(emblem(mid, r * 0.62, 0xfff4c8, false, 0.7)); around(l, a.z0, a.z1, 5, 0.2, (c, x, y, z, _f, k) => { c.solid.add(pillar(8 + (k % 2) * 3, k), at(x, y, z, k, 0.95)); l.shade(x, z, 3, 0.35); }); },
    extra(l) {
      const list = [], rnd = seeded(l.world.seed); for (let z = -10, s = 1; z > l.world.endZ + 6; z -= 20 + rnd() * 12) { s = -s; const q = l.at(z); list.push({ z, s, w: 0.9 + rnd() * 0.8, top: q.floor + 5 + rnd() * 3, d: 0.1, out: 0.5 }); }
      return [falls(l, list, { ...honey, speed: 0.35 }), pools(l, [...list.map((f) => { const q = l.at(f.z); return { x: q.cx + f.s * (q.half - 0.6), z: f.z, r: 2 }; }), ...poolSpots(l, 7, 0.9, 2)], honey), makeRays(spots(l, 22, -10, 1, -1, 0).map((p) => ({ x: p.x, y: p.y, z: p.z, h: 20, w: 1.8 })), [0.5, -0.4], 0xffe08a, 0.26, l.clock), makeAir({ kind: 'glow', count: 150, size: 0.055, colors: [0xfff0a0, 0xffd860, 0xffffff], speed: [0.1, 0.12, 0.05], swirl: 0.8, blink: 0.5 }, l.clock, 10)];
    },
  };
}
/** A broken piece of a comb: some cells together. */
function join6(R: number, wax: Col, wax2: Col): Part { const m = new Mesher(), c = P.cell(R, 0.6, wax, wax2), f = P.cell(R, 0.6, wax, wax2, hex(0xffb020), 0.5); [[0, 0], [1, 0], [0.5, 0.866], [-0.5, 0.866], [-1, 0]].forEach(([x, y], k) => { for (const s of [0, Math.PI]) m.add(k % 2 ? f : c, put(x! * R * 1.732, y! * R * 1.732, s ? -0.5 : 0.5, s)); }); return m.part(); }

export const LOOKS: Record<Theme, () => Look> = { meadow, crystal, night, lava, autumn, mushroom, snow, jungle, moon, hive };
export { makeSky, ridges, backdrop, linear, shaded };
