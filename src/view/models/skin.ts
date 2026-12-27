/**
 * Builds the skin of a character: one geometry with colors and bone weights, so a whole character is one draw call.
 * The large soft forms come from `sculpt`: round lumps that melt together like clay, then a net over the surface.
 */
import * as THREE from 'three';

export type V3 = readonly [number, number, number];

/** A mesh before it goes into the skin. `s` holds smooth normals for the outline if `n` is flat. */
export interface Raw { p: number[]; n: number[]; i: number[]; s?: number[]; c?: number[]; bi?: number[]; bw?: number[] }

/** One lump of clay: a ball or an ellipsoid at `a`, or a limb from `a` to `b` that changes its radius from `r` to `r2`. */
export interface Lump { a: V3; b?: V3; r: number | V3; r2?: number; bone: number; color: number }

export interface Coat {
  /** One bone, or a function that writes up to four pairs of bone and weight. */
  bone?: number | ((x: number, y: number, z: number, out: number[]) => void);
  color?: number;
  /** Changes the color at a place. */
  paint?: (x: number, y: number, z: number, c: THREE.Color, ny: number) => void;
  /** 0 to 1: brush strokes of fur, cracks, own light, and shine. */
  fur?: number; crack?: number; glow?: number; gloss?: number;
  /** The part gets a dark outline: from its own form, or from a second form with fewer triangles. */
  line?: boolean | Raw;
}

const C = new THREE.Color();

export class Skin {
  private p: number[] = []; private n: number[] = []; private s: number[] = []; private c: number[] = []; private f: number[] = [];
  private bi: number[] = []; private bw: number[] = []; private i: number[] = []; private l: number[] = [];

  add(m: Raw, o: Coat): this {
    if (typeof o.line === 'object') { const at = this.i.length; this.add(o.line, { ...o, line: true }); this.i.length = at; }
    const base = this.p.length / 3, count = m.p.length / 3, out = [0, 1, 0, 0, 0, 0, 0, 0], s = m.s ?? m.n;
    for (let v = 0; v < count; v++) {
      const x = m.p[v * 3]!, y = m.p[v * 3 + 1]!, z = m.p[v * 3 + 2]!;
      this.p.push(x, y, z);
      this.n.push(m.n[v * 3]!, m.n[v * 3 + 1]!, m.n[v * 3 + 2]!);
      this.s.push(s[v * 3]!, s[v * 3 + 1]!, s[v * 3 + 2]!);
      if (m.c && o.color === undefined) C.setRGB(m.c[v * 3]!, m.c[v * 3 + 1]!, m.c[v * 3 + 2]!, THREE.LinearSRGBColorSpace); else C.set(o.color ?? 0xffffff);
      o.paint?.(x, y, z, C, m.n[v * 3 + 1]!);
      this.c.push(C.r, C.g, C.b);
      this.f.push(o.fur ?? 0, o.crack ?? 0, o.glow ?? 0, o.gloss ?? 0);
      if (o.bone === undefined && m.bi) { for (let k = 0; k < 4; k++) { this.bi.push(m.bi[v * 4 + k]!); this.bw.push(m.bw![v * 4 + k]!); } continue; }
      out.fill(0); out[1] = 1;
      if (typeof o.bone === 'function') o.bone(x, y, z, out); else out[0] = o.bone ?? 0;
      for (let k = 0; k < 4; k++) { this.bi.push(out[k * 2]!); this.bw.push(out[k * 2 + 1]!); }
    }
    for (const k of m.i) { this.i.push(base + k); if (o.line === true) this.l.push(base + k); }
    return this;
  }

  /** The geometry of the character, and the geometry of its outline. Both use the same positions and bones. */
  build(): { body: THREE.BufferGeometry; line: THREE.BufferGeometry } {
    const f32 = (a: number[], n: number) => new THREE.BufferAttribute(new Float32Array(a), n);
    const body = new THREE.BufferGeometry(), line = new THREE.BufferGeometry();
    const pos = f32(this.p, 3), col = f32(this.c, 3), si = new THREE.BufferAttribute(new Uint8Array(this.bi), 4), sw = f32(this.bw, 4);
    for (const g of [body, line]) { g.setAttribute('position', pos); g.setAttribute('color', col); g.setAttribute('skinIndex', si); g.setAttribute('skinWeight', sw); }
    body.setAttribute('normal', f32(this.n, 3)); body.setAttribute('fx', f32(this.f, 4)); body.setIndex(this.i);
    line.setAttribute('normal', f32(this.s, 3)); line.setIndex(this.l);
    return { body, line };
  }
}

