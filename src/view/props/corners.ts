/** The two places in the hive that belong to the player: the mirror for the hats, and the plinth for the statue. */
import { ball, cap, donut, lathe, star, tube } from '../models/skin';
import { Prop, Skin, join, once } from './kit';
import { tile } from './things';

const PI = Math.PI, { sin, cos } = Math;
const GOLD = { color: 0xffc21f, gloss: 0.9, glow: 0.25, line: true }, WAX = { color: 0xffdf8a, glow: 0.2 };

/** A large honeycomb frame with dark blue glass. It looks toward negative z. */
export function makeMirror() {
  const p = new Prop(once('mirror', () => {
    const k = new Skin(), y = 2.15, R = 1.75;
    k.add(tile([0, y, 0.55], R, 0.1, 6, [0, PI, PI / 6]), { color: 0x4f86c8, bone: 0, glow: 0.55, paint: (x, h, _z, c) => { c.offsetHSL(0, 0, (h - y) * 0.05 + (Math.abs(((x + h * 0.7) % 1.3) - 0.2) < 0.13 ? 0.12 : 0)); } });
    k.add(donut([0, y, 0.35], R, 0.17, [0, 0, PI / 6], [1, 1, 1.6], 6, 8), { ...GOLD, bone: 0 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + PI / 6; k.add(ball([sin(a + PI / 6) * R, y + cos(a + PI / 6) * R, 0.2], 0.2, 9, 6), { color: i % 2 ? 0xff6aa8 : 0x57d0ff, bone: 0, gloss: 1, glow: 0.4, line: true }); }
    // A crown of three hats would be too small to see, so a star stands on top.
    k.add(star([0, y + R + 0.32, 0.3], 0.42, [0, 0, 0]), { ...GOLD, bone: 0, glow: 0.7 });
    k.add(lathe([0, 0, 0.35], [[1.5, 0], [1.5, 0.16], [1.1, 0.3], [0.001, 0.32]], 6, [0, PI / 6, 0], [1, 1, 0.8]), { ...GOLD, bone: 0 });
    for (const q of [-1, 1]) k.add(tube([[0.85 * q, 0.1, 0.4], [1.2 * q, 0.6, 0.45], [1.05 * q, 1.1, 0.4]], [0.16, 0.12, 0.13], 7, 2), { ...GOLD, bone: 0 });
    return join(k);
  }));
  return { root: p.mesh };
}

/** A round table of wax. The statue stands on it with its first layer at 0.62. */
export function makePlinth() {
  const p = new Prop(once('plinth', () => {
    const k = new Skin();
    k.add(lathe([0, 0, 0], [[1.95, 0], [1.95, 0.2], [1.6, 0.28], [1.6, 0.44], [1.85, 0.5], [1.85, 0.6], [0.001, 0.61]], 24), { color: 0xf0a92c, gloss: 0.6, bone: 0, line: true });
    k.add(tile([0, 0.6, 0], 1.72, 0.04, 24, [-PI / 2, 0, 0]), { ...WAX, bone: 0 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2, l = 0.12 + (i % 3) * 0.07; k.add(tube([[sin(a) * 1.84, 0.55, cos(a) * 1.84], [sin(a) * 1.9, 0.5 - l, cos(a) * 1.9]], [0.1, 0.09], 6, 1), { color: 0xffcf4a, gloss: 1, bone: 0 }); }
    // A pot with brushes: here somebody makes things.
    k.add(lathe([1.75, 0, -1.35], [[0.2, 0], [0.32, 0.16], [0.3, 0.42], [0.34, 0.5], [0.001, 0.46]], 12), { color: 0xc9703a, bone: 0, line: true }); k.add(cap([1.75, 0.46, -1.35], [0.27, 0.08, 0.27], PI / 2, [0, 0, 0], 10, 2), { color: 0xffb41f, bone: 0, gloss: 1, glow: 0.4 });
    for (const [x, z, c] of [[0.14, 0.05, 0xe8557f], [-0.1, 0.1, 0x5fc48a], [0.02, -0.14, 0xffffff]] as const) { k.add(tube([[1.75 + x * 0.4, 0.4, -1.35 + z * 0.4], [1.75 + x * 2, 1.05, -1.35 + z * 2]], [0.035, 0.03], 6), { color: 0x8a5528, bone: 0, line: true }); k.add(ball([1.75 + x * 2.2, 1.13, -1.35 + z * 2.2], [0.07, 0.12, 0.07], 7, 5), { color: c, bone: 0, glow: 0.3, line: true }); }
    return join(k);
  }));
  return { root: p.mesh };
}
