/** The tools that all worlds and all props share: random numbers, colors, a fast mesh builder, and the painted material. */
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeShader, seeThrough } from '../see';

export type Rng = () => number;
export function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const step = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const hash = (x: number, y: number, z: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise from -1 to 1. */
export function noise(x: number, y: number, z = 0): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - ix), v = f(y - iy), w = f(z - iz);
  const at = (k: number) => lerp(lerp(hash(ix, iy, k), hash(ix + 1, iy, k), u), lerp(hash(ix, iy + 1, k), hash(ix + 1, iy + 1, k), u), v);
  return (w === 0 ? at(iz) : lerp(at(iz), at(iz + 1), w)) * 2 - 1;
}
export const fbm = (x: number, y: number, z = 0): number => (noise(x, y, z) + 0.5 * noise(x * 2.1 + 7, y * 2.1 + 3, z * 2.1) + 0.25 * noise(x * 4.3 + 1, y * 4.3 + 9, z * 4.3)) / 1.75;

/* Colors are plain sRGB numbers from 0 to 1. The shader makes them linear. */
export type Col = readonly [number, number, number];
export const hex = (h: number): Col => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
export const mix = (a: Col, b: Col, t: number): Col => { const k = clamp(t); return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; };
export const mul = (a: Col, k: number): Col => [clamp(a[0] * k), clamp(a[1] * k), clamp(a[2] * k)];
export const pick = <T>(list: readonly T[], r: number): T => list[Math.min(list.length - 1, Math.floor(r * list.length))]!;
export const linear = (h: number): THREE.Color => new THREE.Color(h);

/** A small painted model that a Mesher copies many times. c: r, g, b, glow. s: how far it sways in the wind, and a phase. */
export interface Part { p: Float32Array; n: Float32Array; c: Float32Array; s: Float32Array; i: Uint32Array }
type Fn<T> = T | ((x: number, y: number, z: number, nx: number, ny: number, nz: number) => T);
const val = <T>(f: Fn<T>, x: number, y: number, z: number, nx: number, ny: number, nz: number): T =>
  typeof f === 'function' ? (f as (x: number, y: number, z: number, nx: number, ny: number, nz: number) => T)(x, y, z, nx, ny, nz) : f;

export function paint(geo: THREE.BufferGeometry, color: Fn<Col>, glow: Fn<number> = 0, sway: Fn<number> = 0): Part {
  const p = geo.getAttribute('position'), n = geo.getAttribute('normal'), count = p.count;
  const out: Part = { p: new Float32Array(count * 3), n: new Float32Array(count * 3), c: new Float32Array(count * 4), s: new Float32Array(count * 2), i: new Uint32Array(0) };
  for (let k = 0; k < count; k++) {
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k), nx = n.getX(k), ny = n.getY(k), nz = n.getZ(k), c = val(color, x, y, z, nx, ny, nz);
    out.p.set([x, y, z], k * 3); out.n.set([nx, ny, nz], k * 3);
    out.c.set([c[0], c[1], c[2], val(glow, x, y, z, nx, ny, nz)], k * 4);
    out.s[k * 2] = val(sway, x, y, z, nx, ny, nz);
  }
  const idx = geo.getIndex();
  if (idx) out.i = Uint32Array.from(idx.array); else { out.i = new Uint32Array(count); for (let k = 0; k < count; k++) out.i[k] = k; }
  geo.dispose();
  return out;
}

const m0 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), e0 = new THREE.Euler(), v0 = new THREE.Vector3(), s0 = new THREE.Vector3();
/** A matrix from a place, a turn, and a size. The result is valid until the next call. */
export function at(x: number, y: number, z: number, ry = 0, s = 1, sy = s, rx = 0, rz = 0): THREE.Matrix4 {
  return m0.compose(v0.set(x, y, z), q0.setFromEuler(e0.set(rx, ry, rz, 'YXZ')), s0.set(s, sy, s));
}

