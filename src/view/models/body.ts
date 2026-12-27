/**
 * What the player sees of its own body. The numbers fit a camera with a height angle of 72 degrees and a picture of 4:3.
 * It is drawn in front of the world at all times, so it never cuts into a wall.
 */
import { Color } from 'three';
import type { Body } from '../contract';
import { Rig, clamp, ease, mix, type BoneDef, type Mold } from './rig';
import { Skin, ball, cap, lathe, tube, type V3 } from './skin';
import { wingSheet } from './bee';

const b = { base: 0, legL: 1, legR: 2, foreL: 3, foreR: 4, pawL: 5, pawR: 6, antL: 7, antR: 8, lance: 9, crown: 10, wing: 11 } as const;
const SIDES = [-1, 1] as const, { sin, PI, abs, max } = Math;
const SHINE = new Color(0xe4eefa), BLACK = 0x3a2820, YELLOW = 0xffc52b, CREAM = 0xfff0b8;
const LANCE: V3 = [0.2, -0.62, -0.62], LANCE_TURN: V3 = [-1.05, 0.0, 0.13];

let made: { mold: Mold; defs: BoneDef[] } | undefined;

function cast(): { mold: Mold; defs: BoneDef[] } {
  const defs: BoneDef[] = [], put = (k: number, parent: number, at: V3) => { defs[k] = { parent, at }; }, k = new Skin(), air = new Skin();
  put(b.base, -1, [0, 0, 0]); put(b.lance, b.base, LANCE); put(b.crown, b.base, [0, 0.6, -0.8]);
  for (const q of SIDES) {
    const r = q > 0 ? 1 : 0, root: V3 = [0.72 * q, -0.8, -0.5], elbow: V3 = [0.665 * q, -0.555, -0.76], wrist: V3 = [0.5 * q, -0.44, -0.93];
    put(b.legL + r, b.base, root); put(b.foreL + r, b.legL + r, elbow); put(b.pawL + r, b.foreL + r, wrist); put(b.antL + r, b.base, [0.15 * q, 0.75, -0.62]);
    k.add(tube([root, [0.7 * q, -0.68, -0.64], elbow], [0.075, 0.075, 0.06], 9, 2), { color: BLACK, bone: b.legL + r, fur: 0.8, line: true });
    k.add(ball(elbow, 0.064, 9, 6), { color: BLACK, bone: b.foreL + r, fur: 0.8, line: true });
    k.add(tube([elbow, [0.6 * q, -0.5, -0.86], wrist], [0.058, 0.066, 0.05], 9, 2), { color: BLACK, bone: b.foreL + r, fur: 0.8, line: true });
    // A cuff of fluff, and a round paw with three soft toes.
    for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2, x = Math.cos(a), y = sin(a); k.add(tube([[wrist[0] + (0.06 + x * 0.03) * q, wrist[1] - 0.02 + y * 0.03, wrist[2] + 0.05], [wrist[0] + (0.035 + x * 0.068) * q, wrist[1] + y * 0.068, wrist[2] + 0.02], [wrist[0] + (0.0 + x * 0.082) * q, wrist[1] + 0.015 + y * 0.08, wrist[2] - 0.035]], [0.036, 0.033, 0.003], 5, 1, 0.8), { color: CREAM, bone: b.foreL + r, fur: 0.6, line: true }); }
    const p: V3 = [wrist[0] - 0.05 * q, wrist[1] + 0.035, wrist[2] - 0.055];
    k.add(ball(p, [0.08, 0.07, 0.084], 13, 9, [0.2, 0.5 * q, 0]), { color: YELLOW, bone: b.pawL + r, fur: 0.6, line: true });
    // The toes stand in a fan across the direction of the leg.
    for (let i = -1; i <= 1; i++) { const w = i * 0.05, far = 0.062 - abs(i) * 0.012; k.add(ball([p[0] + (w * 0.62 - far * 0.75) * q, p[1] + w * 0.78 + far * 0.6, p[2] - 0.045], [0.036, 0.032, 0.05], 9, 7, [0.5, 0.8 * q, 0]), { color: YELLOW, bone: b.pawL + r, fur: 0.4, line: true }); }
    // Feelers: only the tips look into the picture.
    k.add(tube([[0.15 * q, 0.75, -0.62], [0.2 * q, 0.62, -0.74], [0.27 * q, 0.515, -0.8]], [0.014, 0.011, 0.009], 6, 3), { color: BLACK, bone: b.antL + r, line: true }); k.add(ball([0.275 * q, 0.505, -0.805], 0.024, 9, 7), { color: BLACK, bone: b.antL + r, gloss: 0.8, line: true });
    for (let g = 0; g < 2; g++) { put(b.wing + r * 2 + g, b.base, [1.25 * q, -0.02, -0.55]); air.add(wingSheet(-q, [1.25 * q, -0.02, -0.72], 0.6, 0.2, -0.05), { bone: b.wing + r * 2 + g }); }
  }
  // The stinger: a striped handle like the back of a bee, a gold ring, and a long shining point.
  const T = LANCE_TURN, handle = (y0: number, y1: number, r0: number, r1: number, color: number) => k.add(lathe(LANCE, [[r0, y0], [(r0 + r1) / 2 + 0.004, (y0 + y1) / 2], [r1, y1]], 14, T), { color, bone: b.lance, fur: 0.5, line: true });
  handle(-0.62, -0.42, 0.05, 0.075, YELLOW); handle(-0.42, -0.2, 0.075, 0.088, BLACK); handle(-0.2, -0.06, 0.088, 0.09, YELLOW); handle(-0.06, 0.03, 0.09, 0.084, BLACK); handle(0.03, 0.11, 0.084, 0.07, YELLOW); handle(0.11, 0.165, 0.07, 0.052, BLACK);
  k.add(lathe(LANCE, [[0.03, 0.155], [0.056, 0.16], [0.06, 0.178], [0.05, 0.195], [0.02, 0.2]], 14, T), { color: 0xffb52a, bone: b.lance, gloss: 0.9, glow: 0.2, line: true });
  k.add(lathe(LANCE, [[0.038, 0.19], [0.032, 0.32], [0.021, 0.46], [0.009, 0.59], [0.001, 0.64]], 12, T), { color: 0x8fa6c6, bone: b.lance, gloss: 0.9, line: true, paint: (_x, _y, z, c) => c.lerp(SHINE, clamp((-0.85 - z) / 0.35)) });
  // The rim of the crown.
  k.add(tube([[-0.62, 0.66, -0.74], [-0.3, 0.578, -0.8], [0, 0.556, -0.82], [0.3, 0.578, -0.8], [0.62, 0.66, -0.74]], [0.03, 0.03, 0.03], 8, 4), { color: 0xffc62a, bone: b.crown, gloss: 0.9, glow: 0.35, line: true });
  for (const [x, y, c] of [[0, 0.552, 0xe02a3c], [-0.13, 0.558, 0x2a7ae0], [0.13, 0.558, 0x2ac06a]] as const) k.add(cap([x, y - 0.004, -0.845], [0.026, 0.026, 0.014], PI, [0, 0, 0], 8, 6), { color: c, bone: b.crown, gloss: 1, glow: 0.5 });
  const { body, line } = k.build();
  return { defs, mold: { body, line, glass: air.build().body, glassColor: 0xe2f5ff, glassAlpha: 0.16, paint: { near: true }, scale: 1, height: 0, reach: 4, users: 0 } };
}

