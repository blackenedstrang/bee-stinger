/** The things that the bee can take, the treasure chest, and the thin bubbles around the bee. Each one is one draw call. */
import * as THREE from 'three';
import type { ItemKind } from '../../sim/types';
import { ball, cap, donut, lathe, leaf, star, tube, type Raw, type V3 } from '../models/skin';
import { Prop, Skin, WOOD_X, block, join, once } from './kit';
import { tile } from './things';

const PI = Math.PI, { sin, cos, min, max } = Math;
const ease = (a: number, b: number, t: number) => { const q = min(1, max(0, (t - a) / (b - a))); return q * q * (3 - 2 * q); };
const GOLD = { color: 0xffc21f, gloss: 0.9, glow: 0.3 }, HONEY = { color: 0xffa916, gloss: 1, glow: 0.35 };

/** A cushion with a free outline: round in front and behind. The outline must be seen whole from its middle. */
export function cushion(at: V3, edge: readonly (readonly [number, number])[], deep: number): Raw {
  const m: Raw = { p: [], n: [], i: [] }, n = edge.length, rings = [[0, 1], [0.55, 0.86], [1, 0]] as const;
  for (const side of [1, -1]) {
    const base = m.p.length / 3;
    m.p.push(at[0], at[1], at[2] + side * deep); m.n.push(0, 0, side);
    for (const [r, up] of rings.slice(1)) for (const [x, y] of edge) {
      const l = Math.hypot(x, y) || 1, out = r === 1 ? 0.95 : 0.45, q = Math.hypot(out, 1);
      m.p.push(at[0] + x * r, at[1] + y * r, at[2] + side * deep * up); m.n.push((x / l) * out / q, (y / l) * out / q, side / q);
    }
    for (let k = 0; k < n; k++) {
      const a = 1 + k, b = 1 + ((k + 1) % n), quad = [[0, a, b], [a, a + n, b + n], [a, b + n, b]] as const;
      for (const [u, v, w] of quad) if (side > 0) m.i.push(base + u, base + v, base + w); else m.i.push(base + u, base + w, base + v);
    }
  }
  return m;
}
export const heart = (r: number): [number, number][] => Array.from({ length: 26 }, (_, i): [number, number] => { const t = -(i / 26) * PI * 2; return [(16 * sin(t) ** 3 * r) / 17, ((13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t) + 2) * r) / 17]; });
/** Straight on top and a point below, like the shield of a knight. */
const shield = (r: number): [number, number][] => ([[0, -1.15], [0.45, -0.8], [0.78, -0.3], [0.88, 0.3], [0.86, 0.82], [0.45, 0.88], [0, 1.02], [-0.45, 0.88], [-0.86, 0.82], [-0.88, 0.3], [-0.78, -0.3], [-0.45, -0.8]] as const).map(([x, y]) => [x * r, y * r]);