/** Collects many painted parts in one geometry. */
export class Mesher {
  private p = new Float32Array(3 * 2048); private n = new Int8Array(4 * 2048); private c = new Uint8Array(4 * 2048); private s = new Uint8Array(4 * 2048); private i = new Uint32Array(3 * 4096);
  verts = 0; indices = 0;
  private room(v: number, i: number): void {
    if (this.verts + v > this.p.length / 3) {
      const size = Math.max(this.verts + v, (this.p.length / 3) * 2);
      const p = new Float32Array(size * 3), n = new Int8Array(size * 4), c = new Uint8Array(size * 4), s = new Uint8Array(size * 4);
      p.set(this.p); n.set(this.n); c.set(this.c); s.set(this.s); this.p = p; this.n = n; this.c = c; this.s = s;
    }
    if (this.indices + i > this.i.length) { const a = new Uint32Array(Math.max(this.indices + i, this.i.length * 2)); a.set(this.i); this.i = a; }
  }
  /** One corner. The normal has the length 1. Returns its number. */
  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: Col, glow = 0, sway = 0, phase = 0): number {
    this.room(1, 0);
    const k = this.verts++;
    this.p[k * 3] = x; this.p[k * 3 + 1] = y; this.p[k * 3 + 2] = z;
    this.n[k * 4] = nx * 127; this.n[k * 4 + 1] = ny * 127; this.n[k * 4 + 2] = nz * 127;
    this.c[k * 4] = clamp(c[0]) * 255; this.c[k * 4 + 1] = clamp(c[1]) * 255; this.c[k * 4 + 2] = clamp(c[2]) * 255; this.c[k * 4 + 3] = clamp(glow) * 255;
    this.s[k * 4] = clamp(sway) * 255; this.s[k * 4 + 1] = (phase - Math.floor(phase)) * 255;
    return k;
  }
  tri(a: number, b: number, c: number): void { this.room(0, 3); this.i[this.indices++] = a; this.i[this.indices++] = b; this.i[this.indices++] = c; }
  /** Copies a part. `tint` multiplies its colors, `ao` makes its foot darker up to that height. */
  add(part: Part, m: THREE.Matrix4, tint?: Col, phase = 0, glow = 1): this {
    const e = m.elements, count = part.p.length / 3, base = this.verts;
    this.room(count, part.i.length);
    const lx = 1 / (e[0]! ** 2 + e[1]! ** 2 + e[2]! ** 2 || 1), ly = 1 / (e[4]! ** 2 + e[5]! ** 2 + e[6]! ** 2 || 1), lz = 1 / (e[8]! ** 2 + e[9]! ** 2 + e[10]! ** 2 || 1);
    const sway = Math.sqrt(1 / ly), tr = tint ? tint[0] : 1, tg = tint ? tint[1] : 1, tb = tint ? tint[2] : 1, ph = (phase - Math.floor(phase)) * 255;
    for (let k = 0; k < count; k++) {
      const x = part.p[k * 3]!, y = part.p[k * 3 + 1]!, z = part.p[k * 3 + 2]!, o = base + k;
      this.p[o * 3] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
      this.p[o * 3 + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
      this.p[o * 3 + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
      const a = part.n[k * 3]! * lx, b = part.n[k * 3 + 1]! * ly, c = part.n[k * 3 + 2]! * lz;
      const nx = e[0]! * a + e[4]! * b + e[8]! * c, ny = e[1]! * a + e[5]! * b + e[9]! * c, nz = e[2]! * a + e[6]! * b + e[10]! * c, l = 127 / (Math.hypot(nx, ny, nz) || 1);
      this.n[o * 4] = nx * l; this.n[o * 4 + 1] = ny * l; this.n[o * 4 + 2] = nz * l;
      this.c[o * 4] = clamp(part.c[k * 4]! * tr) * 255; this.c[o * 4 + 1] = clamp(part.c[k * 4 + 1]! * tg) * 255; this.c[o * 4 + 2] = clamp(part.c[k * 4 + 2]! * tb) * 255; this.c[o * 4 + 3] = clamp(part.c[k * 4 + 3]! * glow) * 255;
      this.s[o * 4] = clamp(part.s[k * 2]! * sway) * 255; this.s[o * 4 + 1] = ph;
    }
    for (let k = 0; k < part.i.length; k++) this.i[this.indices + k] = part.i[k]! + base;
    this.verts += count; this.indices += part.i.length;
    return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), v = this.verts;
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, v * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.n.slice(0, v * 4), 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, v * 4), 4, true));
    g.setAttribute('aSway', new THREE.BufferAttribute(this.s.slice(0, v * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(v < 65536 ? Uint16Array.from(this.i.subarray(0, this.indices)) : this.i.slice(0, this.indices), 1));
    g.computeBoundingSphere();
    return g;
  }
  /** Gives the collected shape back as a part, to build a model from models. */
  part(): Part {
    const v = this.verts, out: Part = { p: this.p.slice(0, v * 3), n: new Float32Array(v * 3), c: new Float32Array(v * 4), s: new Float32Array(v * 2), i: this.i.slice(0, this.indices) };
    for (let k = 0; k < v; k++) {
      for (let j = 0; j < 3; j++) out.n[k * 3 + j] = this.n[k * 4 + j]! / 127;
      for (let j = 0; j < 4; j++) out.c[k * 4 + j] = this.c[k * 4 + j]! / 255;
      out.s[k * 2] = this.s[k * 4]! / 255;
    }
    return out;
  }
}
export const join = (...parts: (Part | [Part, THREE.Matrix4] | [Part, THREE.Matrix4, Col])[]): Part => {
  const m = new Mesher();
  for (const q of parts) if (Array.isArray(q)) m.add(q[0], q[1], q[2]); else m.add(q, IDENTITY);
  return m.part();
};
const IDENTITY = new THREE.Matrix4();
/** A copy of `at` that stays valid, for lists of parts. */
export const put = (x: number, y: number, z: number, ry = 0, s = 1, sy = s, rx = 0, rz = 0): THREE.Matrix4 => at(x, y, z, ry, s, sy, rx, rz).clone();

