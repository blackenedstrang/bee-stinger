/** The friendly bees: a worker, the king, and a sleepy one. */
import type { Model, Pose } from '../contract';
import { Rig, clamp, ease, mix, type BoneDef, type Mold } from './rig';
import { Skin, ball, cap, donut, lathe, sculptLined, shard, sheet, tube, type V3 } from './skin';

export type BeeLook = 'worker' | 'king' | 'sleepy' | 'hero';
export const b = { base: 0, body: 1, tail: 2, head: 3, antL: 4, antR: 5, eyeL: 6, eyeR: 7, lidL: 8, lidR: 9, browL: 10, browR: 11, mouth: 12, armL: 13, armR: 14, legL: 15, legR: 16, backL: 17, backR: 18, capeA: 19, capeB: 20, jar: 21, wing: 22 } as const;
const SIDES = [-1, 1] as const, { sin, cos, PI, max, floor } = Math;
const YELLOW = 0xffc52b, BLACK = 0x33231c, CREAM = 0xfff0b8;
const S = 0.62;

export const wingSheet = (q: number, root: V3, len: number, wide: number, back: number) => sheet((u, v) => {
  const w = wide * Math.pow(sin(PI * Math.pow(v, 0.62) * 0.985 + 0.02), 0.8), a = (q > 0 ? 1 - u : u) - 0.5;
  return [root[0] + q * len * v, root[1] + 0.04 * sin(v * PI), root[2] + a * 2 * w + back * v];
}, 3, 5, 0.002);

