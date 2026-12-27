/** Colors and clothes: how a bear looks in each world, and the ten bosses. */
import { Color } from 'three';
import type { BossKind, Theme } from '../../sim/types';
import { ball, cap, donut, lathe, leaf, rock, shard, sheet, star, tube, Skin, type Coat, type V3 } from './skin';
import { B, type Shape } from './bones';
import { lamp, soft, SIDES, type Clay, type Colors } from './bear';
import type { Paint } from './material';

export interface Look { colors: Colors; paint?: Paint; shape?: Partial<Shape>; glass?: [number, number]; dress(m: Clay): void }

const TAU = Math.PI * 2, HOT = new Color(0xff8a1e);
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/* ---- clothes ---- */

const cloth = (x: number, y: number, z: number, o: number[], top: number, bottom: number) => { void x; void z; const t = soft(top - 0.15, top - 0.5, y), u = soft(top - 0.45, bottom + 0.2, y); o[0] = B.chest; o[1] = 1 - t; o[2] = B.clothA; o[3] = t * (1 - u); o[4] = B.clothB; o[5] = t * u; };

function sleepCap(m: Clay, color: number, trim: number, lampToo = false): void {
  const { k, f } = m, H = f.H, u = f.hs;
  const bone: Coat['bone'] = (x, y, _z, o) => { const t = soft(0.02, 0.22, (x - H(0, 0, 0)[0]) / u) * soft(0.35, 0.55, (y - H(0, 0, 0)[1]) / u); o[0] = B.head; o[1] = 1 - t; o[2] = B.hat; o[3] = t; };
  k.add(tube([H(0, 0.24, 0.04), H(0.0, 0.42, 0.06), H(0.09, 0.6, 0.09), H(0.29, 0.68, 0.1), H(0.47, 0.54, 0.1), H(0.53, 0.36, 0.08)], [0.33, 0.27, 0.19, 0.13, 0.08, 0.04].map((r) => r * u), 9, 2), { color, bone, line: true, fur: 0.3 });
  k.add(donut(H(0, 0.255, 0.03), 0.315 * u, 0.062 * u, [Math.PI / 2 - 0.12, 0, 0], [1, 1, 1], 13, 5), { color: trim, bone: B.head, fur: 0.9, line: true });
  k.add(ball(H(0.54, 0.3, 0.07), 0.095 * u, 7, 5), { color: trim, bone: B.hat, fur: 0.9, line: true });
  if (!lampToo) for (const [x, y, z, r] of [[-0.1, 0.47, -0.2, 0.06], [0.1, 0.43, -0.22, 0.045], [0.2, 0.68, -0.06, 0.045]] as const) k.add(star(H(x, y, z), r * u, [-0.4, 0, x]), { color: 0xffe15a, bone, glow: 0.5 });
}

function scarf(m: Clay, a: number, b: number): void {
  const { k, s } = m, bat = s.bat, y = bat ? 0.93 : 1.63, r = bat ? 0.17 : 0.3 * Math.max(1, s.chest * 0.92), t = bat ? 0.055 : 0.1, z = bat ? -0.04 : -0.06;
  k.add(donut([0, y, z], r, t, [Math.PI / 2 - 0.15, 0, 0], [1, 1.05, 1], 14, 6), { color: a, bone: B.chest, fur: 0.4, line: true });
  const w = bat ? 0.55 : 1, x = bat ? 0.09 : 0.18, z0 = z - r - t * 0.7;
  const at = (v: number): V3 => [x + 0.06 * v * w, y - 0.02 - 0.55 * w * v, z0 - 0.1 * w * Math.sin(v * 2)];
  for (let n = 0; n < 5; n++) k.add(tube([at(n / 5), at((n + 1) / 5)], [0.1 * w, 0.105 * w], 6, 1, 0.4), { color: n % 2 ? b : a, bone: B.flap, fur: 0.4, line: true });
  for (let n = -1; n <= 1; n++) { const e = at(1); k.add(tube([[e[0] + n * 0.06 * w, e[1], e[2]], [e[0] + n * 0.075 * w, e[1] - 0.12 * w, e[2]]], [0.022 * w, 0.03 * w], 4), { color: b, bone: B.flap }); }
}

function mushroomHat(m: Clay, top: number, spots: number, size = 1): void {
  const { k, f } = m, H = f.H, u = f.hs * size, c = H(0, 0.27, 0.03);
  k.add(lathe(c, [[0.001, 0.02], [0.3, 0.0], [0.54, -0.04], [0.6, 0.02], [0.585, 0.1], [0.5, 0.24], [0.33, 0.37], [0.15, 0.43], [0.001, 0.445]].map(([r, y]) => [r! * u, y! * u] as const), 15), { color: top, bone: B.head, line: true, gloss: 0.12, paint: (_x, y, _z, col) => { if (y < c[1] + 0.03 * u) col.set(0xf3e2c4); } });
  for (const [a, e, r] of [[-1.6, 0.62, 0.1], [-0.85, 0.5, 0.075], [-2.35, 0.42, 0.085], [-1.9, 1.15, 0.06], [-0.2, 0.75, 0.095], [1.2, 0.6, 0.11], [2.2, 0.8, 0.09], [0.4, 1.3, 0.07], [-3, 0.7, 0.08]] as const) {
    const r0 = 0.585 * Math.cos(e) * u, p: V3 = [c[0] + Math.cos(a) * r0, c[1] + (0.05 + 0.4 * Math.sin(e)) * u, c[2] + Math.sin(a) * r0], up = Math.atan2(Math.cos(e) * 0.8, Math.sin(e) * 1.1);
    k.add(cap(p, [r * u, 0.035 * u, r * u], Math.PI / 2, [Math.sin(a) * up, 0, -Math.cos(a) * up], 8, 2), { color: spots, bone: B.head, glow: 0.12 });
  }
}
function toadstool(k: Skin, at: V3, h: number, turn: V3, bone: number, top: number): void {
  k.add(lathe(at, [[0.12 * h, 0], [0.09 * h, 0.5 * h], [0.1 * h, 0.7 * h]], 7, turn), { color: 0xf3e2c4, bone });
  k.add(lathe(at, [[0.05 * h, 0.62 * h], [0.38 * h, 0.55 * h], [0.4 * h, 0.66 * h], [0.24 * h, 0.92 * h], [0.001, 1.0 * h]], 9, turn), { color: top, bone, line: true });
}

