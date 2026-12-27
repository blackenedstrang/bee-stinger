/** The home of the bees: a round room of wax with a door to each world, pots for the honey, and a throne. */
import * as THREE from 'three';
import type { Theme } from '../../sim/types';
import type { MakeHive } from '../contract';
import { makeAir, makeRays } from './air';
import { Mesher, at, blob, chunky, clamp, cyl, flat, freeAll, hex, lathe, lerp, linear, makeClock, mix, mul, noise, paint, painted, put, seeded, shaded, step, type Col, type Part } from './kit';
import { grain } from './land';
import { COLS, ROWS, pictures, place, signs } from './pictures';
import * as P from './plants';

const WAX = hex(0xf4b84c), WAX2 = hex(0xb4661a), HONEY = hex(0xffac18), DARK = hex(0x8a4a14), TURN = Math.PI * 2;
/** The two colors of the frame of each door. */
const FRAME: Record<Theme, [number, number]> = { meadow: [0x7ed04a, 0xfff07a], crystal: [0x8a5af0, 0x7afff0], night: [0x3a5cc0, 0xbfe0ff], lava: [0xe04a1c, 0xffc83a], autumn: [0xe07a24, 0xffd05a], mushroom: [0xe85aa8, 0xc0ff70], snow: [0x8cc4f4, 0xffffff], jungle: [0x3a9a44, 0xffc04a], moon: [0x7a88b8, 0xffe070], hive: [0xf0a020, 0xfff0a0] };
/** A door: the height of its middle, and the radius of the picture and of the frame. */
const MID = 2.75, INNER = 2.3, OUTER = 2.95;
const WHITE: Col = [1, 1, 1];

