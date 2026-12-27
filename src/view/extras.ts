/**
 * Draws what version 2.3 added: items, the chest, the honey shapes, friends that help, hats, and the two corners of the hive.
 * The stage only calls showWorld(), showHive(), and frame().
 */
import * as THREE from 'three';
import { HONEY_COLORS, SIZE, type Statue } from '../core/statue';
import { T } from '../sim/tuning';
import type { Hive } from '../sim/hive';
import type { World } from '../sim/world';
import type { Model, Pose } from './contract';
import { makeBee } from './models';
import { makeHat, wearHat } from './models/hats';
import { block } from './props/kit';
import { makeChest, makeDrops, makeItem, makeSkin } from './props/items';
import { makeMirror, makePlinth } from './props/corners';
import { makeGhost, makeShape } from './props/sculpt';

const { min, max, sin, cos, hypot } = Math;
const DROPS = 24;

/** The blocks of the statue as one mesh. The view of the hive and the page of the statue share it. */
export class StatueMesh {
  readonly mesh: THREE.InstancedMesh;
  private version = -1;
  constructor(private statue: Statue) {
    const raw = block([0, 0, 0], [0.98, 0.98, 0.98], 0.09), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(raw.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(raw.n, 3)); g.setIndex(raw.i);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshPhongMaterial({ shininess: 90, specular: 0x886633, emissive: 0x2a1604 }), SIZE ** 3);
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, new THREE.Color());
  }
  /** Follows the statue. True if something changed. */
  sync(): boolean {
    if (this.version === this.statue.version) return false;
    this.version = this.statue.version;
    const m = new THREE.Matrix4(), c = new THREE.Color(), all = this.statue.blocks, half = (SIZE - 1) / 2;
    all.forEach((q, i) => { this.mesh.setMatrixAt(i, m.makeTranslation(q.x - half, q.y + 0.5, q.z - half)); this.mesh.setColorAt(i, c.set(HONEY_COLORS[q.color - 1]!)); });
    this.mesh.count = all.length;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
    return true;
  }
}

/** The hats that the player found, and the one on the head. */
export interface Hats { hats: readonly number[]; hat: number }

export class Extras {
  private root = new THREE.Group();
  private items = new Map<object, ReturnType<typeof makeItem>>();
  private spare = new Map<string, ReturnType<typeof makeShape>[]>();
  private shapes = new Map<number, ReturnType<typeof makeShape>>();
  private chest: ReturnType<typeof makeChest> | null = null;
  private prize: THREE.Mesh | null = null;
  private ghost = makeGhost();
  private drops = makeDrops(DROPS);
  private skins = { bubble: makeSkin(0x9fe8ff), shield: makeSkin(0xffc93a) };
  private helpers: Model[] = [];
  private mirror: { root: THREE.Object3D; bee: Model; near: number; hat: number } | null = null;
  private statueMesh: StatueMesh;
  private poses: Pose[] = [0, 1, 2].map(() => ({ state: 'wait', t: 0, time: 0, speed: 0, flash: 0 }));
  private m = new THREE.Matrix4();

  constructor(private hats: () => Hats, statue: Statue) { this.statueMesh = new StatueMesh(statue); }

  private clear(scene: THREE.Scene): void {
    for (const h of this.helpers) h.dispose();
    this.mirror?.bee.dispose();
    this.helpers = []; this.mirror = null; this.chest = null; this.prize = null;
    this.items.clear(); this.shapes.clear();
    this.root = new THREE.Group();
    scene.add(this.root);
  }
  private helper(i: number): Model {
    if (!this.helpers[i]) { const b = this.helpers[i] = makeBee('worker'); wearHat(b.root, this.lend(i)); b.root.position.y = -60; this.root.add(b.root); }
    return this.helpers[i];
  }
  /** The friends wear the hats that the player has. Friend number i takes one of them, or none if there are only a few. */
  private lend(i: number): number { const all = this.hats().hats.filter((n) => n !== this.hats().hat); return all.length ? all[i % (all.length + 1)] ?? 0 : 0; }
  /** Puts a hat on a friend bee of the level or of the hive. */
  dress(bee: THREE.Object3D, i: number): void { wearHat(bee, this.lend(i)); }

  showWorld(scene: THREE.Scene, w: World): void {
    this.clear(scene);
    for (const i of w.items) { const p = makeItem(i.kind); p.root.position.set(i.x, i.y, i.z); this.root.add(p.root); this.items.set(i, p); }
    if (w.chest) {
      this.chest = makeChest(); this.chest.root.position.set(w.chest.x, w.chest.y, w.chest.z); this.chest.root.rotation.y = w.chest.yaw; this.root.add(this.chest.root);
      this.prize = makeHat(w.chest.hat); if (this.prize) { this.prize.visible = false; this.root.add(this.prize); }
    }
    this.root.add(this.ghost.root, this.drops, this.skins.bubble.mesh, this.skins.shield.mesh);
    this.drops.count = 0; this.ghost.root.visible = false;
    if (w.items.some((i) => i.kind === 'whistle')) { this.helper(0); this.helper(1); }
    // One of each shape is made while the level loads, so that the first one does not stop the game.
    for (const kind of ['wall', 'step', 'bear'] as const) if (!this.spare.get(kind)?.length) this.spare.set(kind, [makeShape(kind)]);
    for (const [, all] of this.spare) for (const p of all) { p.root.visible = true; p.root.position.y = -60; this.root.add(p.root); }
  }
  showHive(scene: THREE.Scene, hive: Hive): void {
    this.clear(scene);
    for (const s of hive.spots) {
      if (s.kind === 'mirror') {
        const p = makeMirror(), bee = makeBee('worker');
        p.root.position.set(s.x, s.y, s.z); p.root.rotation.y = s.yaw; bee.root.scale.setScalar(2.5); bee.root.position.set(0, 1.05, 0.1); p.root.add(bee.root);
        this.mirror = { root: p.root, bee, near: 0, hat: -1 }; this.root.add(p.root);
      } else {
        const p = makePlinth(); p.root.position.set(s.x, s.y, s.z); p.root.rotation.y = s.yaw + Math.PI; this.root.add(p.root);
        this.statueMesh.mesh.scale.setScalar(0.33); this.statueMesh.mesh.position.set(0, 0.62, 0); p.root.add(this.statueMesh.mesh);
      }
    }
  }