/** Something thick that runs down over a round form: honey, goo, or snow. */
function drips(k: Skin, at: V3, r: V3, angle: number, runs: readonly (readonly [number, number])[], coat: Coat, fat = 0.05): void {
  k.add(cap(at, r, angle, [0, 0, 0], 16, 5), { ...coat, line: true });
  const on = (a: number, e: number, out = 1.0): V3 => [at[0] + Math.sin(e) * Math.sin(a) * r[0] * out, at[1] + Math.cos(e) * r[1] * out, at[2] - Math.sin(e) * Math.cos(a) * r[2] * out];
  for (const [a, len] of runs) k.add(tube([on(a, angle - 0.15), on(a, angle + len * 0.5, 1.01), on(a, angle + len, 1.03)], [fat * 1.3, fat * 0.8, fat * 1.15], 6, 2), coat);
}

function spikes(k: Skin, list: readonly (readonly [number, number, number, number, number, number, number])[], coat: Coat, seg = 6, point = 0.35): void {
  for (const [x, y, z, r, h, rx, rz] of list) k.add(shard([x, y, z], r, h, [rx, x * 3, rz], seg, point), { line: true, gloss: 0.5, ...coat });
}
/** Places on the back where crystals, ice, or stones grow: x, y, z, thickness, length, turn back, turn to the side. */
const backBear = (w: number): (readonly [number, number, number, number, number, number, number])[] => [[0, 1.52, 0.3 * w, 0.11, 0.62, 0.75, 0], [-0.22 * w, 1.42, 0.3 * w, 0.09, 0.46, 0.85, 0.45], [0.24 * w, 1.4, 0.3 * w, 0.085, 0.5, 0.85, -0.45], [0, 1.18, 0.4 * w, 0.1, 0.46, 1.15, 0.05], [-0.26 * w, 1.05, 0.38 * w, 0.075, 0.34, 1.25, 0.35], [0.25 * w, 1.08, 0.38 * w, 0.07, 0.3, 1.25, -0.35], [-0.4 * w, 1.52, 0.06, 0.08, 0.34, 0.15, 0.6], [0.42 * w, 1.52, 0.06, 0.09, 0.4, 0.15, -0.6]];
const backBat: ReturnType<typeof backBear> = [[0, 0.88, 0.16, 0.06, 0.34, 0.75, 0], [-0.1, 0.72, 0.22, 0.05, 0.26, 1, 0.3], [0.1, 0.7, 0.22, 0.05, 0.28, 1, -0.3], [0, 0.52, 0.27, 0.05, 0.22, 1.3, 0]];
const back = (m: Clay) => (m.s.bat ? backBat : backBear(m.s.chest));

function leafCrown(m: Clay, colors: readonly number[], n = 9): void {
  const { k, f } = m, u = f.hs, c = f.H(0, 0.24, 0.04);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.2, x = Math.sin(a), z = Math.cos(a); k.add(leaf([c[0] + x * 0.3 * u, c[1], c[2] + z * 0.3 * u], (0.3 + 0.08 * (i % 2)) * u, 0.09 * u, [Math.PI + z * -0.35, 0, x * -0.35]), { color: colors[i % colors.length]!, bone: B.head, line: true }); }
  k.add(donut([c[0], c[1] + 0.02, c[2]], 0.3 * u, 0.035 * u, [Math.PI / 2, 0, 0], [1, 1, 1], 12, 4), { color: 0x7a5228, bone: B.head });
}

function helmet(m: Clay, color: number, tip: number): void {
  const { f, k, glass } = m, H = f.H, u = f.hs, big = m.s.bat ? 0.62 : 0.64;
  glass.add(ball(H(0, 0.02, -0.08), [big * u, (big - 0.02) * u, big * 1.02 * u], 18, 10), { color: 0xffffff, bone: B.head });
  k.add(donut(H(0, -0.4, -0.06), 0.42 * u, 0.075 * u, [Math.PI / 2, 0, 0], [1, 1, 1], 15, 5), { color, bone: B.head, gloss: 0.6, line: true });
  k.add(tube([H(0.2, 0.52, 0), H(0.27, 0.8, 0)], [0.025 * u, 0.018 * u], 5), { color: 0x8892a5, bone: B.head });
  k.add(ball(H(0.27, 0.84, 0), 0.065 * u, 8, 6), { color: tip, bone: B.head, glow: 0.6, gloss: 0.8 });
  // A window line on the glass, so a child sees the bowl.
  k.add(tube([H(-0.42, 0.3, -0.42), H(-0.3, 0.44, -0.42), H(-0.12, 0.52, -0.4)], [0.006 * u, 0.03 * u, 0.006 * u], 4, 3, 0.4), { color: 0xffffff, bone: B.head, glow: 1 });
}

/* ---- the worlds ---- */

const AUTUMN = [0xe8622a, 0xf0a52e, 0xc93a22, 0xd9861f] as const;