/* ---- clay ---- */

function distance(l: Lump, x: number, y: number, z: number): number {
  let px = x - l.a[0], py = y - l.a[1], pz = z - l.a[2];
  if (typeof l.r !== 'number') {
    const [a, b, c] = l.r;
    px /= a; py /= b; pz /= c;
    const k0 = Math.sqrt(px * px + py * py + pz * pz); px /= a; py /= b; pz /= c;
    const k1 = Math.sqrt(px * px + py * py + pz * pz);
    return k1 < 1e-6 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
  }
  let r = l.r;
  if (l.b) {
    const bx = l.b[0] - l.a[0], by = l.b[1] - l.a[1], bz = l.b[2] - l.a[2];
    const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
    px -= bx * t; py -= by * t; pz -= bz * t; r += ((l.r2 ?? l.r) - l.r) * t;
  }
  return Math.sqrt(px * px + py * py + pz * pz) - r;
}

/** Melts the lumps together (`melt` is the width of the soft seam) and puts a net with cells of `cell` over them. */
export function sculpt(lumps: Lump[], cell: number, melt: number): Raw {
  const field = (x: number, y: number, z: number): number => {
    let d = 1e9;
    for (const l of lumps) {
      const e = distance(l, x, y, z), h = Math.max(melt - Math.abs(d - e), 0) / melt;
      d = Math.min(d, e) - h * h * melt * 0.25;
    }
    return d;
  };
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const l of lumps) for (const [q, r] of [[l.a, l.r], [l.b ?? l.a, l.r2 ?? l.r]] as const) for (let k = 0; k < 3; k++) {
    const w = (typeof r === 'number' ? r : r[k]!) + melt * 0.3 + cell * 1.5;
    lo[k] = Math.min(lo[k]!, q[k]! - w); hi[k] = Math.max(hi[k]!, q[k]! + w);
  }
  // The net is symmetric: x = 0 lies on a line of the grid.
  lo[0] = Math.floor(lo[0]! / cell) * cell;
  const nx = Math.ceil((hi[0]! - lo[0]!) / cell) + 1, ny = Math.ceil((hi[1]! - lo[1]!) / cell) + 1, nz = Math.ceil((hi[2]! - lo[2]!) / cell) + 1;
  const val = new Float32Array(nx * ny * nz), at = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) val[at(x, y, z)] = field(lo[0]! + x * cell, lo[1]! + y * cell, lo[2]! + z * cell);
  const id = new Int32Array(nx * ny * nz).fill(-1), m: Raw = { p: [], n: [], i: [], c: [], bi: [], bw: [] };
  const col = new THREE.Color(), g = [0, 1, 0];
  const grad = (x: number, y: number, z: number) => {
    const e = cell * 0.35;
    const a = field(x + e, y, z) - field(x - e, y, z), b = field(x, y + e, z) - field(x, y - e, z), c = field(x, y, z + e) - field(x, y, z - e), len = Math.hypot(a, b, c) || 1;
    g[0] = a / len; g[1] = b / len; g[2] = c / len;
  };
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, u = e & 1, v = (e >> 1) & 1;
      const a0 = ax === 0 ? 0 : u, b0 = ax === 1 ? 0 : ax === 0 ? u : v, c0 = ax === 2 ? 0 : v;
      const d0 = val[at(x + a0, y + b0, z + c0)]!, d1 = val[at(x + a0 + (ax === 0 ? 1 : 0), y + b0 + (ax === 1 ? 1 : 0), z + c0 + (ax === 2 ? 1 : 0))]!;
      if ((d0 < 0) === (d1 < 0)) continue;
      const t = d0 / (d0 - d1);
      sx += a0 + (ax === 0 ? t : 0); sy += b0 + (ax === 1 ? t : 0); sz += c0 + (ax === 2 ? t : 0); n++;
    }
    if (!n) continue;
    let px = lo[0]! + (x + sx / n) * cell, py = lo[1]! + (y + sy / n) * cell, pz = lo[2]! + (z + sz / n) * cell;
    for (let k = 0; k < 2; k++) { const d = field(px, py, pz); grad(px, py, pz); px -= g[0]! * d; py -= g[1]! * d; pz -= g[2]! * d; }
    grad(px, py, pz);
    id[at(x, y, z)] = m.p.length / 3;
    m.p.push(px, py, pz); m.n.push(g[0]!, g[1]!, g[2]!);
    // The color and the bones come from the lumps that are near.
    const ds = lumps.map((l) => distance(l, px, py, pz)), near = Math.min(...ds), w = new Map<number, number>();
    let r = 0, gr = 0, b = 0, tot = 0;
    lumps.forEach((l, k) => {
      const q = Math.max(0, 1 - (ds[k]! - near) / (melt * 1.1)), h = q * q;
      if (h > 0) { col.set(l.color); r += col.r * h; gr += col.g * h; b += col.b * h; tot += h; w.set(l.bone, (w.get(l.bone) ?? 0) + h); }
    });
    m.c!.push(r / tot, gr / tot, b / tot);
    const best = [...w].sort((q, t) => t[1] - q[1]).slice(0, 4), all = best.reduce((q, t) => q + t[1], 0);
    for (let k = 0; k < 4; k++) { m.bi!.push(best[k]?.[0] ?? 0); m.bw!.push((best[k]?.[1] ?? 0) / all); }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (flip) m.i.push(a, c, b, a, d, c); else m.i.push(a, b, c, a, c, d); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const d = val[at(x, y, z)]! < 0;
    if (d !== (val[at(x + 1, y, z)]! < 0)) quad(id[at(x, y - 1, z - 1)]!, id[at(x, y, z - 1)]!, id[at(x, y, z)]!, id[at(x, y - 1, z)]!, !d);
    if (d !== (val[at(x, y + 1, z)]! < 0)) quad(id[at(x - 1, y, z - 1)]!, id[at(x - 1, y, z)]!, id[at(x, y, z)]!, id[at(x, y, z - 1)]!, !d);
    if (d !== (val[at(x, y, z + 1)]! < 0)) quad(id[at(x - 1, y - 1, z)]!, id[at(x, y - 1, z)]!, id[at(x, y, z)]!, id[at(x - 1, y, z)]!, !d);
  }
  return m;
}

