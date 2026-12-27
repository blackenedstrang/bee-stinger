/** The bones of a bear and of a bear-bat. Both have the same list, so they share their moves. */
import type { BoneDef } from './rig';
import type { V3 } from './skin';

export const B = {
  base: 0, spin: 1, hips: 2, belly: 3, chest: 4, head: 5, jaw: 6, tongue: 7, earL: 8, earR: 9, eyeL: 10, eyeR: 11, lidL: 12, lidR: 13, browL: 14, browR: 15,
  armL: 16, armR: 17, foreL: 18, foreR: 19, handL: 20, handR: 21, legL: 22, legR: 23, shinL: 24, shinR: 25, footL: 26, footR: 27, tail: 28,
  clothA: 29, clothB: 30, flap: 31, hat: 32, lamp: 33, stars: 34, bubble: 35, siren: 36, ammo: 37, goo: 38,
  wingL1: 39, wingR1: 40, wingL2: 41, wingR2: 42, wingL3: 43, wingR3: 44,
} as const;

/** The proportions of a character. 1 is a normal bear. */
export interface Shape { bat: boolean; belly: number; chest: number; arm: number; leg: number; head: number; headY: number; wing: number }

export interface Frame { at: V3[]; defs: BoneDef[]; H(x: number, y: number, z: number): V3; hs: number; arm: number; shoulder: V3; elbow: V3; wrist: V3; hip: V3; knee: V3; ankle: V3 }

export function frame(s: Shape): Frame {
  const bat = s.bat, hs = (bat ? 0.8 : 1.12) * s.head;
  const head: V3 = bat ? [0, 1.14 + s.headY, -0.08] : [0, 1.93 + s.headY, -0.14];
  const H = (x: number, y: number, z: number): V3 => [head[0] + x * hs, head[1] + y * hs, head[2] + z * hs];
  const shoulder: V3 = bat ? [0.24, 0.86, -0.08] : [0.45 * s.chest, 1.42, 0], elbow: V3 = bat ? [0.4, 0.7, -0.12] : [0.45 * s.chest + 0.29, 1.09, 0], wrist: V3 = bat ? [0.42, 0.56, -0.24] : [0.45 * s.chest + 0.46, 0.76, -0.05];
  const hip: V3 = bat ? [0.17, 0.36, -0.02] : [0.27 * s.belly, 0.64, 0], knee: V3 = bat ? [0.19, 0.22, -0.05] : [0.29 * s.belly + 0.01, 0.39, -0.03], ankle: V3 = bat ? [0.2, 0.1, -0.02] : [0.3 * s.belly + 0.02, 0.15, 0];
  const at: V3[] = [], defs: BoneDef[] = [];
  const put = (b: number, parent: number, p: V3) => { at[b] = p; defs[b] = { parent, at: p }; };
  const two = (l: number, r: number, pl: number, pr: number, p: V3) => { put(l, pl, [-p[0], p[1], p[2]]); put(r, pr, p); };
  put(B.base, -1, [0, 0, 0]);
  put(B.spin, B.base, [0, bat ? 0.75 : 1.05, 0]);
  put(B.hips, B.spin, [0, bat ? 0.5 : 0.78, 0]);
  put(B.belly, B.hips, [0, bat ? 0.55 : 0.98, -0.1]);
  put(B.chest, B.hips, [0, bat ? 0.68 : 1.15, 0]);
  put(B.head, B.chest, bat ? [0, 0.95, -0.02] : [0, 1.6, -0.02]);
  put(B.jaw, B.head, H(0, -0.19, -0.12)); put(B.tongue, B.jaw, H(0, -0.2, -0.38));
  two(B.earL, B.earR, B.head, B.head, H(0.31, 0.25, 0));
  two(B.eyeL, B.eyeR, B.head, B.head, H(0.16, 0.08, -0.3));
  two(B.lidL, B.lidR, B.head, B.head, H(0.16, 0.08, -0.3));
  two(B.browL, B.browR, B.head, B.head, H(0.17, 0.25, -0.38));
  two(B.armL, B.armR, B.chest, B.chest, shoulder); two(B.foreL, B.foreR, B.armL, B.armR, elbow); two(B.handL, B.handR, B.foreL, B.foreR, wrist);
  two(B.legL, B.legR, B.hips, B.hips, hip); two(B.shinL, B.shinR, B.legL, B.legR, knee); two(B.footL, B.footR, B.shinL, B.shinR, ankle);
  put(B.tail, B.hips, bat ? [0, 0.42, 0.3] : [0, 0.76, 0.42 * s.belly]);
  put(B.clothA, B.chest, [0, bat ? 0.9 : 1.5, 0.3]); put(B.clothB, B.clothA, [0, bat ? 0.6 : 1, 0.48]);
  put(B.flap, B.chest, bat ? [0.14, 0.9, -0.28] : [0.2, 1.56, -0.36]);
  put(B.hat, B.head, H(0.1, 0.5, 0.05)); put(B.lamp, B.head, H(-0.02, 0.55, -0.1)); put(B.stars, B.head, H(0, 0.6, 0));
  put(B.bubble, B.head, H(0.08, -0.03, -0.58));
  const palm: V3 = [wrist[0] + (bat ? 0 : 0.05), wrist[1] - (bat ? 0.05 : 0.12), wrist[2] - (bat ? 0.1 : 0.12)];
  put(B.siren, B.handR, palm); put(B.ammo, B.handR, palm); put(B.goo, B.base, [0, 0, 0]);
  const w = s.wing;
  two(B.wingL1, B.wingR1, B.chest, B.chest, [0.16, 0.82, 0.2]); two(B.wingL2, B.wingR2, B.wingL1, B.wingR1, [0.16 + 0.56 * w, 0.82 + 0.3 * w, 0.24]); two(B.wingL3, B.wingR3, B.wingL2, B.wingR2, [0.16 + 1.0 * w, 0.82 + 0.16 * w, 0.24]);
  return { at, defs, H, hs, arm: s.arm, shoulder, elbow, wrist, hip, knee, ankle };
}
