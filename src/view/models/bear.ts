/** The form of a bear and of a bear-bat, without clothes. `looks.ts` adds the colors and the things that they wear. */
import { ball, cap, donut, leaf, sculptLined, shard, sheet, star, tube, Skin, type Coat, type Lump, type V3 } from './skin';
import { B, frame, type Frame, type Shape } from './bones';

export interface Colors {
  fur: number; dark: number; light: number; skin: number; nose: number; iris: number; claw: number;
  /** Power of the cracks in the fur, 0 to 1. */
  crack?: number;
  /** Own light of the iris. */
  glare?: number; white?: number; brow?: number; membrane?: number; wingGlow?: number;
  /** Clothes over the whole body: the main color and the color of boots and gloves. */
  suit?: [number, number];
  /** No tuft of hair, because something covers the head. */
  bald?: boolean;
}
export interface Clay { k: Skin; glass: Skin; f: Frame; s: Shape; c: Colors; boss: boolean }

const soft = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SIDES = [-1, 1] as const;

export function clay(s: Shape, c: Colors, boss: boolean): Clay {
  const m: Clay = { k: new Skin(), glass: new Skin(), f: frame(s), s, c, boss };
  torso(m); head(m); if (s.bat) wings(m); gear(m);
  return m;
}

function torso(m: Clay): void {
  const { k, f, s, boss } = m, c = m.c.suit ? { ...m.c, fur: m.c.suit[0], dark: m.c.suit[0], light: m.c.suit[0] } : m.c, fur: Coat = { fur: m.c.suit ? 0.12 : 1, crack: c.crack ?? 0 }, L: Lump[] = [], b = s.belly, h = s.chest, a = s.arm, l = s.leg;
  if (s.bat) {
    L.push({ a: [0, 0.52, 0], r: [0.33 * b, 0.32, 0.3 * b], bone: B.belly, color: c.fur }, { a: [0, 0.8, 0.02], r: [0.27 * h, 0.22, 0.25 * h], bone: B.chest, color: c.fur }, { a: [0, 0.94, -0.02], r: 0.17, bone: B.chest, color: c.fur });
    for (const q of SIDES) {
      const [sh, el, wr, hp, kn, an] = [f.shoulder, f.elbow, f.wrist, f.hip, f.knee, f.ankle].map((v): V3 => [v[0] * q, v[1], v[2]]) as [V3, V3, V3, V3, V3, V3], r = q > 0 ? 1 : 0;
      L.push({ a: sh, b: el, r: 0.085, r2: 0.075, bone: B.armL + r, color: c.fur }, { a: el, b: wr, r: 0.075, r2: 0.07, bone: B.foreL + r, color: c.dark }, { a: hp, b: kn, r: 0.12, r2: 0.09, bone: B.legL + r, color: c.fur }, { a: kn, b: an, r: 0.09, r2: 0.075, bone: B.shinL + r, color: c.dark });
    }
    const [form, line] = sculptLined(L, boss ? 0.066 : 0.096, 0.1); k.add(form, { ...fur, line });
    k.add(cap([0, 0.56, -0.05], [0.27 * b, 0.3, 0.3 * b], 1.25, [-Math.PI / 2, 0, 0], 11, 4), { color: c.light, fur: 0.8, crack: (c.crack ?? 0) * 0.5, bone: B.belly });
  } else {
    L.push({ a: [0, 0.8, 0.01], r: [0.47 * b, 0.36, 0.42 * b], bone: B.hips, color: c.fur }, { a: [0, 1.0, -0.05], r: [0.53 * b, 0.42, 0.47 * b], bone: B.belly, color: c.fur },
      { a: [0, 1.32, 0], r: [0.47 * h, 0.32, 0.38 * h], bone: B.chest, color: c.fur }, { a: [0, 1.47, 0.1], r: [0.4 * h, 0.22, 0.3 * h], bone: B.chest, color: c.dark }, { a: [0, 1.64, -0.04], r: 0.27, bone: B.chest, color: c.fur });
    for (const q of SIDES) {
      const [sh, el, wr, hp, kn, an] = [f.shoulder, f.elbow, f.wrist, f.hip, f.knee, f.ankle].map((v): V3 => [v[0] * q, v[1], v[2]]) as [V3, V3, V3, V3, V3, V3], r = q > 0 ? 1 : 0;
      L.push({ a: sh, b: el, r: 0.215 * a, r2: 0.165 * a, bone: B.armL + r, color: c.fur }, { a: el, b: wr, r: 0.165 * a, r2: 0.175 * a, bone: B.foreL + r, color: c.dark },
        { a: hp, b: kn, r: 0.25 * l, r2: 0.19 * l, bone: B.legL + r, color: c.fur }, { a: kn, b: an, r: 0.19 * l, r2: 0.17 * l, bone: B.shinL + r, color: c.dark });
    }
    const [form, line] = sculptLined(L, boss ? 0.12 : 0.142, 0.17); k.add(form, { ...fur, line });
    if (!m.c.suit) k.add(cap([0, 1.02, -0.1], [0.44 * b, 0.45, 0.475 * b], 1.25, [-Math.PI / 2, 0, 0], 13, 4), { color: c.light, fur: 0.8, crack: (c.crack ?? 0) * 0.5, bone: (_x, y, _z, o) => { const t = soft(1.05, 1.4, y); o[0] = B.belly; o[1] = 1 - t; o[2] = B.chest; o[3] = t; } });
    // A ruff of thick fur on the chest.
    if (!m.c.suit) for (const [x, y, len] of [[-0.2, 1.52, 0.2], [0, 1.5, 0.26], [0.2, 1.52, 0.2], [-0.1, 1.42, 0.2], [0.1, 1.42, 0.2]] as const) k.add(tube([[x * h, y, -0.27 * h], [x * h * 1.05, y - len * 0.5, -0.4 * h], [x * h * 0.9, y - len, -0.42 * h]], [0.1, 0.08, 0.002], 5, 1, 0.6), { color: c.light, bone: B.chest, fur: 0.6 });
  }
  const t = f.at[B.tail]!;
  k.add(ball(t, s.bat ? 0.09 : 0.15, 7, 5), { color: c.dark, bone: B.tail, fur: 1, line: boss });
  for (const q of SIDES) { const r = q > 0 ? 1 : 0; paw(m, q, r); foot(m, q, r); }
}