/** The form, and a coarse one for its outline. The coarse one is a little thicker, because its flat sides cut the curves. */
export function sculptLined(lumps: Lump[], cell: number, melt: number): [Raw, Raw] {
  const wide = cell * 1.85, add = cell * 0.09;
  const thick = lumps.map((l): Lump => ({ ...l, r: typeof l.r === 'number' ? l.r + add : [l.r[0] + add, l.r[1] + add, l.r[2] + add], r2: l.r2 === undefined ? undefined : l.r2 + add }));
  return [sculpt(lumps, cell, melt), sculpt(thick, wide, melt)];
}

/* ---- single forms ---- */

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
const ZERO: V3 = [0, 0, 0], ONE: V3 = [1, 1, 1];
const three = (r: number | V3): V3 => (typeof r === 'number' ? [r, r, r] : r);

function place(g: THREE.BufferGeometry, at: V3, size: V3, turn: V3): Raw {
  g.applyMatrix4(M.compose(P.set(...at), Q.setFromEuler(E.set(...turn)), S.set(...size)));
  g.normalizeNormals();
  const p = g.getAttribute('position'), m: Raw = { p: [...p.array], n: [...g.getAttribute('normal').array], i: g.index ? [...g.index.array] : [...Array(p.count).keys()] };
  g.dispose();
  return m;
}