const MAKE: Record<ItemKind, () => Skin> = {
  shield() {
    const k = new Skin();
    k.add(cushion([0, 0, 0], shield(0.62), 0.1), { ...GOLD, bone: 0, line: true });
    k.add(cushion([0, 0, 0.02], shield(0.5), 0.13), { color: 0xffe9a0, bone: 0, glow: 0.3 }); k.add(cushion([0, 0, -0.02], shield(0.5), 0.13), { color: 0xffe9a0, bone: 0, glow: 0.3 });
    for (const q of [1, -1]) for (const [x, y] of [[0, 0.02], [0, 0.31], [0, -0.27], [0.25, 0.165], [-0.25, 0.165], [0.25, -0.125], [-0.25, -0.125]] as const) k.add(tile([x, y, 0.13 * q], 0.13, 0.09, 6, [0, 0, PI / 6]), { ...HONEY, bone: 0 });
    return k;
  },
  gold() {
    const k = new Skin();
    k.add(lathe([0, -0.42, 0], [[0.001, 0], [0.26, 0.01], [0.42, 0.18], [0.45, 0.38], [0.36, 0.58], [0.29, 0.64], [0.36, 0.7], [0.36, 0.77], [0.28, 0.77]], 16), { color: 0xffb400, gloss: 1, glow: 0.05, bone: 0, line: true });
    k.add(cap([0, 0.33, 0], [0.3, 0.17, 0.3], PI / 2, [0, 0, 0], 14, 3), { ...HONEY, color: 0xe06a08, bone: 0, glow: 0.35 });
    for (const [a, l] of [[0.3, 0.42], [1.7, 0.24], [2.9, 0.36], [4.4, 0.28], [5.4, 0.16]] as const) k.add(tube([[sin(a) * 0.3, 0.36, cos(a) * 0.3], [sin(a) * 0.36, 0.3, cos(a) * 0.36], [sin(a) * 0.42, 0.3 - l, cos(a) * 0.42]], [0.07, 0.055, 0.075], 6, 2), { ...HONEY, color: 0xe06a08, bone: 0, glow: 0.35, line: true });
    for (const a of [0, PI]) k.add(star([sin(a) * 0.46, -0.08, cos(a) * 0.46], 0.17, [0, a, 0]), { color: 0xffffff, bone: 0, glow: 0.7 });
    return k;
  },
  heart() {
    const k = new Skin();
    for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2 + 0.22; k.add(ball([sin(a) * 0.43, cos(a) * 0.43, 0], [0.21, 0.3, 0.09], 8, 5, [0, 0, -a]), { color: i % 2 ? 0xffd2e4 : 0xffb0d0, bone: 1, line: true, glow: 0.25 }); }
    k.add(cushion([0, 0.02, 0], heart(0.4), 0.22), { color: 0xf0213c, bone: 0, gloss: 1, glow: 0.45, line: true });
    k.add(tube([[0, -0.6, 0], [0.04, -0.85, 0], [0, -1.05, 0]], [0.05, 0.045, 0.03], 6, 2), { color: 0x4fae3a, bone: 1, line: true });
    for (const q of [1, -1]) k.add(leaf([0.02, -0.82, 0], 0.36, 0.16, [0, 0, -q * 1.05]), { color: 0x6fcf4a, bone: 1, line: true });
    return k;
  },
  super() {
    const k = new Skin();
    // The end of a bee with a very large golden stinger, and a crown of rays.
    k.add(lathe([0, -0.55, 0], [[0.001, 0], [0.24, 0.02], [0.33, 0.13]], 14), { color: 0x33231c, bone: 0, line: true, gloss: 0.4 });
    k.add(lathe([0, -0.42, 0], [[0.33, 0], [0.36, 0.09], [0.33, 0.18]], 14), { color: 0xffc52b, bone: 0, line: true, gloss: 0.4 });
    k.add(lathe([0, -0.24, 0], [[0.33, 0], [0.27, 0.13], [0.16, 0.18]], 14), { color: 0x33231c, bone: 0, line: true, gloss: 0.4 });
    k.add(lathe([0, -0.07, 0], [[0.17, 0], [0.13, 0.25], [0.07, 0.55], [0.001, 0.85]], 10), { color: 0xffe14a, bone: 0, line: true, gloss: 1, glow: 0.9 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2, x = sin(a) * 0.5, z = cos(a) * 0.5; k.add(tube([[x * 0.8, 0.62, z * 0.8], [x * 1.12, 0.42, z * 1.12], [x * 0.82, 0.36, z * 0.82], [x * 1.1, 0.06, z * 1.1]], [0.012, 0.055, 0.05, 0.006], 5, 1), { color: 0xff5a2a, bone: 1, line: true, glow: 1 }); }
    return k;
  },
  magnet() {
    const k = new Skin(), arc: V3[] = Array.from({ length: 9 }, (_, i) => { const a = PI + (i / 8) * PI; return [cos(a) * 0.34, sin(a) * 0.34 - 0.08, 0]; });
    k.add(tube([[-0.34, 0.16, 0], ...arc, [0.34, 0.16, 0]], Array(11).fill(0.135) as number[], 8, 1), { color: 0xe8342c, bone: 0, line: true, gloss: 0.8, glow: 0.2 });
    for (const q of [1, -1]) { k.add(lathe([0.34 * q, 0.14, 0], [[0.15, 0], [0.15, 0.22], [0.001, 0.22]], 10), { color: 0xf4f6fb, bone: 0, line: true, gloss: 1, glow: 0.25 }); }
    // Pollen that flies into it.
    for (let i = 0; i < 8; i++) { const a = i * 2.4, r = 0.12 + (i % 3) * 0.13; k.add(ball([sin(a) * r * 1.5, 0.5 + (i % 4) * 0.13, cos(a) * r], 0.055 + (i % 2) * 0.02, 6, 4), { ...HONEY, bone: 1 + (i % 3), glow: 0.9 }); }
    return k;
  },
  whistle() {
    // A small bee on both sides says who comes.
    const bee = (k: Skin, q: number) => {
      for (const s of [-1, 1]) k.add(ball([s * 0.09, 0.02, 0.23 * q], 0.08, 8, 6, [0.8, 1.2, 0.3]), { color: 0xffffff, bone: 0, glow: 0.8 });
      k.add(ball([0, -0.12, 0.24 * q], 0.12, 10, 8, [0.95, 1.15, 0.45]), { color: 0xffd83a, bone: 0, glow: 0.7 });
      for (const y of [-0.1, -0.18]) k.add(block([0, y, 0.285 * q], [0.2, 0.035, 0.03], 0.01), { color: 0x33231c, bone: 0 });
    };
    const k = new Skin(), Y = { color: 0xffc52b, bone: 0, gloss: 0.9, glow: 0.2 };
    k.add(tile([0, -0.1, 0], 0.36, 0.42, 18, [0, 0, 0]), { ...Y, line: true }); k.add(tile([0, -0.1, 0], 0.36, 0.42, 18, [0, PI, 0]), { ...Y, line: true });
    for (const q of [-1, 1]) { k.add(tile([0, -0.1, 0.2 * q], 0.25, 0.06, 16, [0, q > 0 ? 0 : PI, 0]), { color: 0x2f86cc, bone: 0 }); bee(k, q); }
    k.add(block([0.42, 0.14, 0], [0.66, 0.22, 0.38], 0.04), { ...Y, line: true }); k.add(block([0.77, 0.14, 0], [0.1, 0.24, 0.4], 0.03), { color: 0x33231c, bone: 0, line: true }); k.add(block([0.12, 0.27, 0], [0.12, 0.06, 0.26], 0.02), { color: 0x33231c, bone: 0 });
    k.add(donut([-0.4, 0.08, 0], 0.1, 0.03, [0, 0, 0], [1, 1, 1], 12, 5), { color: 0xe8342c, bone: 0, line: true });
    // The sound that comes out.
    for (let i = 0; i < 3; i++) for (const q of [-1, 1]) k.add(tube([[-0.05 + q * (0.18 + i * 0.13), 0.44 + i * 0.03, 0], [-0.05 + q * (0.3 + i * 0.15), 0.56 + i * 0.1, 0], [-0.05 + q * (0.26 + i * 0.13), 0.74 + i * 0.12, 0]], [0.012, 0.035, 0.012], 5, 2), { color: 0xffffff, bone: 1 + i, line: true, glow: 1 });
    return k;
  },
  bubble() {
    const k = new Skin();
    // The bubble itself is a mesh of its own. Inside of it stands the way that it goes.
    k.add(tube([[0, -0.32, 0], [0, 0.08, 0]], [0.09, 0.09], 8), { color: 0xffffff, bone: 0, line: true, glow: 0.8 }); k.add(lathe([0, 0.04, 0], [[0.24, 0], [0.001, 0.32]], 10), { color: 0xffffff, bone: 0, line: true, glow: 0.8 });
    for (let i = 0; i < 5; i++) { const a = i * 2.5; k.add(ball([sin(a) * 0.35, -0.2 + (i % 3) * 0.2, cos(a) * 0.35], 0.05 + (i % 2) * 0.03, 7, 5), { color: 0xbff2ff, bone: 1, glow: 0.9 }); }
    return k;
  },
  key() {
    const k = new Skin(), G = { ...GOLD, bone: 0, line: true };
    // The bow is a honeycomb with a red stone.
    k.add(donut([0, 0.38, 0], 0.25, 0.075, [0, 0, 0], [1, 1, 1], 6, 7), G); k.add(ball([0, 0.38, 0], 0.115, 9, 6), { color: 0xff3b6a, bone: 0, gloss: 1, glow: 0.7, line: true });
    k.add(tube([[0, 0.12, 0], [0, -0.6, 0]], [0.07, 0.065], 8), G); k.add(donut([0, 0.1, 0], 0.075, 0.035, [PI / 2, 0, 0], [1, 1, 1], 10, 5), G);
    k.add(block([0.15, -0.52, 0], [0.24, 0.12, 0.1], 0.025), G); k.add(block([0.12, -0.32, 0], [0.18, 0.11, 0.1], 0.025), G);
    return k;
  },
};

