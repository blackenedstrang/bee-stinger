/** Draws the level or the beehive: through the eyes of the bee, from behind, or from the side. It reads the rules and changes nothing in them. */
import * as THREE from 'three';
import { freshZoom, wheelZoom, type ViewName } from '../core/views';
import { T } from '../sim/tuning';
import type { Hive } from '../sim/hive';
import type { Bee, Input, News } from '../sim/types';
import type { World } from '../sim/world';
import { CameraRig, FOV, hiveRoom, levelRoom, type Room } from './camera';
import type { Body, Model, Pose, Scenery } from './contract';
import { Effects } from './effects';
import type { Extras } from './extras';
import { makeAnimal, makeGate, makeLove } from './models/animals';
import { makeBee, makeBody, makeBoss, makeFoe } from './models';
import { makeBouncer, makeBox, makeDoor, makeFlower, makeLever, makePad, makePlate, makePost, makeRing, makeShot } from './props';
import { floorUnder, OwnBee } from './own';
import { makeHive, makeScenery } from './scenery';
import { aimSeeThrough, setClose, setSeeThrough } from './see';
import { hiveSteer, SideSteer } from './steer';

type Prop = { root: THREE.Object3D };
interface Walker { model: Model; x: number; z: number; speed: number; lines: THREE.Object3D[] }
/** The dark outlines of a character: the meshes that draw only their back side. */
const outlines = (root: THREE.Object3D): THREE.Object3D[] => { const found: THREE.Object3D[] = []; root.traverse((o) => { if (o instanceof THREE.Mesh && !Array.isArray(o.material) && (o.material as THREE.Material).side === THREE.BackSide) found.push(o); }); return found; };

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly effects = new Effects();
  /** Items, honey shapes, hats, and the corners of the hive. main.ts sets it before the first picture. */
  extras: Extras | null = null;
  private camera = new THREE.PerspectiveCamera(FOV, 4 / 3, 0.06, 420);
  private scene = new THREE.Scene();
  private body: Body = makeBody();
  private scenery: Scenery | null = null;
  private world: World | null = null;
  private hive: Hive | null = null;
  private every: ((time: number) => void)[] = [];
  private foes = new Map<number, Walker>();
  /** One model of each kind is made while the level loads, because the first one of a kind takes a moment. */
  private ready = new Map<string, Model>();
  /** The enemy that the next sting goes to. The bee lifts the stinger then. */
  target: ReturnType<World['aim']> = null;
  private boss: Walker | null = null;
  private animals = new Map<unknown, ReturnType<typeof makeAnimal>>(); private gates: ReturnType<typeof makeGate>[] = []; private love = makeLove();
  private shots = new Map<number, ReturnType<typeof makeShot>>();
  private spare = new Map<string, ReturnType<typeof makeShot>[]>();
  private pose: Pose = { state: 'walk', t: 0, time: 0, speed: 0, flash: 0 };
  private shadows: THREE.InstancedMesh;
  private shake = 0; private roll = 0; private lag = 16; private ratio = 1; private frames = 0; private m = new THREE.Matrix4();
  private own = new OwnBee(); private rig = new CameraRig(); private zoom = freshZoom('eyes'); private room: Room | null = null; private side = new SideSteer(); private peek = { x: 0, y: 0 }; private head = new THREE.Vector3();

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.ratio = Math.min(1.5, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(this.ratio);
    host.append(this.renderer.domElement);
    this.camera.rotation.order = 'YXZ';
    this.camera.add(this.body.root);
    this.shadows = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 48);
    this.shadows.frustumCulled = false;
    // Draws at once, because a paused game draws no next picture.
    new ResizeObserver(() => { this.resize(); if (this.scenery) this.renderer.render(this.scene, this.camera); }).observe(host);
    this.resize();
  }
  private resize(): void {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  private clear(): void {
    this.scenery?.dispose();
    for (const w of this.foes.values()) w.model.dispose();
    this.boss?.model.dispose();
    for (const m of this.ready.values()) m.dispose();
    this.ready.clear(); this.target = null; this.own.clear(); this.rig.jump(); this.side = new SideSteer(); this.shadows.count = 0;
    this.foes.clear(); this.shots.clear(); this.spare.clear(); this.boss = null; this.every = []; this.near = []; this.world = null; this.hive = null;
    this.effects.clear();
    for (const g of this.gates) g.dispose(); this.gates = []; this.animals.clear();
    this.scene.clear();
    this.scene.add(this.camera, this.effects.mesh, this.shadows, this.own.root);
  }
  private setScenery(s: Scenery): void {
    this.scenery = s;
    this.scene.add(s.root);
    this.scene.fog = new THREE.Fog(s.fog.color, s.fog.near, s.fog.far);
    this.scene.background = s.fog.color;
  }
  /** Things that are only drawn when the bee is near: small things are hard to see from far away or stand behind the fog, but cost as much as near ones. */
  private near: { root: THREE.Object3D; far: number }[] = [];
  private put<P extends Prop>(p: P, at: { x: number; y: number; z: number; yaw?: number }, far = 130): P {
    this.near.push({ root: p.root, far });
    p.root.position.set(at.x, at.y, at.z); if (at.yaw) p.root.rotation.y = at.yaw; this.scene.add(p.root); return p; }

  showHive(hive: Hive): void {
    this.clear();
    this.hive = hive; this.room = hiveRoom(hive);
    this.setScenery(makeHive(hive));
    const king = this.put(makeBee(hive.crowned ? 'worker' : 'king'), { x: 0, y: 1.6, z: hive.radius - 3.4 });
    const pose: Pose = { state: 'wait', t: 0, time: 0, speed: 0, flash: 0 };
    this.every.push((time) => { pose.time = time; king.pose(pose); });
    for (let i = 0; i < 6; i++) {
      const bee = this.put(makeBee(i === 5 ? 'sleepy' : 'worker'), { x: 0, y: 0, z: 0 }), own: Pose = { ...pose, speed: 3 };
      if (i < 5) this.extras?.dress(bee.root, i);
      this.every.push((time) => {
        const a = time * (0.16 + i * 0.03) * (i % 2 ? 1 : -1) + i * 1.3, r = 7 + (i % 3) * 2.6;
        bee.root.position.set(Math.cos(a) * r, 3.5 + (i % 4) * 1.5 + Math.sin(time * 1.3 + i) * 0.4, Math.sin(a) * r);
        bee.root.rotation.y = -a + (i % 2 ? Math.PI : 0);
        own.time = time + i; bee.pose(own);
      });
    }
    this.extras?.showHive(this.scene, hive);
  }
  showWorld(w: World): void {
    this.clear();
    this.world = w; this.room = levelRoom(w);
    this.setScenery(makeScenery(w));
    const V = this.every;
    for (const f of w.flowers) {
      const pad = w.pads.find((q) => Math.abs(q.x - f.x) < q.w / 2 && Math.abs(q.z - f.z) < q.d / 2), cap = w.bouncers.find((q) => Math.hypot(q.x - f.x, q.z - f.z) < 1.6);
      const under = cap ? cap.y + 0.45 : pad?.y;
      const p = this.put(makeFlower(w.theme, under !== undefined && f.y > under ? f.y - under : 0), f, 75); V.push((time) => p.set({ full: f.full, time })); }
    for (const k of w.boxes) { const p = this.put(makeBox(w.theme), k, 60); p.root.rotation.order = 'YXZ'; V.push(() => {
      if (k.held && this.rig.outside) {
        const q = this.own.boxAt(w.bee, this.zoom.view === 'behind'); p.root.position.set(q.x, q.y, q.z); p.root.rotation.set(0, q.yaw, 0); p.root.scale.setScalar(q.size);
      } else if (k.held) {
        // Between the paws at the lower edge of the view, also when the bee looks up or down.
        const b = w.bee, c = Math.cos(b.pitch), s = Math.sin(b.pitch), ahead = 1.55 * c + 1.02 * s, y = 1.55 * s - 1.02 * c;
        p.root.position.set(b.x - Math.sin(b.yaw) * ahead, b.y + T.eye + y, b.z - Math.cos(b.yaw) * ahead); p.root.rotation.set(b.pitch, b.yaw, 0); p.root.scale.setScalar(0.8);
      } else { p.root.position.set(k.x, k.y, k.z); p.root.rotation.set(0, k.yaw, 0); p.root.scale.setScalar(1); }
      p.set({ held: k.held, near: !k.held && w.nearBox() === k }); }); }
    for (const s of w.switches) if (s.kind === 'plate') { const p = this.put(makePlate(), s); V.push(() => p.set({ on: s.on })); } else { const p = this.put(makeLever(), s); V.push((time) => p.set({ on: s.on, time })); }
    for (const d of w.doors) { const s = w.slice(d.z), p = this.put(makeDoor(w.theme, s.half, Math.min(s.ceil - s.floor, 11)), { x: s.cx, y: s.floor, z: d.z }, 215); V.push((time) => p.set({ open: d.open, need: d.need, time })); }
    for (const q of w.bouncers) { const p = this.put(makeBouncer(w.theme), q); V.push(() => p.set({ t: q.t })); }
    for (const r of w.rings) { const p = this.put(makeRing(), r, 85); V.push((time) => p.set({ used: r.used, time })); }
    for (const q of w.pads) { const p = this.put(makePad(w.theme, q.w, q.d), q); if (q.period) V.push(() => { p.root.position.x = q.x; }); }
    for (const q of w.posts) { const p = this.put(makePost(w.theme), q, 75); V.push((time) => p.set({ on: q.on, time })); }
    w.friends.forEach((f, i) => {
      const bee = this.put(makeBee(i % 4 === 3 ? 'sleepy' : 'worker'), f, 55), own: Pose = { state: 'wait', t: 0, time: 0, speed: 0, flash: 0 };
      if (i % 4 !== 3) this.extras?.dress(bee.root, i);
      V.push((time) => { if (!bee.root.visible) return; bee.root.position.y = f.y + Math.sin(time * 1.8 + i) * 0.25; bee.root.rotation.y = Math.atan2(-(w.bee.x - f.x), -(w.bee.z - f.z)); own.time = time + i; bee.pose(own); });
    });
    for (const kind of ['bear', 'bat', 'baby'] as const) { const m = makeFoe(kind, w.theme); m.root.position.set(0, -50, 0); this.scene.add(m.root); this.ready.set(kind, m); }
    if (w.def.boss) this.boss = { model: this.put(makeBoss(w.def.boss), w.arena.mid), x: w.arena.mid.x, z: w.arena.mid.z, speed: 0, lines: [] };
    if (w.def.wild) {
      for (const a of w.animals) { const p = makeAnimal(a.kind); this.animals.set(a, p); this.scene.add(p.root); }
      for (const g of w.gates) { const p = this.put(makeGate(g.theme), g, 400); this.gates.push(p); V.push((time) => p.set(time, w.bee.z > g.z)); }
      this.scene.add(this.love.root);
    }
    this.extras?.showWorld(this.scene, w);
  }
  /** Compiles all materials before the first picture, so that the game does not stop in the middle of a fight. */
  async warmUp(): Promise<void> {
    // The views from outside use other shaders, see see.ts. Both kinds are ready before the player can change the view.
    const mine = this.scenery;
    for (const outside of [!this.rig.outside, this.rig.outside]) {
      setSeeThrough(outside);
      await this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined);
      if (this.scenery !== mine) return;
    }
    // Draws both bodies once, so that their corners are on the graphics chip too. The right picture follows at once, so nobody sees this one.
    const b = (this.world ?? this.hive)!.bee, outside = this.rig.outside;
    this.frame(0);
    this.own.wear(this.extras?.hat ?? 0);
    this.own.root.position.set(b.x, b.y, b.z);
    setSeeThrough(!outside); this.own.root.visible = !outside; this.body.root.visible = outside;
    this.renderer.render(this.scene, this.camera);
    this.frame(0);
  }

  get view(): ViewName { return this.zoom.view; }
  /** Changes the view with a short soft move. */
  show(view: ViewName): void { if (view !== this.zoom.view) this.zoom = { ...freshZoom(view), behind: this.zoom.behind, side: this.zoom.side }; this.rig.show(view); }
  /** The wheel of a mouse moves the camera. Returns the view, because the way in ends in the eyes of the bee. */
  wheel(points: number): ViewName { this.zoom = wheelZoom(this.zoom, points); this.rig.show(this.zoom.view); return this.zoom.view; }
  /** The side view speaks about the screen, and the rules about the bee. The other views change nothing. */
  steer(pad: Input, dt: number): Input {
    if (this.zoom.view !== 'side') return pad;
    this.peek.x += pad.lookX; this.peek.y += pad.lookY;
    return this.world ? this.side.step(pad, this.world, this.rig.wayYaw, dt) : hiveSteer(pad, this.hive!.bee, this.rig.wayYaw, dt);
  }
  private seen = { key: 0 as unknown, x: 0.5, y: 0.5, x0: 0.5, y0: 0.5, t: 1 };
  private spot = new THREE.Vector3();
  /** The place on the screen that the next sting goes to, from 0 to 1 to the right and down. Null is the middle. */
  mark(dt: number): { x: number; y: number } | null {
    const w = this.world, t = this.target, q = this.seen, p = this.spot;
    if (!w || (!t && !this.rig.outside && q.key === null && q.t >= 1)) return null;
    const b = w.bee, key = t ? t.foe ?? w.boss : null;
    if (t) p.set(t.at.x, t.at.y, t.at.z);
    else if (this.rig.outside) this.lookAhead(w, b, p);
    let x = 0.5, y = 0.5;
    if (t || this.rig.outside) { p.project(this.camera); if (p.z < 1) { x = p.x / 2 + 0.5; y = 0.5 - p.y / 2; } else x = -1; }
    // It glides from one target to the next one.
    if (key !== q.key) { q.key = key; q.x0 = q.x; q.y0 = q.y; q.t = 0; }
    q.t = Math.min(1, q.t + dt / 0.12);
    q.x = q.x0 + (x - q.x0) * q.t; q.y = q.y0 + (y - q.y0) * q.t;
    return q;
  }
  /** The place where a sting without a target ends: a wall, the ground, or a point far away. */
  private lookAhead(w: World, b: Bee, p: THREE.Vector3): void {
    const c = Math.cos(b.pitch), dx = -Math.sin(b.yaw) * c, dy = Math.sin(b.pitch), dz = -Math.cos(b.yaw) * c, y0 = b.y + T.eye - 0.25, most = this.zoom.view === 'side' ? 6 : 40;
    let d = 1.5;
    while (d < most) {
      const x = b.x + dx * d, y = y0 + dy * d, z = b.z + dz * d, s = w.slice(z);
      if (y < w.ground(x, z) || y > s.ceil || Math.abs(x - s.cx) > s.half + 1 || w.doors.some((q) => q.open < 0.4 && Math.abs(z - q.z) < 0.6)) break;
      d += 0.4;
    }
    p.set(b.x + dx * d, y0 + dy * d, b.z + dz * d);
  }

  news(n: News): void {
    this.own.news(n);
    if (n.type === 'burst') this.effects.burst(n.look, n.at);
    else if (n.type === 'shake') this.shake = Math.max(this.shake, n.power);
    else if (n.type === 'hurt') this.roll = 0.13;
  }
  private walk(w: Walker, o: { x: number; y: number; z: number; yaw: number }, dt: number): void {
    const v = dt > 0 ? Math.hypot(o.x - w.x, o.z - w.z) / dt : 0;
    w.speed += (Math.min(20, v) - w.speed) * Math.min(1, dt * 10);
    w.x = o.x; w.z = o.z;
    w.model.root.position.set(o.x, o.y, o.z);
    w.model.root.rotation.y = o.yaw;
    this.pose.speed = w.speed;
  }
  frame(dt: number): void {
    const w = this.world, bee = (w ?? this.hive)?.bee;
    if (!bee) return;
    const time = (w ?? this.hive)!.time;
    for (const f of this.every) f(time);
    // A level is a long way, so only the way counts. The open world is wide, and there the distance counts.
    const wide = !!w?.def.wild, away = (p: { x: number; z: number }) => (wide ? Math.hypot(p.x - bee.x, p.z - bee.z) : Math.abs(p.z - bee.z));
    if (w) for (const q of this.near) q.root.visible = away(q.root.position) < (wide ? Math.min(q.far, q.far > 130 ? q.far : 60) : q.far);
    this.look(bee, dt, time);
    if (w) this.drawWorld(w, dt, time);
    else if (this.rig.outside) { this.shadows.setMatrixAt(0, this.m.makeScale(0.6, 1, 0.6).setPosition(bee.x, 0.05, bee.z)); this.shadows.count = 1; this.shadows.instanceMatrix.needsUpdate = true; } else this.shadows.count = 0;
    this.extras?.frame({ world: w, hive: this.hive, bee: this.own.root.visible ? this.own : null, across: this.zoom.view === 'side', crowned: this.hive?.crowned ?? this.crowned }, time);
    // The light of the bee, the grass that bends, and the pieces that are near go with the bee, not with the camera.
    this.scenery!.update(time, this.rig.outside ? this.head : this.camera.position, this.zoom.view === 'behind' ? 5 : 0);
    this.effects.update(dt);
    // A new size empties the picture, so it must come before the drawing.
    this.adapt(dt);
    this.renderer.render(this.scene, this.camera);
  }
  private drawWorld(w: World, dt: number, time: number): void {
    const p = this.pose;
    p.time = time; p.flash = 0; p.attack = undefined;
    let shade = 0;
    const shadow = (x: number, z: number, y: number, r: number) => { if (shade < 48) this.shadows.setMatrixAt(shade++, this.m.makeScale(r, 1, r).setPosition(x, y + 0.04, z)); };
    for (const f of w.foes) {
      let k = this.foes.get(f.id);
      if (!k) { const model = this.ready.get(f.kind) ?? makeFoe(f.kind, w.theme); k = { model, x: f.x, z: f.z, speed: 0, lines: outlines(model.root) }; this.ready.delete(f.kind); this.scene.add(k.model.root); this.foes.set(f.id, k); }
      const away = w.def.wild ? Math.hypot(f.x - w.bee.x, f.z - w.bee.z) : Math.abs(f.z - w.bee.z), far = away > 75;
      k.model.root.visible = !far;
      if (far) continue;
      for (const l of k.lines) l.visible = away < 40;
      p.state = f.state; p.t = f.t; p.siren = f.siren;
      this.walk(k, f, dt);
      k.model.pose(p);
      if (f.state !== 'down') shadow(f.x, f.z, w.ground(f.x, f.z), f.kind === 'baby' ? 0.5 : 1.1);
    }
    for (const [id, k] of this.foes) if (!w.foes.some((f) => f.id === id)) { this.scene.remove(k.model.root); k.model.dispose(); this.foes.delete(id); }
    if (w.def.wild) this.drawAnimals(w, time, shadow);
    const o = w.boss;
    if (this.boss) this.boss.model.root.visible = !!o;
    if (o) {
      p.state = o.state; p.t = o.t; p.attack = o.attack; p.siren = o.kind === 'siren';
      // It flashes white right after the hit and then blinks as long as it cannot be hurt.
      p.flash = o.safe > T.boss.safe - 0.15 ? 1 : o.safe > 0 && Math.sin(time * 26) > 0.2 ? 0.6 : 0;
      this.walk(this.boss!, o, dt);
      this.boss!.model.pose(p);
      if (o.state !== 'down') shadow(o.x, o.z, w.arena.mid.y, 2.2);
    }
    if (this.rig.outside) { const b = w.bee, y = floorUnder(w, b.x, b.y, b.z); shadow(b.x, b.z, y, Math.max(0.3, 0.62 - (b.y - y) * 0.03)); }
    for (const k of w.boxes) if (!k.held) shadow(k.x, k.z, w.ground(k.x, k.z), 0.6);
    this.shadows.count = shade;
    this.shadows.instanceMatrix.needsUpdate = true;
    for (const s of w.shots) {
      let k = this.shots.get(s.id);
      if (!k) { k = this.spare.get(s.kind)?.pop() ?? makeShot(s.kind); k.root.userData.kind = s.kind; this.scene.add(k.root); this.shots.set(s.id, k); }
      k.root.position.set(s.x, s.y, s.z);
      if (s.kind === 'sting') k.root.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz);
      k.set({ r: s.r, time });
    }
    for (const [id, k] of this.shots) if (!w.shots.some((s) => s.id === id)) { this.scene.remove(k.root); this.shots.delete(id); const kind = k.root.userData.kind as string; this.spare.set(kind, [...(this.spare.get(kind) ?? []), k]); }
  }
  private drawAnimals(w: World, time: number, shadow: (x: number, z: number, y: number, r: number) => void): void {
    let best: World['animals'][number] | null = null, far = 16;
    for (const a of w.animals) {
      const p = this.animals.get(a)!, d = Math.hypot(a.x - w.bee.x, a.z - w.bee.z);
      p.root.visible = d < 70;
      if (d >= 70) continue;
      p.root.position.set(a.x, a.y, a.z); p.root.rotation.y = a.yaw; p.set(a, time);
      shadow(a.x, a.z, w.ground(a.x, a.z), 0.55);
      if (d < far && !a.friend && a.love > 0) { best = a; far = d; }
    }
    this.love.root.visible = false;
    if (best) { this.love.set(best.love, time); this.love.root.position.set(best.x, best.y + this.animals.get(best)!.top + 0.5 + Math.sin(time * 3) * 0.08, best.z); }
  }
  private wide = 0;
  /** The own bee wears the crown after the last level. */
  crowned = false;
  private look(b: Bee, dt: number, time: number): void {
    const speed = Math.hypot(b.vx, b.vz), cam = this.camera, armed = !!this.target || this.world?.phase === 'fight', crowned = this.hive?.crowned ?? this.crowned;
    this.shake = Math.max(0, this.shake - dt * 1.6); this.roll *= Math.max(0, 1 - dt * 5);
    const s = this.shake * this.shake * 0.35, bob = b.grounded ? Math.sin(time * 11) * 0.045 * Math.min(1, speed / 6) : Math.sin(time * 2.4) * 0.05;
    this.rig.focus = this.world?.phase === 'fight' && this.world.boss ? this.world.boss : this.world ? this.side.watched : null;
    const o = this.rig.update(dt, b, this.room!, this.zoom, !this.world, this.peek.x, this.peek.y), outside = this.rig.outside;
    this.peek.x = this.peek.y = 0; this.head.set(b.x, b.y + T.eye, b.z);
    setSeeThrough(outside); this.body.root.visible = !outside; this.own.root.visible = outside && o.out > 0.4;
    if (outside) {
      this.own.wear(this.extras?.hat ?? 0);
      this.own.update(b, dt, time, { armed, making: !!this.world?.ghost, crowned, happy: this.world?.phase === 'over', soft: this.zoom.view === 'side' });
      cam.position.set(o.x + (Math.random() - 0.5) * s, o.y + (Math.random() - 0.5) * s, o.z + (Math.random() - 0.5) * s);
      cam.rotation.set(o.pitch, o.yaw, this.roll * 0.5);
      this.wide += ((b.fast > 0 ? 8 : 0) - this.wide) * Math.min(1, dt * 5);
      if (Math.abs(cam.fov - o.fov - this.wide) > 0.01) { cam.fov = o.fov + this.wide; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld(); this.spot.set(b.x, b.y + 0.6, b.z); aimSeeThrough(0, this.spot, cam, 1.25);
      setClose(this.zoom.view === 'side' && this.world ? Math.max(1.25, this.spot.distanceTo(cam.position) * 0.62) : 1.25);
      // From the side a flower or a tree can stand in front of the target too, or in front of the place for a new shape.
      const t = this.zoom.view === 'side' ? this.target : null, g = this.world?.ghost;
      if (g) this.spot.set(g.x, g.y + (g.kind === 'step' ? 0 : 1), g.z); else if (t) this.spot.set(t.at.x, t.at.y, t.at.z);
      aimSeeThrough(1, this.spot, cam, g ? 2 : t ? Math.min(1.6, t.r + 0.4) : 0);
      return;
    }
    cam.position.set(b.x + (Math.random() - 0.5) * s, b.y + T.eye + bob + (Math.random() - 0.5) * s, b.z + (Math.random() - 0.5) * s);
    const side = b.vx * Math.cos(b.yaw) - b.vz * Math.sin(b.yaw);
    cam.rotation.set(b.pitch, b.yaw, this.roll - side * 0.006);
    const fov = FOV + (b.fast > 0 ? 14 : 0);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix(); }
    this.body.pose({ time, speed, flying: b.flying, stung: b.stung, holding: !!b.held, armed, crowned: this.hive?.crowned ?? false });
  }
  /** If the iPad cannot hold 50 pictures a second, the game draws fewer points. */
  private adapt(dt: number): void {
    this.lag += (dt * 1000 - this.lag) * 0.03;
    if (++this.frames < 90) return;
    if (this.lag > 21 && this.ratio > 0.75) { this.ratio = Math.max(0.75, this.ratio * 0.85); this.renderer.setPixelRatio(this.ratio); this.resize(); this.frames = 0; }
  }
}