export const ball = (at: V3, r: number | V3, seg = 10, rings = 7, turn: V3 = ZERO): Raw => place(new THREE.SphereGeometry(1, seg, rings), at, three(r), turn);
/** A part of a ball around its top. The top points to +y before `turn`. */
export const cap = (at: V3, r: number | V3, angle: number, turn: V3 = ZERO, seg = 10, rings = 4): Raw => place(new THREE.SphereGeometry(1, seg, rings, 0, Math.PI * 2, 0, angle), at, three(r), turn);
/** A round form: the profile goes from the bottom to the top as pairs of radius and height. */
export const lathe = (at: V3, profile: readonly (readonly [number, number])[], seg = 12, turn: V3 = ZERO, size: V3 = ONE): Raw => place(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg), at, size, turn);
export const donut = (at: V3, r: number, thick: number, turn: V3 = ZERO, size: V3 = ONE, seg = 14, side = 6): Raw => place(new THREE.TorusGeometry(r, thick, side, seg), at, size, turn);

/** Every triangle gets its own normal, so the form looks cut. `mid` is its middle, for the outline. */
export function cut(m: Raw, mid: V3): Raw {
  const o: Raw = { p: [], n: [], i: [], s: [] };
  for (let t = 0; t < m.i.length; t += 3) {
    const v = [0, 1, 2].map((k): V3 => { const j = m.i[t + k]! * 3; return [m.p[j]!, m.p[j + 1]!, m.p[j + 2]!]; });
    const [a, b, c] = v as [V3, V3, V3];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) continue;
    for (const q of v) {
      const sx = q[0] - mid[0], sy = q[1] - mid[1], sz = q[2] - mid[2], h = Math.hypot(sx, sy, sz) || 1;
      o.i.push(o.p.length / 3); o.p.push(...q); o.n.push(nx / l, ny / l, nz / l); o.s!.push(sx / h, sy / h, sz / h);
    }
  }
  return o;
}
const hash = (a: number, b: number, c: number) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };

export function rock(at: V3, r: number | V3, seed: number, turn: V3 = ZERO, detail = 1): Raw {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.82 + 0.3 * hash(Math.round(x * 50) + seed, Math.round(y * 50), Math.round(z * 50));
    p.setXYZ(i, x * k, y * k, z * k);
  }
  return cut(place(g, at, three(r), turn), at);
}
/** A crystal, an icicle, or a spike with flat sides: from `at` it grows along +y before `turn`. */
export function shard(at: V3, r: number, h: number, turn: V3 = ZERO, seg = 6, point = 0.35): Raw {
  const m = place(new THREE.LatheGeometry([[0.0001, 0], [r * 0.8, 0], [r, h * (1 - point)], [0.0001, h]].map(([a, b]) => new THREE.Vector2(a, b)), seg), at, ONE, turn);
  P.set(0, h * 0.45, 0).applyEuler(E.set(...turn));
  return cut(m, [at[0] + P.x, at[1] + P.y, at[2] + P.z]);
}
function turned(m: Raw, at: V3, turn: V3): Raw {
  E.set(...turn);
  for (let k = 0; k < m.p.length; k += 3) { P.set(m.p[k]!, m.p[k + 1]!, m.p[k + 2]!).applyEuler(E); m.p[k] = P.x + at[0]; m.p[k + 1] = P.y + at[1]; m.p[k + 2] = P.z + at[2]; }
  return cut(m, at);
}
export function star(at: V3, r: number, turn: V3 = ZERO, points = 5): Raw {
  const m: Raw = { p: [0, 0, r * 0.35, 0, 0, -r * 0.35], n: [], i: [] };
  for (let k = 0; k < points * 2; k++) { const a = (k * Math.PI) / points, q = k % 2 ? r * 0.48 : r; m.p.push(Math.sin(a) * q, Math.cos(a) * q, 0); }
  for (let k = 0; k < points * 2; k++) { const a = 2 + k, b = 2 + ((k + 1) % (points * 2)); m.i.push(0, b, a, 1, a, b); }
  return turned(m, at, turn);
}
/** A leaf with two sides. It starts at `at` and hangs along -y before `turn`. */
export function leaf(at: V3, len: number, wide: number, turn: V3 = ZERO): Raw {
  return turned({ p: [0, 0, 0, -wide, -len * 0.42, 0.024, wide, -len * 0.42, 0.024, 0, -len, 0, 0, -len * 0.45, -len * 0.1], n: [], i: [0, 4, 1, 0, 2, 4, 1, 4, 3, 2, 3, 4, 0, 1, 2, 1, 3, 2] }, at, turn);
}

