/** Builds the land of a level: the ground from the rules, the hills or the cave around it, and everything that stands on it, in pieces along the way. */
import * as THREE from 'three';
import type { Solid, WorldView, Zone } from '../../sim/types';
import { Mesher, canvas, clamp, fbm, hex, lerp, makeClock, mix, mul, noise, painted, ringCells, ringNoise, seeded, step, tiling, type Clock, type Col, type Part, type Rng } from './kit';
import type { Twin } from './plants';
import { noiseTexture, type Ridge, type SkyLook } from './sky';
import { liquid, type LiquidLook } from './air';

const PIECE = 40;
/** The distances from the border of the course to the columns of the hills. */
const SIDE = [0.35, 1, 2, 3.2, 5, 7.5, 11, 15.5, 21, 29, 41, 58, 82];
const INNER = 26;
/** Closer than this a piece shows its fine models, and the small plants. Farther away it shows the simple ones. */
const NEAR = 22, GROWN = 24;

export interface Spot { x: number; y: number; z: number; /** -1 to 1 in the course. */ u: number; /** Meters outside of the course. */ d: number; /** Noise from -1 to 1, coarse and fine. */ n: number; f: number; /** 0 on flat ground, 1 on a wall. */ steep: number; pit: number; path: number }
export interface WallSpot { x: number; y: number; z: number; /** 0 at the floor, 1 at the top. */ h: number; n: number; f: number; side: number; pit: number }
export interface Look {
  fog: [number, number, number]; rim: number; wind: number;
  hemi: [number, number, number]; sun: { color: number; power: number; from: [number, number, number] };
  lamp?: [number, number, number]; arenaLamp?: [number, number, number];
  sky?: SkyLook; ridges?: Ridge[];
  texture: TextureKind; grain: number; glow?: 'cracks';
  ground(s: Spot): Col; groundGlow?(s: Spot): number;
  /** The height of the hills at `d` meters from the border. */
  rise(d: number, x: number, z: number): number;
  wall?(s: WallSpot): Col; wallGlow?(s: WallSpot): number; rough?: number; facets?: boolean;
  pit: LiquidLook;
  dress(c: Piece): void; solid(c: Piece, s: Solid): void; arena(c: Land, zone: Zone, mid: THREE.Vector3, r: number): void;
  extra(c: Land): THREE.Object3D[];
}
export type TextureKind = 'grass' | 'rock' | 'snow' | 'leaves' | 'moss' | 'dust' | 'wax' | 'basalt';