function paw(m: Clay, q: number, r: number): void {
  const { k, f, s, c, boss } = m, dark = c.suit?.[1] ?? c.dark, claws = boss ? 4 : 3, u = s.bat ? 0.52 : s.arm, w = f.wrist, x = w[0] + 0.05 * u, y = w[1] - 0.12 * u, z = w[2] - 0.02, bone = B.handL + r;
  k.add(ball([x * q, y, z], [0.165 * u, 0.2 * u, 0.19 * u], 8, 6, [0, 0, 0.25 * q]), { color: dark, bone, fur: 1, crack: c.crack ?? 0, line: true });
  k.add(ball([(x - 0.1 * u) * q, y - 0.04 * u, z - 0.03 * u], [0.07 * u, 0.1 * u, 0.1 * u], 6, 4), { color: c.skin, bone });
  for (let n = 0; n < claws; n++) { const a = (n - (claws - 1) / 2) * (boss ? 0.095 : 0.115) * u, px = x + 0.03 * u; k.add(tube([[px * q, y - 0.13 * u, z + a - 0.02], [(px + 0.03 * u) * q, y - 0.23 * u, z + a * 1.15 - 0.03], [(px - 0.02 * u) * q, y - 0.31 * u, z + a * 1.2 - 0.05]], [0.046 * u, 0.038 * u, 0.002], boss ? 6 : 5), { color: c.claw, bone, gloss: 0.6 }); }
}
function foot(m: Clay, q: number, r: number): void {
  const { k, f, s, c, boss } = m, dark = c.suit?.[1] ?? c.dark, u = s.bat ? 0.48 : s.leg, a = f.ankle, bone = B.footL + r, x = a[0] + 0.01, h = 0.125 * u;
  k.add(ball([x * q, h, a[2] - 0.1 * u], [0.185 * u, h, 0.29 * u], 9, 6, [0, -0.12 * q, 0]), { color: dark, bone, fur: 1, crack: c.crack ?? 0, line: true, paint: (_x, y, _z, col) => { if (y < 0.02) col.multiplyScalar(0.8); } });
  k.add(cap([x * q, h * 0.75, a[2] - 0.05 * u], [0.12 * u, h * 0.82, 0.16 * u], 1.5, [Math.PI, 0, 0], 8, 2), { color: c.skin, bone });
  for (let n = -1; n <= 1; n++) {
    const px = (x + 0.012) * q + n * 0.105 * u, pz = a[2] - 0.33 * u + Math.abs(n) * 0.045 * u;
    if (boss || !s.bat) k.add(ball([px, h * 0.62, pz + 0.05 * u], [0.052 * u, h * 0.66, 0.07 * u], 5, 3), { color: c.skin, bone });
    k.add(tube([[px, h * 1.05, pz], [px, h * 0.95, pz - 0.09 * u], [px, h * 0.35, pz - 0.15 * u]], [0.045 * u, 0.036 * u, 0.002], 5), { color: c.claw, bone, gloss: 0.6 });
  }
}