/** A tube through the points. `flat` presses it along its second axis. A radius near 0 at the end makes a point. The start stays open unless `shut` is true. */
export function tube(pts: readonly V3[], radii: readonly number[], seg = 6, smooth = 1, flat = 1, shut = false): Raw {
  const v = pts.map((q) => new THREE.Vector3(...q)), m: Raw = { p: [], n: [], i: [] };
  const curve = new THREE.CatmullRomCurve3(v), n = (pts.length - 1) * smooth;
  const at = (k: number) => (smooth > 1 ? curve.getPoint(k / n) : v[k]!.clone());
  const rad = (k: number) => { const f = (k / n) * (radii.length - 1), a = Math.floor(f), b = Math.min(radii.length - 1, a + 1); return radii[a]! + (radii[b]! - radii[a]!) * (f - a); };
  const up = new THREE.Vector3(), side = new THREE.Vector3(), dir = new THREE.Vector3(), ends: number[][] = [];
  for (let k = 0; k <= n; k++) {
    const q = at(k), a = at(Math.max(0, k - 1)), b = at(Math.min(n, k + 1));
    dir.copy(b).sub(a).normalize();
    if (k === 0) up.set(0, 0, 1);
    up.addScaledVector(dir, -up.dot(dir));
    if (up.lengthSq() < 1e-3) up.set(0, 1, 0).addScaledVector(dir, -dir.y);
    up.normalize(); side.crossVectors(dir, up);
    const r = rad(k), slope = (rad(Math.max(0, k - 1)) - rad(Math.min(n, k + 1))) / (a.distanceTo(b) || 1);
    for (let j = 0; j < seg; j++) {
      const w = (j / seg) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w);
      m.p.push(q.x + (side.x * c + up.x * s * flat) * r, q.y + (side.y * c + up.y * s * flat) * r, q.z + (side.z * c + up.z * s * flat) * r);
      P.copy(side).multiplyScalar(c * flat).addScaledVector(up, s).addScaledVector(dir, slope).normalize();
      m.n.push(P.x, P.y, P.z);
      if (k < n) { const o = k * seg, j2 = (j + 1) % seg; m.i.push(o + j, o + seg + j, o + j2, o + j2, o + seg + j, o + seg + j2); }
    }
    if (((k === 0 && shut) || k === n) && r > 0.004) { const s = k ? 1 : -1; ends.push([k * seg, s, q.x + dir.x * r * 0.4 * s, q.y + dir.y * r * 0.4 * s, q.z + dir.z * r * 0.4 * s, dir.x * s, dir.y * s, dir.z * s]); }
  }
  for (const [ring, s, x, y, z, a, b, c] of ends as [number, number, number, number, number, number, number, number][]) {
    const o = m.p.length / 3; m.p.push(x, y, z); m.n.push(a, b, c);
    for (let j = 0; j < seg; j++) { const j2 = (j + 1) % seg; if (s > 0) m.i.push(ring + j, o, ring + j2); else m.i.push(ring + j, ring + j2, o); }
  }
  return m;
}

/** A cloth with two sides over a grid of points. `f` gives the point for u and v from 0 to 1. */
export function sheet(f: (u: number, v: number) => V3, nu: number, nv: number, thick = 0.012): Raw {
  const g: Raw = { p: [], n: [], i: [] }, a = new THREE.Vector3(), b = new THREE.Vector3(), e = 0.01;
  for (const s of [1, -1]) {
    const o = g.p.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, q = f(u, v), u0 = f(Math.max(0, u - e), v), u1 = f(Math.min(1, u + e), v), v0 = f(u, Math.max(0, v - e)), v1 = f(u, Math.min(1, v + e));
      a.set(u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]).cross(b.set(v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2])).normalize().multiplyScalar(s);
      g.p.push(q[0] + a.x * thick, q[1] + a.y * thick, q[2] + a.z * thick); g.n.push(a.x, a.y, a.z);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = o + j * (nu + 1) + i, l = k + nu + 1;
      if (s > 0) g.i.push(k, k + 1, l + 1, k, l + 1, l); else g.i.push(k, l + 1, k + 1, k, l, l + 1);
    }
  }
  return g;
}