export const THEMES: Record<Theme, Look> = {
  meadow: {
    colors: { fur: 0xa4662f, dark: 0x74421c, light: 0xeec48c, skin: 0xe89a8c, nose: 0x2b1712, iris: 0x7a4313, claw: 0xf4e6c8 },
    dress: ({ k, f }) => {
      const c = f.H(0.3, 0.36, -0.12), u = f.hs;
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.add(ball([c[0] + Math.sin(a) * 0.1 * u, c[1] + Math.cos(a) * 0.1 * u, c[2] - 0.01], [0.062 * u, 0.062 * u, 0.025 * u], 6, 4), { color: 0xffffff, bone: B.earR, glow: 0.15 }); }
      k.add(ball([c[0], c[1], c[2] - 0.03 * u], [0.055 * u, 0.055 * u, 0.035 * u], 7, 5), { color: 0xffc62e, bone: B.earR, glow: 0.2 });
    },
  },
  night: { colors: { fur: 0x4c5590, dark: 0x343a68, light: 0x9aa3da, skin: 0xb98ac0, nose: 0x15162b, iris: 0xffc93a, claw: 0xdfe3ff, bald: true, glare: 0.5 }, dress: (m) => sleepCap(m, 0x7a4fc0, 0xf2efff) },
  autumn: {
    colors: { fur: 0xb9502a, dark: 0x7f2f18, light: 0xf3bd7c, skin: 0xe88f77, nose: 0x2a120c, iris: 0x4f7a24, claw: 0xf4e2c0 },
    dress: (m) => { leafCrown(m, AUTUMN, 8); if (m.s.bat) return; seed = 5; for (const q of SIDES) for (let i = 0; i < 4; i++) m.k.add(leaf([(0.2 + 0.1 * i) * q, 1.62 - 0.05 * i, -0.12 + 0.1 * (i % 3)], 0.27, 0.085, [-0.5 + 0.35 * i, 0, 0.9 * q]), { color: AUTUMN[(i + (q > 0 ? 1 : 0)) % 4]!, bone: B.chest, line: true }); },
  },
  snow: { colors: { fur: 0xeaf2fb, dark: 0xc3d6ea, light: 0xffffff, skin: 0xf2b3bd, nose: 0x26303f, iris: 0x2f8fd6, claw: 0x6d8199, brow: 0x8aa3bf }, dress: (m) => scarf(m, 0xe0342f, 0xffffff) },
  jungle: {
    colors: { fur: 0x5c8a3a, dark: 0x3c5f29, light: 0xd3d68a, skin: 0xc99a6a, nose: 0x1f2412, iris: 0xe0781e, claw: 0xf1ead0 },
    dress: (m) => {
      leafCrown(m, [0x2f9e44, 0x7ccf3f, 0x1f7a3a], 9);
      const { k, f } = m;
      for (const q of SIDES) for (let i = 0; i < 2; i++) k.add(ball(f.H(0.335 * q, -0.1 - i * 0.085, -0.245 + i * 0.015), [0.085 * f.hs, 0.02 * f.hs, 0.02 * f.hs], 6, 4, [0, 0.95 * -q, 0.18 * q]), { color: i ? 0xffffff : 0xff7a2e, bone: B.head, glow: 0.2 });
    },
  },
  moon: { colors: { fur: 0x8394bd, dark: 0x5b698f, light: 0xd7e0f5, skin: 0xb9a5d8, nose: 0x232a42, iris: 0x24b8a8, claw: 0xf2f5ff, glare: 0.3 }, glass: [0xa9dcff, 0.2], dress: (m) => helmet(m, 0xf2f4fa, 0xff5548) },
  crystal: {
    colors: { fur: 0x7d58c9, dark: 0x57389b, light: 0xcdb4f2, skin: 0xe59ad8, nose: 0x24143f, iris: 0x38d6e8, claw: 0xc9f7ff, glare: 0.5, membrane: 0xb07be8 },
    dress: (m) => {
      const c = m.s.bat ? back(m) : back(m).slice(0, 5); spikes(m.k, c, { color: 0x5fe3f5, bone: B.chest, glow: 0.45 });
      const h = m.f.H(0.12, 0.33, 0.02); m.k.add(shard(h, 0.055 * m.f.hs, 0.26 * m.f.hs, [0.1, 0, -0.35]), { color: 0xff9af0, bone: B.head, glow: 0.45, gloss: 0.5, line: true });
    },
  },
  lava: {
    colors: { fur: 0xa39a9c, dark: 0x6d6266, light: 0xd8cbc2, skin: 0xb5532e, nose: 0x120c0c, iris: 0xffb21e, claw: 0xffc45a, crack: 0.55, glare: 0.9, membrane: 0x8f2f1c, brow: 0xff7a1e, wingGlow: 0.35 }, paint: { crack: 0xff5a0c, heat: 1.7 },
    dress: (m) => { spikes(m.k, (m.s.bat ? back(m) : back(m).slice(0, 5)).map(([x, y, z, r, h, a, b]) => [x, y, z, r * 1.25, h * 0.6, a, b] as const), { color: 0x2b2426, bone: B.chest, gloss: 0, paint: (_x, y, _z, c, ny) => { void y; if (ny > 0.55) c.set(0xff7a1e); } }, 5, 0.75); },
  },
  mushroom: {
    colors: { fur: 0x3f8580, dark: 0x2b5f63, light: 0xb6e0cb, skin: 0xe8a6b8, nose: 0x14282c, iris: 0xd64fa8, claw: 0xf3ecd8, bald: true, glare: 0.35, membrane: 0xd58ac0 },
    dress: (m) => { mushroomHat(m, 0xd9343a, 0xfff6e6, m.s.bat ? 0.92 : 0.95); if (!m.s.bat) { toadstool(m.k, [-0.44, 1.52, 0], 0.27, [0, 0, 0.35], B.chest, 0xf0a030); } },
  },
  hive: {
    colors: { fur: 0xc9822b, dark: 0x8f5316, light: 0xf7d692, skin: 0xe89a7c, nose: 0x2b1712, iris: 0x7a3f13, claw: 0xf4e6c8 },
    dress: (m) => {
      const { k, f, s } = m, u = f.hs, honey: Coat = { color: 0xffb01f, gloss: 0.8, glow: 0.28, bone: B.head }, h = f.H(0, 0.02, 0.02);
      drips(k, h, [0.425 * u, 0.42 * u, 0.4 * u], 0.62, [[0.05, 0.38], [-0.75, 0.75], [0.95, 0.55], [1.9, 0.8], [-1.9, 0.55], [3, 0.9]], honey, 0.05 * u);
      if (!s.bat) k.add(cap([-0.43, 1.42, 0], [0.24, 0.25, 0.24], 1.1, [0, 0, 0.5], 10, 4), { ...honey, bone: B.armL, line: true });
      k.add(ball(f.H(0, -0.33, -0.44), [0.06 * u, 0.09 * u, 0.05 * u], 6, 5), { ...honey, bone: B.jaw });
    },
  },
};

