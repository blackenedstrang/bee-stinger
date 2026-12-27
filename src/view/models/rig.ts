/**
 * The skeleton of a character. A pose writes the target of each bone (turn, move, scale) into one array.
 * When the state changes, the rig keeps the difference to the old picture and lets it fade out, so nothing snaps.
 */
import * as THREE from 'three';
import { charMaterial, lineMaterial, type Paint } from './material';
import type { V3 } from './skin';

export interface BoneDef { parent: number; at: V3 }
export interface Mold { body: THREE.BufferGeometry; line: THREE.BufferGeometry; glass?: THREE.BufferGeometry; glassColor?: number; glassAlpha?: number; paint: Paint; scale: number; height: number; reach: number; users: number }

const N = 9;
const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const ease = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Goes to 1, a little over it, and back. */
export const spring = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-6 * t) * Math.cos(11 * t));

export class Rig {
  readonly root = new THREE.Group();
  readonly bones: THREE.Bone[] = [];
  readonly want: Float32Array; private readonly out: Float32Array; private readonly off: Float32Array; private readonly rest: Float32Array;
  private readonly paint; private readonly meshes: THREE.SkinnedMesh[] = []; private readonly skeleton: THREE.Skeleton;
  private fade = 1; private fadeTime = 0.22; private fresh = true;