/** Grey pictures that give the painted colors a fine grain. */
export function grain(kind: TextureKind): THREE.Texture {
  const g = (v: number): Col => [v, v, v];
  if (kind === 'grass' || kind === 'leaves') return drawn(kind);
  return tiling(kind === 'snow' || kind === 'dust' || kind === 'moss' ? 192 : 256, (u, v) => {
    const a = ringNoise(u, v, 6, 1), b = ringNoise(u, v, 24, 2), c = ringNoise(u, v, 64, 3);
    switch (kind) {
      case 'rock': { const [d, e] = ringCells(u + b * 0.02, v + a * 0.02, 7, 3); return g(0.66 + step(0, 0.09, e) * 0.16 + a * 0.12 + c * 0.1 - d * 0.06 + b * 0.06); }
      case 'snow': return g(0.86 + a * 0.08 + b * 0.05 + (c > 0.93 ? 0.12 : 0));
      default: return g(1);
      case 'moss': return g(0.8 + a * 0.12 + b * 0.1 + c * 0.06);
      case 'dust': { const [d] = ringCells(u, v, 5, 11), r = Math.abs(d - 0.3); return g(0.82 + a * 0.1 + c * 0.08 - (d < 0.3 ? 0.06 : 0) + (r < 0.05 ? 0.05 : 0)); }
      case 'wax': { const h = hexDistance(u * 6, v * 6); return g(0.74 + step(0.02, 0.1, h) * 0.18 + a * 0.08 + b * 0.05); }
      case 'basalt': { const [, e] = ringCells(u + b * 0.012, v + b * 0.012, 6, 13); return g(0.55 + step(0.0, 0.1, e) * 0.3 + a * 0.1 + c * 0.1); }
    }
  });
}
/** Many small blades or fallen leaves, drawn over the edges so that the picture repeats. */
function drawn(kind: 'grass' | 'leaves'): THREE.CanvasTexture {
  const S = 512, rnd = seeded(77), t = canvas(S, S, (g) => {
    g.fillStyle = kind === 'grass' ? 'rgb(196,196,196)' : 'rgb(150,140,130)'; g.fillRect(0, 0, S, S);
    const n = kind === 'grass' ? 2600 : 900;
    for (let k = 0; k < n; k++) {
      const x = rnd() * S, y = rnd() * S, a = rnd() * 6.283, l = kind === 'grass' ? 12 + rnd() * 26 : 13 + rnd() * 12, v = kind === 'grass' ? 168 + rnd() * 87 : 150 + rnd() * 105, w = rnd();
      g.fillStyle = kind === 'grass' ? `rgb(${v},${v},${v * 0.94})` : `rgb(${v},${v * (0.72 + w * 0.4)},${v * 0.8})`;
      for (const ox of [0, x < 40 ? S : x > S - 40 ? -S : 0]) for (const oy of [0, y < 40 ? S : y > S - 40 ? -S : 0]) {
        if (kind === 'grass') { const dx = Math.cos(a) * l, dy = Math.sin(a) * l, px = -Math.sin(a) * 2.2, py = Math.cos(a) * 2.2; g.beginPath(); g.moveTo(x + ox - px, y + oy - py); g.quadraticCurveTo(x + ox + dx * 0.6 + px, y + oy + dy * 0.6 + py, x + ox + dx, y + oy + dy); g.lineTo(x + ox + px, y + oy + py); g.fill(); }
        else { g.save(); g.translate(x + ox, y + oy); g.rotate(a); g.shadowColor = 'rgba(40,20,10,.55)'; g.shadowBlur = 5; g.shadowOffsetY = 2; g.beginPath(); g.moveTo(0, -l); g.bezierCurveTo(l * 0.9, -l * 0.5, l * 0.7, l * 0.5, 0, l); g.bezierCurveTo(-l * 0.7, l * 0.5, -l * 0.9, -l * 0.5, 0, -l); g.fill(); g.shadowColor = 'transparent'; g.strokeStyle = 'rgba(70,35,10,.4)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, -l * 0.8); g.lineTo(0, l * 1.25); g.stroke(); g.restore(); }
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** The distance to the border of a six-sided cell. The pattern repeats after 1 in x and after 1 in y. */
export function hexDistance(x: number, y: number): number {
  const s = Math.sqrt(3), q = (a: number, b: number) => ((a % b) + b) % b, py = y * s, d = (ax: number, ay: number) => { const hx = Math.abs(q(ax, 1) - 0.5), hy = Math.abs(q(ay, s) - s / 2); return Math.max(hx, hx * 0.5 + hy * (s / 2)); };
  return 0.5 - Math.min(d(x, py), d(x + 0.5, py + s / 2));
}
const cracks = (): THREE.DataTexture => tiling(256, (u, v) => { const b = ringNoise(u, v, 24, 2), [, e] = ringCells(u + b * 0.012, v + b * 0.012, 6, 13), k = 1 - step(0.0, 0.075, e), a = ringNoise(u, v, 5, 21); const m = k * step(0.3, 0.62, a); return [m, m * 0.36, m * 0.05]; });

interface Row { z: number; drop: number }

/** The land as a whole. The themes ask it for places and give it things. */
export class Land {
  readonly root = new THREE.Group();
  readonly clock: Clock;
  readonly rnd: Rng;
  readonly noise = noiseTexture();
  readonly pieces: Piece[] = [];
  readonly pits: { z0: number; z1: number; floor: number }[] = [];
  private shades: { x: number; z: number; r: number; k: number }[] = [];
  private lights: { x: number; z: number; r: number; c: Col; k: number }[] = [];
  readonly cave: boolean;
  readonly z0: number; readonly z1: number;
  readonly solid: THREE.MeshLambertMaterial; readonly soft: THREE.MeshLambertMaterial;
  constructor(readonly world: WorldView, readonly look: Look) {
    this.rnd = seeded(world.seed * 13 + 5);
    this.clock = makeClock(look.rim, look.wind);
    this.cave = Number.isFinite(world.slice(-5).ceil);
    this.z0 = this.cave ? 11 : 42; this.z1 = world.endZ - (this.cave ? 13 : 44);
    this.solid = painted(this.clock); this.soft = painted(this.clock, { soft: true, wrap: 0.42 });
    for (let z = 0, open = 0; z > world.endZ; z -= 0.5) {
      const p = world.slice(z).pit;
      if (p && !open) open = this.edge(z + 0.5, z); else if (!p && open) { this.pits.push({ z0: open, z1: this.edge(z + 0.5, z), floor: world.slice(z).floor }); open = 0; }
    }
    for (let z = this.z0; z > this.z1; z -= PIECE) this.pieces.push(new Piece(this, z, Math.max(this.z1, z - PIECE)));
  }
  /** Finds the exact border of a pit between two places. */
  private edge(a: number, b: number): number { const first = this.world.slice(a).pit; for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (this.world.slice(m).pit === first) a = m; else b = m; } return first ? a : b; }
  at(z: number) { return this.world.slice(clamp(z, this.world.endZ, 0)); }
  outside(x: number, z: number): number { const s = this.at(z); return Math.hypot(Math.max(0, Math.abs(x - s.cx) - s.half), Math.max(0, z - 3, this.world.endZ - 2 - z)); }
  inPit(z: number, more = 0): boolean { return this.pits.some((p) => z < p.z0 + more && z > p.z1 - more); }
  /** The height of the land at any place. In a pit it is the bottom only between the walls. */
  y(x: number, z: number): number {
    const s = this.at(z), zz = clamp(z, this.world.endZ, 0), d = this.outside(x, z), e = clamp(x, s.cx - s.half, s.cx + s.half);
    if (d === 0) return this.world.ground(x, zz);
    const base = s.pit ? s.floor : this.world.ground(e, zz);
    return lerp(base, s.floor, step(0, 9, d)) + (this.cave ? 0 : this.look.rise(d, x, z));
  }
  shade(x: number, z: number, r: number, k = 0.4): void { this.shades.push({ x, z, r, k }); }
  /** Colored light on the ground from a thing that glows. */
  shine(x: number, z: number, r: number, c: Col, k = 0.6): void { this.lights.push({ x, z, r, c, k }); }
  piece(z: number): Piece { return this.pieces[clamp(Math.floor((this.z0 - z) / PIECE), 0, this.pieces.length - 1)]!; }

  build(): void {
    const { look, world } = this, cave = this.cave;
    for (const s of world.solids) look.solid(this.piece(s.z), s);
    for (const p of this.pieces) look.dress(p);
    const arena = world.zones.find((q) => q.kind === 'arena');
    if (arena) { const z = (arena.z0 + arena.z1) / 2, s = this.at(z); look.arena(this, arena, new THREE.Vector3(s.cx, this.y(s.cx, z), z), Math.min(s.half, (arena.z0 - arena.z1) / 2) - 1); }
    const rows: Row[] = [];
    for (let z = this.z0; z > this.z1 - 1.6; z -= 1.6) { const zz = Math.max(z, this.z1); if (!this.pits.some((p) => Math.abs(zz - p.z0) < 0.9 || Math.abs(zz - p.z1) < 0.9)) rows.push({ z: zz, drop: this.inPit(zz) ? 1 : 0 }); }
    for (const p of this.pits) rows.push({ z: p.z0 + 0.02, drop: 0 }, { z: p.z0 - 0.12, drop: 0.12 }, { z: p.z0 - 0.5, drop: 1 }, { z: p.z1 + 0.5, drop: 1 }, { z: p.z1 + 0.12, drop: 0.12 }, { z: p.z1 - 0.02, drop: 0 });
    for (const p of this.pieces) rows.push({ z: p.z1, drop: this.inPit(p.z1) ? 1 : 0 });
    rows.sort((a, b) => b.z - a.z);
    const uniq = rows.filter((r, k) => k === 0 || rows[k - 1]!.z - r.z > 0.01);
    this.groundGrid(uniq);
    if (cave) this.shellGrid(uniq);
    this.liquids();
    for (const p of this.pieces) { p.finish(this.solid, this.soft); this.root.add(p.group); }
  }
  private groundGrid(rows: Row[]): void {
    const { look } = this, side = this.cave ? [0.5] : SIDE, cols = INNER + 1 + side.length * 2, pos = new Float32Array(rows.length * cols * 3), uv = new Float32Array(rows.length * cols * 2);
    rows.forEach((r, i) => {
      const s = this.at(r.z), bottom = s.floor - 7;
      for (let c = 0; c < cols; c++) {
        const k = c - side.length, out = k < 0 ? side[-k - 1]! : k > INNER ? side[k - INNER - 1]! : 0, x = out ? s.cx + (k < 0 ? -1 : 1) * (s.half + out) : s.cx + (k / INNER * 2 - 1) * s.half, o = (i * cols + c);
        let y = this.y(x, r.z);
        if (r.drop && !out) y = lerp(s.floor, bottom, r.drop);
        if (this.cave && out) y = r.drop ? lerp(s.floor, bottom, r.drop) : y;
        pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = r.z;
      }
      const L = i * cols + side.length, R = L + INNER;
      for (let c = 0; c < cols; c++) { const o = i * cols + c; uv[o * 2] = pos[o * 3]!; uv[o * 2 + 1] = r.z; }
      for (let c = 1; c <= side.length; c++) { for (const [e, q] of [[L - c, L - c + 1], [R + c, R + c - 1]] as const) uv[e * 2] = uv[q * 2]! + Math.sign(e - q) * Math.hypot(pos[e * 3]! - pos[q * 3]!, pos[e * 3 + 1]! - pos[q * 3 + 1]!); }
    });
    const spot: Spot = { x: 0, y: 0, z: 0, u: 0, d: 0, n: 0, f: 0, steep: 0, pit: 0, path: 0 }, seed = this.world.seed;
    const mat = painted(this.clock, { map: grain(look.texture), glowMap: look.glow ? cracks() : undefined, rim: 0.35 });
    this.cut(rows, cols, pos, uv, 1, mat, 1 / look.grain, (x, y, z, ny, r) => {
      const s = this.at(z), zz = clamp(z, this.world.endZ, 0);
      spot.x = x; spot.y = y; spot.z = z; spot.u = (x - s.cx) / s.half; spot.d = this.outside(x, z); spot.n = fbm(x * 0.055 + seed, z * 0.055); spot.f = noise(x * 0.42, z * 0.42 + seed); spot.steep = clamp((1 - ny) * 1.6); spot.pit = r.drop;
      spot.path = step(3.4, 1.1, Math.abs(x - s.cx - s.half * 0.3 * Math.sin(zz * 0.075 + seed)) + noise(x * 0.5, z * 0.3) * 0.9) * step(1.05, 0.85, Math.abs(spot.u)) * (r.drop ? 0 : 1);
      let c = look.ground(spot), k = 1;
      for (const h of this.shades) { const dx = x - h.x, dz = z - h.z, q = (dx * dx + dz * dz) / (h.r * h.r); if (q < 1) k *= 1 - h.k * (1 - q) * (1 - q * 0.4); }
      c = mul(c, Math.max(0.34, k) * (1 - 0.22 * step(0.72, 1, Math.abs(spot.u)) * step(5, 0, spot.d)));
      for (const h of this.lights) { const dx = x - h.x, dz = z - h.z, q = (dx * dx + dz * dz) / (h.r * h.r); if (q < 1) c = mix(c, h.c, h.k * (1 - q) * (1 - q)); }
      return c;
    }, look.groundGlow ? () => look.groundGlow!(spot) : null);
  }
  private shellGrid(rows: Row[]): void {
    const { look, world } = this, N = 40, cols = N + 3, pos = new Float32Array(rows.length * cols * 3), uv = new Float32Array(rows.length * cols * 2), rough = look.rough ?? 1.5, seed = world.seed;
    rows.forEach((r, i) => {
      const s = this.at(r.z), t = clamp(Math.max(0, r.z - 2, world.endZ - 3 - r.z) / 9), k = Math.sqrt(1 - t * t), high = (s.ceil - s.floor); let arc = 0;
      for (let c = 0; c < cols; c++) {
        const a = clamp((c - 1) / N) * Math.PI, cs = Math.cos(a), sn = Math.sin(a), low = c === 0 || c === cols - 1;
        const nx = Math.sign(cs) * Math.abs(cs) ** 0.55, ny = sn ** 0.8, px = s.cx + (s.half + 0.25) * nx * k;
        const y = low ? s.floor - (r.drop ? 8 : 1.5) : s.floor + high * ny * k;
        const bump = low ? 0 : rough * (0.55 + 0.75 * fbm(r.z * 0.16 + seed, nx * 2.6 + ny * 3, 1.7) + 0.35 * noise(r.z * 0.5, a * 5, seed)) * (0.15 + 0.85 * step(0, 0.12, sn));
        const o = i * cols + c; pos[o * 3] = px + cs * Math.max(-0.1, bump) * 1.25; pos[o * 3 + 1] = y + sn * Math.max(0, bump); pos[o * 3 + 2] = r.z + (low ? 0 : noise(a * 4, r.z * 0.7, 5) * 0.4 * rough * 0.5 * (t > 0.98 || r.drop > 0 && r.drop < 1 ? 0 : 1));
        if (c) arc += Math.hypot(pos[o * 3]! - pos[o * 3 - 3]!, pos[o * 3 + 1]! - pos[o * 3 - 2]!); uv[o * 2] = arc; uv[o * 2 + 1] = r.z;
      }
    });
    const mat = painted(this.clock, { map: grain(look.texture === 'moss' ? 'rock' : look.texture), glowMap: look.glow ? cracks() : undefined, rim: 0.5 }), spot: WallSpot = { x: 0, y: 0, z: 0, h: 0, n: 0, f: 0, side: 0, pit: 0 };
    mat.flatShading = look.facets ?? false;
    this.cut(rows, cols, pos, uv, 1, mat, 1 / look.grain, (x, y, z, _ny, r) => {
      const s = this.at(z); spot.x = x; spot.y = y; spot.z = z; spot.h = (y - s.floor) / (s.ceil - s.floor); spot.n = fbm(z * 0.09 + seed, spot.h * 1.6 + x * 0.02, 4); spot.f = noise(z * 0.6, y * 0.7, x * 0.2); spot.side = Math.sign(x - s.cx); spot.pit = r.drop ? step(1, -4, y - s.floor) : 0;
      let c = look.wall!(spot);
      for (const h of this.lights) { const dx = x - h.x, dz = z - h.z, q = (dx * dx + dz * dz) / (h.r * h.r); if (q < 1) c = mix(c, h.c, h.k * (1 - q) * (1 - q) * step(0.9, 0.1, spot.h)); }
      return c;
    }, look.wallGlow ? () => look.wallGlow!(spot) : null);
  }
  /** Cuts a grid of places into the pieces, with soft normals over the cuts. */
  private cut(rows: Row[], cols: number, pos: Float32Array, uv: Float32Array, side: number, mat: THREE.Material, scale: number, color: (x: number, y: number, z: number, ny: number, r: Row) => Col, glow: (() => number) | null): void {
    const n = rows.length, nor = new Float32Array(n * cols * 3), c8 = new Uint8Array(n * cols * 4);
    const P = (r: number, c: number, j: number) => pos[(clamp(r, 0, n - 1) * cols + clamp(c, 0, cols - 1)) * 3 + j]!;
    for (let r = 0; r < n; r++) for (let c = 0; c < cols; c++) {
      const ax = P(r, c + 1, 0) - P(r, c - 1, 0), ay = P(r, c + 1, 1) - P(r, c - 1, 1), az = P(r, c + 1, 2) - P(r, c - 1, 2), bx = P(r + 1, c, 0) - P(r - 1, c, 0), by = P(r + 1, c, 1) - P(r - 1, c, 1), bz = P(r + 1, c, 2) - P(r - 1, c, 2);
      let x = (ay * bz - az * by) * side, y = (az * bx - ax * bz) * side, z = (ax * by - ay * bx) * side; const l = Math.hypot(x, y, z) || 1, o = r * cols + c; x /= l; y /= l; z /= l;
      nor[o * 3] = x; nor[o * 3 + 1] = y; nor[o * 3 + 2] = z;
      const q = color(pos[o * 3]!, pos[o * 3 + 1]!, pos[o * 3 + 2]!, Math.abs(y), rows[r]!); c8[o * 4] = clamp(q[0]) * 255; c8[o * 4 + 1] = clamp(q[1]) * 255; c8[o * 4 + 2] = clamp(q[2]) * 255; c8[o * 4 + 3] = glow ? clamp(glow()) * 255 : 0;
      uv[o * 2] = uv[o * 2]! * scale; uv[o * 2 + 1] = uv[o * 2 + 1]! * scale;
    }
    let first = 0;
    for (const p of this.pieces) {
      let last = first; while (last < n - 1 && rows[last]!.z > p.z1 + 0.005) last++;
      const g = new THREE.BufferGeometry(), a = first * cols, b = (last + 1) * cols, idx: number[] = [];
      g.setAttribute('position', new THREE.BufferAttribute(pos.slice(a * 3, b * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor.slice(a * 3, b * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv.slice(a * 2, b * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(c8.slice(a * 4, b * 4), 4, true));
      for (let r = 0; r < last - first; r++) for (let c = 0; c < cols - 1; c++) { const o = r * cols + c, q = o + cols; if (side > 0) idx.push(o, o + 1, q, o + 1, q + 1, q); else idx.push(o, q, o + 1, o + 1, q, q + 1); }
      g.setIndex(idx); g.computeBoundingSphere();
      p.group.add(new THREE.Mesh(g, mat)); first = last;
    }
  }
  private liquids(): void {
    if (!this.pits.length) return;
    const m = new Mesher(), uv: number[] = [];
    for (const p of this.pits) { let last = -1; const n = Math.ceil((p.z0 - p.z1) / 3); for (let k = 0; k <= n; k++) { const z = lerp(p.z0, p.z1, k / n), s = this.at(z), a = m.vertex(s.cx - s.half - 2.5, p.floor - 3.7, z, 0, 1, 0, [1, 1, 1]), b = m.vertex(s.cx + s.half + 2.5, p.floor - 3.7, z, 0, 1, 0, [1, 1, 1]); uv.push(s.cx - s.half, z, s.cx + s.half, z); if (last >= 0) { m.tri(last, last + 1, a); m.tri(last + 1, b, a); } last = a; } }
    const g = m.build(); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.root.add(new THREE.Mesh(g, liquid(this.look.pit, this.clock, this.noise)));
  }
  /** Shows only the pieces that the fog does not hide. */
  cull(eye: THREE.Vector3, less = 0): void { for (const p of this.pieces) { const d = Math.max(0, eye.z - p.z0 - 0, p.z1 - eye.z); p.group.visible = d < this.look.fog[2] * 0.84; const near = d < NEAR - less; if (p.close[0]) for (const m of p.close) m.visible = near; if (p.coarse) p.coarse.visible = !near; for (const g of p.grown) g.visible = d < GROWN - less; } }
}

/** Forty meters of the way. */
export class Piece {
  readonly group = new THREE.Group();
  readonly grown: THREE.InstancedMesh[] = [];
  /** Fine models. `solid` also shows from far away, `fine` and `soft` only near. `far` takes the simple models. */
  readonly fine = new Mesher(); readonly soft = new Mesher(); readonly far = new Mesher();
  readonly solid = { add: (part: Part, m: THREE.Matrix4, tint?: Col, phase = 0): void => { this.fine.add(part, m, tint, phase); this.far.add(part, m, tint, phase); } };
  readonly close: THREE.Mesh[] = []; coarse: THREE.Mesh | null = null;
  readonly rnd: Rng;
  private seeds = new Map<string, { part: Part; m: number[]; c: number[] }>();
  constructor(readonly land: Land, readonly z0: number, readonly z1: number) { this.rnd = seeded(land.world.seed * 131 + Math.round(z0) * 7 + 99991); }
  /** A random z in this piece. */
  z(): number { return lerp(this.z0, this.z1, this.rnd()); }
  /** A random place at the border, `d` meters outside. */
  side(d: number, z = this.z(), s = this.rnd() < 0.5 ? -1 : 1): { x: number; y: number; z: number; s: number; d: number } { const q = this.land.at(z), x = q.cx + s * (q.half + d); return { x, z, s, d, y: this.land.y(x, z) }; }
  /** A random place in the course. Null in a pit. */
  inside(wide = 0.96): { x: number; y: number; z: number } | null { const z = this.z(); if (z > 2 || z < this.land.world.endZ || this.land.inPit(z, 0.6)) return null; const q = this.land.at(z), x = q.cx + (this.rnd() * 2 - 1) * wide * q.half; return { x, z, y: this.land.y(x, z) }; }
  put(t: Twin, m: THREE.Matrix4, tint?: Col): void { const p = this.rnd(); if (t.solid) (t.far ? this.fine : this.solid).add(t.solid, m, tint, p); if (t.soft) this.soft.add(t.soft, m, tint, p); if (t.far) this.far.add(t.far, m, tint, p); }
  /** One small plant of many. */
  grow(kind: string, part: Part, x: number, y: number, z: number, size: number, tint: Col = [1, 1, 1], high = size): void {
    let s = this.seeds.get(kind); if (!s) this.seeds.set(kind, s = { part, m: [], c: [] });
    s.m.push(x, y, z, this.rnd() * 6.283, size, high); s.c.push(...tint);
  }
  finish(solid: THREE.Material, soft: THREE.Material): void {
    if (this.fine.verts) this.close.push(new THREE.Mesh(this.fine.build(), solid));
    if (this.soft.verts) this.close.push(new THREE.Mesh(this.soft.build(), soft));
    if (this.far.verts) { this.coarse = new THREE.Mesh(this.far.build(), soft); this.group.add(this.coarse); }
    if (this.close.length) this.group.add(...this.close);
    const o = new THREE.Object3D(), c = new THREE.Color();
    for (const [kind, s] of this.seeds) {
      const m = new THREE.InstancedMesh(new Mesher().add(s.part, new THREE.Matrix4()).build(), soft, s.m.length / 6); m.name = kind;
      for (let k = 0; k < m.count; k++) { const q = k * 6; o.position.set(s.m[q]!, s.m[q + 1]!, s.m[q + 2]!); o.rotation.y = s.m[q + 3]!; o.scale.set(s.m[q + 4]!, s.m[q + 5]!, s.m[q + 4]!); o.updateMatrix(); m.setMatrixAt(k, o.matrix); m.setColorAt(k, c.setRGB(s.c[k * 3]!, s.c[k * 3 + 1]!, s.c[k * 3 + 2]!, THREE.LinearSRGBColorSpace)); }
      m.computeBoundingSphere(); this.grown.push(m); this.group.add(m);
    }
  }
}
export const C = hex;
