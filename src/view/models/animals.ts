/** The animals of the open world, and the gates between its lands. An animal is one draw call: a few stiff parts that hop, nod, and wag. They look toward -z, like all characters. */
import * as THREE from 'three';
import type { Animal, AnimalKind, Theme } from '../../sim/types';
import { cushion, heart } from '../props/items';
import { Prop, Skin, join, once } from '../props/kit';
import { COLS, ROWS, pictures, place } from '../scenery/pictures';
import { ball, cap, donut, lathe, leaf, shard, star, tube, type V3 } from './skin';

const PI = Math.PI, { sin, cos, abs, max, min } = Math;
const BODY = 0, HEAD = 1, LEGS = 2, LEGS2 = 3, TAIL = 4, EARS = 5, WING = 6, WING2 = 7;
const DARK = 0x2a1a18, PINK = 0xff9fb4;
type Both = (s: 1 | -1) => void;
const both = (f: Both): void => { f(1); f(-1); };

/** Two big shiny eyes and red cheeks, so that every animal looks friendly. `at` is the middle between the eyes. */
function face(k: Skin, at: V3, wide: number, r: number, cheeks = true): void {
  both((s) => {
    k.add(ball([at[0] + s * wide, at[1], at[2]], [r * 0.82, r, r * 0.6], 10, 8), { color: DARK, bone: HEAD, gloss: 1 });
    k.add(ball([at[0] + s * wide - r * 0.24, at[1] + r * 0.38, at[2] - r * 0.52], r * 0.34, 7, 5), { color: 0xffffff, bone: HEAD, glow: 0.8 });
    k.add(ball([at[0] + s * wide + r * 0.22, at[1] - r * 0.4, at[2] - r * 0.5], r * 0.16, 5, 4), { color: 0xffffff, bone: HEAD, glow: 0.6 });
    if (cheeks) k.add(ball([at[0] + s * wide * 1.5, at[1] - r * 1.15, at[2] + r * 0.28], [r * 0.62, r * 0.4, r * 0.4], 7, 5), { color: PINK, bone: HEAD, glow: 0.15 });
  });
}
/** Four legs. A leg goes with the one across from it. */
function four(k: Skin, x: number, front: number, back: number, high: number, r: number, color: number, foot = color): void {
  for (const [s, z, bone] of [[1, front, LEGS], [-1, front, LEGS2], [-1, back, LEGS], [1, back, LEGS2]] as const) {
    k.add(tube([[s * x, high, z], [s * x, r * 0.8, z - 0.02]], [r * 1.15, r], 8, 1, 1, true), { color, bone, line: true });
    k.add(ball([s * x, r * 0.7, z - r * 0.35], [r * 1.12, r * 0.72, r * 1.4], 8, 6), { color: foot, bone, line: true });
  }
}
const belly = (color: number, y: number) => ({ paint: (_x: number, h: number, _z: number, c: THREE.Color, ny: number) => { if (ny < -0.15 && h < y) c.set(color); } });

