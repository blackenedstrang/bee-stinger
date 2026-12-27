/** The gates between the parts of a level. A row of pillars sinks into the ground, one pair after the other. */
import type * as THREE from 'three';
import type { Theme } from '../../sim/types';
import { ball, cap, cut, donut, lathe, shard, tube, type Raw, type V3 } from '../models/skin';
import { HEAT, Prop, Skin, WOOD_X, WOOD_Y, block, join, once } from './kit';
import { tile } from './things';

const PI = Math.PI, { sin, cos, min, max, abs } = Math;
export type Need = 'switch' | 'flowers' | 'foes' | 'boss' | 'none';

interface Look { post: number; mark: number; bars: readonly number[]; cap: number; glow: number; kind: 'log' | 'shard' | 'stone' | 'stem' | 'cane' | 'metal' | 'wax' }
const LOOKS: Record<Theme, Look> = {
  meadow: { kind: 'log', post: 0x9a5f30, mark: 0xe8463c, bars: [0xc98a4b, 0xb3743a], cap: 0xf6dfae, glow: 0 },
  crystal: { kind: 'shard', post: 0x8468d8, mark: 0xffd23c, bars: [0xffb02e, 0xffd76a], cap: 0xfff3c0, glow: 0.4 },
  night: { kind: 'log', post: 0x5a4a8a, mark: 0xffd23c, bars: [0x8a6fc0, 0x7058a8], cap: 0xffe9a0, glow: 0.12 },
  lava: { kind: 'stone', post: 0x54484e, mark: 0x39d6d8, bars: [0x8a7a80, 0x766870], cap: 0xa89aa0, glow: 0 },
  autumn: { kind: 'log', post: 0x6a4428, mark: 0x8a4fe0, bars: [0xe6c890, 0xd2ae74], cap: 0xfff0cc, glow: 0 },
  mushroom: { kind: 'stem', post: 0x6d4a52, mark: 0xffb02e, bars: [0xfff0d4, 0xf0dcb8], cap: 0xff6a2e, glow: 0.12 },
  snow: { kind: 'shard', post: 0x7a4826, mark: 0xe0342f, bars: [0x5cb8f0, 0x8ad4fa], cap: 0xffffff, glow: 0.2 },
  jungle: { kind: 'cane', post: 0x7a5224, mark: 0xff4f9a, bars: [0xf2cf52, 0xe2b83a], cap: 0xfff0b0, glow: 0.05 },
  moon: { kind: 'metal', post: 0x6a7898, mark: 0xff8a2a, bars: [0xf4f6fc, 0xff8a2a], cap: 0x4ab8ff, glow: 0.1 },
  hive: { kind: 'wax', post: 0x7a4420, mark: 0x3f8cf0, bars: [0xfff0bc, 0xffe08a], cap: 0x3f8cf0, glow: 0.1 },
};