/* ---- Shapes ---- */
const clean = (g: THREE.BufferGeometry): THREE.BufferGeometry => { g.deleteAttribute('uv'); return g; };
export const flat = (g: THREE.BufferGeometry): THREE.BufferGeometry => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return clean(f); };
/** A ball with bumps. `sharp` gives it flat faces like a rock. */
export function blob(r: number, detail: number, bump = 0, seed = 0, sharp = false, freq = 1.4): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.getAttribute('position');
  for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), d = r * (1 + bump * fbm(x * freq + seed, y * freq + seed * 0.7, z * freq + 3.3)); p.setXYZ(k, x * d, y * d, z * d); }
  if (sharp) return flat(g);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const s = mergeVertices(g, 1e-4); s.computeVertexNormals(); return s;
}
export const lathe = (points: readonly (readonly [number, number])[], seg = 10): THREE.BufferGeometry => clean(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg));
export const cyl = (top: number, bottom: number, h: number, seg = 8, open = false): THREE.BufferGeometry => clean(new THREE.CylinderGeometry(top, bottom, h, seg, 1, open).translate(0, h / 2, 0));
export const box = (w: number, h: number, d: number): THREE.BufferGeometry => clean(new THREE.BoxGeometry(w, h, d));
/** A box with cut edges, so that light plays on it. */
export function chunky(w: number, h: number, d: number, cut = 0.08): THREE.BufferGeometry {
  const s = new THREE.Shape(), x = w / 2 - cut, y = h / 2 - cut;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y);
  return clean(new THREE.ExtrudeGeometry(s, { depth: d - cut * 2, bevelEnabled: true, bevelThickness: cut, bevelSize: cut, bevelSegments: 1, steps: 1 }).translate(0, 0, -d / 2 + cut));
}
/** A tube along points, with a radius for each point. */
export function tube(points: readonly (readonly [number, number, number])[], radii: readonly number[], seg = 6): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3();
  points.forEach((p, k) => {
    const u = points[Math.max(0, k - 1)]!, w = points[Math.min(points.length - 1, k + 1)]!;
    t.set(w[0] - u[0], w[1] - u[1], w[2] - u[2]).normalize(); up.set(Math.abs(t.x) > 0.9 ? 0 : 1, 0, Math.abs(t.x) > 0.9 ? 1 : 0);
    a.crossVectors(t, up).normalize(); b.crossVectors(t, a);
    for (let j = 0; j < seg; j++) { const f = (j / seg) * Math.PI * 2, c = Math.cos(f) * radii[k]!, s = Math.sin(f) * radii[k]!; pos.push(p[0] + a.x * c + b.x * s, p[1] + a.y * c + b.y * s, p[2] + a.z * c + b.z * s); }
    if (k) for (let j = 0; j < seg; j++) { const o = (k - 1) * seg, j1 = (j + 1) % seg; idx.push(o + j, o + j1, o + j + seg, o + j1, o + j1 + seg, o + j + seg); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** A leaf that grows up from the root, bends toward +z, and has a fold in the middle. `wide` gives half the width for t from 0 to 1. */
export function leaf(len: number, wide: (t: number) => number, bend: number, seg = 4, fold = 0.25, lean = 0.1): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = []; let y = 0, z = 0;
  for (let k = 0; k <= seg; k++) {
    const t = k / seg, a = lean + bend * t, w = wide(t);
    if (k) { y += Math.cos(a) * (len / seg); z += Math.sin(a) * (len / seg); }
    const fy = Math.sin(a) * w * fold, fz = -Math.cos(a) * w * fold;
    pos.push(-w, y + fy, z + fz, 0, y, z, w, y + fy, z + fz);
    if (k) { const o = (k - 1) * 3; idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o + 1, o + 2, o + 4, o + 2, o + 5, o + 4); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Many small leaves around a middle. All normals point outward, so a crown looks soft and round. */
export function foliage(m: Mesher, cx: number, cy: number, cz: number, rx: number, ry: number, count: number, size: number, colors: readonly Col[], rnd: Rng, dark = 0.45, glow = 0): void {
  for (let k = 0; k < count; k++) {
    const h = 1 - 2 * ((k + 0.5) / count), f = k * 2.39996 + rnd() * 0.5, w = Math.sqrt(1 - h * h), nx = w * Math.cos(f), nz = w * Math.sin(f), d = 0.94 + rnd() * 0.22;
    const x = cx + nx * rx * d, y = cy + h * ry * d, z = cz + nz * rx * d, a = rnd() * 6.283, s = size * (0.7 + rnd() * 0.6);
    // Two axes across the direction outward, turned by a random angle and tilted a little.
    const ux = -Math.sin(f), uz = Math.cos(f), vx = -h * Math.cos(f), vy = w, vz = -h * Math.sin(f), c = Math.cos(a), n = Math.sin(a), tilt = (rnd() - 0.3) * 0.9;
    const ax = (ux * c + vx * n) * s, ay = vy * n * s, az = (uz * c + vz * n) * s, bx = (-ux * n + vx * c + nx * tilt) * s, by = (vy * c + h * tilt) * s, bz = (-uz * n + vz * c + nz * tilt) * s;
    const col = mul(pick(colors, rnd()), lerp(dark, 1.08, clamp(h * 0.5 + 0.55)) * (0.88 + rnd() * 0.24)), ph = rnd(), sw = 0.05;
    const p0 = m.vertex(x - bx, y - by, z - bz, nx, h, nz, mul(col, 0.8), glow, sw, ph), p1 = m.vertex(x + ax * 0.62, y + ay * 0.62, z + az * 0.62, nx, h, nz, col, glow, sw, ph);
    const p2 = m.vertex(x + bx, y + by, z + bz, nx, h, nz, mul(col, 1.12), glow, sw * 1.8, ph), p3 = m.vertex(x - ax * 0.62, y - ay * 0.62, z - az * 0.62, nx, h, nz, col, glow, sw, ph);
    m.tri(p0, p1, p2); m.tri(p0, p2, p3);
  }
}

/* ---- Materials ---- */
export interface Clock { uTime: { value: number }; uEye: { value: THREE.Vector3 }; uRim: { value: THREE.Color }; uWind: { value: number } }
export const makeClock = (rim = 0x000000, wind = 1): Clock => ({ uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, uRim: { value: new THREE.Color(rim) }, uWind: { value: wind } });

const VERT_COLOR = /* glsl */`
  vColor = vec4( 1.0 );
  vColor = color;
  #ifdef USE_INSTANCING_COLOR
    vColor.rgb *= instanceColor.rgb;
  #endif
  vColor.rgb = pow( vColor.rgb, vec3( 2.2 ) );
`;
const VERT_SWAY = /* glsl */`
  vec3 transformed = vec3( position );
  #ifdef SWAY
  {
    vec3 wp = position;
    #ifdef USE_INSTANCING
      wp = instanceMatrix[ 3 ].xyz;
    #endif
    float w = aSway.x * uWind;
    float t = uTime * 1.5 + wp.x * 0.33 + wp.z * 0.27 + aSway.y * 6.283;
    transformed.x += ( sin( t ) + 0.35 * sin( t * 2.7 ) ) * w * 0.5;
    transformed.z += cos( t * 0.8 ) * w * 0.35;
    #ifdef USE_INSTANCING
      // The grass bends away from the bee.
      vec3 dv = wp - uEye; float dd = length( dv );
      float push = aSway.x * smoothstep( 2.6, 0.4, dd );
      transformed.y -= push * 0.7;
    #endif
  }
  #endif
`;
export interface PaintOptions { soft?: boolean; map?: THREE.Texture; glowMap?: THREE.Texture; glow?: number; wrap?: number; rim?: number }
/**
 * The material of nearly everything: Lambert light that wraps softly around the form, painted colors, a glow from the alpha of the color,
 * and a rim of light at the edge. `soft` is for leaves: two sides, and they sway.
 */
export function painted(clock: Clock, o: PaintOptions = {}): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: o.soft ? THREE.DoubleSide : THREE.FrontSide, map: o.map ?? null, emissiveMap: o.glowMap ?? null, emissive: o.glowMap ? 0xffffff : 0x000000 });
  const wrap = o.wrap ?? 0.3, glow = (o.glow ?? 1.6).toFixed(2), rim = (o.rim ?? 1).toFixed(2);
  if (o.soft) mat.defines = { SWAY: 1 };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, clock);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSway;\nuniform float uTime;\nuniform float uWind;\nuniform vec3 uEye;')
      .replace('#include <color_vertex>', VERT_COLOR).replace('#include <begin_vertex>', VERT_SWAY);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim;\nuniform float uTime;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb;')
      .replace('#include <normal_fragment_begin>', o.soft ? THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0') : '#include <normal_fragment_begin>')
      .replace('#include <emissivemap_fragment>', `
        ${o.glowMap ? 'totalEmissiveRadiance = texture2D( emissiveMap, vEmissiveMapUv ).rgb * vColor.a * ( 1.6 + 0.5 * sin( uTime * 1.3 + vViewPosition.z * 0.2 ) );' : `totalEmissiveRadiance += diffuseColor.rgb * vColor.a * ${glow};`}
        float rimK = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
        totalEmissiveRadiance += uRim * rimK * rimK * rimK * ${rim} * ( 0.25 + diffuseColor.rgb );`)
      .replace('#include <lights_lambert_pars_fragment>', THREE.ShaderChunk.lights_lambert_pars_fragment.replace('saturate( dot( geometryNormal, directLight.direction ) )', `saturate( dot( geometryNormal, directLight.direction ) * ${(1 - wrap).toFixed(2)} + ${wrap.toFixed(2)} )`));
    if (!o.map) seeShader(s, true);
  };
  mat.customProgramCacheKey = () => `paint-${!!o.soft}-${!!o.map}-${!!o.glowMap}-${wrap}-${glow}-${rim}`;
  // The ground and the walls stay whole. Plants and single things can get a hole.
  return o.map ? mat : seeThrough(mat);
}