export function makeBody(): Body {
  made ??= cast();
  const r = new Rig(made.mold, made.defs);
  let last = -1, step = 0, hold = 0, crown = 0, air = 0, ready = 1, go = 0;
  return {
    root: r.root,
    pose(p) {
      const dt = last < 0 ? 0 : clamp(p.time - last, 0, 0.1), t = p.time; last = p.time;
      hold = mix(hold, p.holding ? 1 : 0, 1 - Math.exp(-dt * 12)); crown = mix(crown, p.crowned ? 1 : 0, 1 - Math.exp(-dt * 4)); air = mix(air, p.flying ? 1 : 0, 1 - Math.exp(-dt * 8)); ready = mix(ready, p.armed ? 1 : 0, 1 - Math.exp(-dt * 9)); go = mix(go, clamp(p.speed / 9), 1 - Math.exp(-dt * 8));
      step = (step + dt * (2.2 + 11 * go * (1 - air * 0.7))) % (PI * 2 * 16);
      const s = sin(step), wob = sin(t * 23) * 0.012 * go, k = p.stung, out = k < 0.06 ? ease(0, 0.06, k) : 1 - ease(0.1, 0.35, k), kick = k < 0.35 ? out : 0;
      r.begin();
      r.p(b.base, 0.006 * sin(t * 1.3), 0.007 * sin(t * 2.6) - 0.008 * abs(s) * go, kick * 0.03);
      for (let n = 0; n < 2; n++) {
        const q = n ? 1 : -1, a = (q * s * (0.03 + 0.17 * go) * (1 - 0.6 * air) - 0.1 * go * air) * (1 - hold), idle = 0.025 * sin(t * 1.9 + n * 2) * (1 - hold);
        r.r(b.legL + n, a + idle + 0.2 * hold - 0.05 * kick, 0, 0); r.p(b.legL + n, -q * 0.012 * hold, (0.02 * max(0, q * s) * go - 0.05 * go * air) * (1 - hold) + 0.12 * hold, -0.1 * hold);
        r.r(b.foreL + n, a * 0.8 + idle + 0.05 * hold, q * 0.1 * a + 0.22 * q * hold, 0); r.r(b.pawL + n, -a * 0.9 + 0.1 * hold, 0.35 * q * hold, -0.15 * q * hold);
        r.r(b.antL + n, 0.05 * sin(t * 2.1 + n) + wob * 4 + 0.16 * go - 0.12 * kick, 0, q * (0.04 * sin(t * 1.7 + n * 0.8) + 0.05 * go * sin(t * 9 + n)));
        for (let g = 0; g < 2; g++) { const w = b.wing + n * 2 + g; r.show(w, max(0.001, air)); r.r(w, 0, 0, -q * (0.1 + 0.42 * sin(t * 51 + g * 2.4 + n))); }
      }
      // The point aims at the middle of the picture when it goes forward.
      r.p(b.lance, -0.1 * kick + 0.05 * hold + 0.004 * s * go, 0.17 * kick - 0.75 * hold - 0.3 * (1 - ready) + 0.012 * sin(t * 2.2) + 0.012 * abs(s) * go, -0.42 * kick); r.r(b.lance, -0.32 * kick + 0.03 * sin(t * 2.2 - 0.7), 0, 0.05 * kick);
      r.s(b.lance, -0.12 * kick, 0.22 * kick, 0.1 * kick);
      r.show(b.crown, crown);
      r.end(dt, false);
    },
  };
}