function head(m: Clay): void {
  const { k, f, c, boss } = m, H = f.H, u = f.hs, fur: Coat = { bone: B.head, fur: 1, crack: c.crack ?? 0, line: true };
  const E = (x: number, y: number, z: number): V3 => [x * u, y * u, z * u], F = c.fur, D = c.dark;
  const [skull, skullLine] = sculptLined([
    { a: H(0, 0, 0), r: E(0.42, 0.37, 0.38), bone: B.head, color: F }, { a: H(0.26, -0.13, -0.1), r: E(0.19, 0.18, 0.2), bone: B.head, color: F }, { a: H(-0.26, -0.13, -0.1), r: E(0.19, 0.18, 0.2), bone: B.head, color: F },
    { a: H(0, 0.24, 0.06), r: E(0.24, 0.17, 0.3), bone: B.head, color: D },
  ], (boss ? 0.075 : 0.092) * u, 0.12 * u);
  k.add(skull, { ...fur, line: skullLine });
  // The snout: two soft cushions and a bridge.
  const [snout, snoutLine] = sculptLined([{ a: H(0.095, -0.12, -0.43), r: E(0.135, 0.11, 0.135), bone: B.head, color: c.light }, { a: H(-0.095, -0.12, -0.43), r: E(0.135, 0.11, 0.135), bone: B.head, color: c.light }, { a: H(0, -0.05, -0.38), r: E(0.14, 0.12, 0.17), bone: B.head, color: c.light }], (boss ? 0.054 : 0.068) * u, 0.07 * u);
  k.add(snout, { bone: B.head, fur: 0.5, line: snoutLine });
  k.add(ball(H(0, 0.02, -0.55), E(0.1, 0.068, 0.062), 9, 5), { color: c.nose, bone: B.head, gloss: 0.9 });
  // Mouth: a dark room behind the lower jaw, a tongue, and teeth.
  k.add(ball(H(0, -0.2, -0.3), E(0.165, 0.055, 0.22), 8, 4), { color: 0x4a0d18, bone: B.head, glow: c.glare ? 0.5 : 0 });
  k.add(ball(H(0, -0.265, -0.3), E(0.165, 0.07, 0.215), 9, 5), { color: c.light, bone: B.jaw, fur: 0.5, line: true, paint: (_x, _y, _z, col, ny) => { if (ny > 0.35) col.setRGB(0.12, 0.01, 0.02); } });
  k.add(tube([H(0, -0.215, -0.2), H(0, -0.2, -0.38), H(0, -0.215, -0.5)], [0.07 * u, 0.09 * u, 0.055 * u], 7, 1, 0.35), { color: 0xf0637a, bone: B.tongue, gloss: 0.3 });
  for (const q of SIDES) {
    const r = q > 0 ? 1 : 0;
    k.add(tube([H(0.1 * q, -0.19, -0.5), H(0.105 * q, -0.32, -0.5)], [0.034 * u, 0.002], 5), { color: 0xfffbe8, bone: B.head, gloss: 0.5 });
    k.add(tube([H(0.055 * q, -0.22, -0.48), H(0.055 * q, -0.15, -0.49)], [0.024 * u, 0.002], 4), { color: 0xfffbe8, bone: B.jaw });
    k.add(tube([H(0.115 * q, -0.23, -0.43), H(0.12 * q, -0.13, -0.44)], [0.03 * u, 0.002], 4), { color: 0xfffbe8, bone: B.jaw });
    eye(m, q, r); ear(m, q, r);
    for (const [y, z, len] of [[-0.02, 0.02, 0.17], [-0.15, -0.02, 0.21], [-0.27, -0.04, 0.17]].slice(0, boss ? 3 : 2) as [number, number, number][]) k.add(tube([H(0.33 * q, y, z), H((0.36 + len * 0.55) * q, y - 0.05, z + 0.02), H((0.36 + len) * q, y - 0.14, z + 0.05)], [0.085 * u, 0.055 * u, 0.002], 5, 1, 0.7), { color: F, bone: B.head, fur: 1 });
  }
  if (!c.bald) for (const [x, z, len, lean] of [[0, -0.12, 0.2, 0], [-0.08, -0.05, 0.17, -0.08], [0.09, -0.04, 0.16, 0.09]] as const) k.add(tube([H(x, 0.3, z), H(x + lean * 0.6, 0.3 + len * 0.7, z - 0.05), H(x + lean * 1.8, 0.32 + len, z - 0.13)], [0.075 * u, 0.05 * u, 0.002], 5, 1, 0.7), { color: D, bone: B.head, fur: 1 });
}

