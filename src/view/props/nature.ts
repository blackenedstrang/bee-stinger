/** Things that grow: flowers with honey, mushrooms that throw the bee into the air, and platforms over the pits. */
import * as THREE from 'three';
import type { Theme } from '../../sim/types';
import { ball, cap, donut, lathe, shard, tube, type Raw, type V3 } from '../models/skin';
import { Prop, Skin, TONES, WOOD_Y, join, moved, once } from './kit';

const PI = Math.PI, { sin, cos, exp, min, max } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/* ---- flowers ---- */

/** n petals of a length and a width. `curl`: the tip bends back. `point`: sharp tip. `rows`: a second, smaller ring. */
interface Bloom { n: number; len: number; wide: number; curl: number; point?: boolean; cut?: boolean; rows?: number; tip: number; petal: number; inner?: number; glow: number; stem: number; heart: number; stamen?: number }
const BLOOMS: Record<Theme, Bloom> = {
  meadow: { n: 9, len: 0.46, wide: 0.125, curl: 0.05, petal: 0xff3f92, tip: 0xffb3d6, glow: 0.2, stem: 0x3f9a2c, heart: 0x8a4a18 },
  crystal: { n: 7, len: 0.5, wide: 0.1, curl: 0, cut: true, rows: 1, petal: 0xff9410, inner: 0xffc23a, tip: 0xffd878, glow: 0.05, stem: 0xc98a2a, heart: 0xff8a1e },
  night: { n: 5, len: 0.5, wide: 0.17, curl: 0.08, point: true, rows: 1, petal: 0xcfc4ff, inner: 0xffe48a, tip: 0xffffff, glow: 0.22, stem: 0x3f9e8a, heart: 0x8a4fd0 },
  lava: { n: 6, len: 0.52, wide: 0.13, curl: 0.2, point: true, petal: 0x25d9dc, tip: 0xd2fff8, glow: 0.35, stem: 0x1f8a8c, heart: 0x0f5f78, stamen: 6 },
  autumn: { n: 12, len: 0.48, wide: 0.08, curl: 0.03, rows: 1, petal: 0x8d43f0, inner: 0xb987ff, tip: 0xd8b8ff, glow: 0.25, stem: 0x7d8a2a, heart: 0x4a2470 },
  mushroom: { n: 6, len: 0.45, wide: 0.17, curl: 0.1, petal: 0xff7a1e, tip: 0xffe08a, glow: 0.45, stem: 0xd8a03a, heart: 0xb0321e, stamen: 5 },
  snow: { n: 8, len: 0.5, wide: 0.13, curl: 0.03, point: true, rows: 1, petal: 0xe81434, inner: 0xffb3bd, tip: 0xff4a58, glow: 0.12, stem: 0x2f8a4a, heart: 0x8a1020 },
  jungle: { n: 5, len: 0.5, wide: 0.22, curl: 0.14, petal: 0xff2f86, tip: 0xffd23c, glow: 0.25, stem: 0x2f9e3a, heart: 0xa01050, stamen: 5 },
  moon: { n: 6, len: 0.5, wide: 0.12, curl: -0.06, point: true, rows: 1, petal: 0xff5cc8, inner: 0x5cf0ff, tip: 0xffd0f4, glow: 0.35, stem: 0x4ab8d8, heart: 0x6a2ab0 },
  hive: { n: 11, len: 0.47, wide: 0.1, curl: 0.06, rows: 1, petal: 0x2f7cff, inner: 0x8ac4ff, tip: 0xbfe0ff, glow: 0.35, stem: 0x3fae6a, heart: 0x1a3a90 },
};
/** The blossom looks up and to the front. */
const LOOK = 0.34;