/* ---- the bosses ---- */

const wide: Partial<Shape> = { belly: 1.05, chest: 1.15, arm: 1.15, head: 0.95 };

export const BOSSES: Record<BossKind, Look> = {
  boulder: {
    colors: { fur: 0x8d6a4a, dark: 0x5f4530, light: 0xd9bb93, skin: 0xd99a86, nose: 0x2a1c16, iris: 0xc26a14, claw: 0xd8d3c8, bald: true }, shape: { belly: 1.12, chest: 1.32, arm: 1.38, leg: 1.12, head: 0.88, headY: -0.03 },
    dress: (m) => {
      const { k, f } = m, stone: Coat = { color: 0x9a968f, bone: B.chest, line: true, fur: 0.9, paint: (_x, y, _z, c, ny) => { void y; if (ny > 0.75) c.set(0x7f9a55); } };
      k.add(rock([0, 1.62, 0.66], [0.66, 0.62, 0.5], 3), stone); k.add(rock([-0.42, 1.2, 0.56], [0.3, 0.27, 0.26], 9), stone); k.add(rock([0.46, 1.16, 0.54], [0.26, 0.24, 0.24], 5), stone);
      for (const q of SIDES) {
        const r = q > 0 ? 1 : 0, s = f.shoulder, e = f.elbow, w = f.wrist, mid: V3 = [((e[0] + w[0]) / 2 + 0.06) * q, (e[1] + w[1]) / 2, -0.03];
        k.add(rock([(s[0] + 0.09) * q, s[1] + 0.13, 0], [0.32, 0.24, 0.33], 12 + r, [0, 0, -0.5 * q]), { ...stone, bone: B.armL + r });
        k.add(rock(mid, [0.27, 0.24, 0.27], 20 + r, [0, 0, 0.5 * q]), { ...stone, bone: B.foreL + r });
        k.add(rock([f.knee[0] * q, f.knee[1] + 0.02, -0.2], [0.17, 0.15, 0.12], 30 + r, [0, 0, 0], 0), { ...stone, bone: B.legL + r });
      }
      k.add(rock(f.H(0, 0.33, 0.06), [0.34 * f.hs, 0.17 * f.hs, 0.34 * f.hs], 41), { ...stone, bone: B.head });
      k.add(donut([0, 0.78, 0], 0.56, 0.055, [Math.PI / 2, 0, 0], [1, 0.95, 1.3], 18, 5), { color: 0x4d3a2a, bone: B.hips });
      k.add(rock([0, 0.8, -0.56], [0.19, 0.17, 0.09], 50), { ...stone, color: 0xb8b3a8, bone: B.hips, paint: undefined });
    },
  },
  siren: {
    colors: { fur: 0x3c4a8c, dark: 0x262f60, light: 0xa9b6ea, skin: 0xc090c8, nose: 0x101226, iris: 0xffcf33, claw: 0xe6e9ff, bald: true, glare: 0.6 }, shape: { belly: 0.98, chest: 1.06, arm: 1.05, head: 1.06 },
    dress: (m) => {
      const { k, f } = m, u = f.hs;
      sleepCap(m, 0xc43b52, 0xf7f3ff, true);
      k.add(lathe(f.H(-0.02, 0.34, -0.1), [[0.22, 0], [0.22, 0.16], [0.19, 0.21]].map(([r, y]) => [r! * u, y! * u] as const), 12), { color: 0xd9dde8, bone: B.head, gloss: 0.5, line: true });
      lamp(k, f.at[B.lamp]!, 0.19 * u, B.lamp, [0, 0, 0]);
      k.add(star([-0.2, 1.36, -0.44], 0.13, [0.25, 0, 0]), { color: 0xffd23c, bone: B.chest, gloss: 0.6, glow: 0.25 });
      k.add(donut([0, 0.8, -0.02], 0.5, 0.06, [Math.PI / 2, 0, 0], [1, 0.95, 1.4], 18, 5), { color: 0x181b2e, bone: B.hips, line: true });
      k.add(ball([0, 0.8, -0.5], [0.12, 0.1, 0.04], 6, 4), { color: 0xffd23c, bone: B.hips, gloss: 0.8 });
      // A megaphone on the belt.
      k.add(lathe([0.5, 0.72, -0.16], [[0.05, 0], [0.06, 0.12], [0.15, 0.3]], 9, [0.3, 0, 0.2]), { color: 0xf2f2f2, bone: B.hips, line: true }); k.add(lathe([0.5, 0.72, -0.16], [[0.148, 0.295], [0.001, 0.15]], 9, [0.3, 0, 0.2]), { color: 0xe0342f, bone: B.hips });
    },
  },
  lava: {
    colors: { fur: 0x3a3032, dark: 0x292124, light: 0x5a3a30, skin: 0xff7a1e, nose: 0x0d0808, iris: 0xffc01e, claw: 0xffb347, crack: 1, glare: 1, brow: 0xff6a12, white: 0xffe9a8 }, paint: { crack: 0xff4e08, heat: 2.4 }, shape: { ...wide, arm: 1.25 },
    dress: (m) => {
      const { k, f } = m, hot: Coat = { color: 0x2a2122, line: true, fur: 0.8, crack: 0.8, glow: 0.05 };
      for (const [x, y, z, r, h, a, b] of backBear(1.15)) { k.add(shard([x, y, z], r * 1.7, h * 1.15, [a, x * 3, b], 5, 0.8), { ...hot, bone: B.chest, paint: (px, py, pz, c) => { const t = soft(0.45, 1, Math.hypot(px - x, py - y, pz - z) / (h * 1.15)); c.lerp(HOT, t); }, glow: 0.35 }); }
      for (const q of SIDES) {
        k.add(tube([f.H(0.26 * q, 0.26, 0), f.H(0.46 * q, 0.4, -0.02), f.H(0.56 * q, 0.62, -0.1), f.H(0.5 * q, 0.8, -0.2)], [0.12, 0.1, 0.065, 0.004].map((v) => v * f.hs), 7, 2), { ...hot, bone: B.head, crack: 0, glow: 0.35, paint: (_x, y, _z, c) => c.lerp(HOT, soft(0.4, 0.85, (y - f.H(0, 0, 0)[1]) / f.hs)) });
        k.add(rock([(f.shoulder[0] + 0.05) * q, f.shoulder[1] + 0.12, 0], [0.28, 0.2, 0.28], 60 + q), { ...hot, bone: q > 0 ? B.armR : B.armL });
      }
    },
  },
  leaf: {
    colors: { fur: 0x9c4a22, dark: 0x6b2d14, light: 0xf0b775, skin: 0xe89277, nose: 0x2a120c, iris: 0x5f8f22, claw: 0xf4e2c0 }, shape: { belly: 1.12, chest: 1.05 },
    dress: (m) => {
      const { k, f } = m; seed = 11;
      // A cloak of leaves in rows, open at the front. A leaf hides the root of the leaf below it.
      for (let row = 0; row < 7; row++) {
        const y = 1.7 - row * 0.2, n = 9 + row, r = 0.36 + 0.36 * Math.sin(Math.min(1, row / 4.5) * 1.5), open = row < 1 ? 0.15 : 0.75;
        for (let i = 0; i < n; i++) {
          const a = open + ((i + (row % 2) * 0.5) / (n - 0.5)) * (TAU - open * 2), x = Math.sin(a), z = -Math.cos(a), out = r * (row > 0 && Math.abs(x) > 0.8 ? 1.12 : 1);
          k.add(leaf([x * out, y, z * out * 0.92 + 0.05], 0.36 + rnd() * 0.08, 0.125, [z * -0.42 + (rnd() - 0.5) * 0.2, 0, x * 0.42]), { color: [0xe8622a, 0xf0a52e, 0xc93a22, 0xd9861f, 0xb52d1d, 0xe9c23a][Math.floor(rnd() * 6)]!, line: true, bone: (px, py, pz, o) => (pz < 0 ? ((o[0] = B.chest), (o[1] = 1)) : cloth(px, py, pz, o, 1.7, 0.35)) });
        }
      }
      leafCrown(m, [0xf0a52e, 0xc93a22, 0xe8622a, 0xe9c23a], 13);
      k.add(ball([0, 1.56, -0.42], [0.09, 0.11, 0.08], 8, 6), { color: 0x9a6a34, bone: B.chest, line: true }); k.add(cap([0, 1.58, -0.42], [0.11, 0.09, 0.1], 1.5, [0, 0, 0], 8, 3), { color: 0x5f3d1c, bone: B.chest, line: true });
      // Two branches as antlers.
      for (const q of SIDES) for (const p of [[[0.16, 0.3, 0.05], [0.3, 0.55, 0.05], [0.33, 0.85, 0]], [[0.27, 0.5, 0.05], [0.45, 0.62, 0.02], [0.52, 0.76, 0]], [[0.31, 0.68, 0.03], [0.22, 0.8, 0], [0.2, 0.92, -0.02]]] as V3[][]) k.add(tube(p.map((v) => f.H(v[0] * q, v[1], v[2])), [0.045 * f.hs, 0.035 * f.hs, 0.01], 5), { color: 0x6b4a2a, bone: B.head, line: true });
    },
  },
  snow: {
    colors: { fur: 0xf2f7fd, dark: 0xcfdfef, light: 0xffffff, skin: 0x9fb6d4, nose: 0x1f2a3a, iris: 0x2aa6ea, claw: 0x55708f, glare: 0.35, brow: 0x7f9cbd }, shape: { belly: 1.18, chest: 1.1, arm: 1.15, leg: 1.08, head: 0.96, headY: 0.03 },
    dress: (m) => {
      const { k, f } = m, ice: Coat = { color: 0x7fd8f8, bone: B.chest, glow: 0.3 };
      spikes(k, backBear(1.12).map(([x, y, z, r, h, a, b]) => [x, y, z, r * 1.15, h * 1.15, a, b] as const), ice, 5, 0.85);
      for (const q of SIDES) { const r = q > 0 ? 1 : 0, w = f.wrist, e = f.elbow; for (let i = 0; i < 3; i++) k.add(shard([(e[0] + (w[0] - e[0]) * i * 0.4 + 0.1) * q, e[1] + (w[1] - e[1]) * i * 0.4, 0.05], 0.05, 0.24, [0.3, 0, -1.2 * q], 5, 0.85), { ...ice, bone: B.foreL + r, line: true, gloss: 0.5 }); }
      for (let i = -3; i <= 3; i++) k.add(shard(f.H(i * 0.085, 0.3 - Math.abs(i) * 0.02, -0.04), 0.048 * f.hs, (0.34 - Math.abs(i) * 0.06) * f.hs, [0.1, 0, -i * 0.16], 5, 0.85), { ...ice, bone: B.head, line: true, gloss: 0.6 });
      scarf(m, 0x2f62d8, 0xffffff);
      // Icicles hang from the chin like a beard.
      for (let i = -2; i <= 2; i++) k.add(shard(f.H(i * 0.06, -0.31, -0.4 + Math.abs(i) * 0.04), 0.03 * f.hs, (0.2 - Math.abs(i) * 0.04) * f.hs, [Math.PI, 0, 0], 5, 0.85), { ...ice, bone: B.jaw });
    },
  },
  jungle: {
    colors: { fur: 0x6a4a30, dark: 0x452f1f, light: 0xc9a978, skin: 0xc98f6a, nose: 0x1c120c, iris: 0x35c06a, claw: 0xf1ead0, bald: true, glare: 0.3 }, shape: { belly: 1.0, chest: 1.18, arm: 1.2, head: 0.94 },
    dress: (m) => {
      const { k, f } = m, H = f.H, u = f.hs, wood: Coat = { bone: B.head, line: true, fur: 0.8 };
      // The mask: a high painted board over the forehead with eyes and teeth of its own, and two side boards. The face stays free.
      const face = (x: number, y: number): V3 => H(x, y, -0.36 + x * x * 0.9 + (y - 0.4) * 0.12);
      const half = (v: number) => 0.4 - 0.16 * v * v - (v < 0.12 ? 0.05 : 0);
      k.add(sheet((a, v) => face((1 - 2 * a) * half(v) , 0.27 + v * 0.78), 8, 6, 0.035 * u), { ...wood, color: 0x9c5a26, paint: (x, y, _z, c) => { const h = (y - H(0, 0, 0)[1]) / u; if (h > 0.86) c.set(0x2f9e6a); else if (Math.abs(x / u) > 0.27) c.set(0xe0a03a); } });
      for (const q of SIDES) {
        const a = face(0.17 * q, 0.62); k.add(ball([a[0], a[1], a[2] - 0.04 * u], [0.1 * u, 0.075 * u, 0.03 * u], 9, 5, [0, 0, -0.35 * q]), { color: 0xfff3d6, bone: B.head, line: true }); k.add(ball([a[0], a[1], a[2] - 0.07 * u], 0.034 * u, 6, 4), { color: 0x1c120c, bone: B.head });
        const s = 0.44 * q; k.add(tube([H(s, 0.32, -0.2), H(0.5 * q, 0.02, -0.2), H(0.45 * q, -0.3, -0.24)], [0.07 * u, 0.085 * u, 0.03 * u], 6, 2, 0.45), { ...wood, color: 0xe0a03a });
        for (let i = 0; i < 3; i++) k.add(leaf(H((0.1 + i * 0.12) * q, 0.98 - i * 0.07, -0.2), (0.5 - i * 0.06) * u, 0.085 * u, [Math.PI - 0.1, 0, (-0.12 - i * 0.28) * q]), { color: [0xe23b3b, 0xffc02e, 0x2aa6d8][i]!, bone: B.head, line: true });
        const r = q > 0 ? 1 : 0, w = f.wrist; k.add(donut([w[0] * q, w[1] + 0.07, w[2]], 0.21, 0.05, [Math.PI / 2, 0.45 * q, 0], [1, 1, 1], 10, 4), { color: 0xffc02e, bone: B.foreL + r, line: true }); k.add(donut([(w[0] - 0.05) * q, w[1] + 0.18, w[2] + 0.01], 0.2, 0.035, [Math.PI / 2, 0.45 * q, 0], [1, 1, 1], 10, 4), { color: 0xe23b3b, bone: B.foreL + r });
      }
      const n = face(0, 0.5); k.add(tube([[n[0], n[1] + 0.12 * u, n[2] - 0.03], [n[0], n[1] - 0.02 * u, n[2] - 0.09 * u]], [0.03 * u, 0.055 * u], 5), { color: 0xe23b3b, bone: B.head, line: true });
      for (let i = -3; i <= 3; i++) { const p = face(i * 0.065, 0.375); k.add(shard([p[0], p[1] + 0.03 * u, p[2] - 0.045 * u], 0.032 * u, 0.09 * u, [Math.PI, 0, 0], 4, 0.8), { color: 0xfffbe8, bone: B.head }); }
      // A skirt of grass, vines around the chest, and a necklace of teeth.
      for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, x = Math.sin(a), z = Math.cos(a); k.add(leaf([x * 0.5, 0.86, z * 0.46 - 0.02], 0.42 + (i % 3) * 0.06, 0.085, [z * -0.35, 0, x * 0.35]), { color: [0x7ea63a, 0xb6c24a, 0x5b8a2f][i % 3]!, bone: B.hips, line: true }); }
      const vine: V3[] = []; for (let i = 0; i <= 10; i++) { const a = -2.2 + i * 0.44; vine.push([Math.sin(a) * 0.55, 0.98 + i * 0.068, -Math.cos(a) * 0.52 + 0.02]); }
      k.add(tube(vine, [0.03, 0.045, 0.03], 5, 1), { color: 0x2f7a2a, line: true, bone: (_x, y, _z, o) => { const t = soft(1.05, 1.4, y); o[0] = B.belly; o[1] = 1 - t; o[2] = B.chest; o[3] = t; } });
      for (let i = 2; i < 10; i += 2) k.add(leaf(vine[i]!, 0.2, 0.07, [-0.5, i, 0.3]), { color: 0x58c043, bone: vine[i]![1] > 1.25 ? B.chest : B.belly, line: true });
      for (let i = -3; i <= 3; i++) k.add(shard([i * 0.09, 1.53 - (9 - i * i) * 0.012, -0.4 + Math.abs(i) * 0.03], 0.035, 0.15, [Math.PI - 0.2, 0, 0], 5, 0.8), { color: 0xfffbe8, bone: B.chest, line: true });
    },
  },
  moon: {
    colors: { fur: 0x7f90bb, dark: 0x5b698f, light: 0xd7e0f5, skin: 0xb9a5d8, nose: 0x232a42, iris: 0x1fc7b0, claw: 0x5b698f, glare: 0.4, suit: [0xf1f3fa, 0xff8a2a] }, glass: [0xa9dcff, 0.2], shape: { belly: 1.12, chest: 1.12, arm: 1.2, leg: 1.18, head: 0.98 },
    dress: (m) => {
      const { k, f } = m; helmet(m, 0xffffff, 0xff5548);
      // The box with air on the back, with two pipes and lights.
      k.add(tube([[0, 0.92, 0.56], [0, 1.02, 0.6], [0, 1.5, 0.6], [0, 1.6, 0.56]], [0.3, 0.42, 0.42, 0.3], 8, 1, 0.55, true), { color: 0xc3cbe0, bone: B.chest, line: true, gloss: 0.3 });
      for (const q of SIDES) {
        k.add(tube([[0.25 * q, 0.95, 0.84], [0.25 * q, 1.6, 0.84]], [0.11, 0.11], 8, 1, 1, true), { color: 0xff8a2a, bone: B.chest, line: true, gloss: 0.5 });
        k.add(tube([[0.2 * q, 1.6, 0.6], [0.42 * q, 1.72, 0.3], [0.36 * q, 1.56, -0.25]], [0.04, 0.045, 0.04], 6, 3), { color: 0x7e8aa8, bone: B.chest, line: true });
        const r = q > 0 ? 1 : 0, s = f.shoulder, e = f.elbow, w = f.wrist;
        const ring = (a: V3, b: V3, t: number, rad: number, bone: number, color: number) => k.add(donut([(a[0] + (b[0] - a[0]) * t) * q, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], rad, 0.045, [Math.PI / 2, 0.7 * q, 0], [1, 1, 1], 10, 4), { color, bone, line: true });
        ring(s, e, 0.55, 0.22, B.armL + r, 0xff8a2a); ring(e, w, 0.75, 0.21, B.foreL + r, 0xff8a2a);
        k.add(donut([f.knee[0] * q, 0.3, -0.02], 0.225, 0.05, [Math.PI / 2, 0, 0], [1, 1, 1], 10, 4), { color: 0xff8a2a, bone: B.shinL + r, line: true });
      }
      k.add(ball([0, 1.14, -0.6], [0.24, 0.16, 0.07], 8, 6, [0.1, 0, 0]), { color: 0x39425e, bone: B.belly, gloss: 0.3, line: true });
      for (const [x, y, c] of [[-0.12, 1.18, 0xff4a3c], [0, 1.18, 0xffd83a], [0.12, 1.18, 0x43e07a], [-0.06, 1.09, 0x4ab8ff], [0.06, 1.09, 0xffffff]] as const) k.add(ball([x, y, -0.655], 0.035, 6, 4), { color: c, bone: B.belly, glow: 0.9 });
    },
  },
  king: {
    colors: { fur: 0x54301f, dark: 0x371d14, light: 0xb98a5c, skin: 0xb0705c, nose: 0x140a08, iris: 0xe02a1e, claw: 0xf4e6c8, bald: true, glare: 0.55 }, shape: { belly: 1.2, chest: 1.25, arm: 1.25, leg: 1.1, head: 1.0, headY: 0.04 },
    dress: (m) => {
      const { k, f } = m, H = f.H, u = f.hs, gold: Coat = { color: 0xffc62a, bone: B.head, gloss: 0.8, glow: 0.18, line: true };
      const c = H(0, 0.27, 0.03);
      k.add(lathe(c, [[0.25, 0], [0.31, 0], [0.32, 0.05], [0.3, 0.1], [0.33, 0.2], [0.31, 0.2], [0.25, 0.04]].map(([r, y]) => [r! * u, y! * u] as const), 14, [-0.06, 0, 0.1]), gold);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, x = Math.sin(a) * 0.315 * u, z = -Math.cos(a) * 0.315 * u; k.add(shard([c[0] + x, c[1] + 0.16 * u + x * 0.1, c[2] + z], 0.09 * u, 0.24 * u, [z * 0.45, 0, x * -0.45], 5, 0.98), gold); k.add(ball([c[0] + x * 1.1, c[1] + 0.4 * u + x * 0.1, c[2] + z * 1.1], 0.04 * u, 6, 4), { ...gold, line: false }); k.add(ball([c[0] + x * 1.06, c[1] + 0.09 * u + x * 0.1, c[2] + z * 1.06], 0.045 * u, 5, 4), { color: [0xe02a3c, 0x2a7ae0, 0x2ac06a][i % 3]!, bone: B.head, gloss: 1, glow: 0.35 }); }
      // The cape, and a collar of white fur with black dots.
      const w = 1.15;
      k.add(sheet((a, v) => { const t = (a - 0.5) * (2.9 + v * 0.5), r = (0.52 + 0.42 * v + 0.05 * Math.cos(a * 24) * v) * w; return [Math.sin(t) * r * (1 + v * 0.2), 1.66 - v * 1.52, Math.cos(t) * r * 0.92 + 0.04]; }, 16, 7, 0.02), { color: 0xc91f2e, bone: (x, y, z, o) => cloth(x, y, z, o, 1.66, 0.14), paint: (_x, y, z, col, ny) => { void ny; if (y < 0.3) col.set(0xffc62a); else if (z < 0) col.multiplyScalar(0.8); } });
      const ring = (a: number, out = 1): V3 => [Math.sin(a) * 0.52 * w * out, 1.67 - Math.max(0, -Math.cos(a)) * 0.13, Math.cos(a) * 0.43 * w * out - 0.02];
      k.add(tube(Array.from({ length: 11 }, (_, i) => ring(-2.55 + i * 0.51)), [0.09, 0.15, 0.17, 0.17, 0.17, 0.15, 0.09], 8, 1, 1, true), { color: 0xfff8ec, bone: B.chest, fur: 1, line: true });
      for (let i = 0; i < 10; i++) { const q = ring(-2.3 + i * 0.51, 1.27); k.add(ball([q[0], q[1] + (i % 2 ? 0.05 : -0.03), q[2]], [0.035, 0.05, 0.035], 5, 3), { color: 0x1c1412, bone: B.chest }); }
      k.add(ball([0, 1.5, -0.5], [0.12, 0.12, 0.05], 10, 6), { ...gold, bone: B.chest }); k.add(ball([0, 1.5, -0.55], [0.06, 0.06, 0.03], 7, 5), { color: 0xe02a3c, bone: B.chest, gloss: 1, glow: 0.3 });
      // The scar over the eye.
      k.add(tube([H(-0.24, 0.27, -0.33), H(-0.22, 0.2, -0.41), H(-0.24, -0.02, -0.41), H(-0.28, -0.14, -0.32)], [0.004, 0.022 * u, 0.02 * u, 0.004], 5, 2, 0.6), { color: 0xf0a08c, bone: B.head, glow: 0.15 });
      for (const y of [-0.05, -0.1]) k.add(tube([H(-0.32, y - 0.01, -0.3), H(-0.2, y + 0.02, -0.375)], [0.012 * u, 0.012 * u], 4), { color: 0xf0a08c, bone: B.head, glow: 0.15 });
      for (const q of SIDES) k.add(donut([f.wrist[0] * q, f.wrist[1] + 0.07, f.wrist[2]], 0.215, 0.05, [Math.PI / 2, 0.45 * q, 0], [1, 1, 1], 10, 4), { ...gold, bone: q > 0 ? B.foreR : B.foreL });
    },
  },
  crystal: {
    colors: { fur: 0x5a3aa6, dark: 0x3d2578, light: 0xbfa2f0, skin: 0xf08ae0, nose: 0x1a0f30, iris: 0x3cf0ff, claw: 0xc9f7ff, glare: 0.8, membrane: 0x48c8ee, wingGlow: 0.4 }, shape: { bat: true, wing: 1.12, chest: 1.08 },
    dress: (m) => {
      const { k, f, s } = m, ice: Coat = { color: 0x6af0ff, glow: 0.5, gloss: 0.6, line: true };
      spikes(k, backBat.map(([x, y, z, r, h, a, b]) => [x, y, z, r * 1.5, h * 1.3, a, b] as const), { ...ice, bone: B.chest });
      for (const [x, y, h, a] of [[0, 0.32, 0.42, 0], [-0.13, 0.3, 0.32, 0.35], [0.13, 0.3, 0.32, -0.35]] as const) k.add(shard(f.H(x, y, -0.04), 0.07 * f.hs, h * f.hs, [0.12, 0, a]), { ...ice, color: x ? 0xff9af0 : 0x6af0ff, bone: B.head });
      for (const q of SIDES) {
        const r = q > 0 ? 1 : 0, A = f.at[B.wingL1 + r]!, J = f.at[B.wingL2 + r]!, K = f.at[B.wingL3 + r]!;
        for (let i = 0; i < 4; i++) { const t = i / 3.4, p: V3 = [A[0] + (J[0] - A[0]) * t, A[1] + (J[1] - A[1]) * t, A[2]]; k.add(shard(p, 0.055, 0.2 + 0.07 * i, [0.2, 0, (-0.25 + 0.1 * i) * q]), { ...ice, bone: i < 3 ? B.wingL1 + r : B.wingL2 + r, color: i % 2 ? 0xff9af0 : 0x6af0ff }); }
        for (let i = 0; i < 3; i++) k.add(shard([J[0] + (K[0] - J[0]) * (0.35 + i * 0.6), J[1] + (K[1] - J[1]) * (0.35 + i * 0.6), J[2]], 0.045, 0.3 - 0.05 * i, [0.2, 0, -0.35 * q - 0.2 * i * q]), { ...ice, bone: i ? B.wingL3 + r : B.wingL2 + r, color: i % 2 ? 0xff9af0 : 0x6af0ff });
      }
      void s;
    },
  },
  goo: {
    colors: { fur: 0x5f7a68, dark: 0x3f5449, light: 0xa9c9a4, skin: 0x9ade5a, nose: 0x0e1412, iris: 0xa6ff3c, claw: 0xd8e8c0, bald: true, glare: 0.9, membrane: 0x8566b8, wingGlow: 0.2 }, shape: { bat: true, wing: 1.12, belly: 1.2, chest: 1.1, head: 1.02 },
    dress: (m) => {
      const { k, f } = m, goo: Coat = { color: 0x1d1730, gloss: 1, line: false, glow: 0.05 };
      mushroomHat(m, 0x8a3fc0, 0xc6ff5a, 0.95);
      const u = f.hs, chin = f.H(0, -0.33, -0.4);
      for (const [x, l] of [[-0.09, 0.2], [0, 0.32], [0.08, 0.24]] as const) k.add(tube([[chin[0] + x * u, chin[1] + 0.06, chin[2]], [chin[0] + x * u, chin[1] - l * 0.5 * u, chin[2]], [chin[0] + x * u, chin[1] - l * u, chin[2]]], [0.05 * u, 0.025 * u, 0.045 * u], 6, 2), { ...goo, bone: B.jaw });
      drips(k, [0, 0.8, 0.01], [0.33, 0.25, 0.3], 1.05, [[0.5, 0.5], [-0.6, 0.75], [1.3, 0.6], [-1.4, 0.9], [2.2, 0.7], [-2.4, 0.5], [3.1, 0.9]], { ...goo, bone: B.chest }, 0.045);
      for (const q of SIDES) {
        const r = q > 0 ? 1 : 0, J = f.at[B.wingL2 + r]!, K = f.at[B.wingL3 + r]!, A = f.at[B.wingL1 + r]!;
        for (const [a, b, t, l, bone] of [[A, J, 0.35, 0.16, B.wingL1], [A, J, 0.75, 0.24, B.wingL1], [J, K, 0.25, 0.28, B.wingL2], [J, K, 0.8, 0.18, B.wingL2], [J, K, 1.5, 0.2, B.wingL3]] as const) {
          const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
          k.add(tube([[x, y + 0.03, J[2] - 0.035], [x, y - l * 0.55, J[2] - 0.05], [x, y - l, J[2] - 0.05]], [0.07, 0.03, 0.055], 6, 1), { ...goo, bone: bone + r });
        }
        k.add(tube([A, J, K], [0.075, 0.07, 0.05], 6, 1), { ...goo, bone: (x, _y, _z, o) => { const t = soft(Math.abs(J[0]) - 0.1, Math.abs(J[0]) + 0.1, Math.abs(x)); o[0] = B.wingL1 + r; o[1] = 1 - t; o[2] = B.wingL2 + r; o[3] = t; } });
      }
    },
  },
};