/** Part 0 is the frame. The parts 1 to 7 are the pairs of pillars, from the middle to the sides. */
function gate(theme: Theme, half: number, height: number): THREE.BufferGeometry {
  const k = new Skin(), L = LOOKS[theme], N = 14, w = (half * 2 - 0.7) / N, top = height - 1.35, wood = L.kind === 'log' || L.kind === 'cane' || L.kind === 'stem' || theme === 'snow', mark = { fur: 0.9, crack: wood ? WOOD_Y : 0 };
  for (const q of [-1, 1]) {
    k.add(lathe([q * (half + 0.15), 0, 0], [[0.95, -0.3], [0.8, 0.35], [0.6, 0.6], [0.55, height * 0.5], [0.62, height - 0.5], [0.4, height - 0.1]], 9), { color: L.post, bone: 0, line: true, ...mark });
    for (const y of [1.2, height - 1.5]) k.add(donut([q * (half + 0.15), y, 0], 0.62, 0.15, [PI / 2, 0, 0], [1, 1, 1], 12, 4), { color: L.mark, bone: 0, glow: 0.3 });
    // A drop of honey burns on each post.
    k.add(ball([q * (half - 0.62), height * 0.6, 0.35], [0.24, 0.32, 0.24], 8, 5), { color: 0xffa816, bone: 0, line: true, glow: 0.7, gloss: 1 });
  }
  const arch: V3[] = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const x = (i / 4 - 1) * (half + 0.3); return [x, height - 0.75 + 0.5 * (1 - (x / half) ** 2), 0]; });
  k.add(tube(arch, [0.5, 0.42, 0.4, 0.42, 0.44, 0.42, 0.4, 0.42, 0.5], 7, 1, 1, true), { color: L.post, bone: 0, line: true, fur: 0.9, crack: wood ? WOOD_X : 0 });
  for (let i = -3; i <= 3; i++) { const x = (i / 3.6) * half, y = height - 0.75 + 0.5 * (1 - (x / half) ** 2); k.add(theme === 'snow' || L.kind === 'shard' ? shard([x, y - 0.25, 0], 0.16, 0.7 + 0.25 * (i & 1), [PI, 0, 0], 5) : tile([x, y, 0.36], 0.3, 0.2, 6), { color: i % 2 ? L.mark : 0xffb41f, bone: 0, line: true, glow: 0.4 }); }
  for (let i = 0; i < N; i++) {
    const x = (i + 0.5 - N / 2) * w, bone = 1 + Math.floor(abs(i + 0.5 - N / 2)), r = w * 0.53, z = i % 2 ? 0.07 : -0.07, h = top - (0.35 + 0.35 * sin(i * 2.3)) * (L.kind === 'metal' || L.kind === 'wax' ? 0.3 : 1) - 0.5 * abs(x / half), color = L.bars[i % L.bars.length]!, o = { color, bone, line: true, glow: L.glow, fur: 1 };
    switch (L.kind) {
      case 'log': k.add(lathe([x, 0, z], [[r, -0.4], [r * 0.95, h - 0.7], [r * 0.9, h - 0.62], [0.001, h]], 7), { ...o, crack: WOOD_Y, paint: (_x, y, _z, q) => { if (y > h - 0.65) q.set(L.cap); } }); break;
      case 'shard': k.add(shard([x, -0.4, z], r * 1.25, h + 0.6, [0, i, 0.03 * sin(i * 5)], 5, 0.16), { ...o, fur: 0.2, gloss: 0.5, paint: (_x, y, _z, q) => { if (y > h) q.set(L.cap); } }); break;
      case 'stone': k.add(tile([x, h / 2 - 0.2, z], r * 1.2, h + 0.4, 6, [-PI / 2, 0, 0]), { ...o, crack: i % 3 === 1 ? HEAT : 0 }); break;
      case 'stem': k.add(tube([[x, -0.4, z], [x + 0.12 * sin(i), h * 0.45, z], [x, h - 0.35, z]], [r * 0.95, r * 0.75, r * 0.65], 6), { ...o, crack: WOOD_Y }); k.add(cap([x, h - 0.5, z], [r * 1.25, 0.6, r * 1.25], PI / 2, [0, 0, 0], 8, 2), { color: L.cap, bone, line: true, glow: 0.3 }); break;
      case 'cane': k.add(lathe([x, 0, z], [[r * 0.8, -0.4], ...(i % 2 ? [] : [[r * 0.86, h * 0.34], [r * 1.06, h * 0.35], [r * 0.84, h * 0.36]] as const), [r, h - 0.45], [0.001, h]], 6), { ...o, fur: 0.6, crack: WOOD_Y }); break;
      case 'metal': k.add(lathe([x, 0, z], [[r, -0.4], ...(i % 2 ? [] : [[r, h * 0.7], [r * 1.02, h * 0.701], [r, h * 0.73], [r, h * 0.731]] as const), [r, h - 0.4], [0.001, h]], 6), { ...o, fur: 0, gloss: 0.4, paint: (_x, y, _z, q) => { if (y > h * 0.7005 && y < h * 0.7305) q.set(L.cap); else if (y > h - 0.45) q.multiplyScalar(0.8); } }); break;
      case 'wax': k.add(tile([x, h / 2 - 0.2, z], r * 1.2, h + 0.4, 6, [-PI / 2, 0, 0]), { ...o, fur: 0.4 }); k.add(tile([x, h * 0.75, z + r * 0.9], r * 0.7, 0.2, 6), { color: 0xffa816, bone, glow: 0.4, gloss: 0.8 }); break;
    }
  }
  return join(k);
}

