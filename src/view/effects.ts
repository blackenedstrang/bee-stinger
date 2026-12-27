/** Small flying pieces: sparks, dust, honey, goo, leaves, stars, and a few drops of blood. One draw call for all. */
import * as THREE from 'three';
import type { News, Vec } from '../sim/types';

type Look = Extract<News, { type: 'burst' }>['look'];
const KINDS: Record<Look, { colors: number[]; n: number; speed: number; up: number; gravity: number; size: number; life: number }> = {
  spark: { colors: [0xfff3a0, 0xffd23e, 0xffffff], n: 14, speed: 5, up: 3, gravity: 5, size: 0.11, life: 0.7 },
  dust: { colors: [0xe8dcc0, 0xc9b894, 0xf5efe0], n: 12, speed: 3.4, up: 1.5, gravity: 1, size: 0.24, life: 0.7 },
  blood: { colors: [0xc8202a, 0x9c1420], n: 9, speed: 4, up: 3, gravity: 13, size: 0.1, life: 0.6 },
  honey: { colors: [0xffb81f, 0xffd75a, 0xf29a0b], n: 13, speed: 3.6, up: 3, gravity: 11, size: 0.14, life: 0.7 },
  goo: { colors: [0x241a33, 0x3b2a55], n: 16, speed: 4, up: 2, gravity: 11, size: 0.17, life: 0.7 },
  leaf: { colors: [0x7cc546, 0xe8892b, 0xd94f2b], n: 14, speed: 3, up: 3, gravity: 2, size: 0.17, life: 1.2 },
  star: { colors: [0xfff3a0, 0xffd23e, 0xff9ec4], n: 18, speed: 7, up: 4, gravity: 7, size: 0.2, life: 1 },
};
const MAX = 240;

export class Effects {
  readonly mesh: THREE.InstancedMesh;
  blood = true;
  private p = Array.from({ length: MAX }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, life: 0, size: 0, g: 0 }));
  private at = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private e = new THREE.Euler(); private c = new THREE.Color();
  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), MAX);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < MAX; i++) { this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); this.mesh.setColorAt(i, this.c.set(0xffffff)); }
  }
  burst(look: Look, at: Vec): void {
    if (look === 'blood' && !this.blood) look = 'star';
    const k = KINDS[look];
    for (let i = 0; i < k.n; i++) {
      const p = this.p[this.at]!, a = Math.random() * Math.PI * 2, r = k.speed * (0.4 + Math.random() * 0.6);
      Object.assign(p, { x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * r, vz: Math.sin(a) * r, vy: k.up * (0.3 + Math.random()), t: 0, life: k.life * (0.7 + Math.random() * 0.5), size: k.size * (0.6 + Math.random() * 0.7), g: k.gravity });
      this.mesh.setColorAt(this.at, this.c.set(k.colors[i % k.colors.length]!));
      this.at = (this.at + 1) % MAX;
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }
  update(dt: number): void {
    this.p.forEach((p, i) => {
      if (p.t >= p.life) { if (p.size) { p.size = 0; this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); } return; }
      p.t += dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const s = p.size * Math.max(0, 1 - (p.t / p.life) ** 2);
      this.mesh.setMatrixAt(i, this.m.compose(this.v.set(p.x, p.y, p.z), this.q.setFromEuler(this.e.set(p.t * 5, i, p.t * 3)), this.s.setScalar(s)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear(): void { for (const p of this.p) p.t = p.life; }
}