/** The hero is the own bee of the player. It has a long stinger, golden feelers, strong fists, and a crown on the bone of the jar. */
export function cast(look: BeeLook): { mold: Mold; defs: BoneDef[] } {
  const defs: BoneDef[] = [], put = (k: number, parent: number, at: V3) => { defs[k] = { parent, at }; };
  put(b.base, -1, [0, 0, 0]); put(b.body, b.base, [0, 0.48, 0]); put(b.tail, b.body, [0, 0.47, 0.12]); put(b.head, b.body, [0, 0.52, -0.16]);
  put(b.mouth, b.head, [0, 0.45, -0.52]);
  for (const q of SIDES) {
    const r = q > 0 ? 1 : 0;
    put(b.antL + r, b.head, [0.08 * q, 0.76, -0.36]); put(b.eyeL + r, b.head, [0.115 * q, 0.57, -0.44]); put(b.lidL + r, b.head, [0.115 * q, 0.57, -0.44]); put(b.browL + r, b.head, [0.12 * q, 0.71, -0.5]);
    put(b.armL + r, b.body, [0.13 * q, 0.36, -0.12]); put(b.legL + r, b.body, [0.14 * q, 0.34, 0.02]); put(b.backL + r, b.body, [0.12 * q, 0.34, 0.14]);
    for (let g = 0; g < 3; g++) put(b.wing + r * 3 + g, b.body, [0.07 * q, 0.68, 0.04]);
  }
  put(b.capeA, b.body, [0, 0.66, 0.06]); put(b.capeB, b.capeA, [0, 0.6, 0.36]); const hero = look === 'hero';
  if (hero) put(b.jar, b.head, [0, 0.755, -0.3]); else put(b.jar, b.body, [0, 0.3, -0.24]);
  const k = new Skin(), air = new Skin(), sleepy = look === 'sleepy', main = sleepy ? 0xf2b63a : YELLOW;
  // Head: round, with soft cheeks.
  const [skull, skullLine] = sculptLined([{ a: [0, 0.56, -0.32], r: [0.25, 0.235, 0.225], bone: b.head, color: main }, { a: [0.13, 0.47, -0.36], r: 0.11, bone: b.head, color: main }, { a: [-0.13, 0.47, -0.36], r: 0.11, bone: b.head, color: main }], 0.05, 0.08);
  k.add(skull, { fur: 0.55, line: skullLine });
  for (const q of SIDES) {
    const r = q > 0 ? 1 : 0, e: V3 = [0.115 * q, 0.57, -0.44], R = 0.108, front: V3 = [-PI / 2, 0, 0];
    k.add(cap(e, R, 2, front, 13, 5), { color: 0xffffff, bone: b.head, glow: 0.25, line: true });
    k.add(cap(e, R * 1.015, 0.82, front, 12, 3), { color: 0x6a3a17, bone: b.eyeL + r, glow: 0.1 }); k.add(cap(e, R * 1.03, 0.54, front, 11, 2), { color: 0x140c0a, bone: b.eyeL + r });
    k.add(cap(e, R * 1.05, 0.2, [-PI / 2 + 0.38, -0.35, 0], 7, 1), { color: 0xffffff, bone: b.eyeL + r, glow: 1 }); k.add(cap(e, R * 1.047, 0.1, [-PI / 2 - 0.38, 0.3, 0], 5, 1), { color: 0xffffff, bone: b.eyeL + r, glow: 0.8 });
    k.add(cap(e, R * 1.13, PI / 2, [0, 0, 0], 11, 3), { color: main, fur: 0.4, bone: b.lidL + r, line: true, paint: (_x, y, _z, c) => { if (y < e[1] + 0.01) c.multiplyScalar(0.35); } });
    k.add(ball([0.185 * q, 0.455, -0.455], [0.05, 0.032, 0.03], 7, 5, [0, -0.7 * q, 0]), { color: 0xff8f7a, bone: b.head, glow: 0.15 });
    const white = look === 'king', thick = white ? 0.026 : hero ? 0.021 : 0.014;
    k.add(tube([[0.05 * q, 0.7, -0.52], [0.12 * q, 0.735, -0.505], [0.2 * q, 0.7, -0.45]], white ? [thick, thick * 1.3, 0.006] : [thick, thick, 0.006], 5, 2, 1, true), { color: white ? 0xffffff : BLACK, bone: b.browL + r, fur: white ? 0.6 : 0, line: white });
    k.add(tube([[0.08 * q, 0.76, -0.36], [0.11 * q, 0.92, -0.42], [0.18 * q, 1.0, -0.53]], [0.017, 0.013, 0.012], 5, 2), { color: BLACK, bone: b.antL + r }); k.add(ball([0.185 * q, 1.005, -0.54], hero ? 0.048 : 0.04, 7, 5), { color: hero ? 0xffb52a : BLACK, bone: b.antL + r, gloss: 0.7, line: hero });
    // Legs: small, dark, with round yellow socks.
    for (const [bone, x, y, z, fz] of [[b.armL, 0.13, 0.36, -0.12, -0.12], [b.legL, 0.14, 0.34, 0.02, -0.02], [b.backL, 0.12, 0.34, 0.14, 0.08]] as const) { k.add(tube([[x * q, y, z], [(x + 0.07) * q, y - 0.12, z + fz * 0.3], [(x + 0.03) * q, y - 0.24, z + fz]], [0.03, 0.024, 0.026], 6, 1), { color: BLACK, bone: bone + r }); k.add(ball([(x + 0.03) * q, y - 0.27, z + fz - 0.012], hero ? (bone === b.armL ? [0.062, 0.056, 0.066] : [0.052, 0.042, 0.064]) : [0.044, 0.036, 0.055], 7, 4), { color: main, bone: bone + r, line: true }); }
    for (let g = 0; g < 3; g++) { air.add(wingSheet(q, [0.07 * q, 0.68, 0.04], 0.66, 0.165, 0.1), { bone: b.wing + r * 3 + g }); air.add(wingSheet(q, [0.07 * q, 0.67, 0.1], 0.44, 0.12, 0.22), { bone: b.wing + r * 3 + g }); }
  }
  // A smile, or a small round mouth when it is sleepy.
  if (sleepy) k.add(ball([0, 0.445, -0.53], [0.024, 0.028, 0.012], 7, 5), { color: 0x6b1f1a, bone: b.mouth });
  else { k.add(tube([[-0.065, 0.465, -0.53], [-0.035, 0.437, -0.545], [0, 0.428, -0.55], [0.035, 0.437, -0.545], [0.065, 0.465, -0.53]], [0.007, 0.01, 0.01, 0.01, 0.007], 5, 1, 1, true), { color: 0x4a1712, bone: b.head }); k.add(cap([0, 0.436, -0.537], [0.036, 0.038, 0.014], PI / 2, [PI, 0, 0], 8, 3), { color: 0xc23a3f, bone: b.mouth }); }
  // The breast with a thick collar of fluff.
  k.add(ball([0, 0.48, 0], [0.2, 0.2, 0.19], 10, 6), { color: main, bone: b.body, fur: 0.8, line: true });
  const [fluff, fluffLine] = sculptLined(Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * PI * 2 + 0.2; return { a: [sin(a) * 0.17, 0.485 + cos(a) * 0.17, -0.1 - (i % 2) * 0.02] as V3, r: 0.088, bone: b.body, color: CREAM }; }), 0.058, 0.035);
  k.add(fluff, { fur: 1, line: fluffLine });
  // The striped back part.
  const at = (t: number) => 0.27 * Math.pow(sin(PI * (0.17 + 0.83 * t)), 0.72), cuts = [0, 0.16, 0.34, 0.5, 0.66, 0.82, 1];
  for (let n = 0; n < 6; n++) { const p = Array.from({ length: 3 }, (_, i) => { const t = mix(cuts[n]!, cuts[n + 1]!, i / 2); return [Math.max(0.001, at(Math.min(t, 0.9999))), t * 0.6] as const; }); k.add(lathe([0, 0.46, 0.1], p, 15, [PI / 2 + 0.16, 0, 0]), { color: n % 2 ? BLACK : main, bone: b.tail, fur: 0.6, line: true }); }
  if (hero) { k.add(donut([0, 0.366, 0.675], 0.052, 0.022, [0.16, 0, 0], [1, 1, 1], 10, 5), { color: 0xffb52a, bone: b.tail, gloss: 0.9, glow: 0.25, line: true }); k.add(tube([[0, 0.368, 0.66], [0, 0.352, 0.8], [0, 0.35, 0.99]], [0.05, 0.036, 0.002], 8, 2), { color: 0xaec0dc, bone: b.tail, gloss: 0.9, glow: 0.15, line: true }); }
  else k.add(tube([[0, 0.37, 0.67], [0, 0.355, 0.8]], [0.028, 0.002], 6), { color: BLACK, bone: b.tail, gloss: 0.8 });
  if (look === 'worker') {
    k.add(lathe([0, 0.12, -0.26], [[0.001, 0], [0.085, 0.005], [0.115, 0.06], [0.11, 0.12], [0.075, 0.155], [0.09, 0.17], [0.09, 0.19], [0.001, 0.185]], 12), { color: 0xc9703a, bone: b.jar, line: true, gloss: 0.3 });
    k.add(cap([0, 0.295, -0.26], [0.082, 0.035, 0.082], PI / 2, [0, 0, 0], 10, 2), { color: 0xffb41f, bone: b.jar, gloss: 0.8, glow: 0.3 }); k.add(tube([[0.05, 0.31, -0.32], [0.065, 0.24, -0.352], [0.066, 0.19, -0.37]], [0.022, 0.016, 0.024], 5, 2), { color: 0xffb41f, bone: b.jar, gloss: 0.8, glow: 0.3 });
  }
  if (look === 'king' || hero) {
    const on = hero ? b.jar : b.head, gold = { color: 0xffcb2e, bone: on, gloss: 0.8, glow: 0.2, line: true };
    k.add(lathe([0, 0.755, -0.3], [[0.12, 0], [0.14, 0], [0.145, 0.03], [0.135, 0.05], [0.155, 0.11], [0.13, 0.03]], 14), gold);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2, x = sin(a) * 0.147, z = -cos(a) * 0.147; k.add(shard([x, 0.83, z - 0.3], 0.05, 0.13, [z * 1.2, 0, -x * 1.2], 5, 0.98), { ...gold, line: false }); k.add(ball([x * 1.13, 0.958, z * 1.13 - 0.3], 0.024, 6, 4), { ...gold, line: false }); k.add(ball([x * 1.0, 0.8, z - 0.3], 0.024, 6, 4), { color: i % 2 ? 0x2a7ae0 : 0xe02a3c, bone: on, gloss: 1, glow: 0.4 }); }
  }
  if (look === 'king') {
    k.add(sheet((u, v) => { const t = (u - 0.5) * (2.2 + v * 0.3), r = 0.17 + v * 0.14 + 0.015 * cos(u * 25) * v; return [sin(t) * r, 0.52 + cos(t) * r * 0.95 + v * 0.02, 0.03 + v * 0.6]; }, 10, 5, 0.008), { color: 0xd3222f, bone: (_x, _y, z, o) => { const t = ease(0.15, 0.35, z), w = ease(0.3, 0.55, z); o[0] = b.body; o[1] = 1 - t; o[2] = b.capeA; o[3] = t * (1 - w); o[4] = b.capeB; o[5] = t * w; }, paint: (_x, _y, z, c) => { if (z > 0.57) c.set(0xffcb2e); } });
    // A white moustache.
    for (const q of SIDES) k.add(tube([[0.008 * q, 0.475, -0.555], [0.07 * q, 0.47, -0.55], [0.14 * q, 0.505, -0.515]], [0.026, 0.024, 0.003], 5, 2, 1, true), { color: 0xffffff, bone: b.head, fur: 0.6, line: true });
  }
  if (sleepy) { k.add(tube([[0, 0.72, -0.3], [0.02, 0.84, -0.27], [0.12, 0.92, -0.22], [0.22, 0.84, -0.18]], [0.19, 0.13, 0.07, 0.02], 10, 2), { color: 0x4f8fe0, bone: b.head, line: true, fur: 0.3 }); k.add(donut([0, 0.725, -0.31], 0.185, 0.034, [PI / 2 - 0.1, 0, 0], [1, 1, 1], 14, 5), { color: 0xffffff, bone: b.head, fur: 0.8, line: true }); k.add(ball([0.235, 0.81, -0.17], 0.048, 7, 5), { color: 0xffffff, bone: b.head, fur: 0.8, line: true }); }
  const { body, line } = k.build();
  return { defs, mold: { body, line, glass: air.build().body, glassColor: hero ? 0xd4efff : 0xe2f5ff, glassAlpha: hero ? 0.34 : 0.2, paint: {}, scale: S, height: 1.02 * S, reach: 0.75, users: 0 } };
}

