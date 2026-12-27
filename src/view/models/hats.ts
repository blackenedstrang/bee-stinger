/** The hats of the bees. Number n comes from the chest of level n. A hat stands on its brim at y = 0 and looks toward negative z. */
import * as THREE from 'three';
import { Prop, Skin, block, join, once } from '../props/kit';
import { tile } from '../props/things';
import { ball, cap, cut, donut, lathe, leaf, shard, star, tube, type V3 } from './skin';

const PI = Math.PI, { sin, cos } = Math, B = { bone: 0, line: true };
const spin = (n: number, f: (a: number, i: number) => void) => { for (let i = 0; i < n; i++) f((i / n) * PI * 2, i); };

const MAKE: ((k: Skin) => void)[] = [
  // 1 A straw hat with a red band and a daisy.
  (k) => {
    k.add(lathe([0, 0, 0], [[0.17, 0], [0.4, -0.02], [0.41, 0.01], [0.2, 0.035], [0.19, 0.17], [0.13, 0.215], [0.001, 0.22]], 18), { color: 0xf2cf72, fur: 0.9, ...B });
    k.add(lathe([0, 0.03, 0], [[0.205, 0], [0.202, 0.06]], 18), { color: 0xe23a35, ...B });
    spin(6, (a) => k.add(ball([0.12 + sin(a) * 0.05, 0.075 + cos(a) * 0.05, -0.185], [0.03, 0.03, 0.02], 6, 4), { color: 0xffffff, bone: 0, glow: 0.3 })); k.add(ball([0.12, 0.075, -0.2], 0.028, 6, 4), { color: 0xffc52b, bone: 0, glow: 0.3 });
  },
  // 2 The helmet of a miner with a lamp.
  (k) => {
    k.add(cap([0, 0, 0], [0.24, 0.24, 0.25], PI / 2, [0, 0, 0], 16, 6), { color: 0xffb52a, gloss: 0.7, ...B }); k.add(lathe([0, -0.01, -0.02], [[0.2, 0], [0.3, 0], [0.3, 0.025], [0.22, 0.03]], 18), { color: 0xffb52a, ...B });
    for (const x of [-0.07, 0.07]) k.add(tube([[x, 0.02, 0.24], [x, 0.2, 0.13], [x, 0.24, 0], [x, 0.2, -0.13]], [0.016, 0.016, 0.016, 0.016], 5, 2), { color: 0xe08a10, bone: 0 });
    k.add(lathe([0, 0.13, -0.21], [[0.001, 0.06], [0.085, 0.06], [0.1, 0], [0.06, -0.06]], 12, [-PI / 2, 0, 0]), { color: 0x59606e, gloss: 0.8, ...B }); k.add(ball([0, 0.13, -0.27], [0.07, 0.07, 0.03], 10, 6), { color: 0xfffbd0, bone: 0, glow: 1.6 });
  },
  // 3 A wizard hat with stars.
  (k) => {
    k.add(lathe([0, 0, 0], [[0.18, 0], [0.38, -0.015], [0.39, 0.012], [0.21, 0.03]], 18), { color: 0x5a3fc0, ...B });
    k.add(tube([[0, 0, 0], [0, 0.2, 0], [0.02, 0.38, 0.03], [0.1, 0.52, 0.08], [0.2, 0.56, 0.1]], [0.21, 0.15, 0.09, 0.045, 0.006], 12, 2), { color: 0x5a3fc0, ...B }); k.add(lathe([0, 0.03, 0], [[0.205, 0], [0.19, 0.055]], 16), { color: 0xffc52b, gloss: 0.8, ...B });
    for (const [a, y, r, s] of [[0, 0.17, 0.165, 0.055], [1.5, 0.23, 0.145, 0.05], [2.9, 0.16, 0.17, 0.05], [4.3, 0.26, 0.135, 0.045]] as const) k.add(star([-sin(a) * r, y, -cos(a) * r], s, [0, a, 0]), { color: 0xffe45a, bone: 0, glow: 1 });
  },
  // 4 The helmet of a fire fighter.
  (k) => {
    k.add(cap([0, 0.01, 0], [0.24, 0.26, 0.26], PI / 2, [0, 0, 0], 16, 6), { color: 0xe22a22, gloss: 0.9, ...B }); k.add(lathe([0, 0, 0.04], [[0.2, 0], [0.31, -0.03], [0.32, 0], [0.22, 0.03]], 18, [0.08, 0, 0], [1, 1, 1.15]), { color: 0xe22a22, gloss: 0.6, ...B });
    k.add(tube([[0, 0.12, -0.24], [0, 0.27, -0.13], [0, 0.31, 0.02], [0, 0.25, 0.17], [0, 0.08, 0.26]], [0.03, 0.04, 0.045, 0.04, 0.03], 6, 2), { color: 0xffc52b, gloss: 0.8, ...B });
    k.add(tile([0, 0.12, -0.255], 0.1, 0.05, 6, [-0.25, PI, 0]), { color: 0xffd94a, gloss: 0.8, glow: 0.3, ...B }); k.add(star([0, 0.12, -0.29], 0.06, [0.25, 0, 0]), { color: 0xe22a22, bone: 0, glow: 0.4 });
  },
  // 5 A pumpkin.
  (k) => {
    spin(9, (a, i) => k.add(ball([sin(a) * 0.14, 0.13, cos(a) * 0.14], [0.115, 0.16, 0.115], 8, 6), { color: i % 2 ? 0xff8a1e : 0xf57410, gloss: 0.4, ...B })); k.add(ball([0, 0.13, 0], [0.18, 0.14, 0.18], 8, 6), { color: 0xf57410, bone: 0 });
    k.add(tube([[0, 0.24, 0], [0.01, 0.34, 0], [0.06, 0.4, 0.02]], [0.045, 0.03, 0.036], 6, 2), { color: 0x4f7a2a, ...B }); k.add(leaf([0.02, 0.28, 0], 0.2, 0.1, [0.5, 0.6, -1.3]), { color: 0x6fae35, ...B });
    for (const q of [1, -1]) k.add(shard([0.09 * q, 0.12, -0.245], 0.035, 0.07, [0.1, 0, 0], 3, 0.5), { color: 0xffe45a, bone: 0, glow: 1.4 });
  },
  // 6 The cap of a mushroom.
  (k) => {
    k.add(lathe([0, 0, 0], [[0.12, 0.02], [0.33, -0.03], [0.37, 0.03], [0.33, 0.15], [0.21, 0.26], [0.001, 0.3]], 18), { color: 0xe8303a, gloss: 0.7, ...B });
    for (const [a, r, y, s] of [[0, 0.3, 0.17, 0.065], [1.3, 0.32, 0.12, 0.05], [2.3, 0.26, 0.21, 0.06], [3.4, 0.32, 0.12, 0.065], [4.6, 0.31, 0.15, 0.055], [5.5, 0.16, 0.27, 0.055], [2.8, 0.05, 0.3, 0.06]] as const) k.add(ball([-sin(a) * r, y, -cos(a) * r], [s, s * 0.8, s], 8, 5), { color: 0xffffff, bone: 0, glow: 0.3 });
  },
  // 7 A warm hat with a white pompom.
  (k) => {
    k.add(cap([0, 0.04, 0], [0.235, 0.3, 0.24], PI / 2, [0, 0, 0], 16, 6), { color: 0x2f9be0, fur: 1, ...B, paint: (x, y, z, c) => { if (y > 0.12 && y < 0.2) c.set(0xffffff); else if (y > 0.2 && sin(Math.atan2(x, z) * 8) > 0.2 && y < 0.27) c.set(0xe8343c); } });
    k.add(donut([0, 0.03, 0], 0.23, 0.055, [PI / 2, 0, 0], [1, 1, 1], 18, 6), { color: 0xffffff, fur: 1, ...B }); k.add(ball([0, 0.38, 0], 0.095, 9, 7), { color: 0xffffff, fur: 1, glow: 0.2, ...B });
    for (const q of [1, -1]) { k.add(ball([0.225 * q, -0.07, -0.02], [0.05, 0.1, 0.08], 8, 6), { color: 0x2f9be0, fur: 1, ...B }); k.add(tube([[0.23 * q, -0.15, -0.02], [0.24 * q, -0.27, -0.02]], [0.014, 0.014], 5), { color: 0xffffff, bone: 0 }); k.add(ball([0.24 * q, -0.29, -0.02], 0.035, 6, 5), { color: 0xffffff, fur: 1, ...B }); }
  },
  // 8 The hat of a pirate with a friendly skull.
  (k) => {
    k.add(cap([0, 0, 0], [0.22, 0.2, 0.22], PI / 2, [0, 0, 0], 14, 5), { color: 0x2b2430, ...B });
    const edge = (q: number): V3[] => Array.from({ length: 9 }, (_, i) => { const u = i / 4 - 1; return [u * 0.38, 0.03 + 0.24 * cos(u * PI * 0.5) + 0.05 * u * u, q * (0.07 + 0.17 * (1 - u * u))]; });
    for (const q of [-1, 1]) { const top = edge(q), p: number[] = [], i: number[] = []; for (const [x, y, z] of top) p.push(x * 0.82, 0, z * 0.95, x, y, z * 1.12); for (let c = 0; c < 8; c++) { const a = c * 2; i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3); } k.add(cut({ p, n: [], i }, [0, 0.1, 0]), { color: 0x3a3142, bone: 0 }); k.add(tube(top.map(([x, y, z]) => [x, y, z * 1.12] as V3), Array(9).fill(0.02) as number[], 5, 1), { color: 0xffd34d, gloss: 0.7, ...B }); }
    k.add(ball([0, 0.165, -0.265], [0.07, 0.065, 0.03], 9, 6), { color: 0xffffff, bone: 0, glow: 0.5 }); k.add(block([0, 0.105, -0.265], [0.07, 0.05, 0.03], 0.012), { color: 0xffffff, bone: 0, glow: 0.5 });
    for (const q of [1, -1]) { k.add(ball([0.027 * q, 0.165, -0.292], [0.02, 0.024, 0.01], 6, 4), { color: 0x2b2430, bone: 0 }); k.add(tube([[-0.11 * q, 0.03, -0.262], [0.11 * q, 0.1, -0.262]], [0.014, 0.014], 5), { color: 0xffffff, bone: 0, glow: 0.5 }); }
  },
  // 9 A small ship from space, and its pilot.
  (k) => {
    k.add(lathe([0, 0.02, 0], [[0.001, -0.02], [0.18, -0.02], [0.4, 0.06], [0.4, 0.085], [0.2, 0.15], [0.001, 0.16]], 20), { color: 0xc3cbe0, gloss: 1, ...B }); k.add(donut([0, 0.092, 0], 0.4, 0.022, [PI / 2, 0, 0], [1, 1, 1], 20, 5), { color: 0x7e8ab0, gloss: 1, bone: 0 });
    spin(8, (a, i) => k.add(ball([sin(a) * 0.32, 0.13, cos(a) * 0.32], 0.034, 7, 5), { color: i % 2 ? 0xff5a7a : 0x57f0ff, bone: 0, glow: 1.6 }));
    k.add(ball([0, 0.25, 0], [0.13, 0.12, 0.12], 11, 8), { color: 0x7ee04a, gloss: 0.7, glow: 0.3, ...B });
    for (const q of [1, -1]) { k.add(ball([0.055 * q, 0.27, -0.1], [0.038, 0.048, 0.025], 8, 5, [0, 0, -0.35 * q]), { color: 0x1c1430, gloss: 1, bone: 0 }); k.add(tube([[0.05 * q, 0.35, 0], [0.09 * q, 0.44, -0.02]], [0.011, 0.011], 5), { color: 0x4fae2a, bone: 0 }); k.add(ball([0.093 * q, 0.455, -0.02], 0.026, 6, 5), { color: 0xffe45a, bone: 0, glow: 1.2 }); }
  },
  // 10 The helmet of a viking.
  (k) => {
    k.add(cap([0, 0.01, 0], [0.24, 0.27, 0.25], PI / 2, [0, 0, 0], 16, 6), { color: 0xb8bfcd, gloss: 1, ...B }); k.add(lathe([0, -0.02, 0], [[0.235, 0], [0.265, 0], [0.265, 0.07], [0.235, 0.075]], 18), { color: 0xffc52b, gloss: 0.9, ...B });
    k.add(tube([[0, 0.03, -0.262], [0, 0.18, -0.2], [0, 0.29, 0], [0, 0.18, 0.2], [0, 0.03, 0.262]], [0.028, 0.03, 0.03, 0.03, 0.028], 6, 2), { color: 0xffc52b, gloss: 0.9, bone: 0 }); spin(8, (a) => k.add(ball([sin(a + 0.4) * 0.268, 0.015, cos(a + 0.4) * 0.268], 0.02, 6, 4), { color: 0xffffff, bone: 0, gloss: 1 }));
    for (const q of [1, -1]) { k.add(tube([[0.2 * q, 0.12, 0], [0.34 * q, 0.14, 0], [0.43 * q, 0.25, -0.02], [0.42 * q, 0.4, -0.05]], [0.075, 0.065, 0.045, 0.006], 9, 2), { color: 0xfff3d8, gloss: 0.4, ...B }); k.add(donut([0.225 * q, 0.12, 0], 0.075, 0.02, [0, PI / 2, 0], [1, 1, 1], 12, 5), { color: 0xffc52b, gloss: 0.9, bone: 0 }); }
  },
];
export const HAT_COUNT = MAKE.length;
export const HAT_NAMES = ['Straw hat', 'Miner helmet', 'Wizard hat', 'Fire helmet', 'Pumpkin', 'Mushroom cap', 'Pompom hat', 'Pirate hat', 'Space ship', 'Viking helmet'] as const;

/** A hat as one mesh, or null for a number that this version does not know. */
export function makeHat(n: number): THREE.Mesh | null {
  const make = MAKE[n - 1];
  if (!make) return null;
  return new Prop(once(`hat-${n}`, () => { const k = new Skin(); make(k); return join(k); })).mesh;
}

/** The bone of the head in models/bee.ts, and where a hat sits on it. */
const HEAD = 3, SEAT: V3 = [0, 0.205, -0.14];
/** Puts a hat on a bee, or takes it off with 0. The hat moves with the head. */
export function wearHat(bee: THREE.Object3D, n: number): void {
  let head: THREE.Object3D | undefined;
  bee.traverse((o) => { if (o instanceof THREE.SkinnedMesh) head ??= o.skeleton.bones[HEAD]; });
  if (!head) return;
  for (const o of [...head.children]) if (o.userData.hat) head.remove(o);
  const hat = makeHat(n);
  if (!hat) return;
  hat.userData.hat = true;
  hat.position.set(...SEAT); hat.rotation.x = 0.1; hat.scale.setScalar(1.05);
  head.add(hat);
}