/** What the skin of a ball looks like. `e` is 0 in the middle and 1 at the edge, `vP` is the place on the ball. */
const LOOKS = {
  // A soap bubble: rainbow colors at the edge and two bright spots.
  soap: `vec3 film = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + e * 7.0 + n.y * 2.5);
    float spot = smoothstep(0.93, 0.97, dot(n, normalize(vec3(-0.45, 0.6, 0.66)))) + 0.6 * smoothstep(0.975, 0.99, dot(n, normalize(vec3(0.5, -0.45, 0.74))));
    vec3 c = mix(mix(color, film, 0.35), vec3(1.0), 0.35 * e + spot); float a = 0.1 + 0.75 * pow(e, 2.2) + spot;`,
  // A shield of honey: golden cells, and a ring of light that runs over it.
  comb: `vec2 q = vec2(atan(vP.x, vP.z) * 2.86, vP.y * 3.4), s = vec2(1.0, 1.7320508);
    vec4 cells = floor(vec4(q, q - vec2(0.5, 1.0)) / s.xyxy) + 0.5, d = vec4(q - cells.xy * s, q - (cells.zw + 0.5) * s);
    vec2 h = abs(dot(d.xy, d.xy) < dot(d.zw, d.zw) ? d.xy : d.zw);
    float line = smoothstep(0.36, 0.46, max(dot(h, s * 0.5), h.x)) * (1.0 - smoothstep(0.8, 0.98, abs(vP.y))), run = 1.0 - smoothstep(0.0, 0.25, abs(vP.y - 1.5 + mod(time * 0.9, 3.0)));
    vec3 c = mix(color, vec3(1.0, 0.95, 0.7), 0.6 * run + 0.25 * e); float a = 0.12 + 0.55 * line * (0.45 + 0.55 * e) + 0.6 * pow(e, 2.5) + 0.25 * run;`,
  // Fire: bright in the middle, with a wild edge.
  fire: `float w = 0.5 + 0.5 * sin(vP.x * 9.0 + time * 17.0) * sin(vP.y * 8.0 - time * 23.0), m = 1.0 - e;
    vec3 c = mix(color, vec3(1.0, 0.9, 0.35), smoothstep(0.45, 1.0, m)); float a = smoothstep(0.05 + 0.3 * w, 1.0, m) * 0.8;`,
};
/** A thin ball around a thing. It is only drawn from outside. */
export function makeSkin(color: number, look: keyof typeof LOOKS = 'soap'): THREE.Mesh {
  const time = { value: 0 };
  const mesh = new THREE.Mesh(once('bubble-skin', () => new THREE.SphereGeometry(1, 24, 16)), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { color: { value: new THREE.Color(color) }, time },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform float time; void main() { vP = position; vec3 p = position * (1.0 + 0.035 * sin(position.y * 5.0 + time * 3.0) * sin(position.x * 4.0 + time * 2.0)); vec4 m = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform vec3 color; uniform float time;
      void main() {
        vec3 n = normalize(vN); float e = 1.0 - max(0.0, dot(n, normalize(vV)));
        ${LOOKS[look]}
        gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
  }));
  mesh.onBeforeRender = () => { time.value = performance.now() / 1000; };
  return mesh;
}

