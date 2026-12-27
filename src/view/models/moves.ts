/**
 * How bears and bear-bats move. Each state writes the turns of the bones for this moment. Turns around x: a hanging limb goes
 * forward with +, the upper body leans forward with -, the head looks up with +, the mouth opens with -.
 */
import type { Pose } from '../contract';
import { B } from './bones';
import { Rig, clamp, ease, mix, spring } from './rig';

const TAU = Math.PI * 2, { sin, cos, abs, max, min, floor, exp } = Math;

export interface Body { bat: boolean; boss: boolean; king: boolean; siren: boolean; hop: number }

export class Mover {
  private step = 0; private flap = 0; private roll = 0; private last = -1; private lastT = 0; private state = ''; private attack: string | undefined; private siren = false; private flop = false;
  private lag = 0; private lagV = 0; private lagX = 0; private lagXV = 0; private air = false; private landed = -1; private groundY = 0; private planted = false; private hover = 0;
  private readonly seed: number;

  constructor(private readonly r: Rig, private readonly b: Body, id: number) { this.seed = id * 1.37; }

  pose(p: Pose): void {
    const { r, b } = this, dt = this.last < 0 ? 0 : clamp(p.time - this.last, 0, 0.1), first = this.last < 0;
    this.last = p.time;
    // The siren boss has its lamp on the head. A slam ends flat on the belly, in the first moment of `tired`.
    const siren = !!p.siren && !b.boss && p.state !== 'down' && p.state !== 'sleep' && p.state !== 'stuck', flop = p.state === 'tired' && p.attack === 'slam' && p.t < 0.8;
    const changed = p.state !== this.state || p.attack !== this.attack && (p.state === 'warn' || p.state === 'act') || p.t < this.lastT - 0.05 || siren !== this.siren || flop !== this.flop;
    if (changed && (p.state !== this.state || p.t < this.lastT - 0.05)) { this.landed = -1; this.air = false; if (p.state !== 'act') this.groundY = r.root.position.y; }
    this.state = p.state; this.attack = p.attack; this.lastT = p.t; this.siren = siren; this.flop = flop;
    const speed = p.speed;
    this.step = (this.step + (speed * dt * TAU) / (b.boss ? 3.1 : 1.75)) % (TAU * 64);
    this.flap = (this.flap + dt * TAU * (b.boss ? 1.25 : 2.1) * this.beat(p)) % (TAU * 64);
    this.planted = !b.bat; this.hover = 0;
    r.begin();
    r.show(B.stars, 0); r.show(B.bubble, 0); r.show(B.siren, 0); r.show(B.ammo, 0); r.show(B.goo, 0); r.show(B.tongue, 0.3);
    this.life(p);
    switch (p.state) {
      case 'sleep': this.sleep(p); break;
      case 'walk': case 'wait': if (b.bat) this.fly(p, 1); else this.walk(p); break;
      case 'crouch': this.crouch(clamp(p.t / 0.7), p); break;
      case 'hop': this.hop(p); break;
      case 'rest': if (b.bat) { this.fly(p, 0.6); this.pant(p, 1); } else this.rest(p); break;
      case 'screech': this.screech(p); break;
      case 'stuck': this.stuck(p); break;
      case 'intro': this.intro(p); break;
      case 'warn': this.warn(p); break;
      case 'act': this.act(p, dt); break;
      case 'tired': if (flop) this.belly(p, p.t); else this.tired(p); break;
      case 'down': if (b.boss) this.fallBoss(p); else this.fall(p); break;
    }
    if (siren) this.holdSiren(p);
    this.follow(dt);
    r.end(dt, changed && !first, p.state === 'down' || p.state === 'act' || flop ? 0.12 : p.state === 'hop' ? 0.1 : 0.26);
    r.floor(changed && !first && this.planted ? Math.max(dt, 0.016) : dt, this.planted, this.hover);
    r.flash = p.flash;
  }

  /* ---- parts that many states use ---- */