const MAKE: Record<AnimalKind, () => Skin> = {
  bunny() {
    const k = new Skin(), fur = 0xf6e9dc, tint = 0xc99f7c;
    k.add(ball([0, 0.4, 0.14], [0.33, 0.34, 0.42], 14, 10), { color: tint, bone: BODY, fur: 0.7, line: true, ...belly(fur, 0.42) });
    four(k, 0.19, -0.14, 0.34, 0.26, 0.09, tint, fur);
    k.add(ball([0, 0.86, -0.18], [0.33, 0.3, 0.3], 14, 10), { color: tint, bone: HEAD, fur: 0.6, line: true });
    k.add(ball([0, 0.76, -0.4], [0.16, 0.12, 0.11], 10, 7), { color: fur, bone: HEAD });
    k.add(ball([0, 0.82, -0.5], [0.045, 0.035, 0.03], 7, 5), { color: 0xe8607c, bone: HEAD, gloss: 0.6 });
    face(k, [0, 0.92, -0.43], 0.15, 0.085);
    both((s) => {
      k.add(ball([s * 0.14, 1.42, -0.1], [0.1, 0.38, 0.06], 9, 8, [0, 0, -s * 0.16]), { color: tint, bone: EARS, fur: 0.5, line: true });
      k.add(ball([s * 0.14, 1.41, -0.145], [0.055, 0.29, 0.03], 7, 6, [0, 0, -s * 0.16]), { color: PINK, bone: EARS });
    });
    k.add(ball([0, 0.48, 0.58], 0.15, 9, 7), { color: 0xffffff, bone: TAIL, fur: 0.6, line: true });
    return k;
  },
  fox() {
    const k = new Skin(), fur = 0xf07a24, white = 0xfff3e2, sock = 0x4a2a22;
    k.add(ball([0, 0.52, 0.16], [0.29, 0.29, 0.5], 14, 10), { color: fur, bone: BODY, fur: 0.8, line: true, ...belly(white, 0.5) });
    four(k, 0.17, -0.18, 0.46, 0.42, 0.075, fur, sock);
    k.add(ball([0, 0.94, -0.3], [0.35, 0.29, 0.29], 14, 10), { color: fur, bone: HEAD, fur: 0.6, line: true });
    both((s) => k.add(ball([s * 0.19, 0.84, -0.4], [0.17, 0.14, 0.17], 9, 7), { color: white, bone: HEAD, fur: 0.4 }));
    k.add(tube([[0, 0.86, -0.42], [0, 0.84, -0.62], [0, 0.85, -0.76]], [0.15, 0.09, 0.03], 9, 2), { color: white, bone: HEAD, line: true });
    k.add(ball([0, 0.88, -0.77], 0.05, 8, 6), { color: DARK, bone: HEAD, gloss: 1 });
    face(k, [0, 1.0, -0.55], 0.16, 0.08);
    both((s) => {
      k.add(shard([s * 0.21, 1.12, -0.24], 0.13, 0.36, [0, 0, -s * 0.24], 5, 0.95), { color: fur, bone: EARS, line: true });
      k.add(shard([s * 0.21, 1.14, -0.3], 0.07, 0.24, [0, 0, -s * 0.24], 4, 0.95), { color: sock, bone: EARS });
    });
    k.add(tube([[0, 0.58, 0.58], [0, 0.72, 0.86], [0, 0.98, 1.06], [0, 1.26, 1.04]], [0.07, 0.17, 0.21, 0.02], 10, 3), { color: fur, bone: TAIL, fur: 0.9, line: true, paint: (_x, y, _z, c) => { if (y > 1.04) c.set(white); } });
    return k;
  },
  hedgehog() {
    const k = new Skin(), skin = 0xf2cfa2, spike = 0x6b4630;
    k.add(ball([0, 0.38, 0.1], [0.36, 0.33, 0.42], 14, 10), { color: skin, bone: BODY, line: true });
    k.add(cap([0, 0.42, 0.14], [0.42, 0.4, 0.47], PI * 0.62, [0.42, 0, 0], 14, 7), { color: spike, bone: BODY, fur: 1 });
    for (let r = 0; r < 5; r++) for (let j = 0; j < 7 + (r % 2); j++) {
      const a = (-1.15 + (j / (6 + (r % 2))) * 2.3), t = -0.15 + r * 0.44, x = sin(a) * 0.4, y = 0.42 + cos(a) * 0.37 * cos(t - 0.5), z = 0.14 + sin(t - 0.5) * 0.45;
      k.add(shard([x, y, z], 0.055, 0.21, [0.35 + t * 0.75, 0, -a], 4, 0.95), { color: (r + j) % 2 ? 0x8a5c3c : 0x54341f, bone: BODY, line: true });
    }
    four(k, 0.2, -0.12, 0.3, 0.16, 0.075, skin);
    k.add(ball([0, 0.46, -0.3], [0.27, 0.24, 0.24], 12, 9), { color: skin, bone: HEAD, line: true });
    k.add(tube([[0, 0.42, -0.42], [0, 0.42, -0.58], [0, 0.45, -0.7]], [0.13, 0.08, 0.03], 9, 2), { color: skin, bone: HEAD, line: true });
    k.add(ball([0, 0.46, -0.71], 0.055, 8, 6), { color: DARK, bone: HEAD, gloss: 1 });
    face(k, [0, 0.55, -0.5], 0.13, 0.072);
    both((s) => k.add(ball([s * 0.22, 0.66, -0.26], [0.085, 0.085, 0.04], 8, 6), { color: 0xe0a87c, bone: EARS, line: true }));
    return k;
  },
  deer() {
    const k = new Skin(), fur = 0xc8814a, white = 0xfbeedb, hoof = 0x4a2f22;
    k.add(ball([0, 0.94, 0.16], [0.29, 0.29, 0.48], 14, 10), { color: fur, bone: BODY, fur: 0.6, line: true, ...belly(white, 0.9) });
    for (const [x, y, z] of [[0.16, 1.17, 0.1], [-0.13, 1.19, 0.28], [0.22, 1.08, 0.38], [-0.22, 1.09, 0.02], [0.02, 1.2, 0.46]] as const) k.add(ball([x, y, z], [0.05, 0.035, 0.05], 6, 5), { color: white, bone: BODY });
    four(k, 0.17, -0.16, 0.46, 0.84, 0.06, fur, hoof);
    k.add(tube([[0, 1.06, -0.18], [0, 1.3, -0.34], [0, 1.5, -0.38]], [0.17, 0.12, 0.11], 9, 2), { color: fur, bone: BODY, fur: 0.4, line: true });
    k.add(ball([0, 1.62, -0.44], [0.24, 0.23, 0.25], 13, 10), { color: fur, bone: HEAD, fur: 0.5, line: true });
    k.add(ball([0, 1.53, -0.66], [0.13, 0.11, 0.16], 10, 7), { color: white, bone: HEAD, line: true });
    k.add(ball([0, 1.57, -0.81], [0.06, 0.045, 0.04], 7, 5), { color: DARK, bone: HEAD, gloss: 1 });
    face(k, [0, 1.67, -0.63], 0.14, 0.082);
    both((s) => {
      k.add(ball([s * 0.33, 1.72, -0.38], [0.17, 0.08, 0.045], 8, 6, [0, 0, s * 0.35]), { color: fur, bone: EARS, line: true });
      k.add(tube([[s * 0.09, 1.8, -0.4], [s * 0.18, 2.02, -0.38], [s * 0.15, 2.24, -0.42]], [0.035, 0.03, 0.012], 6, 2), { color: 0x8a5e3a, bone: HEAD, line: true });
      k.add(tube([[s * 0.17, 1.98, -0.38], [s * 0.31, 2.12, -0.36]], [0.028, 0.01], 5), { color: 0x8a5e3a, bone: HEAD, line: true });
    });
    k.add(ball([0, 1.04, 0.63], [0.08, 0.12, 0.08], 8, 6), { color: white, bone: TAIL, line: true });
    return k;
  },
  frog() {
    const k = new Skin(), skin = 0x5cc83c, light = 0xe8f6a0, dark = 0x2f8f34;
    k.add(ball([0, 0.36, 0.08], [0.4, 0.31, 0.42], 14, 10), { color: skin, bone: BODY, gloss: 0.5, line: true, ...belly(light, 0.4) });
    for (const [x, y, z] of [[0.16, 0.63, 0.12], [-0.12, 0.64, 0.28], [-0.24, 0.55, 0.02]] as const) k.add(ball([x, y, z], [0.07, 0.03, 0.07], 7, 5), { color: dark, bone: BODY });
    both((s) => {
      const bone = s > 0 ? LEGS : LEGS2;
      k.add(ball([s * 0.4, 0.24, 0.28], [0.15, 0.2, 0.27], 10, 7, [0.3, 0, 0]), { color: skin, bone, gloss: 0.4, line: true });
      k.add(ball([s * 0.46, 0.05, 0.08], [0.13, 0.05, 0.22], 8, 6), { color: dark, bone, line: true });
      k.add(tube([[s * 0.26, 0.28, -0.22], [s * 0.3, 0.05, -0.34]], [0.08, 0.06], 7, 1, 1, true), { color: skin, bone, line: true });
      k.add(ball([s * 0.31, 0.04, -0.4], [0.1, 0.04, 0.12], 7, 5), { color: dark, bone });
    });
    k.add(ball([0, 0.56, -0.18], [0.38, 0.23, 0.29], 14, 9), { color: skin, bone: HEAD, gloss: 0.5, line: true, ...belly(light, 0.52) });
    k.add(tube([[-0.25, 0.54, -0.37], [0, 0.48, -0.47], [0.25, 0.54, -0.37]], [0.01, 0.018, 0.01], 5, 3), { color: 0x1f5a24, bone: HEAD });
    both((s) => k.add(ball([s * 0.2, 0.78, -0.2], 0.135, 10, 8), { color: skin, bone: HEAD, gloss: 0.4, line: true }));
    face(k, [0, 0.8, -0.31], 0.2, 0.095, false);
    both((s) => k.add(ball([s * 0.28, 0.58, -0.38], [0.07, 0.045, 0.04], 7, 5), { color: PINK, bone: HEAD }));
    return k;
  },
  turtle() {
    const k = new Skin(), skin = 0x8fcf6a, shell = 0xb0713a, rim = 0xf2cf7a;
    k.add(cap([0, 0.3, 0.1], [0.5, 0.44, 0.56], PI / 2, [0, 0, 0], 16, 7), { color: shell, bone: BODY, gloss: 0.5, line: true });
    k.add(donut([0, 0.3, 0.1], 0.5, 0.07, [PI / 2, 0, 0], [1, 1.12, 1], 18, 7), { color: rim, bone: BODY, line: true });
    k.add(ball([0, 0.27, 0.1], [0.46, 0.13, 0.52], 12, 6), { color: rim, bone: BODY });
    k.add(cap([0, 0.32, 0.1], [0.24, 0.45, 0.26], PI / 2, [0, 0, 0], 6, 2), { color: 0xd8984e, bone: BODY });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + 0.52; k.add(ball([sin(a) * 0.36, 0.55, 0.1 + cos(a) * 0.41], [0.11, 0.09, 0.12], 6, 5), { color: 0xd8984e, bone: BODY }); }
    four(k, 0.36, -0.26, 0.46, 0.24, 0.1, skin);
    k.add(tube([[0, 0.32, -0.38], [0, 0.46, -0.58]], [0.12, 0.11], 9, 1, 1, true), { color: skin, bone: HEAD, line: true });
    k.add(ball([0, 0.6, -0.68], [0.23, 0.21, 0.23], 13, 10), { color: skin, bone: HEAD, line: true });
    face(k, [0, 0.66, -0.86], 0.12, 0.075);
    k.add(tube([[-0.07, 0.53, -0.88], [0, 0.505, -0.905], [0.07, 0.53, -0.88]], [0.008, 0.014, 0.008], 5, 2), { color: 0x35622a, bone: HEAD });
    k.add(shard([0, 0.28, 0.66], 0.07, 0.2, [PI / 2, 0, 0], 5, 0.95), { color: skin, bone: TAIL, line: true });
    return k;
  },
  penguin() {
    const k = new Skin(), coat = 0x2f4676, white = 0xffffff, orange = 0xffa52a;
    k.add(ball([0, 0.58, 0.04], [0.37, 0.5, 0.34], 14, 11), { color: coat, bone: BODY, line: true, gloss: 0.3 });
    k.add(ball([0, 0.52, -0.07], [0.29, 0.42, 0.27], 13, 10), { color: white, bone: BODY });
    k.add(ball([0, 1.14, -0.02], [0.32, 0.3, 0.3], 14, 10), { color: coat, bone: HEAD, line: true, gloss: 0.3 });
    both((s) => k.add(ball([s * 0.12, 1.12, -0.13], [0.17, 0.2, 0.2], 11, 8), { color: white, bone: HEAD }));
    face(k, [0, 1.18, -0.31], 0.13, 0.08);
    k.add(shard([0, 1.08, -0.28], 0.09, 0.2, [-PI / 2, 0, 0], 5, 0.95), { color: orange, bone: HEAD, line: true });
    both((s) => {
      k.add(ball([s * 0.41, 0.68, 0.02], [0.07, 0.31, 0.15], 9, 7, [0, 0, s * 0.3]), { color: coat, bone: s > 0 ? WING : WING2, line: true });
      k.add(ball([s * 0.16, 0.06, -0.12], [0.13, 0.06, 0.2], 8, 6), { color: orange, bone: s > 0 ? LEGS : LEGS2, line: true });
    });
    k.add(donut([0, 0.93, 0], 0.29, 0.07, [PI / 2, 0, 0], [1, 1, 1], 14, 7), { color: 0xe8344a, bone: BODY, line: true, fur: 0.4 });
    k.add(tube([[0.18, 0.9, -0.24], [0.22, 0.72, -0.33], [0.2, 0.55, -0.36]], [0.05, 0.07, 0.06], 7, 2, 0.5), { color: 0xe8344a, bone: BODY, line: true });
    k.add(shard([0, 0.2, 0.3], 0.1, 0.22, [PI / 2.4, 0, 0], 4, 0.9), { color: coat, bone: TAIL, line: true });
    return k;
  },
  bird() {
    const k = new Skin(), blue = 0x3aa8f0, light = 0xfff0c0, orange = 0xffa02a;
    k.add(ball([0, 0.38, 0.06], [0.31, 0.32, 0.37], 14, 10), { color: blue, bone: BODY, fur: 0.4, line: true, ...belly(light, 0.42) });
    k.add(ball([0, 0.72, -0.18], [0.27, 0.26, 0.25], 13, 10), { color: blue, bone: HEAD, fur: 0.3, line: true });
    k.add(ball([0, 0.65, -0.27], [0.19, 0.16, 0.18], 10, 8), { color: light, bone: HEAD });
    face(k, [0, 0.77, -0.38], 0.12, 0.078);
    k.add(shard([0, 0.68, -0.4], 0.075, 0.19, [-PI / 2, 0, 0], 4, 0.95), { color: orange, bone: HEAD, line: true });
    for (const a of [-0.3, 0.05, 0.4]) k.add(leaf([0, 0.94, -0.14], 0.24, 0.05, [PI - 0.3 + a, 0, a * 0.6]), { color: 0xffd23a, bone: HEAD, line: true });
    both((s) => {
      const bone = s > 0 ? WING : WING2;
      k.add(ball([s * 0.5, 0.46, 0.1], [0.27, 0.05, 0.17], 10, 7, [0, -s * 0.15, 0]), { color: 0x2484d0, bone, line: true });
      k.add(ball([s * 0.62, 0.45, 0.2], [0.18, 0.035, 0.13], 8, 6, [0, -s * 0.5, 0]), { color: 0xffd23a, bone });
      k.add(tube([[s * 0.09, 0.12, 0.06], [s * 0.09, -0.04, 0.04]], [0.025, 0.02], 5), { color: orange, bone: s > 0 ? LEGS : LEGS2 });
    });
    for (const a of [-0.35, 0, 0.35]) k.add(leaf([0, 0.4, 0.36], 0.42, 0.08, [-PI / 2 - 0.25, a, 0]), { color: a ? 0x2484d0 : 0xffd23a, bone: TAIL, line: true });
    return k;
  },
};
/** Where the head turns, how high the hop goes, and the size next to the bee. */
const FORM: Record<AnimalKind, { neck: V3; hop: number; size: number; top: number; step: number }> = {
  bunny: { neck: [0, 0.66, -0.06], hop: 0.42, size: 1.15, top: 1.85, step: 0.5 }, fox: { neck: [0, 0.74, -0.1], hop: 0.06, size: 1.25, top: 1.6, step: 0.7 },
  hedgehog: { neck: [0, 0.42, -0.15], hop: 0.04, size: 1.15, top: 1.05, step: 0.6 }, deer: { neck: [0, 1.46, -0.36], hop: 0.12, size: 1.2, top: 2.35, step: 0.6 },
  frog: { neck: [0, 0.46, -0.06], hop: 0.6, size: 1.15, top: 1.05, step: 0.35 }, turtle: { neck: [0, 0.34, -0.38], hop: 0.02, size: 1.25, top: 0.95, step: 0.5 },
  penguin: { neck: [0, 0.94, 0], hop: 0.05, size: 1.15, top: 1.5, step: 0.4 }, bird: { neck: [0, 0.56, -0.1], hop: 0, size: 1.1, top: 1.2, step: 0.2 },
};