function flower(theme: Theme) {
  const b = BLOOMS[theme], make = (open: boolean): Skin => {
    const k = new Skin();
    k.add(tube([[0, -6, -0.35], [0.1, -4, -0.3], [-0.08, -2.2, -0.3], [0.05, -0.9, -0.3], [0, -0.22, -0.22], [0, -0.04, -0.06]], [0.085, 0.07, 0.05], 6), { color: b.stem, bone: 0, fur: 0.5, line: true });
    for (const [y, q, l] of [[-0.95, 1, 0.75], [-1.7, -1, 0.95]] as const) k.add(tube([[0, y, -0.3], [0.32 * l * q, y + 0.24, -0.18], [0.72 * l * q, y + 0.22, -0.08], [1.0 * l * q, y - 0.05, -0.02]], [0.03, 0.12 * l, 0.19 * l, 0.17 * l, 0.12 * l, 0.06 * l, 0.003], 5, 2, 0.28), { color: b.stem, bone: 0, fur: 0.6, line: true, paint: (x, _y, _z, c) => c.multiplyScalar(1 + 0.35 * Math.abs(x)) });
    // The blossom is made flat, looks along +z, and then leans back.
    const lean = (m: Raw): Raw => { const c = cos(-LOOK), s = sin(-LOOK); for (const a of [m.p, m.n, m.s]) if (a) for (let i = 0; i < a.length; i += 3) { const y = a[i + 1]!, z = a[i + 2]!; a[i + 1] = y * c - z * s; a[i + 2] = y * s + z * c; } return m; };
    const tipColor = new THREE.Color(b.tip), at = new THREE.Matrix4(), turn = new THREE.Matrix4();
    const petals = (n: number, len: number, wide: number, z: number, color: number, off: number) => {
      const w = open ? wide : wide * 0.8, coat = { color, bone: 1, line: true, glow: b.glow, paint: (_x: number, y: number, _z: number, c: THREE.Color) => { c.lerp(tipColor, max(0, y / len - 0.45) * 1.3); } };
      const many = n * (b.rows ? 2 : 1) > 9;
      for (let i = 0; i < n; i++) {
        // Each petal is made upright along +y. Then it goes to its place on the ring.
        const m = b.cut ? shard([0, 0, 0], w, len, [0, 0, 0], 4, 0.55)
          : tube(open ? [[0, 0, 0], ...(many ? [] : [[0, len * 0.45, 0.07] as const]), [0, len * 0.72, 0.06 - b.curl * 0.4], [0, len, 0.02 - b.curl]] : [[0, 0, 0], ...(many ? [] : [[0, len * 0.35, -0.08] as const]), [0, len * 0.7, -0.05], [0, len * 0.95, 0.04]], [w * 0.45, ...(many ? [] : [w * 0.95]), w, b.point ? 0.004 : w * 0.5], many ? 5 : 6, 1, 0.3);
        const skin = new Skin().add(m, coat).build(), col = skin.body.getAttribute('color').array;
        at.makeRotationZ(-((i + off) / n) * PI * 2).multiply(turn.makeTranslation(0, 0.05, z)).multiply(turn.makeRotationX(open ? (b.cut ? 0.22 : 0.05) : 1.3));
        k.add(lean({ ...moved(m, at), c: [...col] }), { bone: 1, line: z === 0, glow: b.glow, fur: b.cut ? 0 : 0.35, gloss: b.cut ? 0.4 : 0 });
      }
    };
    petals(b.n, b.len, b.wide, 0, b.petal, 0);
    if (b.rows) petals(b.n, b.len * 0.62, b.wide * 0.8, 0.05, b.inner ?? b.petal, 0.5);
    k.add(lean(cap([0, 0, -0.03], [0.17, 0.17, 0.12], PI / 2, [-PI / 2, 0, 0], 7, 1)), { color: b.stem, bone: 1 });
    k.add(lean(cap([0, 0, 0.02], [0.19, 0.12, 0.19], PI / 2, [PI / 2, 0, 0], 11, 2)), { color: b.heart, bone: 1, fur: 0.8 });
    // The honey: a golden ball with a drop that hangs over the edge.
    k.add(lean(cap([0, 0, 0.09], [0.155, 0.16, 0.155], PI / 2, [PI / 2, 0, 0], 10, 3)), { color: 0xffa516, bone: 2, gloss: 1, glow: 0.45, line: true });
    k.add(tube([[0, -0.01, 0.2], [0, -0.13, 0.27], [0, -0.26, 0.25]], [0.05, 0.035, 0.062], 6, 1), { color: 0xffb01c, bone: 2, gloss: 1, glow: 0.45, line: true });
    if (b.stamen) for (let i = 0; i < b.stamen; i++) { const a = (i / b.stamen) * PI * 2 + 0.3, x = sin(a), y = cos(a); k.add(lean(tube([[x * 0.1, y * 0.1, 0.05], [x * 0.17, y * 0.17, 0.24], [x * 0.24, y * 0.24, 0.33]], [0.012, 0.012, 0.03], 4)), { color: 0xfff0a0, bone: 2, glow: 0.7 }); }
    return k;
  };
  return once(`flower-${theme}`, () => join(make(true), make(false)));
}