export function makeItem(kind: ItemKind) {
  const p = new Prop(once(`item-${kind}`, () => join(MAKE[kind]()))), root = new THREE.Group();
  root.add(p.mesh);
  const skin = kind === 'bubble' ? makeSkin(0x9fe8ff) : null;
  if (skin) { skin.scale.setScalar(0.72); root.add(skin); }
  return {
    root, mesh: p.mesh,
    /** `got`: -1, or the seconds since the bee took it. */
    set(s: { time: number; got: number }): void {
      const t = s.time, gone = s.got >= 0 ? min(1, s.got / 0.35) : 0;
      root.visible = gone < 1;
      if (!root.visible) return;
      root.scale.setScalar((1 + 0.05 * sin(t * 4)) * (1 + gone * 0.7) * (1 - gone * gone));
      p.hot = 0.25 + 0.2 * sin(t * 4.5) + gone * 0.5; p.glow = 1 + 0.35 * sin(t * 4.5);
      const spin = kind === 'whistle' || kind === 'magnet' ? 0.7 * sin(t * 1.4) : kind === 'heart' || kind === 'shield' ? 0.9 * sin(t * 1.2) : t * 1.7, y = 0.12 * sin(t * 2.2), tilt = kind === 'key' ? 0.35 : kind === 'whistle' ? 0.2 + 0.12 * sin(t * 13) * max(0, sin(t * 2)) : 0;
      p.mesh.rotation.set(0, spin, tilt); p.mesh.position.y = y; if (skin) { skin.position.y = y; }
      const beat = kind === 'heart' ? 1 + 0.12 * max(0, sin(t * 6)) : 1;
      p.move(0, 0, 0, 0, 0, 0, 0, beat);
      if (kind === 'heart') p.move(1, 0, 0, 0);
      else if (kind === 'super') p.move(1, 0, 0, 0, 0, t * 3, 0, 1 + 0.14 * sin(t * 15));
      else if (kind === 'magnet') for (let k = 1; k < 4; k++) { const q = (t * 0.8 + k / 3) % 1; p.move(k, 0, 0.1, 0, 0, t, 0, max(0.001, 1 - q), max(0.001, 1 - q), max(0.001, 1 - q), 0, 0.25 - 0.5 * q, 0); }
      else if (kind === 'whistle') for (let k = 1; k < 4; k++) { const q = max(0.001, sin(t * 7 - k)); p.move(k, 0, 0.4, 0, 0, 0, 0, q); }
      else if (kind === 'bubble') p.move(1, 0, 0, 0, 0, t, 0, 1, 1, 1, 0, 0.1 * sin(t * 2), 0);
    },
  };
}