function eye(m: Clay, q: number, r: number): void {
  const { k, f, c, boss } = m, u = f.hs, at = f.at[B.eyeL + r]!, R = 0.128 * u, front: V3 = [-Math.PI / 2, 0, 0], bone = B.eyeL + r;
  k.add(cap(at, R, 1.95, front, 12, 4), { color: c.white ?? 0xffffff, bone: B.head, glow: 0.25, line: boss });
  k.add(cap(at, R * 1.015, 0.68, front, 12, 3), { color: c.iris, bone, glow: c.glare ?? 0.15 });
  k.add(cap(at, R * 1.03, c.glare ? 0.33 : 0.42, front, 10, 2), { color: 0x120a0c, bone });
  k.add(cap(at, R * 1.045, 0.17, [-Math.PI / 2 + 0.36, -0.3, 0], 7, 1), { color: 0xffffff, bone, glow: 1 });
  k.add(cap(at, R * 1.043, 0.085, [-Math.PI / 2 - 0.3, 0.26, 0], 5, 1), { color: 0xffffff, bone, glow: 0.8 });
  k.add(cap(at, R * 1.15, Math.PI / 2, [0, 0, 0], 10, 3), { color: c.fur, bone: B.lidL + r, fur: 0.4, line: true, paint: (_x, y, _z, col) => { if (y < at[1] + R * 0.1) col.multiplyScalar(0.35); } });
  k.add(tube([f.H(0.06 * q, 0.235, -0.4), f.H(0.17 * q, 0.275, -0.39), f.H(0.29 * q, 0.235, -0.31)], [0.036 * u, 0.045 * u, 0.012 * u], 6, 2, 0.8, true), { color: c.brow ?? c.nose, bone: B.browL + r, fur: 0.6 });
}

