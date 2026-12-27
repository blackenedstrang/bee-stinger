/** Puts together form, clothes, bones, and moves. All copies of one kind share one mold. */
import type { BossKind, FoeKind, Theme } from '../../sim/types';
import type { Model } from '../contract';
import { clay } from './bear';
import type { BoneDef } from './rig';
import { B, type Frame, type Shape } from './bones';
import { BOSSES, THEMES, type Look } from './looks';
import { Mover } from './moves';
import { Rig, type Mold } from './rig';

const molds = new Map<string, { mold: Mold; defs: BoneDef[]; touch: Rig['touch'] }>();
let copies = 0;

function cast(key: string, look: Look, shape: Partial<Shape>, height: number, scale: number, reach: number, boss: boolean) {
  const old = molds.get(key);
  if (old) return old;
  const s: Shape = { bat: false, belly: 1, chest: 1, arm: 1, leg: 1, head: 1, headY: 0, wing: 1, ...shape, ...look.shape };
  const m = clay(s, look.colors, boss);
  look.dress(m);
  const { body, line } = m.k.build(), glass = look.glass ? m.glass.build().body : undefined;
  const made = { defs: m.f.defs, touch: touches(m.f, s), mold: { body, line, glass, glassColor: look.glass?.[0], glassAlpha: look.glass?.[1], paint: look.paint ?? {}, scale, height, reach, users: 0 } satisfies Mold };
  molds.set(key, made);
  return made;
}

/** The round parts of the body that rest on the floor. */
function touches(f: Frame, s: Shape): Rig['touch'] {
  const t: [number, number, number, number, number, number, number][] = [];
  const put = (b: number, x: number, y: number, z: number, rx: number, ry: number, rz: number) => { const a = f.at[b]!; t.push([b, x - a[0], y - a[1], z - a[2], rx, ry, rz]); };
  const u = s.bat ? 0.48 : s.leg, a = s.bat ? 0.52 : s.arm, h = 0.125 * u, k = s.bat ? 0.62 : 1;
  for (const q of [-1, 1]) {
    const r = q > 0 ? 1 : 0; put(B.footL + r, (f.ankle[0] + 0.01) * q, h, f.ankle[2] - 0.12 * u, 0.185 * u, h, 0.33 * u);
    put(B.handL + r, (f.wrist[0] + 0.05 * a) * q, f.wrist[1] - 0.15 * a, f.wrist[2] - 0.02, 0.165 * a, 0.23 * a, 0.19 * a);
  }
  if (s.bat) { put(B.hips, 0, 0.52, 0, 0.33 * s.belly, 0.31, 0.3 * s.belly); put(B.chest, 0, 0.8, 0.02, 0.27, 0.22, 0.27); } else { put(B.hips, 0, 0.82, 0, 0.47 * s.belly, 0.38, 0.46 * s.belly); put(B.chest, 0, 1.36, 0.04, 0.44 * s.chest, 0.32, 0.38 * s.chest); }
  put(B.head, ...f.H(0, 0, 0.02), 0.42 * f.hs, 0.38 * f.hs * k, 0.4 * f.hs);
  return t;
}

function model(made: { mold: Mold; defs: BoneDef[]; touch: Rig['touch'] }, body: { bat: boolean; boss: boolean; king?: boolean; siren?: boolean }): Model {
  const rig = new Rig(made.mold, made.defs); rig.touch = made.touch; rig.still = B.goo;
  const mover = new Mover(rig, { king: false, siren: false, hop: 0.6, ...body }, ++copies % 17);
  return { root: rig.root, height: made.mold.height, pose: (p) => mover.pose(p), dispose: () => rig.dispose() };
}

export function makeFoe(kind: FoeKind, theme: Theme): Model {
  const look = THEMES[theme], key = `${kind}-${theme}`;
  if (kind === 'bear') return model(cast(key, look, {}, 2.45, 1, 2.6, false), { bat: false, boss: false });
  if (kind === 'bat') return model(cast(key, look, { bat: true, headY: 0 }, 1.75, 1, 2.6, false), { bat: true, boss: false });
  return model(cast(key, look, { bat: true, head: 1.28, headY: 0.1, belly: 0.95, wing: 0.62 }, 0.85, 0.44, 1.2, false), { bat: true, boss: false });
}

export function makeBoss(kind: BossKind): Model {
  const look = BOSSES[kind], bat = !!look.shape?.bat, king = kind === 'king';
  const made = cast(`boss-${kind}`, look, {}, bat ? 3.1 : king ? 5 : 4.2, bat ? 1.72 : king ? 1.9 : 1.72, bat ? 5 : king ? 6 : 5, true);
  return model(made, { bat, boss: true, king, siren: kind === 'siren' });
}