export function makeAnimal(kind: AnimalKind) {
  const p = new Prop(once(`animal-${kind}`, () => join(MAKE[kind]()))), root = new THREE.Group(), F = FORM[kind], [nx, ny, nz] = F.neck, hops = kind === 'bunny' || kind === 'frog', wings = kind === 'bird';
  p.mesh.scale.setScalar(F.size); root.add(p.mesh);
  // It moves by the way that it made, so the feet do not slide.
  let way = 0, last = 0;
  return {
    root, mesh: p.mesh, /** The height of the place over its head. */ top: F.top * F.size,
    set(a: Animal, time: number): void {
      const dt = min(0.1, max(0, time - last)), v = min(1, a.speed / 3), id = a.home.x; last = time;
      way += dt * min(9, a.speed * 1.5 + (a.speed > 0.3 ? 3 : 0));
      const joy = a.happy > 0 ? abs(sin(time * 9)) : 0, stride = sin(way * 1.6) * v * F.step, breath = sin(time * 2.6 + id) * 0.015, look = v < 0.1 ? sin(time * 0.7 + id) * 0.35 * (a.love > 0 && !a.friend ? 0 : 1) : 0;
      const jump = hops ? abs(sin(way * 0.8)) * F.hop * v : abs(sin(way * 1.6)) * F.hop * v, up = max(jump, joy * 0.45), tilt = kind === 'penguin' || kind === 'turtle' ? sin(way * 1.6) * 0.12 * v : 0;
      p.mesh.position.y = up; p.mesh.rotation.set(hops ? -cos(way * 1.6) * 0.16 * v : 0, joy ? sin(time * 6) * 0.3 : 0, tilt);
      p.move(BODY, 0, 0.3, 0, 0, 0, 0, 1 - breath, 1 + breath + (hops ? jump * 0.15 : 0), 1 - breath);
      const nod = sin(way * 1.6) * 0.06 * v - (a.love > 0 && a.love < 1 ? 0.12 : 0), roll = a.love > 0 && a.love < 1 ? sin(time * 3) * 0.16 : 0;
      p.move(HEAD, nx, ny, nz, nod, look, roll); p.move(EARS, nx, ny, nz, nod - (a.scared > 0 ? 0.5 : jump * 0.7), look, roll + sin(time * 1.7 + id) * 0.03);
      const legs = hops ? jump * 1.4 : stride;
      p.move(LEGS, 0, F.neck[1] * 0.55, 0.1, legs); p.move(LEGS2, 0, F.neck[1] * 0.55, 0.1, hops ? legs : -legs);
      p.move(TAIL, 0, ny * 0.75, 0.5, 0, sin(time * (a.happy > 0 || a.follows ? 9 : 2.5) + id) * (kind === 'fox' || a.happy > 0 ? 0.45 : 0.15));
      const flap = wings ? sin(time * (a.speed > 1 || a.up > 2 ? 17 : 11) + id) * 0.75 : joy * 1.3 + abs(stride) * 0.3;
      p.move(WING, wings ? 0.24 : 0.36, wings ? 0.46 : 0.9, 0.08, 0, 0, flap); p.move(WING2, wings ? -0.24 : -0.36, wings ? 0.46 : 0.9, 0.08, 0, 0, -flap);
    },
  };
}

