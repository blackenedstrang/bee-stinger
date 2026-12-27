/** The things that the bee makes of honey, and the ghost that shows the place before the player lets go. */
import * as THREE from 'three';
import { T } from '../../sim/tuning';
import type { ShapeKind } from '../../sim/types';
import { ball, sculptLined, tube, type Lump, type V3 } from '../models/skin';
import { Prop, Skin, block, join, once } from './kit';
import { tile } from './things';

const PI = Math.PI, { sin, cos, min, max } = Math;
const HONEY = 0xffa81c, LIGHT = 0xffcf4a, DEEP = 0xe07f10, WAX = 0xffe08a;
const wet = { gloss: 1, glow: 0.35 };

const MAKE: Record<ShapeKind, () => Skin> = {
  // A piece of honeycomb: cells of wax full of honey, in a thick frame.
  wall() {
    const k = new Skin(), { w, h } = T.sculpt.wall, r = 0.36, dx = r * Math.sqrt(3), dy = r * 1.5;
    k.add(block([0, h / 2 - 0.05, 0], [w - 0.3, h - 0.3, 0.3], 0.05), { color: WAX, bone: 0, glow: 0.25 });
    for (let j = 0; j < 5; j++) for (let i = -3; i <= 3; i++) {
      const x = i * dx + (j % 2) * dx * 0.5, y = 0.36 + j * dy;
      if (Math.abs(x) > w / 2 - 0.3 || y > h - 0.25) continue;
      for (const q of [1, -1]) k.add(tile([x, y, 0.15 * q], r * 0.86, 0.13, 6, [0, q > 0 ? 0 : PI, 0]), { color: (i * 7 + j * 3) % 4 === 0 ? LIGHT : (i + j * 2) % 3 === 0 ? DEEP : HONEY, bone: 0, ...wet });
    }
    k.add(tube([[-w / 2 + 0.1, -0.05, 0], [-w / 2 + 0.1, h * 0.55, 0], [-w / 2 + 0.3, h - 0.18, 0], [0, h - 0.02, 0], [w / 2 - 0.3, h - 0.18, 0], [w / 2 - 0.1, h * 0.55, 0], [w / 2 - 0.1, -0.05, 0]], [0.24, 0.2, 0.21, 0.23, 0.21, 0.2, 0.24], 8, 2), { color: HONEY, bone: 0, ...wet, line: true });
    // Honey runs down from the frame.
    for (const [x, l] of [[-1.25, 0.7], [-0.55, 0.45], [0.2, 0.85], [0.85, 0.4], [1.35, 0.6]] as const) for (const q of [1, -1]) k.add(tube([[x, h - 0.2, 0.17 * q], [x, h - 0.2 - l * 0.6, 0.24 * q], [x, h - 0.2 - l, 0.24 * q]], [0.09, 0.07, 0.1], 6, 1), { color: LIGHT, bone: 1, ...wet });
    k.add(ball([0, 0.02, 0], [w / 2, 0.12, 0.62], 16, 5), { color: DEEP, bone: 2, ...wet });
    return k;
  },
  // A thick cell of honeycomb. Its top is flat and light, so the child sees where to land.
  step() {
    const k = new Skin(), { w, h } = T.sculpt.step, r = w / 2 / cos(PI / 6);
    k.add(tile([0, -0.2, 0], r, 0.4, 6, [-PI / 2, 0, 0], true), { color: HONEY, bone: 0, ...wet, line: true });
    k.add(tile([0, 0, 0], r * 0.84, 0.05, 6, [-PI / 2, 0, 0]), { color: WAX, bone: 0, glow: 0.5 });
    for (const [x, z] of [[0, 0], ...Array.from({ length: 6 }, (_, i) => [sin((i / 6) * PI * 2 + PI / 6) * 0.78, cos((i / 6) * PI * 2 + PI / 6) * 0.78])] as [number, number][]) k.add(tile([x, 0.03, z], 0.4, 0.05, 6, [-PI / 2, 0, 0]), { color: LIGHT, bone: 0, ...wet });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2, l = 0.35 + ((i * 5) % 4) * 0.17, q = r * 0.93; k.add(tube([[sin(a) * q, -0.12, cos(a) * q], [sin(a) * q * 1.02, -0.2 - l * 0.6, cos(a) * q * 1.02], [sin(a) * q, -0.2 - l, cos(a) * q]], [0.13, 0.09, 0.12], 6, 1), { color: i % 2 ? HONEY : LIGHT, bone: 1, ...wet, line: true }); }
    k.add(tube([[0, -0.3, 0], [0, -h * 0.6, 0], [0, -h, 0]], [0.95, 0.6, 0.9], 9, 2), { color: DEEP, bone: 2, ...wet });
    return k;
  },
  // A sitting teddy bear of honey with a full belly.
  bear() {
    const k = new Skin(), L = (a: V3, r: number | V3, color = HONEY, b?: V3, r2?: number): Lump => ({ a, r, bone: 0, color, ...(b ? { b, r2 } : {}) });
    const [m, l] = sculptLined([L([0, 0.55, 0], [0.6, 0.56, 0.52]), L([0, 1.3, -0.04], [0.5, 0.45, 0.44]), L([0, 1.18, -0.4], [0.22, 0.17, 0.16], WAX), L([0, 0.55, -0.32], [0.38, 0.36, 0.26], WAX),
      ...[1, -1].flatMap((q) => [L([0.4 * q, 1.66, 0], 0.17), L([0.5 * q, 0.85, -0.1], 0.18, HONEY, [0.72 * q, 0.62, -0.42], 0.17), L([0.38 * q, 0.2, -0.25], 0.22, HONEY, [0.5 * q, 0.2, -0.72], 0.21)])], 0.1, 0.09);
    k.add(m, { bone: 0, ...wet, line: l });
    for (const q of [1, -1]) { k.add(ball([0.19 * q, 1.4, -0.43], [0.075, 0.095, 0.05], 8, 6), { color: 0x2a1408, bone: 0, gloss: 1 }); k.add(ball([0.4 * q, 1.67, -0.13], [0.09, 0.09, 0.05], 7, 5), { color: WAX, bone: 0, glow: 0.3 }); k.add(ball([0.5 * q, 0.2, -0.93], [0.13, 0.13, 0.04], 8, 5), { color: WAX, bone: 0, glow: 0.3 }); }
    k.add(ball([0, 1.26, -0.56], [0.085, 0.06, 0.05], 8, 5), { color: 0x4a1a08, bone: 0, gloss: 1 }); k.add(tube([[-0.1, 1.12, -0.545], [0, 1.08, -0.565], [0.1, 1.12, -0.545]], [0.014, 0.018, 0.014], 5, 2), { color: 0x4a1a08, bone: 0 });
    for (const [x, y, z, r] of [[0.2, 1.72, -0.06, 0.1], [-0.33, 1.5, -0.32, 0.08], [0.52, 0.42, -0.3, 0.09]] as const) k.add(ball([x, y, z], [r, r * 1.5, r], 7, 5), { color: LIGHT, bone: 1, ...wet });
    k.add(ball([0, 0.02, -0.12], [0.95, 0.1, 0.95], 16, 5), { color: DEEP, bone: 2, ...wet });
    return k;
  },
};
export const shapeGeometry = (kind: ShapeKind): THREE.BufferGeometry => once(`honey-${kind}`, () => join(MAKE[kind]()));