/** The flat shape of a crown with three points, `thick` deep. */
function crown(w: number, h: number, thick: number, z: number): Raw {
  const top: [number, number][] = [[-0.5, -0.5], [-0.53, 0.27], [-0.24, -0.1], [0, 0.55], [0.24, -0.1], [0.53, 0.27], [0.5, -0.5]], m: Raw = { p: [], n: [], i: [] }, n = top.length;
  for (const s of [1, -1]) for (const [x, y] of top) m.p.push(x * w, y * h, z + (s * thick) / 2);
  for (const [a, b, c] of [[0, 2, 1], [0, 6, 2], [2, 6, 4], [2, 4, 3], [4, 6, 5]] as const) m.i.push(a, b, c, n + a, n + c, n + b);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.i.push(i, j, n + i, j, n + j, n + i); }
  return cut(m, [0, 0, z]);
}

/** The large sign in the middle of the gate. It looks along +z, where the bee comes from. */
function sign(need: Need): THREE.BufferGeometry {
  const k = new Skin(), Z = 0.24, plain = { bone: 0, line: true };
  const back = { switch: 0x2a5fd0, flowers: 0x2f9e4a, foes: 0xffc83a, boss: 0x8a1f3a, none: 0x3a2a55 }[need];
  k.add(tile([0, 0, 0], 1.8, 0.3, 6), { ...plain, color: 0xfff6dc, glow: 0.35 });
  k.add(tile([0, 0, 0.1], 1.55, 0.22, 6), { bone: 0, color: back, glow: 0.35 });
  const o = { bone: 1, line: true, glow: 0.45 };
  if (need === 'flowers') {
    for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2, x = sin(a), y = cos(a); k.add(cap([x * 0.7, y * 0.7, Z], [0.33, 0.2, 0.46], 2, [PI / 2, a, 0], 8, 3), { ...o, color: 0xff4f9a }); }
    k.add(cap([0, 0, Z + 0.06], [0.43, 0.32, 0.43], 2, [PI / 2, 0, 0], 12, 3), { ...o, color: 0xffb01c, gloss: 1 });
  } else if (need === 'foes') {
    // The face of a bear.
    for (const q of [-1, 1]) { k.add(cap([q * 0.72, 0.68, Z - 0.02], [0.34, 0.18, 0.34], 2, [PI / 2, 0, 0], 10, 2), { ...o, color: 0x7a4520 }); k.add(cap([q * 0.72, 0.68, Z + 0.1], [0.19, 0.1, 0.19], PI / 2, [PI / 2, 0, 0], 8, 2), { bone: 1, color: 0xf0b890 }); }
    k.add(cap([0, 0, Z - 0.02], [0.98, 0.36, 0.88], 2, [PI / 2, 0, 0], 16, 4), { ...o, color: 0x8f5428 });
    k.add(cap([0, -0.32, Z + 0.2], [0.48, 0.25, 0.36], 2, [PI / 2, 0, 0], 12, 3), { ...o, color: 0xf3cf9e }); k.add(ball([0, -0.16, Z + 0.42], [0.2, 0.14, 0.09], 9, 6), { bone: 1, color: 0x2a1610, gloss: 1 });
    for (const q of [-1, 1]) { k.add(cap([q * 0.36, 0.2, Z + 0.26], [0.18, 0.1, 0.22], PI / 2, [PI / 2, 0, 0], 9, 2), { bone: 1, color: 0xffffff, glow: 0.7 }); k.add(cap([q * 0.32, 0.18, Z + 0.33], [0.095, 0.07, 0.125], PI / 2, [PI / 2, 0, 0], 8, 2), { bone: 1, color: 0x1a0f0c }); k.add(block([q * 0.37, 0.5, Z + 0.3], [0.44, 0.13, 0.1], 0.03, [0, 0, q * 0.35]), { bone: 1, color: 0x3a1c0c }); }
  } else if (need === 'boss') {
    // One band with zigzag points. Each point carries a red stone.
    k.add(crown(1.75, 1.5, 0.3, Z + 0.12), { ...o, color: 0xffb81f });
    k.add(block([0, -0.62, Z + 0.16], [1.72, 0.3, 0.36], 0.06), { ...o, color: 0xffc83a, gloss: 0.6 });
    for (const [x, y] of [[-0.93, 0.44], [0, 0.86], [0.93, 0.44]] as const) k.add(ball([x, y, Z + 0.12], 0.17, 9, 5), { ...o, color: 0xff3b4a, gloss: 1 });
    for (const x of [-0.52, 0, 0.52]) k.add(cap([x, -0.62, Z + 0.32], [0.13, 0.08, 0.13], PI / 2, [PI / 2, 0, 0], 8, 2), { bone: 1, color: 0x4ae0ff, glow: 0.5, gloss: 1 });
  } else if (need === 'switch') {
    // A crate on its plate, and a lever. One of them stands near the gate.
    const z = Z + 0.12;
    k.add(block([-0.56, -0.68, z], [1.12, 0.2, 0.3], 0.05), { ...o, color: 0xff5a1f });
    k.add(block([-0.56, -0.13, z], [0.86, 0.86, 0.3], 0.06), { ...o, color: 0xd8934c }); k.add(tile([-0.56, -0.13, z + 0.16], 0.27, 0.1, 6), { bone: 1, color: 0xffb81f, glow: 0.5 });
    k.add(tube([[-0.56, 1.08, z], [-0.56, 0.78, z]], [0.11, 0.11], 4, 1, 1, true), { bone: 1, color: 0xffe21f, glow: 0.7 }); k.add(shard([-0.56, 0.86, z], 0.25, 0.42, [PI, 0, 0], 4, 0.95), { bone: 1, color: 0xffe21f, glow: 0.7 });
    k.add(block([0.68, -0.68, z], [0.86, 0.2, 0.3], 0.05), { ...o, color: 0xf2ead8 }); k.add(cap([0.68, -0.6, z], [0.3, 0.3, 0.18], PI / 2, [0, 0, 0], 8, 3), { ...o, color: 0xffc21f });
    k.add(tube([[0.66, -0.45, z], [0.86, 0.35, z]], [0.1, 0.085], 6), { ...o, color: 0xf4f7ff }); k.add(ball([0.88, 0.48, z], 0.27, 10, 7), { ...o, color: 0xff2f2a, gloss: 1 });
  } else for (const q of [-1, 1]) k.add(block([0, 0, Z + 0.1 + q * 0.02], [2.0, 0.42, 0.2], 0.06, [0, 0, (q * PI) / 4]), { ...o, color: 0xff3b3b });
  return join(k);
}

