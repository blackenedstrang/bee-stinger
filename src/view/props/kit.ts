/**
 * The base of all things to play with. One thing is one draw call: the dark outline is a part of the same geometry.
 * A thing has a few stiff parts that move, a second form that it can melt into, and a few numbers for its light.
 */
import * as THREE from 'three';
import type { Theme } from '../../sim/types';
import { marksTexture, stepsTexture } from '../models/material';
import { seeShader, seeThrough } from '../see';
import { Skin, cut, type Raw, type V3 } from '../models/skin';

export { Skin } from '../models/skin';
/** Marks on the surface, for `crack` of a coat: strokes run down, or wood runs along an axis, or cracks glow. */
export const WOOD_Y = 1, WOOD_X = 2, WOOD_Z = 3, HEAT = 4;

/** Joins the skin and its outline. `other` is the second form: it must have the same parts in the same order. */
export function join(skin: Skin, other?: Skin): THREE.BufferGeometry {
  const { body, line } = skin.build(), second = other?.build(), g = new THREE.BufferGeometry();
  const n = body.getAttribute('position').count, li = line.index!, used = new Map<number, number>();
  for (let k = 0; k < li.count; k++) { const v = li.getX(k); if (!used.has(v)) used.set(v, n + used.size); }
  const total = n + used.size, copy = (from: THREE.BufferGeometry, name: string, lineName = name, size = 3): THREE.BufferAttribute => {
    const a = from.getAttribute(name), l = (from === body ? line : second!.line).getAttribute(lineName) ?? a, out = new Float32Array(total * size);
    for (let v = 0; v < n; v++) for (let c = 0; c < size; c++) out[v * size + c] = a.getComponent(v, c);
    for (const [v, to] of used) for (let c = 0; c < size; c++) out[to * size + c] = l.getComponent(v, c);
    return new THREE.BufferAttribute(out, size);
  };
  g.setAttribute('position', copy(body, 'position')); g.setAttribute('normal', copy(body, 'normal')); g.setAttribute('color', copy(body, 'color'));
  g.setAttribute('part', copy(body, 'skinIndex', 'skinIndex', 1));
  const fx = copy(body, 'fx', 'fx', 4); for (let v = n; v < total; v++) fx.setW(v, -1); g.setAttribute('fx', fx);
  if (second) { g.setAttribute('to', copy(second.body, 'position')); g.setAttribute('toN', copy(second.body, 'normal')); }
  const index = [...body.index!.array];
  for (let k = 0; k < li.count; k += 3) index.push(used.get(li.getX(k))!, used.get(li.getX(k + 2))!, used.get(li.getX(k + 1))!);
  g.setIndex(index); g.computeBoundingSphere(); g.boundingSphere!.radius *= 1.15;
  return g;
}