/** A ring with six sides around a door, that looks toward -z. */
function hexRing(m: Mesher, inner: number, outer: number, y: number, z0: number, z1: number, c: Col, c2: Col, glow = 0): void {
  const p = (k: number, r: number): [number, number] => [Math.sin((k * Math.PI) / 3) * r, y + Math.cos((k * Math.PI) / 3) * r], mid = (inner + outer) / 2;
  for (let k = 0; k < 6; k++) {
    const nx = Math.sin(((k + 0.5) * Math.PI) / 3), ny = Math.cos(((k + 0.5) * Math.PI) / 3);
    const quad = (a: number, za: number, b: number, zb: number, n: readonly [number, number, number], u: Col, v: Col): void => {
      const [x0, y0] = p(k, a), [x1, y1] = p(k + 1, a), [x2, y2] = p(k, b), [x3, y3] = p(k + 1, b);
      const i = m.vertex(x0, y0, za, ...n, u, glow), j = m.vertex(x1, y1, za, ...n, u, glow), q = m.vertex(x2, y2, zb, ...n, v, glow), w = m.vertex(x3, y3, zb, ...n, v, glow);
      m.tri(i, j, q); m.tri(j, w, q);
    };
    quad(outer, z1, outer, z0, [nx, ny, 0], c2, c);
    quad(outer, z0, mid, z0 - 0.16, [nx * 0.5, ny * 0.5, -0.85], c, mul(c, 1.15));
    quad(mid, z0 - 0.16, inner, z0, [-nx * 0.5, -ny * 0.5, -0.85], mul(c, 1.1), c);
    quad(inner, z0, inner, z1, [-nx, -ny, 0], c2, mul(c2, 0.6));
  }
}
function star(r: number, c: Col): Part {
  const s = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = (k / 10) * TURN, q = k % 2 ? r * 0.46 : r; s.lineTo(Math.sin(a) * q, Math.cos(a) * q); }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 1 }).translate(0, 0, -0.06); g.deleteAttribute('uv');
  return paint(g, (_x, y) => mix(mul(c, 0.8), hex(0xfff6b0), (y / r) * 0.5 + 0.5), 0.35);
}
/** A round seal of red wax with a lock on it. */
function seal(): Part {
  const m = new Mesher(), g = new THREE.CylinderGeometry(1.2, 1.28, 0.3, 26, 1).rotateX(Math.PI / 2), p = g.getAttribute('position'); g.deleteAttribute('uv');
  for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), a = Math.atan2(y, x), f = 1 + 0.08 * Math.sin(a * 5 + 1) + 0.05 * Math.sin(a * 9); p.setXY(k, x * f, y * f); }
  g.computeVertexNormals();
  m.add(paint(g, (x, y) => mix(hex(0xa81c2a), hex(0xf0485a), (y - x * 0.3) * 0.35 + 0.5)), at(0, 0, 0));
  m.add(paint(new THREE.TorusGeometry(0.93, 0.07, 6, 26), hex(0xff7a84)), at(0, 0, -0.16));
  m.add(paint(chunky(0.92, 0.72, 0.26, 0.08), (_x, y) => mix(hex(0xe89a1c), hex(0xffe27a), y + 0.5)), at(0, -0.2, -0.24));
  m.add(paint(new THREE.TorusGeometry(0.29, 0.085, 8, 16, Math.PI), hex(0xf4f4fa)), at(0, 0.16, -0.24));
  m.add(paint(blob(0.12, 1), hex(0x5a2a08)), at(0, -0.14, -0.38)); m.add(paint(chunky(0.09, 0.26, 0.06, 0.02), hex(0x5a2a08)), at(0, -0.3, -0.38));
  return m.part();
}
/** Small things from its world stand at the feet of each door. */
function feet(m: Mesher, soft: Mesher, t: Theme, base: THREE.Matrix4): void {
  const q = new THREE.Matrix4(), two = (p: Part, into: Mesher, s = 1, x = 2.7): void => { for (const k of [-1, 1]) into.add(p, q.multiplyMatrices(base, at(k * x, 0, -0.5, k * 1.1 + 2, k > 0 ? s : s * 0.8)), undefined, k * 0.3); };
  switch (t) {
    case 'meadow': two(P.daisy(1.9, WHITE, hex(0xf8c8dc), hex(0xffc62e), 2, 0.5), soft); two(P.grassTuft(hex(0x3f9430), hex(0xa4e060), 0.9, 8, 0.06, 1), soft, 1, 2.9); break;
    case 'crystal': two(P.crystals(hex(0x5a2ab0), hex(0x8afff4), 0.22, 1.5, 5, 2, 0.7), m); break;
    case 'night': two(P.mushroom({ stem: hex(0xc8e8ff), stem2: hex(0x5a86b8), cap: hex(0x5cc8ff), cap2: hex(0x2f5fd0), gill: hex(0x9af4ff), spot: hex(0xe8ffff), glowCap: 0.5, glowGill: 0.9, glowSpot: 1 }, 0.12, 0.55, 1, 2, 14), m); break;
    case 'lava': two(P.basalt(hex(0x3a3038), hex(0x6a565e), hex(0x8a7478), 5, 1.1, 1, 0.24), m); two(P.crystals(hex(0xd8300c), hex(0xffd84a), 0.1, 0.6, 5, 8, 1), m, 1, 2.2); break;
    case 'autumn': two(P.pumpkin(1), m, 0.55); break;
    case 'mushroom': two(P.mushroom({ stem: hex(0xffe8f0), stem2: hex(0xb87aa8), cap: hex(0xff6ab0), cap2: hex(0xb8287e), gill: hex(0xffb0d8), spot: hex(0xfff2c8), glowCap: 0.3, glowGill: 0.8, glowSpot: 0.8 }, 0.14, 0.6, 1.2, 1, 14), m); break;
    case 'snow': two(P.crystals(hex(0x5aa0e0), hex(0xf0fdff), 0.2, 1.3, 5, 5, 0.3), m); two(paint(blob(0.6, 1, 0.15, 2), hex(0xf4faff)), m, 0.7, 2.3); break;
    case 'jungle': two(P.leafBush(hex(0x1c6a30), hex(0x8ad848), 1.3, 7, 1), soft); break;
    case 'moon': two(P.cheese(1), m, 0.55); break;
    case 'hive': two(P.crystals(hex(0xe04ab0), hex(0xffe27a), 0.16, 1.1, 5, 3, 0.8), m); break;
  }
}
function potPart(): Part {
  const clay = (x: number, y: number, z: number): Col => mix(hex(0xa8501c), hex(0xf09a4a), y / 1.9 + 0.12 * noise(x * 3, y * 6, z * 3)), m = new Mesher();
  m.add(paint(lathe([[0.62, 0], [0.95, 0.35], [1.06, 0.85], [0.95, 1.35], [0.74, 1.62], [0.74, 1.72], [0.88, 1.78], [0.9, 1.92], [0.74, 1.94], [0.66, 1.75], [0.8, 1.35], [0.88, 0.9], [0.001, 0.7]], 20), clay), at(0, 0, 0));
  m.add(paint(lathe([[0.99, 0.62], [1.09, 0.66], [1.1, 0.98], [1.0, 1.04]], 20), hex(0xffe2a0)), at(0, 0, 0));
  return m.part();
}
/** The honey of a full pot, with drops that run over the edge. */
function honeyPart(): Part {
  const m = new Mesher(); m.add(paint(lathe([[0.72, 1.55], [0.7, 1.86], [0.4, 2.0], [0.001, 2.05]], 18), (_x, y) => mix(hex(0xff9a10), hex(0xffe060), y / 1.95), 0.45), at(0, 0, 0));
  for (let k = 0; k < 4; k++) { const a = k * 1.7 + 0.4; m.add(P.drip(0.13, 0.6 + (k % 3) * 0.3, hex(0xffb020), hex(0xffe070), 0.5), at(Math.cos(a) * 0.93, 1.96, Math.sin(a) * 0.93)); }
  return m.part();
}
/** The throne looks toward -z. */
function throne(): Part {
  const t = new Mesher(), gold = hex(0xffc93a), wax = (x: number, y: number, z: number): Col => mul(mix(hex(0xc87a22), hex(0xffd67c), clamp(y / 5) * 0.7 + 0.25), 0.93 + 0.12 * noise(x * 2, y * 2, z * 2));
  t.add(paint(flat(cyl(3.0, 3.3, 0.3, 6)), wax), at(0, 0, 0, 0.5236)); t.add(paint(flat(cyl(2.3, 2.5, 0.3, 6)), (x, y, z) => mul(wax(x, y, z), 1.1)), at(0, 0.3, 0, 0.5236));
  t.add(paint(chunky(2.1, 0.8, 1.7, 0.14), wax), at(0, 0.95, 0.35)); t.add(paint(chunky(1.7, 0.24, 1.3, 0.1), hex(0xe0405a)), at(0, 1.42, 0.25)); t.add(paint(chunky(2.6, 2.4, 0.5, 0.14), wax), at(0, 1.6, 1.4));
  t.add(paint(flat(cyl(1.9, 1.9, 0.45, 6).rotateX(-Math.PI / 2)), (x, y, z) => wax(x, y + 3, z)), at(0, 3.1, 1.5)); t.add(paint(flat(cyl(1.45, 1.45, 0.14, 6).rotateX(-Math.PI / 2)), (_x, y) => mix(hex(0x8a1c3c), hex(0xe84a62), y / 2.8 + 0.5)), at(0, 3.1, 1.08));
  for (const s of [-1, 1]) {
    t.add(paint(chunky(0.42, 1.2, 1.7, 0.12), wax), at(s * 1.2, 1.3, 0.3)); t.add(paint(blob(0.34, 2), gold, 0.15), at(s * 1.2, 2.0, -0.5)); t.add(P.drip(0.2, 1.3, hex(0xffb020), hex(0xffe070), 0.5), at(s * 1.3, 4.0, 1.2));
    t.add(paint(lathe([[0.55, 0], [0.34, 0.5], [0.3, 4.6], [0.5, 5], [0.001, 5.1]], 10), wax), at(s * 2.35, 0, 1.4)); t.add(paint(blob(0.42, 2), hex(0xffd84a), 0.8), at(s * 2.35, 5.35, 1.4));
  }
  t.add(paint(lathe([[0.95, 0], [1.05, 0.28], [0.9, 0.34]], 20), gold, 0.2), at(0, 4.85, 1.5));
  for (let k = 0; k < 7; k++) { const a = (k / 7) * TURN; t.add(paint(new THREE.ConeGeometry(0.24, 0.8, 5), gold, 0.2), at(Math.cos(a) * 0.98, 5.5, 1.5 + Math.sin(a) * 0.98)); t.add(paint(blob(0.12, 1), hex(k % 2 ? 0x5ad8ff : 0xff5a8a), 0.5), at(Math.cos(a) * 1.05, 5.02, 1.5 + Math.sin(a) * 1.05)); }
  return t.part();
}