export function makeDoor(theme: Theme, half: number, height: number) {
  const W = Math.round(half * 10) / 10, H = Math.round(height * 10) / 10, p = new Prop(once(`door-${theme}-${W}-${H}`, () => gate(theme, W, H))), root = p.mesh, y = min(3.6, H * 0.42);
  let badge: Prop | null = null;
  const seed = half + height; p.mesh.frustumCulled = false;
  return {
    root: root as THREE.Object3D,
    set(s: { open: number; need: Need; time: number }): void {
      if (!badge) { badge = new Prop(once(`sign-${s.need}`, () => sign(s.need))); badge.mesh.position.set(0, y, 0.75); root.add(badge.mesh); }
      const t = s.time + seed, o = s.open;
      p.move(0, 0, 0, 0);
      for (let i = 1; i < 8; i++) {
        // First a short jump, and then the pair falls into the ground.
        const e = min(1, max(0, o * 1.75 - (i - 1) * 0.125)), jump = 0.35 * sin(min(1, e * 4) * PI), down = e * e * (H + 0.8), k = e >= 1 ? 0.001 : 1;
        p.move(i, 0, -0.4, 0, 0, 0, 0, k, k, k, 0, jump - down, 0);
      }
      const gone = min(1, o * 2.2), z = max(0.001, (1 - gone) * (1 + 0.9 * sin(gone * PI)) * (1 + 0.025 * sin(t * 3)));
      badge.mesh.visible = gone < 1; badge.move(0, 0, 0, 0, 0, gone * 5, 0, z); badge.move(1, 0, 0, 0, 0, gone * 5, 0.09 * sin(t * 2.6), z * (1 + 0.04 * sin(t * 5.2))); badge.glow = 1 + 0.3 * sin(t * 5.2) + 3 * gone;
    },
  };
}