/** The parts that a shader of our own needs for the fog and for the right output colors. */
export const FOG_V = 'varying float vFog;';
export const FOG_F = 'uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying float vFog;';
export function shaded(clock: Clock | null, uniforms: Record<string, THREE.IUniform>, vert: string, frag: string, o: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    fog: true, transparent: true, depthWrite: false, ...o,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniforms },
    vertexShader: `uniform float uTime; uniform vec3 uEye; ${FOG_V}\n${vert}`,
    // For added light the fog makes the light weaker. For all else it mixes in the color of the fog.
    fragmentShader: `uniform float uTime; ${FOG_F}\n${frag.replace('OUT;', `
      float fogK = smoothstep( fogNear, fogFar, vFog );
      ${o.blending === THREE.AdditiveBlending ? 'gl_FragColor.a *= 1.0 - fogK;' : ''}
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      ${o.blending === THREE.AdditiveBlending ? '' : 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogK );'}`)}`,
  });
  if (clock) { mat.uniforms.uTime = clock.uTime; mat.uniforms.uEye = clock.uEye; }
  else { mat.uniforms.uTime ??= { value: 0 }; mat.uniforms.uEye ??= { value: new THREE.Vector3() }; }
  return mat;
}

/* ---- Textures that are painted at the start ---- */
export function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** A picture that repeats without a seam. `f` gives a value from 0 to 1 for a place on a ring. */
export function tiling(size: number, f: (u: number, v: number) => Col, srgb = true): THREE.DataTexture {
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const c = f(x / size, y / size), o = (y * size + x) * 4; d[o] = clamp(c[0]) * 255; d[o + 1] = clamp(c[1]) * 255; d[o + 2] = clamp(c[2]) * 255; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
/** Noise that repeats after `n` cells. */
export function ringNoise(u: number, v: number, n: number, seed = 0): number {
  const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y), f = (t: number) => t * t * (3 - 2 * t), a = f(x - ix), b = f(y - iy), w = (i: number) => ((i % n) + n) % n;
  return lerp(lerp(hash(w(ix), w(iy), seed), hash(w(ix + 1), w(iy), seed), a), lerp(hash(w(ix), w(iy + 1), seed), hash(w(ix + 1), w(iy + 1), seed), a), b);
}
/** Cells that repeat: the distance to the nearest point and the distance to the border between two cells. */
export function ringCells(u: number, v: number, n: number, seed = 0): [number, number, number] {
  const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y); let a = 9, b = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = (((ix + i) % n) + n) % n, cy = (((iy + j) % n) + n) % n, d = Math.hypot(ix + i + hash(cx, cy, seed) - x, iy + j + hash(cx, cy, seed + 9) - y);
    if (d < a) { b = a; a = d; id = hash(cx, cy, seed + 17); } else if (d < b) b = d;
  }
  return [a, b - a, id];
}

/** Frees everything below a node. */
export function freeAll(root: THREE.Object3D, keep: ReadonlySet<unknown> = new Set()): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !keep.has(m.geometry)) m.geometry.dispose();
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    for (const mat of m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []) {
      if (keep.has(mat)) continue;
      const l = mat as THREE.MeshLambertMaterial; l.map?.dispose(); l.emissiveMap?.dispose();
      for (const u of Object.values((mat as THREE.ShaderMaterial).uniforms ?? {})) if (u?.value?.isTexture) (u.value as THREE.Texture).dispose();
      mat.dispose();
    }
    const l = o as THREE.DirectionalLight; if (l.isDirectionalLight) l.dispose();
  });
}