/** A wall this near to the bee, in meters, is half clear, and a wall farther away than the second number is solid. */
const CLEAR = { from: 3.2, to: 7.5, least: { wall: 0.42, bear: 0.72, step: 1 } };

export function makeShape(kind: ShapeKind) {
  const p = new Prop(shapeGeometry(kind)), skin = p.mesh.material as THREE.Material;
  // All shapes use the shader with alpha from the start, so no new shader is made when the bee comes near.
  skin.transparent = true; p.mesh.renderOrder = 1;
  return {
    root: p.mesh,
    /** `t`: its age. `left`: seconds until it is gone. `hit`: seconds since something touched it. `deep`: from the top of a step to the ground. `far`: meters to the bee, if the wall can hide something from the player. */
    set(s: { t: number; left: number; hit: number; time: number; deep: number; far?: number }): void {
      // The player must see the enemies behind the wall, so it gets clear like yellow glass. The honey bear is small and needs less of it, and a step stays solid: the bee stands on it.
      const k = max(0, min(1, ((s.far ?? 99) - CLEAR.from) / (CLEAR.to - CLEAR.from)));
      skin.opacity = CLEAR.least[kind] + (1 - CLEAR.least[kind]) * k * k * (3 - 2 * k);
      const up = min(1, s.t / 0.35), pop = up < 1 ? 1 + 0.25 * sin(up * PI) : 1, warn = max(0, min(1, 1 - s.left / T.sculpt.warn));
      const shake = Math.exp(-s.hit * 5) * sin(s.hit * 34) * 0.09, wob = warn * 0.05 * sin(s.time * (7 + warn * 9));
      // It gets lower and wider, blinks lighter, and its drops run faster and faster.
      const sag = 1 - 0.38 * warn * warn - 0.35 * max(0, 1 - s.left / 0.5), wide = 1 + 0.16 * warn * warn, base = kind === 'step' ? -T.sculpt.step.h : 0;
      p.move(0, 0, base, 0, 0, 0, shake + wob, wide * (0.4 + 0.6 * up), max(0.02, up * pop * sag + wob * 0.5), wide * (0.4 + 0.6 * up));
      const run = warn > 0 ? (s.time * (0.5 + warn)) % 1 : 0;
      p.move(1, 0, base, 0, 0, 0, shake + wob, wide * up || 0.01, max(0.02, up * sag), wide * up || 0.01, 0, -run * 0.45 * warn, 0);
      const foot = kind === 'step' ? max(0.2, min(1.4, s.deep / T.sculpt.step.h)) : 1;
      p.move(2, 0, kind === 'step' ? -0.3 : 0, 0, 0, 0, 0, up * (1 + warn * 0.5) || 0.01, up * foot || 0.01, up * (1 + warn * 0.5) || 0.01);
      const blink = warn > 0 ? 0.5 + 0.5 * sin(s.time * (5 + warn * 12)) : 0;
      p.glow = 1 + 1.8 * blink * warn; p.hot = max(0, 1 - s.t * 2.5, blink * warn * 0.7);
    },
  };
}

/** The shape as a light. It is blue-white where it fits, and red where it does not. */
export function makeGhost() {
  const m = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), mesh = new THREE.Mesh(shapeGeometry('wall'), m);
  const good = new THREE.Color(0xffd23c), bad = new THREE.Color(0xff2a1a);
  mesh.renderOrder = 3; mesh.visible = false;
  return {
    root: mesh,
    /** A shape that does not fit can be inside of a door or a rock, so it shines through everything. */
    set(s: { kind: ShapeKind; ok: boolean; time: number }): void { mesh.geometry = shapeGeometry(s.kind); m.color.copy(s.ok ? good : bad); m.depthTest = s.ok; m.opacity = (s.ok ? 0.55 : 0.45) + 0.12 * sin(s.time * 14); },
  };
}