function ear(m: Clay, q: number, r: number): void {
  const { k, f, s, c, boss } = m, H = f.H, u = f.hs, bone = B.earL + r;
  if (s.bat) {
    k.add(tube([H(0.24 * q, 0.2, 0.02), H(0.36 * q, 0.42, 0.02), H(0.47 * q, 0.62, 0.03), H(0.52 * q, 0.78, 0.05)], [0.13 * u, 0.17 * u, 0.1 * u, 0.004], 7, 2, 0.45), { color: c.fur, bone, fur: 1, crack: c.crack ?? 0, line: true });
    k.add(tube([H(0.28 * q, 0.25, -0.05), H(0.365 * q, 0.42, -0.055), H(0.46 * q, 0.6, -0.02), H(0.505 * q, 0.7, 0.02)], [0.07 * u, 0.115 * u, 0.06 * u, 0.004], 6, 1, 0.3), { color: c.skin, bone });
  } else {
    k.add(ball(H(0.33 * q, 0.33, 0.02), [0.165 * u, 0.165 * u, 0.085 * u], 10, boss ? 7 : 6, [0, 0.25 * q, 0]), { color: c.fur, bone, fur: 1, crack: c.crack ?? 0, line: true });
    k.add(cap(H(0.325 * q, 0.325, -0.045), [0.105 * u, 0.05 * u, 0.105 * u], 1.6, [-Math.PI / 2, 0, -0.25 * q], 9, 2), { color: c.skin, bone });
  }
}

/** Wings like those of a bat: long fingers and a skin between them. */
function wings(m: Clay): void {
  const { k, s, c, f, boss } = m, w = s.wing, skin = c.membrane ?? c.skin;
  for (const q of SIDES) {
    const r = q > 0 ? 1 : 0, P = (x: number, y: number, z = 0.24): V3 => [(0.16 + x * w) * q, 0.82 + y * w, z];
    const A = P(0, 0, 0.2), J = f.at[B.wingL2 + r]!, tips = [P(1.44, -0.12), P(1.2, -0.52), P(0.74, -0.66), P(0.3, -0.5, 0.22), P(0, -0.28, 0.2)];
    const x2 = 0.16 + 0.56 * w, x3 = 0.16 + 1.0 * w;
    const bone = (x: number, _y: number, _z: number, o: number[]) => {
      const a = Math.abs(x), t2 = soft(x2 - 0.12 * w, x2 + 0.12 * w, a), t3 = soft(x3 - 0.12 * w, x3 + 0.12 * w, a);
      o[0] = B.wingL1 + r; o[1] = 1 - t2; o[2] = B.wingL2 + r; o[3] = t2 * (1 - t3); o[4] = B.wingL3 + r; o[5] = t2 * t3;
    };
    for (let n = 0; n < 4; n++) {
      const a = tips[n]!, b = tips[n + 1]!, top0 = n < 2 ? J : n === 2 ? J : [mixN(J[0], A[0], 0.45), mixN(J[1], A[1], 0.45), J[2]] as V3, top1 = n < 1 ? J : n < 2 ? J : n === 2 ? [mixN(J[0], A[0], 0.45), mixN(J[1], A[1], 0.45), J[2]] as V3 : A;
      const g = sheet((e, v) => {
        const u = q > 0 ? 1 - e : e, sag = Math.sin(u * Math.PI), t: V3 = [mixN(top0[0], top1[0], u), mixN(top0[1], top1[1], u), mixN(top0[2], top1[2], u)];
        const ex = mixN(a[0], b[0], u), ey = mixN(a[1], b[1], u) + sag * 0.13 * w, ez = mixN(a[2], b[2], u);
        return [mixN(t[0], ex, v), mixN(t[1], ey, v), mixN(t[2], ez, v) + sag * Math.sin(v * Math.PI * 0.8) * 0.07 * w];
      }, 5, 3, 0.008);
      k.add(g, { color: skin, bone, fur: 0.25, glow: c.wingGlow ?? 0.05, paint: (_x, y, _z, col) => col.multiplyScalar(0.55 + 0.7 * soft(-0.65, 0.35, (y - 0.82) / w)) });
    }
    const sticks: [V3[], number[]][] = [[[A, J], [0.06, 0.05]], [[J, P(1.05, 0.12), tips[0]!], [0.045, 0.035, 0.012]], [[J, P(0.98, -0.1), tips[1]!], [0.036, 0.028, 0.01]], [[J, P(0.7, -0.2), tips[2]!], [0.034, 0.026, 0.01]]];
    for (const [pts, rad] of sticks) k.add(tube(pts, rad.map((v) => v * Math.sqrt(w)), 5, boss ? 2 : 1), { color: c.fur, bone, fur: 0.5, line: true });
    k.add(tube([J, [J[0] + 0.02 * q, J[1] + 0.09 * w, J[2] - 0.05], [J[0] - 0.05 * q, J[1] + 0.17 * w, J[2] - 0.08]], [0.045, 0.03, 0.002], 5), { color: c.claw, bone, gloss: 0.6 });
  }
}
const mixN = (a: number, b: number, t: number) => a + (b - a) * t;