/** All things use the same number of parts, so they share one program, and warmUp() of the stage prepares it. */
const PARTS = 8;
function material(u: Record<string, { value: unknown }>): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: stepsTexture() });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uMarks: { value: marksTexture() } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 fx;\nattribute float part;\nattribute vec3 to;\nattribute vec3 toN;\nuniform mat4 uPart[${PARTS}];\nuniform float uMorph;\nuniform float uHot;\nvarying vec4 vFx;\nvarying vec3 vRest;\nvarying vec3 vRestN;`)
      .replace('#include <beginnormal_vertex>', 'mat4 partM = uPart[int(part + 0.5)];\nvec3 objectNormal = mat3(partM) * mix(normal, toN, uMorph);')
      .replace('#include <begin_vertex>', `vec3 transformed = (partM * vec4(mix(position, to, uMorph), 1.0)).xyz;
        vFx = fx; vRest = position; vRestN = normal;
        if (fx.w < -0.5) transformed += objectNormal / max(1.0, length(objectNormal)) * (0.009 + 0.0017 * clamp(-modelViewMatrix[3].z, 0.0, 40.0)) * (1.0 + 1.6 * uHot);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vFx;\nvarying vec3 vRest;\nvarying vec3 vRestN;\nuniform sampler2D uMarks;\nuniform float uGrey;\nuniform float uGlow;\nuniform float uHot;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 q = vRest * 0.9, sideW = vRestN * vRestN;
        if (vFx.y > 0.5 && vFx.y < 3.5) {
          if (vFx.y > 2.5) { q = q.xzy; sideW = sideW.xzy; } else if (vFx.y > 1.5) { q = q.yxz; sideW = sideW.yxz; }
          q *= vec3(1.5, 0.28, 1.5);
        } else if (vFx.y > 3.5) q *= 0.55;
        sideW /= sideW.x + sideW.y + sideW.z + 1e-4;
        vec2 mark = texture2D(uMarks, q.zy).rg * sideW.x + texture2D(uMarks, q.xy).rg * sideW.z + texture2D(uMarks, q.xz).rg * sideW.y;
        diffuseColor.rgb *= mix(1.0, 0.66 + 0.68 * mark.r, vFx.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * 0.75 + 0.05, uGrey);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float edge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        float rim = smoothstep(0.55, 0.95, edge) * (0.55 + 0.45 * normal.y);
        float own = vFx.z * uGlow;
        totalEmissiveRadiance += diffuseColor.rgb * (0.14 + own + 0.35 * uHot) + (diffuseColor.rgb * 0.5 + 0.04) * rim * 0.8;
        if (vFx.y > 3.5) totalEmissiveRadiance += vec3(1.0, 0.2, 0.02) * 2.0 * mark.g;
        totalEmissiveRadiance += vec3(0.9) * max(0.0, vFx.w) * (1.0 - 0.7 * uGrey) * smoothstep(0.95, 0.975, dot(normal, vec3(-0.34, 0.62, 0.707)));`)
      .replace('#include <opaque_fragment>', 'if (vFx.w < -0.5) outgoingLight = mix(diffuseColor.rgb * vec3(0.13, 0.1, 0.12), vec3(1.0, 0.72, 0.1), uHot);\n#include <opaque_fragment>');
    seeShader(s);
  };
  m.customProgramCacheKey = () => 'bee-prop';
  return seeThrough(m);
}

const R = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), A = new THREE.Vector3(), S = new THREE.Vector3();

/** A thing in the world. It shares its geometry with all things of the same kind. Its material is small and its own. */
export class Prop {
  readonly mesh: THREE.Mesh;
  private readonly part: THREE.Matrix4[];
  private readonly u;
  constructor(g: THREE.BufferGeometry) {
    this.part = Array.from({ length: PARTS }, () => new THREE.Matrix4());
    this.u = { uPart: { value: this.part }, uMorph: { value: 0 }, uGrey: { value: 0 }, uGlow: { value: 1 }, uHot: { value: 0 } };
    this.mesh = new THREE.Mesh(g, material(this.u));
  }
  /** 0: the first form, 1: the second form. */
  set morph(v: number) { this.u.uMorph.value = v; }
  set grey(v: number) { this.u.uGrey.value = v; }
  set glow(v: number) { this.u.uGlow.value = v; }
  /** 0 to 1: a golden outline that says "take me". */
  set hot(v: number) { this.u.uHot.value = v; }
  /** Turns and scales a part around a pivot, and then moves it. */
  move(part: number, px: number, py: number, pz: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx, dx = 0, dy = 0, dz = 0): void {
    const m = this.part[part]!;
    m.compose(A.set(px + dx, py + dy, pz + dz), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz)).multiply(R.makeTranslation(-px, -py, -pz));
  }
}

/** Moves a finished shape with its normals. The matrix may turn and shift, but not scale. */
export function moved(m: Raw, by: THREE.Matrix4): Raw {
  for (const [list, w] of [[m.p, 1], [m.n, 0], [m.s, 0]] as const) if (list) for (let k = 0; k < list.length; k += 3) {
    A.set(list[k]!, list[k + 1]!, list[k + 2]!); if (w) A.applyMatrix4(by); else A.transformDirection(by);
    list[k] = A.x; list[k + 1] = A.y; list[k + 2] = A.z;
  }
  return m;
}

const store = new Map<string, THREE.BufferGeometry>();
/** Makes a geometry once and keeps it. */
export function once(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = store.get(key);
  if (!g) store.set(key, (g = make()));
  return g;
}

/** A box with cut edges. */
export function block(at: V3, size: V3, bevel: number, turn: V3 = [0, 0, 0]): Raw {
  const m: Raw = { p: [], n: [], i: [] }, half = size.map((v) => v / 2), id = (x: number, y: number, z: number, a: number) => (((x > 0 ? 1 : 0) + (y > 0 ? 2 : 0) + (z > 0 ? 4 : 0)) * 3 + a);
  for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) for (let k = 0; k < 3; k++) m.p.push((c & (1 << k) ? 1 : -1) * (half[k]! - (k === a ? 0 : bevel)));
  const tri = (a: number, b: number, c: number) => {
    const P = (v: number, k: number) => m.p[v * 3 + k]!, ux = P(b, 0) - P(a, 0), uy = P(b, 1) - P(a, 1), uz = P(b, 2) - P(a, 2), wx = P(c, 0) - P(a, 0), wy = P(c, 1) - P(a, 1), wz = P(c, 2) - P(a, 2);
    const out = (uy * wz - uz * wy) * (P(a, 0) + P(b, 0) + P(c, 0)) + (uz * wx - ux * wz) * (P(a, 1) + P(b, 1) + P(c, 1)) + (ux * wy - uy * wx) * (P(a, 2) + P(b, 2) + P(c, 2));
    if (out > 0) m.i.push(a, b, c); else m.i.push(a, c, b);
  };
  const quad = (a: number, b: number, c: number, d: number) => { tri(a, b, c); tri(a, c, d); };
  const V = (a: number, s: number, b: number, t: number, c: number, u: number, own: number) => { const q = [0, 0, 0]; q[a] = s; q[b] = t; q[c] = u; return id(q[0]!, q[1]!, q[2]!, own); };
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, c = (a + 2) % 3;
    for (const s of [-1, 1]) {
      quad(V(a, s, b, -1, c, -1, a), V(a, s, b, 1, c, -1, a), V(a, s, b, 1, c, 1, a), V(a, s, b, -1, c, 1, a));
      for (const t of [-1, 1]) quad(V(a, s, b, t, c, -1, a), V(a, s, b, t, c, -1, b), V(a, s, b, t, c, 1, b), V(a, s, b, t, c, 1, a));
    }
  }
  for (let c = 0; c < 8; c++) tri(c * 3, c * 3 + 1, c * 3 + 2);
  E.set(...turn);
  for (let k = 0; k < m.p.length; k += 3) { A.set(m.p[k]!, m.p[k + 1]!, m.p[k + 2]!).applyEuler(E); m.p[k] = A.x + at[0]; m.p[k + 1] = A.y + at[1]; m.p[k + 2] = A.z + at[2]; }
  return cut(m, at);
}

export interface Tones { wood: number; dark: number; trim: number; leaf: number; top: number; side: number; under: number; cap: number; dots: number }
/** The colors of the things in each world. They differ from the world, so a child finds them at once. */
export const TONES: Record<Theme, Tones> = {
  meadow: { wood: 0xc98a4b, dark: 0x8a5528, trim: 0xe8463c, leaf: 0x4caf3a, top: 0x86d24a, side: 0xb98452, under: 0x7d5433, cap: 0xe8383c, dots: 0xffffff },
  crystal: { wood: 0xf0b060, dark: 0x9a6430, trim: 0xff5a4c, leaf: 0xffb13c, top: 0xffd86a, side: 0x8f6ad8, under: 0x4b2f96, cap: 0xffa52e, dots: 0xfff6c8 },
  night: { wood: 0xd09a60, dark: 0x7a5038, trim: 0xff7ab8, leaf: 0x3f9e8a, top: 0x6cc2b0, side: 0x6a5a90, under: 0x3d3460, cap: 0xff7ab8, dots: 0xfff3b0 },
  lava: { wood: 0xf0cc98, dark: 0x7a5a44, trim: 0x39d6d8, leaf: 0x2fb6b0, top: 0x5fd0cc, side: 0x6a5c62, under: 0x3a3036, cap: 0x2fb8d8, dots: 0xe8ffff },
  autumn: { wood: 0xd9b27a, dark: 0x7a5530, trim: 0x7b4fd0, leaf: 0x8f9e2e, top: 0xc9b23c, side: 0xa8764a, under: 0x6f4a30, cap: 0x8a4fe0, dots: 0xffffff },
  mushroom: { wood: 0xf4d09a, dark: 0x8a6238, trim: 0xff8f2e, leaf: 0xf0b83c, top: 0xf2d28a, side: 0xb58a6a, under: 0x6d4a52, cap: 0xff6a2e, dots: 0xfff6d8 },
  snow: { wood: 0xb5713c, dark: 0x74431f, trim: 0xe0342f, leaf: 0x2f9e5a, top: 0xffffff, side: 0x7fc4ea, under: 0x4a86c0, cap: 0xe0342f, dots: 0xffffff },
  jungle: { wood: 0xe0b45a, dark: 0x94682c, trim: 0xe23b6a, leaf: 0x35b04a, top: 0xf0cf6a, side: 0xb08244, under: 0x74502c, cap: 0xff4f9a, dots: 0xfff3b0 },
  moon: { wood: 0xf0f3fa, dark: 0x8792ac, trim: 0xff8a2a, leaf: 0x4ab8ff, top: 0xf4f6fc, side: 0xff8a2a, under: 0x5b698f, cap: 0xff8a2a, dots: 0xffffff },
  hive: { wood: 0xa8683a, dark: 0x5e3418, trim: 0x2f8ae0, leaf: 0x3fae6a, top: 0xfff0b8, side: 0xa8683a, under: 0x5e3418, cap: 0x3f8cf0, dots: 0xffffff },
};