/** stem: length for a flower on a platform. Without it, the stem is 6 m long and ends in the ground. */
export function makeFlower(theme: Theme, stem = 0) {
  const p = new Prop(flower(theme)); let shut = -1, last = 0; const seed = Math.random() * 9;
  return {
    root: p.mesh,
    set(s: { full: boolean; time: number }): void {
      const goal = s.full ? 0 : 1, dt = min(0.1, max(0, s.time - last)); last = s.time;
      shut = shut < 0 ? goal : shut + max(-dt * 2.2, min(dt * 5, goal - shut));
      const t = s.time + seed, e = shut * shut * (3 - 2 * shut), sway = sin(t * 1.5) * 0.028, side = cos(t * 1.1) * 0.02, pop = 1 + 0.045 * sin(t * 3.2) * (1 - e) + 0.35 * sin(shut * PI), z = max(0.001, (1 - e) * (1 + 0.12 * sin(t * 4)));
      if (stem) p.move(0, 0, 0, 0, 0, 0, 0, 1, stem / 6, 1); else p.move(0, 0, -5, -0.3, side, 0, sway);
      // The blossom sits on the stem, so it moves with the end of it.
      const dx = stem ? 0 : -sin(sway) * 5, dz = stem ? 0 : sin(side) * 5; p.move(1, 0, 0, 0, side * 3 + 0.5 * e, 0, sway * 3, pop, pop, pop, dx, -0.12 * e, dz); p.move(2, 0, 0, 0, side * 3, 0, sway * 3, z, z, z, dx, 0, dz);
      p.morph = e; p.grey = 0.92 * e; p.glow = (1 - e) * (1 + 0.35 * sin(t * 3.2));
    },
  };
}

/* ---- the mushroom that bounces ---- */

export function makeBouncer(theme: Theme) {
  const c = TONES[theme], p = new Prop(once(`bouncer-${theme}`, () => {
    const k = new Skin();
    k.add(lathe([0, -0.5, 0], [[0.95, 0], [0.78, 0.45], [0.62, 0.56], [0.001, 0.58]], 14), { color: 0xf7e8c8, bone: 0, fur: 0.6, line: true });
    // A steel spring looks out under the cap.
    for (const y of [0.12, 0.23]) k.add(donut([0, y, 0], 0.95, 0.06, [PI / 2, 0.05, 0], [1, 1, 1], 14, 5), { color: 0xc8d4e4, bone: 1, gloss: 0.8 });
    const rim = 1.5;
    k.add(lathe([0, 0.18, 0], [[0.3, 0.14], [1.0, 0.13], [1.36, 0.1], [rim, 0.15], [1.44, 0.22], [1.2, 0.31], [0.8, 0.39], [0.4, 0.42], [0.001, 0.425]], 21), { color: c.cap, bone: 1, line: true, gloss: 0.15, glow: 0.18, paint: (_x, y, _z, q) => { if (y < 0.3) q.set(0xfff0d0); } });
    for (const [r, n, s, o] of [[1.17, 7, 0.17, 0], [0.62, 4, 0.2, 0.5], [0, 1, 0.26, 0]] as const) for (let i = 0; i < n; i++) { const a = ((i + o) / n) * PI * 2, tilt = r * 0.42; k.add(cap([sin(a) * r, 0.18 + 0.42 - r * r * 0.092 - (r > 1 ? 0.0 : 0.005), cos(a) * r], [s, 0.035, s], PI / 2, [cos(a) * tilt, 0, -sin(a) * tilt], 9, 2), { color: c.dots, bone: 1, glow: 0.3 }); }
    return join(k);
  }));
  return {
    root: p.mesh,
    set(s: { t: number }): void {
      const f = exp(-s.t * 3.6), w = f * cos(s.t * 17), y = 1 - 0.62 * w, wide = 1 + 0.2 * w, idle = 0.03 * sin(performance.now() * 0.003);
      p.move(0, 0, 0, 0, 0, 0, 0, 1 + 0.06 * w, 1, 1 + 0.06 * w); p.move(1, 0, 0.08, 0, f * 0.16 * sin(s.t * 12), 0, f * 0.2 * sin(s.t * 10 + 1), wide - idle * 0.3, y + idle, wide - idle * 0.3); p.glow = 1 + 3 * f;
    },
  };
}