const molds = new Map<BeeLook, ReturnType<typeof cast>>();
let copies = 0;

export function makeBee(look: Exclude<BeeLook, 'hero'>): Model {
  let made = molds.get(look);
  if (!made) molds.set(look, (made = cast(look)));
  const r = new Rig(made.mold, made.defs), seed = ++copies * 1.9, sleepy = look === 'sleepy', king = look === 'king';
  let state = '', last = -1;
  const pose = (p: Pose): void => {
    const dt = last < 0 ? 0 : clamp(p.time - last, 0, 0.1), first = last < 0, t = p.time * (sleepy ? 0.7 : 1) + seed; last = p.time;
    const sleep = p.state === 'sleep', down = p.state === 'down', tired = p.state === 'rest' || p.state === 'tired', fly = !sleep && !down, bob = sin(t * 3.1), go = clamp(p.speed / 6);
    r.begin();
    if (fly) {
      r.p(b.base, 0.02 * sin(t * 1.3), 0.06 + 0.045 * bob, 0); r.r(b.body, 0.1 - go * 0.5 + 0.05 * sin(t * 3.1 - 0.9), 0.08 * sin(t * 0.8), 0.07 * sin(t * 1.3)); r.r(b.head, -0.04 + go * 0.4 + 0.05 * sin(t * 3.1 - 1.6), 0.22 * sin(t * 0.63), sleepy ? 0.16 + 0.08 * sin(t) : 0.07 * sin(t * 1.1));
      r.s(b.body, -0.02 * bob, 0.03 * bob, -0.02 * bob);
    } else if (sleep) { r.p(b.base, 0, -0.17, 0); r.r(b.head, -0.25 + 0.05 * sin(t * 1.6), 0, 0.2); r.s(b.tail, 0.04 * sin(t * 1.6)); }
    else { const k = ease(0, 0.5, p.t); r.r(b.base, 0, 0, PI * 0.95 * k); r.p(b.base, 0, 0.62 * k, 0); r.s(b.base, -ease(1.1, 1.6, p.t)); }
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1, tw = ((t + k * 2.1) % 3.1) / 0.35;
      r.r(b.antL + k, 0.14 * sin(t * 3.1 - 1.2 + k * 0.4) - go * 0.5 * -1 - (sleep || sleepy ? 0.5 : 0), 0, s * -0.08 * sin(t * 2.2) + (tw < 1 ? sin(tw * PI * 4) * 0.25 * (1 - tw) : 0));
      const blink = (t % 3.1) / 0.18, open = sleep ? 0 : sleepy ? 0.6 + 0.1 * sin(t * 0.8) : 1;
      r.r(b.lidL + k, mix(-1.5, 0.62, open) - (blink < 1 ? sin(blink * PI) * 1.9 * open : 0), 0, sleepy ? -s * 0.12 : 0);
      r.r(b.eyeL + k, sleepy ? -0.2 : 0.06 * sin(t * 1.1), 0.22 * sin(t * 0.63 + 0.4), 0); r.p(b.browL + k, 0, (sleepy ? -0.015 : 0.008) + 0.012 * max(0, sin(t * 0.9)), 0); r.r(b.browL + k, 0, 0, sleepy || tired ? -s * 0.25 : -s * 0.08);
      const hold = look === 'worker' && fly ? 0.75 : 0;
      r.r(b.armL + k, 0.5 * hold + 0.2 * sin(t * 3.1 - 1.4) * (1 - hold) - go * 0.4, 0, -s * 0.5 * hold); r.r(b.legL + k, -0.2 + 0.16 * sin(t * 3.1 - 1.7 + k) - go * 0.6, 0, s * (sleep ? 0.9 : 0.05)); r.r(b.backL + k, -0.4 + 0.16 * sin(t * 3.1 - 2.1 + k) - go * 0.6, 0, s * (sleep ? 0.9 : 0.05));
      for (let g = 0; g < 3; g++) { const o = b.wing + k * 3 + g; if (fly) r.r(o, 0, s * -0.25, s * (0.5 + 0.7 * sin(p.time * 47 + g * 2.1))); else r.r(o, 0, -s * (sleep ? 1.15 : 0.2), s * (0.12 + g * 0.03)); }
    }
    r.r(b.tail, 0.07 * sin(t * 3.1 - 1.3) + go * 0.2, 0.05 * sin(t * 1.7), 0); r.r(b.jar, 0.1 * sin(t * 3.1 - 1.8) + go * 0.4, 0, 0.06 * sin(t * 1.9));
    const talk = max(0, sin(t * 11)) * (floor(t * 0.4) % 2); r.s(b.mouth, 0, talk * 0.5 + (sleepy ? 0.25 * sin(t) : 0), 0);
    if (king) { r.r(b.capeA, 0.12 + 0.08 * sin(t * 3.1 - 1.4) - go * 0.3, 0, 0.05 * cos(t * 1.4)); r.r(b.capeB, 0.16 + 0.16 * sin(t * 3.1 - 2.2) - go * 0.2, 0, 0); }
    r.end(dt, p.state !== state && !first, 0.3); state = p.state; r.flash = p.flash;
  };
  return { root: r.root, height: made.mold.height, pose, dispose: () => r.dispose() };
}