/** The heart over an animal. It grows while the animal gets to know the bee. */
export function makeLove() {
  const p = new Prop(once('love', () => { const k = new Skin(); k.add(cushion([0, 0, 0], heart(0.3), 0.13), { color: 0xff3f62, bone: 0, gloss: 1, glow: 0.5, line: true }); return join(k); }));
  return { root: p.mesh, set(love: number, time: number): void { p.mesh.visible = love > 0.02; p.mesh.scale.setScalar(0.35 + love * 0.95 + sin(time * 8) * 0.06 * love); p.mesh.rotation.y = sin(time * 2.4) * 0.5; } };
}

const VINE: Record<Theme, [leaf: number, flower: number]> = { meadow: [0x4fae3a, 0xff7ab0], crystal: [0x8a5af0, 0x7afff0], night: [0x3a5cc0, 0xbfe0ff], lava: [0xe04a1c, 0xffc83a], autumn: [0xe07a24, 0xffd05a], mushroom: [0xe85aa8, 0xc0ff70], snow: [0x8cc4f4, 0xffffff], jungle: [0x2f8a3a, 0xff8a3a], moon: [0x7a88b8, 0xffe070], hive: [0xf0a020, 0xfff0a0] };
const GATE = 2.6, HIGH = 3.1;
let atlas: THREE.CanvasTexture | null = null;
/** A gate to another land: a big ring of branches in the colors of that land, and its picture inside. */
export function makeGate(to: Theme) {
  const root = new THREE.Group(), [green, bloom] = VINE[to], p = new Prop(once(`gate-${to}`, () => {
    const k = new Skin(), at = (a: number, r = GATE): V3 => [sin(a) * r, HIGH + cos(a) * r, 0];
    for (const o of [0, PI]) k.add(tube(Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12) * PI * 2, [x, y] = at(a, GATE + 0.12 * cos(a * 5 + o)); return [x, y, 0.16 * sin(a * 5 + o)]; }), [0.2, 0.2], 7, 3), { color: 0x8a5a32, bone: 0, fur: 0.8, crack: 1, line: true });
    for (let i = 0; i < 22; i++) { const a = (i / 22) * PI * 2; k.add(leaf(at(a, GATE + 0.1), 0.62, 0.17, [0.5 * (i % 2 ? 1 : -1), 0, PI - a + 0.7 * (i % 3 - 1)]), { color: green, bone: 0, line: true }); }
    for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2 + 0.2, [x, y] = at(a, GATE + 0.05); for (const z of [0.28, -0.28]) { k.add(star([x, y, z], 0.34, [0, 0, a]), { color: bloom, bone: 0, glow: 0.35, line: true }); k.add(ball([x, y, z * 1.25], 0.1, 7, 5), { color: 0xffd23a, bone: 0, glow: 0.3 }); } }
    both((s) => k.add(lathe([s * 1.5, -0.1, 0], [[0.8, 0], [0.7, 0.5], [0.35, 0.95], [0.001, 1.05]], 7), { color: 0x9a92a4, bone: 0, line: true }));
    return join(k);
  }));
  root.add(p.mesh);
  if (!atlas) { atlas = pictures(); atlas.colorSpace = THREE.SRGBColorSpace; }
  const [cx, cy] = place(to), layers = [0, 3].map((row, i) => {
    const g = new THREE.CircleGeometry(GATE - 0.08, 32), uv = g.getAttribute('uv');
    for (let v = 0; v < uv.count; v++) uv.setXY(v, (cx + 0.06 + uv.getX(v) * 0.88) / COLS, (cy + row + 0.94 - uv.getY(v) * 0.88) / ROWS);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: atlas, side: THREE.DoubleSide, transparent: i > 0, alphaTest: i ? 0.4 : 0 }));
    m.position.set(0, HIGH, 0); root.add(m); return m;
  });
  return {
    root, dispose(): void { for (const m of layers) { m.geometry.dispose(); m.material.dispose(); } },
    /** The near part of the picture stands in front, on the side of the bee. */
    set(time: number, front: boolean): void { layers[1]!.position.z = front ? 0.12 : -0.12; const s = 1 + sin(time * 2) * 0.012; layers[0]!.scale.set(s, s, 1); },
  };
}