  constructor(private readonly mold: Mold, defs: readonly BoneDef[], turnY = 0) {
    const n = defs.length, inner = new THREE.Group();
    inner.scale.setScalar(mold.scale); inner.rotation.y = turnY; this.root.add(inner);
    this.want = new Float32Array(n * N); this.out = new Float32Array(n * N); this.off = new Float32Array(n * N); this.rest = new Float32Array(n * 3);
    const inverse: THREE.Matrix4[] = [];
    defs.forEach((d, k) => {
      const b = new THREE.Bone(), p = d.parent < 0 ? undefined : defs[d.parent]!.at;
      for (let a = 0; a < 3; a++) this.rest[k * 3 + a] = d.at[a]! - (p?.[a] ?? 0);
      b.position.fromArray(this.rest, k * 3);
      if (d.parent < 0) inner.add(b); else this.bones[d.parent]!.add(b);
      this.bones.push(b); inverse.push(new THREE.Matrix4().makeTranslation(-d.at[0], -d.at[1], -d.at[2]));
    });
    this.skeleton = new THREE.Skeleton(this.bones, inverse);
    this.paint = charMaterial(mold.paint);
    const put = (g: THREE.BufferGeometry, m: THREE.Material, shadow: boolean, order: number) => {
      const s = new THREE.SkinnedMesh(g, m);
      s.bind(this.skeleton, new THREE.Matrix4()); s.castShadow = shadow; s.renderOrder = order;
      s.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, mold.height / mold.scale / 2, 0), mold.reach / mold.scale);
      inner.add(s); this.meshes.push(s);
    };
    const near = !!mold.paint.near;
    put(mold.body, this.paint.body, true, near ? 50 : 0);
    if (mold.line.index!.count) put(mold.line, lineMaterial(near), false, near ? 50 : 0);
    if (mold.glass) put(mold.glass, new THREE.MeshLambertMaterial({ color: mold.glassColor ?? 0xffffff, emissive: mold.glassColor ?? 0xffffff, emissiveIntensity: 0.35, transparent: true, opacity: mold.glassAlpha ?? 0.3, depthWrite: false, depthTest: !near, side: near ? THREE.DoubleSide : THREE.FrontSide, fog: !near }), false, near ? 51 : 2);
    mold.users++;
  }

  set flash(v: number) { this.paint.flash.value = v; }
  set heat(v: number) { this.paint.heat.value = v; }

  begin(): void { this.want.fill(0); }
  /** Adds a turn. Order: first around z, then y, then x. */
  r(b: number, x: number, y = 0, z = 0): void { const o = b * N, w = this.want; w[o] = w[o]! + x; w[o + 1] = w[o + 1]! + y; w[o + 2] = w[o + 2]! + z; }
  /** Adds a move. */
  p(b: number, x: number, y = 0, z = 0): void { const o = b * N + 3, w = this.want; w[o] = w[o]! + x; w[o + 1] = w[o + 1]! + y; w[o + 2] = w[o + 2]! + z; }
  /** Adds to the scale, so 0 changes nothing. */
  s(b: number, x: number, y = x, z = x): void { const o = b * N + 6, w = this.want; w[o] = w[o]! + x; w[o + 1] = w[o + 1]! + y; w[o + 2] = w[o + 2]! + z; }
  /** Sets how large a hidden part shows: 0 is gone. */
  show(b: number, v: number): void { const o = b * N + 6, w = this.want; w[o] = w[o + 1] = w[o + 2] = v - 1; }

  /** `changed`: the state is new. `time`: how long the old picture fades. */
  end(dt: number, changed: boolean, time = 0.22): void {
    const { want, out, off, rest, bones } = this;
    if (changed && !this.fresh) {
      for (let k = 0; k < want.length; k++) { const d = out[k]! - want[k]!; off[k] = k % N < 3 ? wrap(d) : d; }
      this.fade = 0; this.fadeTime = time;
    } else this.fade = Math.min(1, this.fade + dt / this.fadeTime);
    this.fresh = false;
    const w = 1 - this.fade * this.fade * (3 - 2 * this.fade);
    for (let b = 0; b < bones.length; b++) {
      const o = b * N, bone = bones[b]!;
      for (let k = 0; k < N; k++) out[o + k] = want[o + k]! + off[o + k]! * w;
      bone.rotation.set(out[o]!, out[o + 1]!, out[o + 2]!);
      bone.position.set(rest[b * 3]! + out[o + 3]!, rest[b * 3 + 1]! + out[o + 4]!, rest[b * 3 + 2]! + out[o + 5]!);
      bone.scale.set(Math.max(1e-4, 1 + out[o + 6]!), Math.max(1e-4, 1 + out[o + 7]!), Math.max(1e-4, 1 + out[o + 8]!));
    }
  }

  /** Round parts that can touch the floor: bone, place in the bone, three radii. */
  touch: readonly (readonly [number, number, number, number, number, number, number])[] = [];
  /** A bone that stays at the height of the floor, for the honey under the feet. */
  still = -1;
  private lift = 0;
  /**
   * Puts the character on the floor after `end`. `stand`: its lowest round part touches the floor exactly, plus `hover`.
   * Otherwise the character only goes up when a part is below the floor.
   */
  floor(dt: number, stand: boolean, hover = 0): void {
    const root = this.root; root.updateMatrixWorld(true);
    const w = root.matrixWorld.elements, unit = Math.sqrt(w[4]! * w[4]! + w[5]! * w[5]! + w[6]! * w[6]!) * this.mold.scale || 1;
    let low = 1e9;
    for (let k = 0; k < this.touch.length; k++) {
      const t = this.touch[k]!, e = this.bones[t[0]]!.matrixWorld.elements, a = e[1]! * t[4], b = e[5]! * t[5], c = e[9]! * t[6];
      low = Math.min(low, e[1]! * t[1] + e[5]! * t[2] + e[9]! * t[3] + e[13]! - w[13]! - Math.sqrt(a * a + b * b + c * c));
    }
    const want = stand ? hover - low / unit : Math.max(0, -low / unit);
    this.lift = dt > 0 ? mix(this.lift, want, 1 - Math.exp(-dt * 30)) : want;
    this.bones[0]!.position.y += this.lift;
    if (this.still >= 0) this.bones[this.still]!.position.y = -this.bones[0]!.position.y;
  }

  dispose(): void {
    this.root.removeFromParent(); this.skeleton.dispose(); this.paint.dispose();
    if (this.meshes[2]) (this.meshes[2].material as THREE.Material).dispose();
    // The last copy frees the memory of the graphics chip. The next copy loads the same mold again.
    if (--this.mold.users === 0) { this.mold.body.dispose(); this.mold.line.dispose(); this.mold.glass?.dispose(); }
  }
}