/** Things that show only in some moments: stars around the head, a bubble of sleep, honey on the feet, a siren, a stone. */
function gear(m: Clay): void {
  const { k, f, s, boss } = m, u = f.hs, c = f.at[B.stars]!, n = boss ? 5 : 3;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; k.add(star([c[0] + Math.sin(a) * 0.42 * u, c[1] + Math.sin(a * 2) * 0.03, c[2] + Math.cos(a) * 0.42 * u], 0.1 * u, [0, a, 0]), { color: 0xffd83a, bone: B.stars, glow: 0.7 }); }
  const w = f.at[B.bubble]!;
  k.add(ball([w[0], w[1], w[2] - 0.09 * u], 0.09 * u, 7, 4), { color: 0xa8dcf5, bone: B.bubble, gloss: 1, glow: 0.3 });
  const wide = s.bat ? 0.42 : 0.62;
  k.add(cap([0, -0.01, -0.06], [wide, 0.075, wide * 0.85], Math.PI / 2, [0, 0, 0], 12, 2), { color: 0xf2a516, bone: B.goo, gloss: 0.7, glow: 0.25 });
  for (const q of SIDES) k.add(cap([f.ankle[0] * q, 0.02, f.ankle[2] - 0.08], s.bat ? [0.13, 0.12, 0.17] : [0.24 * s.leg, 0.2, 0.34 * s.leg], Math.PI / 2, [0, 0, 0], 8, 2), { color: 0xf7b52a, bone: B.goo, gloss: 0.7, glow: 0.25 });
  const h = f.at[B.siren]!;
  if (!s.bat && !boss) lamp(k, [h[0] + 0.02, h[1] - 0.2, h[2] + 0.06], 0.17, B.siren, [Math.PI, 0, 0]);
  if (boss) k.add(ball([h[0], h[1] - 0.08, h[2] - 0.05], (s.bat ? 0.11 : 0.24), 8, 6), { color: s.bat ? 0x1b2418 : 0x8d8478, bone: B.ammo, gloss: s.bat ? 0.8 : 0, fur: 0.8 });
}

/** A lamp of a siren: one half is red, the other half is blue. It turns with its bone. */
export function lamp(k: Skin, at: V3, r: number, bone: number, turn: V3): void {
  k.add(donut(at, r * 1.02, r * 0.2, [turn[0] + Math.PI / 2, 0, 0], [1, 1, 1], 10, 4), { color: 0x2a2d38, bone, gloss: 0.3 });
  const d = turn[0] ? -1 : 1;
  k.add(cap(at, [r * 0.95, r * 1.25, r * 0.95], Math.PI / 2, turn, 10, 3), { bone, glow: 1.1, gloss: 0.8, color: 0xff2020, paint: (x, _y, _z, c) => { if ((x - at[0]) * d > 0.001) c.set(0x1f5cff); } });
}

export { leaf, shard, soft, SIDES };