  frame(o: { world: World | null; hive: Hive | null }, time: number): void {
    if (o.world) this.world(o.world, time);
    else if (o.hive) this.home(o.hive, time);
  }
  private world(w: World, time: number): void {
    const b = w.bee, g = w.gear;
    for (const i of w.items) { const p = this.items.get(i); if (!p) continue; if (Math.abs(i.z - b.z) > 42) p.root.visible = false; else p.set({ time, got: i.got }); }
    if (w.chest && this.chest) {
      const c = w.chest, away = hypot(c.x - b.x, c.z - b.z);
      this.chest.root.visible = away < 48;
      this.chest.set({ time, open: c.open, near: away < 6, key: g.key });
      if (this.prize) {
        // The hat jumps out, shows itself from all sides, and then sits down on the head of the bee.
        const t = c.open, p = this.prize; p.visible = t > 0.2 && t < 3.6;
        if (p.visible) {
          const up = min(1, (t - 0.2) / 0.5), go = max(0, min(1, (t - 2.9) / 0.6)), q = go * go * (3 - 2 * go);
          const x = c.x - sin(c.yaw) * 0.5, y = c.y + 0.7 + 1 * (1 - (1 - up) ** 3) + 0.08 * sin(time * 3), z = c.z - cos(c.yaw) * 0.5;
          p.position.set(x + (b.x - x) * q, y + (b.y + T.eye + 0.5 - y) * q, z + (b.z - z) * q); p.rotation.set(0.15, time * 2.6, 0); p.scale.setScalar(max(0.01, up * 2.6 * (1 - 0.6 * q)));
        }
      }
    }
    for (const s of w.shapes) {
      let p = this.shapes.get(s.id);
      if (!p) { p = this.spare.get(s.kind)?.pop() ?? makeShape(s.kind); p.root.userData.kind = s.kind; this.root.add(p.root); this.shapes.set(s.id, p); }
      p.root.position.set(s.x, s.y, s.z); p.root.rotation.y = s.yaw; p.root.visible = true;
      p.set({ t: s.t, left: s.life - s.t, hit: s.hit, time, deep: s.y - s.foot });
    }
    for (const [id, p] of this.shapes) if (!w.shapes.some((s) => s.id === id)) { p.root.visible = false; this.shapes.delete(id); const k = p.root.userData.kind as string; this.spare.set(k, [...(this.spare.get(k) ?? []), p]); }
    this.ghost.root.visible = !!w.ghost;
    if (w.ghost) { this.ghost.root.position.set(w.ghost.x, w.ghost.y, w.ghost.z); this.ghost.root.rotation.y = w.ghost.yaw; this.ghost.set({ kind: w.ghost.kind, ok: w.ghost.ok, time }); }
    this.drops.count = min(DROPS, w.drops.length);
    w.drops.slice(0, DROPS).forEach((d, i) => { const s = 1 + 0.25 * sin(time * 20 + i); this.drops.setMatrixAt(i, this.m.makeScale(s, 2 - s, s).setPosition(d.x, d.y, d.z)); });
    if (this.drops.count) this.drops.instanceMatrix.needsUpdate = true;
    // Both skins are drawn only from outside, for example when the player looks at the bee from behind.
    for (const [skin, on, r] of [[this.skins.bubble, g.bubble > 0 && (g.bubble > 2 || sin(time * 18) > -0.3), 1.5], [this.skins.shield, g.shield, 1.15]] as const) { skin.mesh.visible = on; if (on) { skin.mesh.position.set(b.x, b.y + 0.6, b.z); skin.mesh.scale.setScalar(r + 0.05 * sin(time * 5)); } }
    w.helpers.forEach((h, i) => {
      const m = this.helper(i), p = this.poses[i]!; m.root.visible = true;
      m.root.position.set(h.x, h.y - 0.3, h.z); m.root.rotation.y = h.yaw; m.root.rotation.x = h.stung < 0.3 ? 0.7 : 0; p.time = time + i; p.speed = min(8, h.speed); m.pose(p);
    });
    for (let i = w.helpers.length; i < this.helpers.length; i++) if (time > 1) this.helpers[i]!.root.visible = false;
  }
  private home(hive: Hive, time: number): void {
    const b = hive.bee, k = this.mirror, at = hive.spots.find((s) => s.kind === 'mirror');
    this.statueMesh.sync();
    if (!k || !at) return;
    const { hat } = this.hats();
    if (k.hat !== hat) { k.hat = hat; wearHat(k.bee.root, hat); }
    // The bee in the mirror does the same as the player, but left and right are swapped as in every mirror.
    const dx = b.x - at.x, dz = b.z - at.z, side = dx * cos(at.yaw) - dz * sin(at.yaw), far = hypot(dx, dz), p = this.poses[2]!;
    k.bee.root.position.x = max(-0.45, min(0.45, side * 0.16));
    k.bee.root.rotation.y = max(-0.7, min(0.7, -side * 0.14)); k.bee.root.rotation.x = -b.pitch * 0.5;
    k.bee.root.visible = far < 26;
    p.time = time; p.speed = min(4, hypot(b.vx, b.vz)); k.bee.pose(p);
  }
}