/* ---- platforms ---- */

function island(w: number, d: number, tones: { top: number; side: number; under: number; trim: number }): Raw {
  const N = 24, m: Raw = { p: [], n: [], i: [], c: [] }, rings: [number, number, number][] = [[0.001, 0, 0], [0.9, 0, 0], [0.97, -0.03, 1], [1, -0.12, 1], [0.99, -0.26, 1], [0.93, -0.34, 2], [0.86, -0.62, 2], [0.62, -1.0, 3], [0.3, -1.3, 3], [0.001, -1.4, 3]];
  const col = [tones.top, tones.trim, tones.side, tones.under].map((v) => [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255].map((q) => Math.pow(q, 2.2)));
  const at = (k: number, i: number): V3 => { const [s, y] = rings[k]!, a = (i / N) * PI * 2, e = mix(0.62, 1, max(0, -y) / 1.4), bump = y < -0.4 ? 1 + 0.09 * sin(i * 2.6 + k * 2) : 1, x = Math.sign(cos(a)) * Math.pow(Math.abs(cos(a)), e), z = Math.sign(sin(a)) * Math.pow(Math.abs(sin(a)), e); return [(x * w * s * bump) / 2, y, (z * d * s * bump) / 2]; };
  for (let k = 0; k < rings.length - 1; k++) {
    // Each color has its own ring of points, so the borders are sharp.
    const o = m.p.length / 3, c = col[rings[k + 1]![2]]!;
    for (const q of [k, k + 1]) for (let i = 0; i < N; i++) {
      const p = at(q, i), a = at(max(0, q - 1), i), b = at(min(rings.length - 1, q + 1), i), dy = a[1] - b[1], out = Math.hypot(b[0], b[2]) - Math.hypot(a[0], a[2]), l = Math.hypot(p[0], p[2]) || 1, nl = Math.hypot(dy, out) || 1;
      m.p.push(...p); const flat = q <= 1; m.n.push(flat ? 0 : ((p[0] / l) * dy) / nl, flat ? 1 : out / nl, flat ? 0 : ((p[2] / l) * dy) / nl); m.c!.push(...c);
    }
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; m.i.push(o + i, o + j, o + N + i, o + j, o + N + j, o + N + i); }
  }
  return m;
}

export function makePad(theme: Theme, w: number, d: number) {
  const c = TONES[theme], p = new Prop(once(`pad-${theme}-${w}-${d}`, () => {
    const k = new Skin(), cut = theme === 'crystal' || theme === 'snow';
    k.add(island(w, d, { ...c, trim: theme === 'snow' ? 0xffffff : c.top }), { bone: 0, fur: 0.9, line: true, glow: theme === 'snow' || theme === 'hive' ? 0 : 0.12 });
    // A bright band around the edge, and roots, ice, or crystals below.
    for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + 0.4, x = cos(a) * w * 0.3, z = sin(a) * d * 0.3, h = 0.55 + 0.35 * ((i * 7) % 3); if (cut) k.add(shard([x, -0.75, z], 0.16, h, [PI, 0, 0], 5, 0.7), { color: c.side, bone: 0, line: true, glow: 0.4, gloss: 0.4 }); else k.add(tube([[x, -0.7, z], [x * 1.1 + 0.08, -0.8 - h * 0.6, z * 1.1], [x * 0.95, -0.8 - h, z]], [0.11, 0.07, 0.004], 5), { color: c.under, bone: 0, line: true, fur: 0.6, crack: WOOD_Y }); }
    for (const [q, v] of [[-1, -1], [1, 1], [-1, 1], [1, -1]] as const) { const x = q * w * 0.41, z = v * d * 0.41; k.add(ball([x, 0.0, z], [0.17, 0.12, 0.17], 7, 4), { color: c.trim, bone: 0, line: true, glow: 0.8, gloss: 0.6 }); }
    return join(k);
  }));
  return { root: p.mesh, set(): void { /* It does not change. */ } };
}