export const makeHive: MakeHive = (hive) => {
  const R = hive.radius, high = hive.height, root = new THREE.Group(), clock = makeClock(0xffe0a0, 1), solid = painted(clock, { rim: 0.8 }), soft = painted(clock, { soft: true, wrap: 0.42 }), rnd = seeded(77);
  root.name = 'hive';
  const doors = hive.doors.map((d) => ({ d, a: Math.atan2(-d.x, -d.z) })), spot = (a: number, r: number): [number, number] => [-Math.sin(a) * r, -Math.cos(a) * r];
  const apart = (a: number, b: number): number => { const d = a - b; return Math.abs(d - TURN * Math.round(d / TURN)); };
  // The throne stands in the middle of the widest gap between two doors, and the pots stand in the other gaps.
  const sorted = doors.map((q) => q.a).sort((a, b) => a - b), gaps = sorted.map((a, k) => { const b = k + 1 < sorted.length ? sorted[k + 1]! : sorted[0]! + TURN; return { mid: (a + b) / 2, size: b - a }; }).sort((a, b) => b.size - a.size), back = gaps[0]?.mid ?? 0;

  /* The walls and the dome: rings of cells that become smaller toward the top. */
  const n = 62, size = (R * TURN) / n / Math.sqrt(3), wall = high * 0.52, open = 3.4, parts = Array.from({ length: 4 }, () => new Mesher());
  const empty = [P.cell(size, 0.75, WAX, WAX2), P.cell(size, 0.75, hex(0xe8a23c), DARK)], full = [P.cell(size, 0.75, WAX, WAX2, HONEY, 0.5), P.cell(size, 0.75, hex(0xffcc68), WAX2, hex(0xffcc3a), 0.65)];
  for (let row = 0, y = 0.55, r = R, tilt = 0; row < 40 && r > open; row++) {
    const s = r / R;
    for (let k = 0; k < n; k++) {
      const a = ((k + (row % 2) * 0.5) / n) * TURN; if (doors.some((q) => apart(q.a, a) * R < 2.5 && y < 5.4)) continue;
      const [x, z] = spot(a, r + 0.25), f = noise(Math.cos(a) * 3 + 5, Math.sin(a) * 3, y * 0.35), h = rnd(), part = f > 0.12 - (row < 3 ? 0.15 : 0) ? full[h < 0.55 ? 0 : 1]! : empty[h < 0.65 ? 0 : 1]!;
      parts[Math.floor((a / TURN) * 4) % 4]!.add(part, at(x, y, z, a, s, s, tilt), mul(mix(hex(0xffc9a0), WHITE, step(0, 4, y)), (0.84 + rnd() * 0.16) * lerp(0.66, 1, step(0.2, 3.5, y)) * lerp(1, 0.8, step(6, 11, y))));
    }
    const go = size * 1.5 * s;
    if (y < wall) y += go; else { tilt = Math.min(1.45, tilt + 0.105); y = Math.min(high + 0.2, y + go * Math.cos(tilt)); r -= go * Math.sin(tilt); }
  }
  for (const b of parts) root.add(new THREE.Mesh(b.build(), solid));

  /* The floor. */
  {
    const m = new Mesher(), uv: number[] = [], rings = 14, seg = 64;
    for (let i = 0; i <= rings; i++) for (let k = 0; k <= seg; k++) {
      const r = (i / rings) * (R + 0.6), a = (k / seg) * TURN, x = Math.cos(a) * r, z = Math.sin(a) * r, t = r / R;
      let c = mix(mix(hex(0xf8c868), hex(0xb8701e), step(0.05, 0.7, t)), hex(0x6a3410), step(0.72, 1.0, t) * 0.85); c = mul(c, 0.94 + 0.1 * noise(x * 0.5, z * 0.5));
      for (const { d } of doors) { const q = Math.hypot(x - d.x * 0.9, z - d.z * 0.9); if (q < 3.4) c = mix(c, hex(FRAME[d.theme][1]), (1 - q / 3.4) * (d.open ? 0.7 : 0.1)); }
      m.vertex(x, 0, z, 0, 1, 0, c); uv.push(x / 5.2, z / 5.2);
      if (i && k) { const o = (i - 1) * (seg + 1) + k - 1; m.tri(o, o + 1, o + seg + 1); m.tri(o + 1, o + seg + 2, o + seg + 1); }
    }
    const g = m.build(); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); root.add(new THREE.Mesh(g, painted(clock, { map: grain('wax'), rim: 0.25 })));
  }

  /* The frames, the plants at the doors, the pots, and the throne are one mesh. The pictures are another one, and so are the numbers. */
  const m = new Mesher(), leafs = new Mesher(), base = new THREE.Matrix4(), v = new THREE.Vector3(), turn = (x: number, z: number, yaw: number): THREE.Matrix4 => base.makeRotationY(yaw).setPosition(x, 0, z);
  const pic = { p: [] as number[], n: [] as number[], uv: [] as number[], cell: [] as number[], c: [] as number[], state: [] as number[], i: [] as number[] }, sig = { p: [] as number[], uv: [] as number[], i: [] as number[] };
  for (const { d } of doors) {
    turn(d.x, d.z, d.yaw); const [c0, c1] = FRAME[d.theme], ring = new Mesher(), top = MID + OUTER + 0.55;
    hexRing(ring, INNER + 0.14, OUTER, MID, -0.35, 0.9, WAX, WAX2); hexRing(ring, INNER, INNER + 0.2, MID, -0.3, 0.6, hex(c0), mul(hex(c0), 0.7), 0.25);
    for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; ring.add(paint(flat(blob(0.24, 0)), hex(c1), 0.55), at(Math.sin(a) * OUTER * 0.94, MID + Math.cos(a) * OUTER * 0.94, -0.45, k)); }
    // A step of wax before the door, a plate for the number, and drops of honey on the frame.
    ring.add(paint(flat(cyl(2.4, 2.7, 0.16, 6)), (_x, y) => mix(WAX2, hex(0xffd47a), y / 0.16)), at(0, 0, -0.4, 0.5236));
    ring.add(paint(flat(cyl(3.6, 3.6, 0.2, 6).rotateX(-Math.PI / 2)), (x, y) => mix(hex(0x7a3c10), hex(0xd88c30), clamp(y / 7 + 0.55) - 0.12 * Math.abs(x) / 3)), at(0, MID, 0.75));
    ring.add(paint(flat(cyl(1.12, 1.12, 0.3, 6).rotateX(-Math.PI / 2)), hex(0xe09a34)), at(0, top, 0.1));
    for (const s of [-1, 0.4, 1.5]) ring.add(P.drip(0.12, 0.5 + Math.abs(s) * 0.3, hex(0xffb020), hex(0xffdc60), 0.4), at(s * 0.95, MID + OUTER * (0.98 - Math.abs(s) * 0.27), -0.38));
    m.add(ring.part(), base); feet(m, leafs, d.theme, base);
    const first = pic.p.length / 3, [cx, cy] = place(d.theme), col = linear(c1), nx = -Math.sin(d.yaw), nz = -Math.cos(d.yaw);
    for (let k = 0; k <= 6; k++) {
      const a = (k * Math.PI) / 3, r = k === 6 ? 0 : INNER + 0.12, x = Math.sin(a) * r, y = Math.cos(a) * r; v.set(x, MID + y, 0.05).applyMatrix4(base);
      pic.p.push(v.x, v.y, v.z); pic.n.push(nx, 0, nz); pic.uv.push(-x / (INNER * 2), y / (INNER * 2)); pic.cell.push(cx, cy); pic.c.push(col.r, col.g, col.b); pic.state.push(1, d.n === 0 ? 1 : 0);
    }
    for (let k = 0; k < 6; k++) pic.i.push(first + 6, first + k, first + ((k + 1) % 6));
    const s0 = sig.p.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { v.set(-x * 0.95, top + y * 0.95, -0.23).applyMatrix4(base); sig.p.push(v.x, v.y, v.z); sig.uv.push(((d.n % 4) + 0.5 + x * 0.5) / 4, (Math.floor(d.n / 4) + 0.5 - y * 0.5) / 3); }
    sig.i.push(s0, s0 + 1, s0 + 2, s0, s0 + 2, s0 + 3);
  }
  const pots = gaps.slice(1).map((g) => (((g.mid - back) % TURN) + TURN) % TURN).sort((a, b) => a - b).map((a) => a + back).slice(0, 10), pot = potPart(), potAt = pots.map((a) => { const [x, z] = spot(a, R - 1.5); return put(x, 0.35, z, a); });
  pots.forEach((a, k) => { const [x, z] = spot(a, R - 1.5); m.add(paint(flat(cyl(1.15, 1.3, 0.35, 6)), (_x, y) => mix(WAX2, WAX, y / 0.35)), at(x, 0, z, a)); m.add(pot, potAt[k]!); });
  { const [x, z] = spot(back, R - 3.4); m.add(throne(), turn(x, z, back + Math.PI)); }
  for (let k = 0; k < 26; k++) { const r = 5 + rnd() * 9.5, [x, z] = spot(rnd() * TURN, r); m.add(P.drip(0.16 + rnd() * 0.14, 1 + rnd() * 1.8, hex(0xffa818), hex(0xffe070), 0.5), at(x, high + 0.15 - Math.max(0, r - 6) * 0.3, z)); }
  // Lanterns of honey hang on threads.
  for (let k = 0; k < 7; k++) { const [x, z] = spot((k / 7) * TURN + 0.4, 9.6), y = 6.6 + (k % 3) * 0.7; m.add(paint(cyl(0.025, 0.025, 7, 4), DARK), at(x, y + 0.5, z)); m.add(paint(flat(blob(0.42, 1).scale(0.85, 1.15, 0.85)), (_x, h) => mix(hex(0xe87a10), hex(0xffe27a), h + 0.5), 0.45), at(x, y, z)); m.add(paint(flat(cyl(0.2, 0.34, 0.16, 6)), WAX2), at(x, y + 0.42, z)); }
  root.add(new THREE.Mesh(m.build(), solid), new THREE.Mesh(leafs.build(), soft));

  /* The living pictures in the doors. The far part moves less than the near part when the bee flies past. */
  const g = new THREE.BufferGeometry(), state = new THREE.Float32BufferAttribute(pic.state, 2);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pic.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pic.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pic.uv, 2)); g.setAttribute('aCell', new THREE.Float32BufferAttribute(pic.cell, 2)); g.setAttribute('aColor', new THREE.Float32BufferAttribute(pic.c, 3)); g.setAttribute('aState', state); g.setIndex(pic.i);
  root.add(new THREE.Mesh(g, shaded(clock, { map: { value: pictures() } }, `
    attribute vec2 aCell, aState; attribute vec3 aColor; varying vec2 vP, vCell, vTilt, vState; varying vec3 vC;
    void main() { vP = uv; vCell = aCell; vState = aState; vC = aColor; vec3 w = cameraPosition - position, right = normalize( cross( vec3( 0.0, 1.0, 0.0 ), normal ) ); vTilt = vec2( dot( w, right ), w.y - ${MID} ) / max( 1.5, dot( w, normal ) ); vec4 mv = viewMatrix * vec4( position, 1.0 ); vFog = -mv.z; gl_Position = projectionMatrix * mv; }`, `
    uniform sampler2D map; varying vec2 vP, vCell, vTilt, vState; varying vec3 vC;
    vec4 look( vec2 p, float row ) { p = clamp( p + 0.5, 0.004, 0.996 ); return texture2D( map, ( vCell + vec2( p.x, 1.0 - p.y + row ) ) / vec2( ${COLS}.0, ${ROWS}.0 ) ); }
    void main() {
      float r = length( vP ), a = atan( vP.y, vP.x ), swirl = smoothstep( 0.24, 0.52, r ); vec2 tilt = clamp( vTilt, -1.2, 1.2 );
      vec2 p = vP + 0.02 * swirl * vec2( sin( a * 5.0 + uTime * 2.0 ), cos( a * 4.0 - uTime * 1.7 ) );
      vec3 c = look( p * 0.8 - tilt * 0.085, 0.0 ).rgb; vec4 f = look( p * 0.88 - tilt * 0.025, 3.0 ); c = mix( c, f.rgb, f.a );
      if ( vState.y > 0.5 ) { float s = a / 6.2832 + r * 1.6 - uTime * 0.13; vec3 bow = 0.55 + 0.45 * cos( 6.2832 * ( s + vec3( 0.0, 0.33, 0.67 ) ) ); float arm = 0.65 + 0.35 * sin( a * 5.0 + r * 26.0 - uTime * 2.4 ); c = bow * arm + vec3( 1.0, 0.95, 0.8 ) * smoothstep( 0.2, 0.0, r ); }
      float ring = smoothstep( 0.34, 0.5, r + 0.018 * sin( a * 7.0 - uTime * 2.6 ) + 0.014 * sin( a * 11.0 + uTime * 1.9 ) ); c = mix( c, vC * 1.25, ring * 0.8 );
      float grey = dot( c, vec3( 0.3, 0.6, 0.1 ) ); c = mix( vec3( grey ) * vec3( 0.42, 0.3, 0.22 ), c, vState.x );
      gl_FragColor = vec4( c, 1.0 ); OUT;
    }`, { transparent: false, depthWrite: true })));
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sig.p, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(sig.uv, 2)); sg.setIndex(sig.i);
  const sign = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: signs(), transparent: true, depthWrite: false })); sign.renderOrder = 3; root.add(sign);

  /* Things that change: the honey in the pots, the stars, and the seals. A value of -1 means that it was never drawn. */
  const many = (part: Part, count: number): THREE.InstancedMesh => { const i = new THREE.InstancedMesh(new Mesher().add(part, at(0, 0, 0)).build(), solid, Math.max(1, count)); i.frustumCulled = false; root.add(i); return i; };
  const honey = many(honeyPart(), pots.length), stars = many(star(0.62, hex(0xffc21c)), doors.length), seals = many(seal(), doors.length);
  const level = new Float32Array(pots.length).fill(-1), shown = new Float32Array(doors.length).fill(-1), lock = new Float32Array(doors.length).fill(-1), one = new THREE.Matrix4(), scale = new THREE.Matrix4();
  const starAt = doors.map(({ d }) => turn(d.x, d.z, d.yaw).clone().multiply(put(-1.15, MID + OUTER + 1.15, -0.35, 0, 1, 1, 0, 0.25))), sealAt = doors.map(({ d }) => turn(d.x, d.z, d.yaw).clone().multiply(put(0, MID, -0.35, 0, 1.12)));
  const near = (now: number, to: number, by: number): number => (now < 0 ? to : now + clamp(to - now, -by, by)), pop = (t: number, k: number): number => Math.max(0.0001, t * (1 + Math.sin(t * Math.PI) * k));
  const refresh = (dt: number): void => {
    for (let k = 0; k < pots.length; k++) { const now = near(level[k]!, k < hive.finished ? 1 : 0, dt * 0.6); if (now === level[k]) continue; level[k] = now; const w = now < 0.001 ? 0.0001 : 0.86 + 0.14 * now; honey.setMatrixAt(k, one.multiplyMatrices(potAt[k]!, scale.makeScale(w, now < 0.001 ? 0.0001 : lerp(0.45, 1, now), w))); honey.instanceMatrix.needsUpdate = true; }
    for (let k = 0; k < doors.length; k++) {
      const d = hive.doors[k]!, s = near(shown[k]!, d.done ? 1 : 0, dt * 2), l = near(lock[k]!, d.open ? 0 : 1, dt * 1.5);
      if (s !== shown[k]) { shown[k] = s; const w = pop(s, 0.5); stars.setMatrixAt(k, one.multiplyMatrices(starAt[k]!, scale.makeScale(w, w, w))); stars.instanceMatrix.needsUpdate = true; }
      if (l !== lock[k]) { lock[k] = l; const w = pop(l, 0.4); seals.setMatrixAt(k, one.multiplyMatrices(sealAt[k]!, scale.makeScale(w, w, w))); seals.instanceMatrix.needsUpdate = true; for (let j = 0; j < 7; j++) state.setX(k * 7 + j, 1 - l * 0.85); state.needsUpdate = true; }
    }
  };
  refresh(0);

  /* Light: a warm ray from the hole in the roof. */
  const hole = new THREE.Mesh(new THREE.CircleGeometry(open + 0.9, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false })); hole.position.y = high + 0.5; root.add(hole);
  const rays = [{ x: 0, y: -0.5, z: 0, h: high + 1.5, w: 3.6 }]; for (let k = 0; k < 7; k++) rays.push({ x: Math.sin(k * 0.9) * 2.4, y: -0.5, z: Math.cos(k * 0.9) * 2.4, h: high + 1.5, w: 0.5 + (k % 3) * 0.4 });
  root.add(makeRays(rays, [0.08, -0.05], 0xffe9a8, 0.22, clock), makeAir({ kind: 'glow', count: 150, size: 0.05, colors: [0xfff0b0, 0xffd860, 0xffffff], speed: [0.05, 0.1, 0.04], swirl: 0.7, blink: 0.6, box: [34, 13, 34] }, clock, 6));
  root.add(new THREE.HemisphereLight(0xffe8c8, 0xc06a28, 1.35)); const sun = new THREE.DirectionalLight(0xfff0d0, 1.25); sun.position.set(0.25, 1, -0.2); root.add(sun);
  const lamp = new THREE.PointLight(0xffc878, 46, 40, 1.4); lamp.position.set(0, 7, 0); const [bx, bz] = spot(back, R - 6), warm = new THREE.PointLight(0xffb040, 26, 16, 1.5); warm.position.set(bx, 5, bz); root.add(lamp, warm);

  root.updateMatrixWorld(true); root.traverse((o) => { o.matrixAutoUpdate = false; });
  let last = 0;
  return {
    root, fog: { color: new THREE.Color(0xd88a38), near: 26, far: 130 },
    update(time, eye) { const dt = clamp(time - last, 0, 0.1); last = time; clock.uTime.value = time; clock.uEye.value.copy(eye); refresh(dt); },
    dispose() { freeAll(root); root.removeFromParent(); },
  };
};