  private beat(p: Pose): number { return p.state === 'warn' ? (p.attack === 'dive' ? 1.9 : 1.4) : p.state === 'stuck' ? 1.8 : p.state === 'rest' || p.state === 'tired' ? 1.25 : p.state === 'sleep' || p.state === 'down' ? 0 : p.state === 'screech' ? 1.6 : 1; }
  /** side: -1 is left, 1 is right. fwd: forward and up. out: away from the body. bend: the elbow. */
  private arm(side: number, fwd: number, out: number, bend: number, twist = 0): void { const k = side > 0 ? 1 : 0, r = this.r; r.r(B.armL + k, fwd, twist * side, out * side); r.r(B.foreL + k, bend, 0, 0); }
  private leg(side: number, fwd: number, knee: number, foot = -fwd + knee, out = 0): void { const k = side > 0 ? 1 : 0, r = this.r; r.r(B.legL + k, fwd, 0, out * side); r.r(B.shinL + k, -knee, 0, 0); r.r(B.footL + k, foot, 0, 0); }
  /** open: 0 is closed, 1 is wide open. angry: above 0 is angry, below 0 is worried. */
  private face(open: number, angry: number, mouth: number, lookX = 0, lookY = 0): void {
    const r = this.r;
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1;
      r.r(B.lidL + k, mix(-1.5, 0.75, clamp(open)), 0, s * angry * 0.55 * clamp(open * 1.4));
      r.r(B.browL + k, 0, 0, s * angry * 0.6); r.p(B.browL + k, -s * max(0, angry) * 0.02, -angry * 0.035 + (open - 0.75) * 0.07, -max(0, angry) * 0.02);
      r.r(B.eyeL + k, lookY, lookX, 0);
    }
    r.r(B.jaw, -mouth, 0, 0);
  }
  private tongue(out: number, wag: number): void { const r = this.r; r.show(B.tongue, mix(0.3, 1.25, out)); r.r(B.tongue, -0.75 * out + wag * 0.2, wag * 0.3, 0); r.p(B.tongue, 0, 0.01 * out, -0.1 * out); }
  private stars(p: Pose, v: number): void { const r = this.r; r.show(B.stars, v); r.r(B.stars, 0.12 * sin(p.time * 3), p.time * 4.5, 0.12 * cos(p.time * 3)); }
  private squash(v: number): void { this.r.s(B.base, -v * 0.5, v, -v * 0.5); }

  /** Always: breath, blink, looks around, ears that twitch. */
  private life(p: Pose): void {
    const { r } = this, t = p.time + this.seed * 3, breath = sin(t * 2.1);
    r.s(B.chest, 0.018 * breath, 0.012 * breath, 0.03 * breath); r.s(B.belly, 0.015 * breath, 0, 0.02 * breath);
    if (p.state !== 'sleep' && p.state !== 'down') {
      const c = (t % 3.4) / 0.17; if (c < 1) { const w = sin(c * Math.PI) * 1.9; r.r(B.lidL, -w); r.r(B.lidR, -w); }
    }
    for (let k = 0; k < 2; k++) { const e = ((t + k * 1.7) % (2.6 + k)) / 0.4; if (e < 1) r.r(k ? B.earR : B.earL, 0, 0, sin(e * Math.PI * 4) * 0.28 * (1 - e)); }
    r.r(B.tail, 0, sin(t * 5) * 0.3, 0);
    r.r(B.hat, 0, 0, sin(t * 1.7) * 0.05);
    r.r(B.lamp, 0, t * (this.b.siren ? 5 : 0), 0);
    r.r(B.clothA, -0.03 - min(0.5, p.speed * 0.07) + sin(t * 2.3) * 0.02, 0, sin(t * 1.3) * 0.015); r.r(B.clothB, -min(0.4, p.speed * 0.06) + sin(t * 2.3 - 0.8) * 0.04, 0, sin(t * 1.3 - 0.7) * 0.02);
    r.r(B.flap, sin(t * 2.7) * 0.05 + min(0.3, p.speed * 0.03), 0, sin(t * 1.9) * 0.08);
  }

  /** Soft parts come a little later than the body: ears, belly, cap, scarf. */
  private follow(dt: number): void {
    const r = this.r, w = r.want, y = w[B.base * 9 + 4]! + w[B.spin * 9 + 4]! + w[B.hips * 9 + 4]!, x = w[B.hips * 9]! + w[B.chest * 9]! + w[B.head * 9]!;
    const n = max(1, Math.ceil(dt / 0.012)), h = dt / n;
    for (let k = 0; k < n; k++) { this.lagV += (170 * (y - this.lag) - 11 * this.lagV) * h; this.lag += this.lagV * h; this.lagXV += (120 * (x - this.lagX) - 10 * this.lagXV) * h; this.lagX += this.lagXV * h; }
    const d = clamp(y - this.lag, -0.25, 0.25), q = clamp(x - this.lagX, -0.6, 0.6);
    r.r(B.earL, -q * 0.5, 0, d * 1.6); r.r(B.earR, -q * 0.5, 0, -d * 1.6);
    r.p(B.belly, 0, -d * 0.35, 0); r.r(B.hat, -q * 0.7, 0, -d * 3); r.r(B.flap, -q * 0.6 + abs(d) * 1.4, 0, 0); r.r(B.clothA, -abs(d) * 0.8); r.r(B.clothB, -d * 1.2);
  }

  /** The wings: beat goes up and down, fold pulls them to the body, back turns them behind the body. */
  private wings(amp: number, fold: number, back: number, lift = 0.1): void {
    const r = this.r, a = this.flap;
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1, d = sin(a), u = d > 0 ? d : d * 0.55, v = sin(a - 0.75), w = sin(a - 1.4);
      r.r(B.wingL1 + k, 0, -s * (back + 0.18 * cos(a) * amp - 0.12), s * (lift + amp * 0.75 * u - fold * 0.35));
      r.r(B.wingL2 + k, 0, -s * (fold * 1.9 + back * 0.5), s * (amp * 0.5 * v - fold * 0.5 - 0.1 * amp));
      r.r(B.wingL3 + k, 0, -s * (fold * 0.7), s * (amp * 0.45 * w - fold * 0.2));
    }
  }

  /* ---- states ---- */

  private stand(p: Pose): void {
    const r = this.r, t = p.time * 1.1 + this.seed, sway = sin(t);
    r.p(B.hips, sway * 0.035, -0.02, 0); r.r(B.hips, 0, 0, sway * 0.035); r.r(B.chest, -0.04, 0, -sway * 0.05); r.r(B.head, 0.02, sin(t * 0.7) * 0.25, sway * 0.03);
    this.leg(-1, 0.05, 0.08, undefined, sway * 0.03); this.leg(1, 0.05, 0.08, undefined, -sway * 0.03);
    this.arm(-1, 0.12 + sway * 0.05, -0.28, 0.35); this.arm(1, 0.12 - sway * 0.05, -0.28, 0.35);
    this.face(0.85, 0.25, 0.02, sin(t * 0.9) * 0.25);
  }

  /** A heavy walk: the weight falls on one foot, the hips roll, the shoulders turn the other way, the arms swing. */
  private walk(p: Pose): void {
    const go = clamp(p.speed / 0.8);
    if (go < 0.05) { this.stand(p); return; }
    const r = this.r, a = this.step, run = clamp((p.speed - 1.5) / 3), A = mix(0.34, 0.62, run) * go, s = sin(a), c = cos(a);
    for (let k = -1; k <= 1; k += 2) {
      const f = -k * s * A, lift = max(0, -k * c) * mix(0.75, 1.15, run) * go;
      this.leg(k, f + lift * 0.45, lift + 0.12, -f * 0.6 + lift * 0.35 + (f > 0.15 ? 0.25 * go : 0));
      this.arm(k, 0.25 + k * s * mix(0.45, 0.75, run) * go, -0.22, 0.65 + max(0, k * s) * 0.4);
    }
    const down = s * s;
    r.p(B.hips, c * 0.065 * go, (0.05 - down * 0.1) * go, 0);
    r.r(B.hips, -0.05 - 0.08 * run, s * 0.14 * go, -c * 0.08 * go);
    r.r(B.chest, -0.1 - 0.16 * run, -s * 0.26 * go, c * 0.11 * go);
    r.r(B.head, 0.14 + 0.16 * run + 0.06 * cos(a * 2 - 0.7) * go, s * 0.13 * go, -c * 0.05 * go);
    r.s(B.base, 0.02 * down * go, -0.03 * down * go, 0.02 * down * go);
    this.face(0.72, 0.7, 0.16 + 0.1 * sin(p.time * 3), 0, 0);
  }

  private fly(p: Pose, power: number): void {
    const r = this.r, a = this.flap, lean = clamp(p.speed / 4) * 0.35;
    this.wings(power, 0, 0);
    r.p(B.base, 0, 0.13 - cos(a - 0.4) * 0.09 * power, 0);
    r.r(B.spin, -lean, 0, sin(p.time * 0.9 + this.seed) * 0.07);
    r.r(B.head, lean * 0.9 + sin(a - 0.8) * 0.06, sin(p.time * 0.8 + this.seed) * 0.12, 0);
    for (let k = -1; k <= 1; k += 2) { this.leg(k, -0.25 - lean + sin(a - 1 + k * 0.4) * 0.12, 0.45 + sin(a - 1.6) * 0.15, 0.2, 0.08); this.arm(k, 0.35 + sin(a - 1 + k) * 0.12, 0.1, 0.9); }
    this.face(0.82, 0.6, 0.12 + 0.1 * max(0, sin(p.time * 2.3 + this.seed)));
  }

  /** Sits on the floor with the legs in front. `low` is how deep the body sinks in. */
  private sit(low = 1): void {
    const r = this.r; this.planted = true;
    if (this.b.bat) { r.p(B.hips, 0, -0.17 * low, 0); this.leg(-1, 1.2 * low, 0.1, 0.1, 0.35); this.leg(1, 1.2 * low, 0.1, 0.1, 0.35); return; }
    r.p(B.hips, 0, -0.37 * low, 0.06 * low);
    this.leg(-1, 1.32 * low, 0.12, 0.12, 0.42 * low); this.leg(1, 1.32 * low, 0.12, 0.12, 0.42 * low);
  }

  private sleep(p: Pose): void {
    const r = this.r, br = sin(p.time * 1.5 + this.seed), in_ = br * 0.5 + 0.5;
    this.sit(); r.r(B.hips, 0.12); r.r(B.chest, -0.26 + 0.05 * br); r.s(B.chest, 0.05 * in_, 0.05 * in_, 0.06 * in_); r.s(B.belly, 0.06 * in_, 0.02 * in_, 0.07 * in_);
    r.r(B.head, -0.36 + 0.07 * br, 0.1, 0.2); this.arm(-1, 0.45, -0.32, 0.75, -0.3); this.arm(1, 0.45, -0.32, 0.75, -0.3);
    this.face(0, -0.25, 0.1 + 0.12 * in_); r.show(B.bubble, 0.25 + 1.05 * in_ * in_); r.r(B.earL, 0, 0, 0.35); r.r(B.earR, 0, 0, -0.35);
    if (this.b.bat) this.wings(0, 1, 0.25, 0.15);
  }

  /** The body goes down and gathers force, then trembles. */
  private crouch(k: number, p: Pose): void {
    const r = this.r, e = spring(k * 1.1), shake = ease(0.45, 0.8, k) * sin(p.time * 52) * 0.012;
    if (this.b.bat) { this.fly(p, 0.7); this.squash(-0.1 * e); this.face(0.6, 1, 0.25); return; }
    r.p(B.hips, shake, -0.2 * e, 0.08 * e); r.r(B.hips, -0.22 * e); r.r(B.chest, -0.34 * e, shake * 2); r.r(B.head, 0.5 * e);
    this.leg(-1, 1.0 * e, 1.5 * e, 0.5 * e, 0.2 * e); this.leg(1, 1.0 * e, 1.5 * e, 0.5 * e, 0.2 * e);
    this.arm(-1, -0.95 * e, 0.12 * e, 0.5); this.arm(1, -0.95 * e, 0.12 * e, 0.5);
    this.squash(-0.1 * e); this.face(0.62, 1, 0.12 + 0.1 * e, 0, 0.1); r.r(B.earL, -0.5 * e); r.r(B.earR, -0.5 * e);
  }

  private hop(p: Pose): void {
    this.planted = false;
    const r = this.r, k = clamp(p.t / this.b.hop), up = 1 - ease(0.35, 0.8, k), land = ease(0.78, 1, k);
    this.squash(0.16 * up - 0.14 * land); r.r(B.spin, mix(0.12, -0.35, ease(0, 0.6, k)));
    for (let s = -1; s <= 1; s += 2) { this.arm(s, mix(2.0, 1.5, k), 0.35 * up, 0.45 + 0.3 * land); this.leg(s, mix(-0.35, 0.95, ease(0.3, 0.75, k)) - 0.3 * land, mix(0.35, 0.9, ease(0.2, 0.6, k)) - 0.2 * land, 0.15, 0.15); }
    r.r(B.head, 0.25); this.face(0.95, 1, 0.62); this.tongue(0.35, sin(p.time * 20));
    if (this.b.bat) this.wings(0.4, 0, -0.2, 0.6);
  }

  private pant(p: Pose, v: number): void {
    const r = this.r, h = sin(p.time * 13), q = h * 0.5 + 0.5;
    r.s(B.chest, 0.05 * q * v, 0.03 * q * v, 0.07 * q * v); r.p(B.chest, 0, 0.018 * h * v, 0); this.face(0.45 + 0.08 * q, -0.75, 0.42 + 0.16 * q); this.tongue(v, h * 0.35); r.r(B.head, 0.05 * h * v);
  }
  /** Out of breath: bent, with the hands on the knees. */
  private rest(p: Pose): void {
    const r = this.r, k = p.t, bump = exp(-k * 5) * cos(k * 16);
    this.squash(-0.2 * bump); r.p(B.hips, 0, -0.12 - 0.12 * bump, 0.1); r.r(B.hips, -0.25); r.r(B.chest, -0.42 - 0.2 * bump); r.r(B.head, 0.35, sin(p.time * 1.4) * 0.15);
    for (let s = -1; s <= 1; s += 2) { this.leg(s, 0.65, 0.75, 0.35, 0.2); this.arm(s, 0.8, -0.3, 0.3); }
    this.pant(p, 1);
  }

  private screech(p: Pose): void {
    const r = this.r, k = clamp(p.t / 0.75), wind = ease(0, 0.4, k) * (1 - ease(0.45, 0.62, k)), out = ease(0.45, 0.66, k), sh = sin(p.time * 70) * 0.03 * out;
    if (this.b.bat) { this.wings(0.25, wind * 0.6, -0.15, 0.25 + 0.4 * out); r.p(B.base, 0, 0.1 + 0.12 * wind, 0); this.leg(-1, 0.6 * out - 0.3, 0.7, 0.3, 0.35); this.leg(1, 0.6 * out - 0.3, 0.7, 0.3, 0.35); }
    else { this.leg(-1, 0.1, 0.15, undefined, 0.15); this.leg(1, 0.1, 0.15, undefined, 0.15); }
    r.r(B.chest, 0.4 * wind - 0.35 * out); r.r(B.head, 0.5 * wind + 0.12 * out, sh, sh); r.p(B.head, 0, 0, -0.1 * out); r.s(B.head, 0.08 * out - 0.05 * wind, 0.1 * out, 0.08 * out);
    for (let s = -1; s <= 1; s += 2) this.arm(s, 0.3 - 0.5 * wind, 0.5 * wind + 1.1 * out, 0.5);
    this.face(mix(0.25, 1, out), 1, 0.1 + 0.95 * out); this.tongue(0.6 * out, sin(p.time * 45)); r.r(B.earL, -0.5 * out); r.r(B.earR, -0.5 * out);
  }

  /** Feet in honey: pulls at one foot, then at the other, looks down, and licks its hand. */
  private stuck(p: Pose): void {
    const r = this.r, t = p.t, c = t % 3.4, side = floor(t / 3.4) % 2 ? -1 : 1, pull = c < 2 ? ease(0, 0.5, c) * (1 - ease(1.6, 1.95, c)) : 0, lick = ease(2, 2.35, c) * (1 - ease(3.1, 3.4, c)), sh = sin(p.time * 38) * 0.02 * pull;
    r.show(B.goo, spring(t * 0.9));
    if (this.b.bat) { this.planted = true; this.hover = 0.05 * pull * abs(sin(this.flap)); this.wings(1, 0, 0, 0.3); r.s(B.base, -0.05 * pull, 0.12 * pull, -0.05 * pull); }
    r.p(B.hips, -side * 0.12 * pull + sh, -0.03 - 0.05 * pull, 0); r.r(B.hips, 0, 0, side * 0.12 * pull); r.r(B.chest, -0.22 * pull - 0.05, 0, side * 0.2 * pull + sh);
    this.leg(side, 0.55 * pull, 0.75 * pull, -0.35 * pull); this.leg(-side, 0.1, 0.15 + 0.15 * pull);
    this.arm(side, 0.6 * pull + 1.55 * lick, 0.25 * pull - 0.55 * lick, 0.5 * pull + 1.75 * lick, 0.45 * lick); this.arm(-side, -0.4 * pull + 0.1, 0.5 * pull - 0.2, 0.4);
    r.r(B.head, -0.45 * pull + 0.12 * lick, -side * 0.25 * pull - side * 0.2 * lick, 0.1 * side * pull);
    this.face(mix(0.95, 0.3, lick), mix(-0.9, -0.3, lick), 0.15 + 0.2 * pull + 0.25 * lick, -side * 0.2, -0.5 * pull); this.tongue(lick * (0.75 + 0.35 * sin(p.time * 9)), sin(p.time * 9));
  }

  /** Dizzy, over the back, one bounce, the feet kick, then the bear gets small and is gone. */
  private fall(p: Pose): void { const t = p.t; this.tumble(p, 0.12, 0.42, 0.8); const s = 1 - ease(1.12, 1.58, t), pop = ease(0.98, 1.1, t) * (1 - ease(1.1, 1.25, t)) * 0.12; this.r.s(B.base, (s + pop) - 1); }
  private fallBoss(p: Pose): void {
    const t = p.t, r = this.r, w = 1 - ease(0.6, 0.75, t);
    if (t < 0.75) { const a = t * 13; for (let s = -1; s <= 1; s += 2) r.r(s > 0 ? B.armR : B.armL, 0, 0, s * (1.7 + 0.3 * sin(a + s)) * w * ease(0, 0.12, t)); r.r(B.chest, 0.15 * sin(a * 0.7) * w, 0, 0.25 * sin(a) * w); r.p(B.hips, 0.12 * sin(a) * w); }
    this.tumble(p, 0.62, 0.45, 1.25); const s = 1 - ease(1.85, 2.18, t); r.s(B.base, s - 1);
  }
  private tumble(p: Pose, start: number, dur: number, kick: number): void {
    this.planted = true;
    const r = this.r, t = p.t, k = clamp((t - start) / dur), u = max(0, t - start - dur), bounce = u > 0 ? abs(sin(u * 11)) * exp(-u * 6) : 0, hit = u > 0 ? exp(-u * 9) : 0;
    const a = k * k * (Math.PI / 2 + 0.02) - bounce * 0.22;
    r.r(B.base, a, 0, 0); r.p(B.base, 0, (this.b.bat ? 0.27 : 0.44) * sin(clamp(a, 0, 1.6)), -0.3 * k); this.hover = bounce * 0.2; r.s(B.spin, 0.12 * hit, 0.1 * hit, -0.2 * hit);
    const q = sin(max(0, t - kick) * 24) * ease(kick - 0.1, kick, t) * (1 - ease(kick + 0.35, kick + 0.6, t));
    for (let s = -1; s <= 1; s += 2) { this.leg(s, 0.25 + 0.95 * k + q * s * 0.3, 0.2 + 0.5 * k, 0.1, 0.25 * k); this.arm(s, mix(1.4, 0.3, k), 0.9 + 0.35 * k, 0.4); }
    r.r(B.head, 0.35 * (1 - k) - 0.1, 0, sin(t * 9) * 0.12); this.face(0.95, -1, 0.55); for (let e = 0; e < 2; e++) r.r(B.eyeL + e, 0.5 * sin(t * 15 + e * 2.5), 0.5 * cos(t * 15 + e * 2.5), 0);
    this.tongue(0.9, sin(t * 8)); this.stars(p, ease(0, 0.2, t));
    if (this.b.bat) this.wings(0.1, -0.05 + 0.3 * (1 - k), -0.1, 0.3 - 0.2 * k);
  }

  /** One arm up with the siren, and a loud call. */
  private holdSiren(p: Pose): void {
    const r = this.r, w = r.want, a = B.armR * 9, f = B.foreR * 9;
    w[a] = 0.1; w[a + 1] = 0; w[a + 2] = 2.05 + 0.1 * sin(p.time * 9); w[f] = 0.15; w[f + 1] = 0; w[f + 2] = 0;
    r.show(B.siren, 1); r.r(B.siren, 0, p.time * 11, 0); r.r(B.handR, 0, 0, 0.3);
    if (p.state === 'walk') { const q = 0.5 + 0.5 * sin(p.time * 7); r.want[B.jaw * 9] = -0.35 - 0.35 * q; r.r(B.head, 0.12, 0, 0.06 * sin(p.time * 7)); }
  }

  /* ---- bosses ---- */

  private roar(p: Pose, v: number): void { const r = this.r, q = sin(p.time * 55) * 0.02 * v; r.r(B.head, 0.45 * v, q, q); r.s(B.head, 0.05 * v); r.r(B.earL, -0.5 * v); r.r(B.earR, -0.5 * v); this.face(mix(0.8, 0.95, v), 1, 0.1 + 0.85 * v); this.tongue(0.55 * v, sin(p.time * 40)); }

  private intro(p: Pose): void {
    const r = this.r, t = p.t, up = ease(0, 0.35, t) * (1 - ease(0.5, 0.65, t)), beat = ease(0.55, 0.7, t) * (1 - ease(1.65, 1.85, t)), end = ease(1.7, 1.9, t);
    if (this.b.bat) { this.fly(p, 1.1); this.wings(0, -0.1 * up, -0.3 * up, 0.5 * up); r.r(B.chest, 0.3 * up); this.roar(p, max(up, beat)); for (let s = -1; s <= 1; s += 2) this.arm(s, 0.8 * beat, 0.8 * up, 0.6 * beat * (1 + sin(p.time * 26 + s))); return; }
    const a = p.time * 21, L = max(0, sin(a)), R = max(0, -sin(a));
    r.p(B.hips, 0, -0.06 - 0.05 * beat, 0); r.r(B.hips, 0.02); r.r(B.chest, 0.12 * up + 0.14 * beat, 0.1 * sin(a) * beat, 0); r.p(B.chest, 0, 0, -0.03 * beat * (L + R));
    this.leg(-1, 0.15, 0.25, undefined, 0.22); this.leg(1, 0.15, 0.25, undefined, 0.22);
    this.arm(-1, 0.2 + 0.75 * beat - 0.25 * L * beat, 1.7 * up - 0.25 * beat + 0.15 * end, 0.5 + (1.1 + 0.6 * L) * beat, 0.55 * beat); this.arm(1, 0.2 + 0.75 * beat - 0.25 * R * beat, 1.7 * up - 0.25 * beat + 0.15 * end, 0.5 + (1.1 + 0.6 * R) * beat, 0.55 * beat);
    this.roar(p, max(up, beat * 0.95));
  }

  /** Each attack has its own clear picture before it starts. */
  private warn(p: Pose): void {
    const r = this.r, t = p.t, e = spring(t * 1.5), shake = ease(0.4, 1, t) * sin(p.time * 48) * 0.015;
    if (this.b.bat) { this.warnBat(p, e, shake); return; }
    switch (p.attack) {
      case 'slam':
        r.p(B.hips, shake, -0.2 * e, 0.05); r.r(B.hips, -0.12 * e); r.r(B.chest, 0.08 * e, shake); this.leg(-1, 0.95 * e, 1.4 * e, 0.45 * e, 0.3 * e); this.leg(1, 0.95 * e, 1.4 * e, 0.45 * e, 0.3 * e);
        this.arm(-1, 0.3, 2.25 * e, 0.25); this.arm(1, 0.3, 2.25 * e, 0.25); this.squash(-0.09 * e); this.roar(p, 0.75 * e); break;
      case 'charge': case 'dive': {
        const s = (t * 2.6) % 1, back = s < 0.6 ? ease(0, 0.6, s) : 1 - ease(0.6, 0.75, s), lift = s > 0.6 ? sin(((s - 0.6) / 0.4) * Math.PI) : 0;
        r.p(B.hips, shake, -0.16 * e, 0.28 * e); r.r(B.hips, -0.62 * e); r.r(B.chest, -0.5 * e, 0.06 * sin(t * 16)); r.r(B.head, 0.45 * e, 0, 0.05 * sin(t * 9));
        this.leg(-1, 1.15 * e, 0.75 * e, 0.2 * e, 0.2 * e); this.leg(1, (0.75 - 0.95 * back + 0.6 * lift) * e, (0.55 + 0.7 * lift) * e, 0.1, 0.12); this.arm(-1, 1.0 * e, -0.05, 0.25); this.arm(1, 1.0 * e, -0.05, 0.25);
        this.face(0.55, 1, 0.12 + 0.12 * back, 0, 0.35); r.r(B.earL, -0.8 * e); r.r(B.earR, -0.8 * e); r.r(B.tail, 0, 0, sin(p.time * 24) * 0.4); break;
      }
      case 'throw':
        r.p(B.hips, 0.08 * e, -0.08 * e, 0.06 * e); r.r(B.hips, 0.05, -0.25 * e); r.r(B.chest, 0.22 * e, -0.3 * e, -0.16 * e); r.r(B.head, -0.05, 0.45 * e, 0.1 * e);
        this.leg(-1, 0.7 * e, 0.3 * e, -0.2 * e, 0.1); this.leg(1, -0.05, 0.35 * e, undefined, 0.15); this.arm(1, -0.1 * e, 2.1 * e + 2 * shake, 0.5 * e); this.arm(-1, 1.05 * e, 0.3 * e, 0.1); r.show(B.ammo, e * 1.35); this.face(0.6, 1, 0.3 * e); this.tongue(0.4 * e, 0.5); break;
      case 'roll': this.ball(e); r.r(B.spin, 0.12 * sin(t * 12) * e, 0, shake * 2); this.face(0.7, 1, 0.1); break;
      default: { // call
        const q = 0.5 + 0.5 * sin(p.time * 10); r.p(B.hips, 0, -0.06, 0); r.r(B.chest, 0.3 * e); this.leg(-1, 0.05, 0.15, undefined, 0.2); this.leg(1, 0.05, 0.15, undefined, 0.2);
        this.arm(-1, 1.75 * e, -0.45 * e, 1.35 * e, 0.35 * e); this.arm(1, 1.75 * e, -0.45 * e, 1.35 * e, 0.35 * e); r.r(B.head, 0.35 * e); this.roar(p, (0.75 + 0.25 * q) * e); r.r(B.lamp, 0, p.time * 14, 0);
      }
    }
  }
  private warnBat(p: Pose, e: number, shake: number): void {
    const r = this.r; this.fly(p, 0.9);
    switch (p.attack) {
      case 'dive': case 'charge': case 'roll': r.p(B.base, 0, 0.3 * e, 0.12 * e); r.r(B.chest, 0.25 * e, shake * 2); this.wings(-0.5, 0.9 * e, 0.3 * e, 0.55 * e); r.r(B.head, -0.55 * e); this.leg(-1, 1.1 * e, 0.6 * e, 0.4, 0.25); this.leg(1, 1.1 * e, 0.6 * e, 0.4, 0.25); this.face(0.6, 1, 0.2 + 0.2 * e, 0, -0.2); break;
      case 'throw': r.r(B.chest, 0.2 * e, -0.45 * e); r.r(B.head, 0, 0.45 * e); this.arm(1, -0.3 * e, 1.9 * e, 0.6 * e); this.arm(-1, 0.9 * e, 0, -0.5 * e); r.show(B.ammo, e * 1.3); r.r(B.spin, 0, 0, -0.18 * e); this.face(0.6, 1, 0.35 * e); r.s(B.head, 0.06 * e, 0.06 * e, 0.06 * e); break;
      case 'slam': r.p(B.base, 0, 0.35 * e, 0); this.wings(-0.6, 0, -0.1, 0.9 * e); this.arm(-1, 0.2, 2 * e, 0); this.arm(1, 0.2, 2 * e, 0); this.leg(-1, 0.9 * e, 0.9 * e, 0.2, 0.3); this.leg(1, 0.9 * e, 0.9 * e, 0.2, 0.3); this.roar(p, 0.6 * e); break;
      default: r.r(B.spin, 0.25 * e); r.r(B.head, 0.35 * e); this.arm(-1, 1.0 * e, -0.1, 0.9 * e); this.arm(1, 1.0 * e, -0.1, 0.9 * e); this.wings(-0.3, 0, -0.2, 0.35 * e); this.roar(p, (0.8 + 0.2 * sin(p.time * 10)) * e);
    }
  }

  /** The body is a ball: head and legs go in, the arms hold the knees. */
  private ball(e: number): void {
    const r = this.r;
    r.p(B.hips, 0, -0.12 * e, 0.1 * e); r.r(B.hips, -0.35 * e); r.r(B.chest, -0.72 * e); r.r(B.head, -0.7 * e); r.p(B.head, 0, -0.14 * e, 0.12 * e);
    this.leg(-1, 1.95 * e, 1.7 * e, 0.4 * e, 0.1); this.leg(1, 1.95 * e, 1.7 * e, 0.4 * e, 0.1); this.arm(-1, 1.35 * e, -0.5 * e, 0.95 * e, 0.4 * e); this.arm(1, 1.35 * e, -0.5 * e, 0.95 * e, 0.4 * e); r.p(B.base, 0, -0.2 * e, 0);
    r.r(B.clothA, 0.25 * e); r.r(B.clothB, 0.9 * e); r.s(B.clothB, -0.25 * e, -0.45 * e, 0);
  }

  private act(p: Pose, dt: number): void {
    const r = this.r, t = p.t, bat = this.b.bat;
    switch (p.attack) {
      case 'slam': {
        // The rules move the body up and down. The belly lands when the height goes back, or after a fixed time.
        const y = r.root.position.y - this.groundY; if (y > 0.25) this.air = true;
        if (this.landed < 0 && (this.air ? y < 0.08 : t > 0.85)) this.landed = t;
        const L = this.landed < 0 ? -1 : t - this.landed;
        if (L < 0) { this.planted = false; const k = ease(0.1, 0.55, t); this.squash(0.14 * (1 - k)); r.r(B.spin, -1.1 * k); for (let s = -1; s <= 1; s += 2) { this.arm(s, 0.3, mix(2.2, 1.35, k), 0.2); this.leg(s, -0.35 * k, 0.6 * (1 - k) + 0.25, -0.5, 0.35); } r.r(B.head, 0.35 + 0.35 * k); if (bat) this.wings(0.1, 0, -0.1, 0.5); }
        else { this.belly(p, L); break; }
        this.face(1, 0.8, 0.8); this.tongue(0.5, sin(t * 30)); break;
      }
      case 'charge': {
        if (bat) { this.divePose(p); break; }
        const a = t * 15, g = sin(a), c = cos(a); this.hover = 0.16 * max(0, c); r.r(B.hips, -1.0 + 0.14 * c); r.p(B.hips, 0, -0.14 + 0.1 * c, 0.18); r.r(B.chest, -0.3 - 0.22 * g); r.r(B.head, 0.95 - 0.1 * c);
        for (let s = -1; s <= 1; s += 2) { this.arm(s, 1.25 + 0.75 * sin(a + 0.25 * s), -0.3, 0.35 + 0.4 * max(0, c)); this.leg(s, 0.85 - 0.75 * sin(a + 0.6 + 0.25 * s), 0.55 + 0.45 * max(0, -c), 0.1, 0.05); }
        this.face(0.6, 1, 0.45 + 0.1 * g); r.r(B.earL, -0.9); r.r(B.earR, -0.9); break;
      }
      case 'throw': {
        // The stones fly at the first moment, so the arm is very fast. Then the body swings after it and comes back.
        const sw = ease(0, 0.16, t), back = ease(0.32, 0.6, t), on = sw * (1 - back); if (bat) this.fly(p, 0.9);
        r.r(B.chest, 0.22 * (1 - sw) - 0.4 * on, mix(-0.3, 0.6, sw) * (1 - back), -0.16 * (1 - sw)); r.r(B.head, 0.1, mix(0.45, -0.4, sw) * (1 - back));
        this.arm(1, mix(mix(-0.1, 1.5, sw), 0.4, back), mix(mix(2.1, -0.15, sw), 0, back), mix(mix(0.5, 0.1, sw), 0.6, back)); this.arm(-1, mix(mix(1.05, -0.6, sw), 0.2, back), mix(0.3, 0.1, sw), 0.4);
        if (!bat) { this.leg(-1, mix(0.7, 0.35, sw) * (1 - back), 0.3, -0.2, 0.1); this.leg(1, -0.35 * on, 0.35, undefined, 0.15); r.p(B.hips, -0.08 * on, -0.08, -0.1 * on); }
        if (t < 0.04) r.show(B.ammo, 1.35); this.face(0.7, 1, 0.3 + 0.5 * on); break;
      }
      case 'roll': this.roll += (max(p.speed, 5) * dt) / 1.9; this.ball(1); r.r(B.spin, -(this.roll % TAU)); r.p(B.base, 0, abs(sin(this.roll)) * 0.08, 0); this.face(0.1, 0, 0.1); break;
      case 'dive': this.divePose(p); break;
      default: { // call
        const q = sin(p.time * 12); if (bat) this.fly(p, 1.2); else { this.leg(-1, 0.4 * max(0, q), 0.6 * max(0, q) + 0.1, undefined, 0.15); this.leg(1, 0.4 * max(0, -q), 0.6 * max(0, -q) + 0.1, undefined, 0.15); r.p(B.hips, 0.06 * q, -0.03, 0); r.r(B.hips, 0, 0, -0.06 * q); }
        this.arm(-1, 0.5, 1.9 + 0.3 * q, 0.4); this.arm(1, 0.5, 1.9 - 0.3 * q, 0.4); this.roar(p, 0.85); r.r(B.lamp, 0, p.time * 14, 0);
      }
    }
  }
  /** Flat on the belly after a jump: the body gets wide and low, then it wobbles. `t`: seconds since it hit the floor. */
  private belly(p: Pose, t: number): void {
    const r = this.r, bat = this.b.bat, h = exp(-t * 7), w = abs(sin(t * 12)) * exp(-t * 5) * 0.1;
    this.planted = true; this.hover = w; r.r(B.spin, -1.42); r.s(B.spin, 0.22 * h, 0.1 * h, -0.4 * h);
    for (let s = -1; s <= 1; s += 2) { this.arm(s, 0.2, 1.25, 0.1); this.leg(s, -0.15, 0.2, -0.7, 0.45); }
    r.r(B.head, 0.85 - 0.5 * ease(0.35, 0.7, t)); if (bat) this.wings(0.1, 0, -0.1, -0.1);
    this.face(mix(1, 0.5, ease(0.3, 0.6, t)), mix(0.8, -0.8, ease(0.2, 0.4, t)), 0.7); this.tongue(0.7, sin(p.time * 20));
  }
  private divePose(p: Pose): void {
    const r = this.r, k = ease(0, 0.2, p.t), sh = sin(p.time * 40) * 0.02; r.r(B.spin, -1.0 * k, 0, sh); this.wings(0.12, 0.25 * k, 0.55 * k, 0.5 * k); r.r(B.head, 0.8 * k, sh);
    for (let s = -1; s <= 1; s += 2) { this.arm(s, 1.6 * k, 0.15, 0.2); this.leg(s, -0.35 * k, 0.3, -0.5, 0.12); } this.face(0.65, 1, 0.65 * k); r.r(B.earL, -0.9 * k); r.r(B.earR, -0.9 * k); r.s(B.spin, -0.06 * k, 0.12 * k, -0.06 * k);
  }

  /** Sits on the floor, out of breath, with stars around the head: now is the moment to sting. */
  private tired(p: Pose): void {
    const r = this.r, t = p.t, d = exp(-t * 5) * cos(t * 15), sway = sin(p.time * 2.4);
    this.sit(); this.squash(-0.16 * d); if (this.b.bat) this.wings(0.12, 0.2, 0.1, 0.12);
    r.r(B.hips, 0.1, 0, 0.05 * sway); r.r(B.chest, -0.12, 0, 0.09 * sway); r.r(B.head, -0.02, 0.12 * sin(p.time * 1.2), 0.18 * sin(p.time * 2.4 - 0.6)); this.arm(-1, 0.25, -0.12, 0.25); this.arm(1, 0.25, -0.12, 0.25);
    this.pant(p, 1); for (let e = 0; e < 2; e++) r.r(B.eyeL + e, 0.3 * sin(p.time * 6 + e * 2), 0.35 * cos(p.time * 6 + e * 2), 0); this.stars(p, spring(t * 1.4));
  }
}