/** The chest stands with its back to the wall and looks toward negative z. It jumps a little while it is locked. */
export function makeChest() {
  const p = new Prop(once('chest', () => {
    const k = new Skin(), W = 1.3, D = 0.86, H = 0.62, wood = { color: 0xa65a2a, fur: 1, crack: WOOD_X, line: true };
    k.add(block([0, H / 2, 0], [W, H, D], 0.03), { ...wood, bone: 0 }); k.add(block([0, H - 0.02, 0], [W - 0.16, 0.06, D - 0.16], 0.01), { color: 0x4a2412, bone: 0 });
    // Gold in the chest: it is only seen when the lid is up.
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.09 * Math.sqrt(i); k.add(ball([sin(a) * r * 1.7, H, cos(a) * r], [0.13, 0.09, 0.12], 6, 4), { ...GOLD, bone: 3, glow: 1 }); }
    const half = (m: Raw): Raw => { for (let i = 0; i < m.p.length; i += 3) { m.p[i + 1] = H + max(0, m.p[i + 1]!) * 0.85; } return m; };
    k.add(half(lathe([-W / 2, 0, 0], [[D / 2, 0], [D / 2, W], [0.001, W]], 16, [0, 0, -PI / 2])), { ...wood, bone: 1 }); k.add(half(lathe([-W / 2, 0, 0], [[0.001, 0], [D / 2, 0]], 16, [0, 0, -PI / 2])), { ...wood, bone: 1 });
    for (const x of [-0.5, 0, 0.5]) { k.add(half(lathe([x - 0.06, 0, 0], [[D / 2, 0], [D / 2 + 0.035, 0], [D / 2 + 0.035, 0.12], [D / 2, 0.12]], 16, [0, 0, -PI / 2])), { ...GOLD, bone: 1, line: true }); k.add(block([x, H / 2, 0], [0.12, H + 0.02, D + 0.06], 0.015), { ...GOLD, bone: 0, line: true }); }
    k.add(block([0, H - 0.03, 0], [W + 0.05, 0.08, D + 0.05], 0.015), { ...GOLD, bone: 0, line: true });
    // The lock is a honeycomb with a large keyhole.
    k.add(tile([0, H - 0.1, -D / 2 - 0.06], 0.2, 0.1, 6, [0, PI, 0]), { ...GOLD, bone: 2, line: true }); k.add(ball([0, H - 0.07, -D / 2 - 0.115], [0.055, 0.055, 0.02], 8, 5), { color: 0x2a1408, bone: 2 }); k.add(block([0, H - 0.15, -D / 2 - 0.115], [0.045, 0.12, 0.03], 0.008), { color: 0x2a1408, bone: 2 });
    return join(k);
  }));
  return {
    root: p.mesh,
    set(s: { time: number; open: number; near: boolean; key: boolean }): void {
      const o = s.open, up = o < 0 ? 0 : ease(0.05, 0.4, o) * (1 + 0.12 * sin(o * 14) * Math.exp(-o * 4)), hop = o < 0 && s.near ? max(0, sin(s.time * 9)) * (sin(s.time * 1.6) > 0 ? 0.07 : 0) : 0;
      p.move(0, 0, 0, 0, 0, 0, hop * 0.5, 1, 1, 1, 0, hop, 0);
      p.move(1, 0, 0.62, 0.43, up * 1.95 + hop * 1.6, 0, hop * 0.5, 1, 1, 1, 0, hop, 0);
      p.move(2, 0, 0.5, -0.45, 0, 0, o < 0 ? hop : 0, o < 0 ? 1 : max(0.001, 1 - ease(0, 0.15, o)), undefined, undefined, 0, hop, 0);
      p.move(3, 0, 0.62, 0, 0, 0, 0, max(0.001, up), max(0.001, up), max(0.001, up), 0, 0.05 * up, 0);
      p.glow = 1 + up * 1.5; p.hot = o < 0 && s.near ? 0.35 + 0.35 * sin(s.time * 5) : o < 0 && s.key ? 0.3 : 0;
    },
  };
}

/** The honey drops that fly to the bee while it has magnet pollen. All of them are one draw call. */
export function makeDrops(most: number): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 9, 7), new THREE.MeshBasicMaterial({ color: 0xffb21f }), most);
  m.frustumCulled = false; m.count = 0;
  return m;
}
